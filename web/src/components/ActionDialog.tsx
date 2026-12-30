import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import "./ActionDialog.css";

type Action = {
  title: string;
  description?: string;
  action: string;
  danger?: boolean;
};
type TextAction = Action & { initialValue: string; maxLength: number };
type DialogService = {
  confirmAction: (options: Action) => Promise<boolean>;
  requestText: (options: TextAction) => Promise<string | null>;
};
const Context = createContext<DialogService | null>(null);

export function useActionDialog() {
  const service = useContext(Context);
  if (!service) throw new Error("ActionDialogProvider is missing");
  return service;
}

export function ActionDialogProvider({ children }: { children: ReactNode }) {
  const { key } = useLocation();
  const [request, setRequest] = useState<Action | TextAction | null>(null);
  const pending = useRef<((answer: string | null) => void) | null>(null);

  function ask(options: Action | TextAction): Promise<string | null> {
    if (pending.current) return Promise.resolve(null);
    return new Promise((resolve) => {
      pending.current = resolve;
      setRequest(options);
    });
  }

  function finish(answer: string | null) {
    const resolve = pending.current;
    pending.current = null;
    setRequest(null);
    resolve?.(answer);
  }

  // Never carry a pending decision to another project or route.
  useLayoutEffect(() => {
    setRequest(null);
    return () => {
      pending.current?.(null);
      pending.current = null;
    };
  }, [key]);

  return (
    <Context.Provider
      value={{ confirmAction: async (options) => (await ask(options)) !== null, requestText: ask }}
    >
      {children}
      {request && <ActionDialog request={request} finish={finish} />}
    </Context.Provider>
  );
}

function ActionDialog({
  request,
  finish,
}: {
  request: Action | TextAction;
  finish: (answer: string | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const editing = "initialValue" in request;
  const [value, setValue] = useState(editing ? request.initialValue : "");
  const unchanged = editing && (!value.trim() || value.trim() === request.initialValue);

  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    if (input.current) {
      input.current.focus();
      input.current.select();
    } else cancel.current?.focus();
    return () => panel.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="action-dialog"
      aria-labelledby={titleId}
      aria-describedby={request.description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        finish(null);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) finish(null);
      }}
      onKeyDown={(event) => {
        // Escape must dismiss only the top layer, even inside a detail drawer.
        event.stopPropagation();
        if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!unchanged) finish(editing ? value.trim() : request.action);
        }}
      >
        <h2 id={titleId}>{request.title}</h2>
        {request.description && <p id={descriptionId}>{request.description}</p>}
        {editing && (
          <input
            ref={input}
            aria-labelledby={titleId}
            value={value}
            maxLength={request.maxLength}
            onChange={(event) => setValue(event.target.value)}
          />
        )}
        <footer>
          <button ref={cancel} className="btn secondary" type="button" onClick={() => finish(null)}>
            取消
          </button>
          <button
            className={request.danger ? "btn action-danger" : "btn primary"}
            type="submit"
            disabled={unchanged}
          >
            {request.action}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

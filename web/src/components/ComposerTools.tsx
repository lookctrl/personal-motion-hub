import { effortLabel } from "../effortMapping";
import { ReasoningEffortSlider } from "../../vendor/reasoning-effort-slider/ReasoningEffortSlider";
import { revealMenu } from "../motion";
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Check, Hand, ShieldCheck, ShieldAlert } from "lucide-react";
import type { ChatModel, WorkspaceEvent } from "../types";

export const rights = [
  {
    value: "auto",
    label: "自动",
    Icon: ShieldCheck,
    description: "在工作区内执行，超出权限的请求自动拒绝",
  },
  { value: "approval", label: "按需审批", Icon: Hand, description: "需要额外权限时，先向你申请批准" },
  {
    value: "full",
    label: "完全访问",
    Icon: ShieldAlert,
    description: "可读写工作区以外的文件并执行本机命令",
  },
];

export function ComposerPopup({
  kind,
  root,
  children,
  onKeyDown,
}: {
  kind: string;
  root: RefObject<HTMLDivElement | null>;
  children: ReactNode;
  onKeyDown?: (e: React.KeyboardEvent) => void;
}) {
  const popup = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = popup.current,
      host = root.current;
    if (!box || !host) return;
    let stop: undefined | (() => void);
    function position() {
      if (!box || !host) return;
      const button =
        host.querySelector<HTMLElement>('[data-anchor="' + kind + '"]') ||
        host.querySelector<HTMLElement>('[data-anchor="actions"]');
      if (!button) return;
      const anchor = button.getBoundingClientRect(),
        base = host.getBoundingClientRect();
      const alignRight = kind === "models" || kind === "context";
      const below =
        anchor.bottom < box.offsetHeight + 12 && window.innerHeight - anchor.top > anchor.bottom;
      const left = Math.max(
        10,
        Math.min(
          alignRight ? anchor.right - box.offsetWidth : anchor.left,
          window.innerWidth - 10 - box.offsetWidth,
        ),
      );
      const top = Math.max(
        8,
        Math.min(
          below ? anchor.top : anchor.bottom - box.offsetHeight,
          window.innerHeight - 8 - box.offsetHeight,
        ),
      );
      box.style.left = left - base.left - host.clientLeft + "px";
      box.style.top = top - base.top - host.clientTop + "px";
      box.style.transformOrigin =
        anchor.x + anchor.width / 2 - left + "px " + (anchor.top + anchor.height / 2 - top) + "px";
      if (!stop) stop = revealMenu(box, anchor);
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(host);
    observer.observe(box);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      stop?.();
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [root, kind]);
  return (
    <div ref={popup} className={"deep-pop deep-" + kind} onKeyDown={onKeyDown}>
      <div>{children}</div>
    </div>
  );
}

export function AccessMenu({ selected, choose }: { selected: string; choose: (value: string) => void }) {
  return (
    <div className="deep-access" role="listbox" aria-label="权限选择">
      {rights.map(({ label, description, value, Icon }) => (
        <button
          key={value}
          role="option"
          aria-selected={selected === value}
          type="button"
          onClick={() => choose(value)}
        >
          <Icon size={15} />
          <span>
            <strong>{label}</strong>
            <small>{description}</small>
          </span>
          {selected === value && <Check size={14} />}
        </button>
      ))}
    </div>
  );
}

export function ModelMenu({
  models,
  selected,
  effort,
  efforts,
  fallback,
  choose,
  changeEffort,
}: {
  models: ChatModel[];
  selected: string;
  effort: string;
  efforts: string[];
  fallback: string;
  choose: (id: string) => void;
  changeEffort: (v: string) => void;
}) {
  const [query, setQuery] = useState("");
  const options = [
    { id: "", label: fallback || "本机默认模型" },
    ...models.filter((m) => m.id !== fallback),
  ];
  if (selected && !options.some((o) => o.id === selected) && fallback !== selected)
    options.unshift({ id: selected, label: selected });
  const filtered = options.filter((m) =>
    (m.label + " " + m.id).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const [focus, setFocus] = useState(-1);
  function pick(id: string) {
    choose(id);
    setQuery("");
    setFocus(-1);
  }
  return (
    <>
      <div className="deep-label">模型</div>
      {
        <input
          className="deep-search"
          autoFocus
          aria-label="搜索模型"
          placeholder="搜索模型或输入 ID"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setFocus(-1);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const idx = Math.max(
                0,
                Math.min(filtered.length - 1, focus + (e.key === "ArrowDown" ? 1 : -1)),
              );
              setFocus(idx);
              e.currentTarget.nextElementSibling?.children[idx]?.scrollIntoView({ block: "nearest" });
            }
            if (e.key === "Enter") {
              e.preventDefault();
              const pickOne = filtered[Math.max(0, focus)];
              if (pickOne) pick(pickOne.id);
              else if (query.trim()) pick(query.trim());
            }
          }}
        />
      }
      <div className="deep-model-list" role="listbox" aria-label="模型列表">
        {filtered.map((option, i) => {
          const checked = option.id === (selected === fallback ? "" : selected);
          return (
            <button
              key={option.id}
              role="option"
              aria-selected={checked}
              className={focus === i ? "focus" : ""}
              title={option.id || "跟随本机 Codex"}
              onClick={() => pick(option.id)}
            >
              <span>{option.id || option.label}</span>
              {checked && <Check size={14} />}
            </button>
          );
        })}
        {query.trim() && !models.some((o) => o.id === query.trim()) && (
          <button onClick={() => pick(query.trim())}>使用 {query.trim()}</button>
        )}
      </div>
      {efforts.length > 0 && (
        <div className="deep-strength">
          <ReasoningEffortSlider
            key={selected || fallback}
            levels={efforts.map((value) => ({ value, label: effortLabel(value) }))}
            height={0}
            value={effort}
            onValueChange={changeEffort}
          />
        </div>
      )}
    </>
  );
}

export function contextUse(events: WorkspaceEvent[] = []) {
  const u = events.filter((e) => e.type === "agent.usage").at(-1)?.payload.usage as
    | { last?: { totalTokens: number }; modelContextWindow?: number; total?: { totalTokens: number } }
    | undefined;
  const used = u?.last?.totalTokens || 0;
  const capacity = u?.modelContextWindow || 0;
  return {
    used,
    capacity,
    total: u?.total?.totalTokens || 0,
    percent: capacity ? Math.round((used / capacity) * 100) : 0,
  };
}

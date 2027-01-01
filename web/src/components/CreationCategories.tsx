import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "../api";
import type { CategoryPrompt, CategoryVersion, CreationCategory } from "../types";
import { useActionDialog } from "./ActionDialog";
import { MotionNavPill } from "./MotionNavPill";
import { useToast } from "./Toast";
import "./CreationCategories.css";

const ws = api.workspaces;
const errorText = (e: unknown) => e instanceof Error ? e.message : "分类操作失败";
const channel = "pmh:creation-categories";
export const GENERAL = "general";
export const VIBE = "vibe-knowledge";

export function useCategories() {
  const [items, setItems] = useState<CreationCategory[]>([]);
  const [error, setError] = useState("");
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const stamp = ++sequence.current;
    try {
      const result = await ws.categories();
      if (stamp !== sequence.current) return;
      setItems(result.items);
      setError("");
    } catch (err) {
      if (stamp === sequence.current) setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
    const changed = (event: StorageEvent) => {
      if (event.key === channel) void refresh();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", changed);
    return () => {
      sequence.current++;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", changed);
    };
  }, [refresh]);
  return { items, error, refresh };
}

export function CategoryPicker({ items, value, onChange, disabled }: {
  items: CreationCategory[];
  value: string;
  onChange: (id: string) => void;
  disabled: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const options = items.filter((item) => !item.archived || item.id === value).map((item) => {
    const label = item.name + (item.archived ? " · 已归档" : "");
    return { value: item.id, content: label, label, title: label };
  });
  useLayoutEffect(() => {
    const el = scroller.current;
    const active = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!el || !active) return;
    const left = active.offsetLeft;
    if (left < el.scrollLeft) el.scrollLeft = left;
    else if (left + active.offsetWidth > el.scrollLeft + el.clientWidth)
      el.scrollLeft = left + active.offsetWidth - el.clientWidth;
  }, [items, value]);
  return (
    <div className="category-scroll" ref={scroller}>
      <MotionNavPill
        ariaLabel="创作分类"
        className="category-pills"
        items={options}
        value={value}
        disabled={disabled}
        onChange={(id) => { if (id !== value) onChange(id); }}
      />
    </div>
  );
}

function PromptDialog({ initial, close, changed }: {
  initial: CategoryPrompt;
  close: () => void;
  changed?: () => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = useState(initial);
  const [name, setName] = useState(initial.name);
  const [prompt, setPrompt] = useState(initial.prompt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { confirmAction } = useActionDialog();
  const { toast } = useToast();
  const readOnly = !changed;
  const dirty = name !== saved.name || prompt !== saved.prompt;

  useLayoutEffect(() => {
    const el = panel.current!;
    el.showModal();
    if (readOnly) el.querySelector<HTMLButtonElement>("button")?.focus();
    return () => el.close();
  }, [readOnly]);

  async function cancel() {
    if (busy) return;
    if (!dirty || await confirmAction({
      title: "放弃未保存的修改？", action: "放弃修改", danger: true,
    })) close();
  }

  async function save(reset = false) {
    if (!changed || busy) return;
    if (reset && !await confirmAction({
      title: "恢复默认提示词？",
      description: "将恢复初始提示词，未保存的提示词修改会丢失。下一轮对话开始生效。",
      action: "恢复默认",
    })) return;
    setBusy(true);
    setError("");
    try {
      const input = { name: name.trim(), prompt: prompt.trim() };
      const entry = saved.id
        ? await ws.updateCategory(saved.id, { version: saved.version, ...(reset ? { reset } : input) })
        : await ws.createCategory(input);
      changed();
      if (reset) {
        setSaved(entry);
        setPrompt(entry.prompt);
        toast("已恢复默认提示词", "success");
      } else {
        close();
        toast(saved.id ? "分类已保存" : "已新增分类", "success");
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      className="action-dialog category-dialog"
      ref={panel}
      aria-labelledby="category-title"
      onCancel={(event) => { event.preventDefault(); void cancel(); }}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => { if (event.target === event.currentTarget) void cancel(); }}
    >
      <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <header>
          <h2 id="category-title">{readOnly ? saved.name : saved.id ? "编辑分类" : "新增分类"}</h2>
          {!!saved.version && <small>v{saved.version}</small>}
        </header>
        {!readOnly && (
          <label>
            分类名称
            <input required maxLength={40} value={name} disabled={busy}
              onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label>
          分类提示词
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} readOnly={readOnly}
            disabled={busy} required maxLength={40000} spellCheck={false} />
        </label>
        {error && <div className="ws-alert" role="alert">{error}</div>}
        <footer>
          {!readOnly && saved.id && (
            <button className="btn secondary category-reset" type="button" disabled={busy}
              onClick={() => void save(true)}>恢复默认</button>
          )}
          <button className="btn secondary" type="button" disabled={busy} onClick={() => void cancel()}>
            {readOnly ? "关闭" : "取消"}
          </button>
          {!readOnly && (
            <button className="btn primary" type="submit" disabled={busy || !dirty || !name.trim() || !prompt.trim()}>
              {saved.id ? "保存修改" : "创建分类"}
            </button>
          )}
        </footer>
      </form>
    </dialog>
  );
}

export function TurnCategory({ category }: { category: CategoryVersion }) {
  const [snapshot, setSnapshot] = useState<CategoryPrompt>();
  const { toast } = useToast();
  return (
    <>
      <button
        type="button"
        className="turn-category"
        title="查看本轮分类提示词"
        onClick={async () => {
          try {
            const entry = await ws.category(category.id, category.version);
            setSnapshot({ ...entry, name: category.name });
          } catch (err) {
            toast(errorText(err), "error");
          }
        }}
      >
        {category.name} · v{category.version}
      </button>
      {snapshot && <PromptDialog initial={snapshot} close={() => setSnapshot(undefined)} />}
    </>
  );
}

export function CategoryManager() {
  const { items, error, refresh } = useCategories();
  const [editing, setEditing] = useState<CategoryPrompt>();
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const { confirmAction } = useActionDialog();

  function changed() {
    void refresh();
    try { localStorage.setItem(channel, String(Date.now())); } catch {}
  }

  async function perform(item: CreationCategory, action: "edit" | "archive" | "delete") {
    if (busy) return;
    const remove = action === "delete";
    if (remove || (action === "archive" && !item.archived)) {
      if (!await confirmAction({
        title: (remove ? "删除" : "归档") + "「" + item.name + "」？",
        description: remove ? "删除后无法恢复。历史对话保留使用过的提示词。" : "新项目将隐藏这个分类，已有项目可以继续使用。",
        action: remove ? "删除分类" : "归档",
        danger: remove,
      })) return;
    }
    setBusy(true);
    try {
      if (action === "edit") {
        setEditing(await ws.category(item.id));
        return;
      }
      if (remove) await ws.deleteCategory(item.id);
      else await ws.updateCategory(item.id, { version: item.version, archived: !item.archived });
      changed();
      toast(remove ? "分类已删除" : item.archived ? "分类已恢复" : "分类已归档", "success");
    } catch (err) {
      toast(errorText(err), "error");
      void refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-panel category-manager">
      <header>
        <h2>创作分类</h2>
        <button className="btn secondary tiny" disabled={busy}
          onClick={() => setEditing({ id: "", name: "", prompt: "", version: 0 })}>新增分类</button>
      </header>
      {error && <div className="ws-alert" role="alert">{error}</div>}
      <div>
        {[...items].sort((a, b) => Number(a.archived) - Number(b.archived)).map((item) => (
          <div className="category-row" key={item.id}>
            <div>
              <strong>{item.name}</strong>
              <small>{item.archived ? "已归档 · " : ""}v{item.version} · {item.projectCount} 个项目</small>
            </div>
            <div className="ws-bar">
              <button className="btn secondary tiny" disabled={busy}
                onClick={() => perform(item, "edit")}>编辑</button>
              {item.id !== GENERAL && (
                <>
                  <button className="btn secondary tiny" disabled={busy}
                    onClick={() => perform(item, "archive")}>{item.archived ? "恢复" : "归档"}</button>
                  {!item.projectCount && (
                    <button className="btn secondary tiny category-delete" disabled={busy}
                      onClick={() => perform(item, "delete")}>删除</button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
      {editing && <PromptDialog initial={editing} close={() => setEditing(undefined)} changed={changed} />}
    </section>
  );
}

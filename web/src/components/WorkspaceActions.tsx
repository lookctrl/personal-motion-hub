import { useEffect, useRef, useState } from "react";
import { Check, History, LoaderCircle, Search, SquarePen, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import type { ConversationItem } from "../types";
import { relativeTime, useDebounced } from "../utils";

function stateOf(p: ConversationItem) {
  if (p.archived) return "归档";
  if (p.pending) return "等待回复";
  if (p.running) return "运行中";
  if (p.rendering) return "渲染中";
  if (p.queuedCount) return "有排队消息";
  if (p.lastStatus === "failed") return "失败";
  if (p.lastStatus === "cancelled") return "已停止";
  return "";
}

export function WorkspaceActions({
  current,
  onNew,
  busy = false,
}: {
  current?: string;
  onNew?: () => void;
  busy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const query = useDebounced(text.trim(), 150);
  const [items, setItems] = useState<ConversationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    if (!open) return;
    let alive = true,
      timer = 0;
    const load = async () => {
      try {
        const data = await api.workspaces.history(query, page * 30, 30);
        if (alive) {
          setItems(data.items);
          setTotal(data.total);
          setError("");
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "加载失败");
      } finally {
        if (alive) {
          setLoading(false);
          timer = window.setTimeout(load, 3000);
        }
      }
    };
    setLoading(true);
    void load();
    const dismiss = (e: PointerEvent) => {
      if (!container.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("keydown", key);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("keydown", key);
    };
  }, [open, query, page]);
  return (
    <div className="work-actions" ref={container}>
      <button
        className="work-action"
        disabled={busy}
        onClick={() => {
          setOpen(false);
          if (onNew) onNew();
          else navigate("/studio");
        }}
      >
        <SquarePen size={16} />
        新建创作
      </button>
      <button
        ref={trigger}
        className="work-action"
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            setText("");
            setPage(0);
          }
          setOpen((v) => !v);
        }}
      >
        <History size={16} />
        历史
      </button>
      {open && (
        <section className="work-history" aria-label="对话历史">
          <div className="history-find">
            <Search size={16} />
            <input
              autoFocus
              maxLength={200}
              placeholder="搜索标题或对话"
              aria-label="搜索历史"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setPage(0);
              }}
            />
            <button className="chat-icon" onClick={() => setOpen(false)} aria-label="关闭历史">
              <X size={16} />
            </button>
          </div>
          <div className="history-items">
            {error ? (
              <p className="ws-alert">{error}</p>
            ) : loading ? (
              <p>加载中…</p>
            ) : items.length === 0 ? (
              <p>{query ? "没有匹配的对话" : "暂无对话"}</p>
            ) : (
              items.map((p) => {
                const state = stateOf(p);
                return (
                  <Link
                    key={p.id}
                    to={p.archived ? "/studio?archive=" + p.id : "/studio?project=" + p.id}
                    className={p.id === current ? "selected" : ""}
                    onClick={() => setOpen(false)}
                  >
                    <div>
                      <strong>{p.title}</strong>
                      {p.lastMessage && p.lastMessage !== p.title && <small>{p.lastMessage}</small>}
                    </div>
                    {state ? (
                      <span className={p.pending ? "waiting" : p.running || p.rendering ? "running" : ""}>
                        {!p.pending && (p.running || p.rendering) && (
                          <LoaderCircle size={12} className="spin" />
                        )}
                        {state}
                      </span>
                    ) : (
                      <small>{relativeTime(p.updatedAt)}</small>
                    )}
                    {p.id === current && <Check size={14} />}
                  </Link>
                );
              })
            )}
          </div>
          <footer>
            <Link to="/studio-legacy" onClick={() => setOpen(false)}>
              旧项目归档
            </Link>
            <span className="ws-spacer" />
            {total > 30 && (
              <>
                <button className="chat-icon" disabled={!page} onClick={() => setPage(page - 1)}>
                  上一页
                </button>
                <small>
                  {page + 1} / {Math.ceil(total / 30)}
                </small>
                <button
                  className="chat-icon"
                  disabled={(page + 1) * 30 >= total}
                  onClick={() => setPage(page + 1)}
                >
                  下一页
                </button>
              </>
            )}
          </footer>
        </section>
      )}
    </div>
  );
}

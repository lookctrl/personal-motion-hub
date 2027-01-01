import { useEffect, useRef, useState } from "react";
import { Check, History, LoaderCircle, Search, SquarePen, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api, notifyDataChanged } from "../api";
import type { ConversationItem } from "../types";
import { relativeTime, useDebounced } from "../utils";
import { MotionNavPill } from "./MotionNavPill";
import { useToast } from "./Toast";

const views = [
  { value: "recent", label: "最近", content: "最近" },
  { value: "archived", label: "已归档", content: "已归档" },
] as const;
const pageSize = 30;

function stateOf(p: ConversationItem) {
  if (p.kind === "studio") return "旧版只读";
  if (p.archived) return "";
  if (p.pending) return "等待回复";
  if (p.running) return "运行中";
  if (p.rendering) return "渲染中";
  if (p.queuedCount) return "有排队消息";
  if (p.lastStatus === "failed") return "失败";
  if (p.lastStatus === "cancelled") return "已停止";
  return "";
}

function archiveBlocker(p: ConversationItem) {
  if (p.pending) return "请先处理等待回复的请求";
  if (p.running) return "请先等待当前回合结束或停止本轮";
  if (p.rendering) return "请等待渲染结束后再归档";
  if (p.queuedCount) return "请先处理排队消息";
  return "";
}

export function WorkspaceActions({
  current,
  currentArchived = false,
  onNew,
  busy = false,
}: {
  current?: string;
  currentArchived?: boolean;
  onNew?: () => void;
  busy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<(typeof views)[number]["value"]>("recent");
  const archived = view === "archived";
  const [changing, setChanging] = useState("");
  const [notice, setNotice] = useState("");
  const [version, refresh] = useState(0);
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
  const { toast } = useToast();
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function toggleArchive(item: ConversationItem) {
    if (changing || item.kind !== "workspace" || archiveBlocker(item)) return;
    setChanging(item.id);
    setNotice("");
    try {
      await api.workspaces.update(item.id, { archived: !item.archived });
      setNotice(item.archived ? "已恢复" : "已归档");
      notifyDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "操作失败", "error");
    } finally {
      setChanging("");
      refresh((v) => v + 1);
    }
  }
  useEffect(() => {
    if (open) setLoading(true);
  }, [open, query, page, archived]);
  useEffect(() => {
    if (!open) return;
    let alive = true,
      timer = 0;
    const load = async () => {
      try {
        const data = await api.workspaces.history(query, page * pageSize, pageSize, archived);
        if (alive) {
          if (page && page * pageSize >= data.total) {
            setPage(Math.max(0, Math.ceil(data.total / pageSize) - 1));
            return;
          }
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
  }, [open, query, page, archived, version]);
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
            setView(currentArchived ? "archived" : "recent");
            setNotice("");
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
            <MotionNavPill
              items={views}
              className="category-pills history-tabs"
              ariaLabel="对话状态"
              value={view}
              onChange={(next) => {
                setView(next);
                setPage(0);
              }}
            />
            <Search size={16} />
            <input
              autoFocus={window.matchMedia("(pointer: fine)").matches}
              maxLength={200}
              placeholder="搜索对话"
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
              <p>{query ? "没有匹配的对话" : archived ? "暂无已归档对话" : "暂无对话"}</p>
            ) : (
              items.map((p) => {
                const state = stateOf(p);
                const blocker = archiveBlocker(p);
                const action = p.archived ? "恢复" : "归档";
                const href = p.kind === "studio" ? "/studio?archive=" : "/studio?project=";
                return (
                  <div key={p.kind + p.id} className={"history-item" + (p.id === current ? " selected" : "")}>
                    <Link to={href + encodeURIComponent(p.id)} onClick={() => setOpen(false)}>
                      <div>
                        <strong title={p.title}>{p.title}</strong>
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
                    {p.kind === "workspace" && (
                      <button
                        className="history-action"
                        disabled={!!changing || !!blocker || (busy && (!current || current === p.id))}
                        title={blocker || action + "对话"}
                        aria-label={action + "对话「" + p.title + "」"}
                        onClick={() => void toggleArchive(p)}
                      >
                        {changing === p.id ? <LoaderCircle size={14} className="spin" /> : action}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
          <footer>
            <Link to="/studio-legacy" onClick={() => setOpen(false)}>
              旧项目归档
            </Link>
            <span className="ws-spacer" />
            <span role="status">{notice}</span>
            {total > pageSize && (
              <>
                <button className="chat-icon" disabled={!page} onClick={() => setPage(page - 1)}>
                  上一页
                </button>
                <small>
                  {page + 1} / {Math.ceil(total / pageSize)}
                </small>
                <button
                  className="chat-icon"
                  disabled={(page + 1) * pageSize >= total}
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

import { effortLabel } from "../effortMapping";
import { AnimatedSelect } from "./AnimatedSelect";
import { TurnCategory } from "./CreationCategories";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, GitBranch, Reply, ArrowDown, ChevronDown, RotateCcw } from "lucide-react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type {
  ChatContext,
  WorkspaceApproval,
  WorkspaceEvent,
  WorkspaceTurn,
  WorkspaceProject,
} from "../types";
import { CopyMessage, FinishedTime, formatElapsed, TurnDuration, UserMessage } from "./MessageMeta";

type Data = Record<string, unknown>;
const str = (v: unknown) => (v == null ? "" : typeof v === "string" ? v : JSON.stringify(v, null, 2));
const asData = (v: unknown): Data => (v && typeof v === "object" ? (v as Data) : {});
const plugins = [remarkGfm];

export const RichText = memo(function RichText({ text, baseUrl }: { text: string; baseUrl?: string }) {
  function hrefFor(value?: string) {
    if (!baseUrl || !value) return value;
    try {
      const link = new URL(value, baseUrl);
      return ["http:", "https:"].includes(link.protocol) ? link.href : undefined;
    } catch {
      return undefined;
    }
  }
  return (
    <div className="chat-md">
      <Markdown
        remarkPlugins={plugins}
        components={{
          a: ({ href, children }) => (
            <a href={hrefFor(href)} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
          img: ({ src, alt }) =>
            typeof src === "string" ? (
              <a href={hrefFor(src)} target="_blank" rel="noreferrer">
                {alt || "图片"}
              </a>
            ) : null,
          pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
        }}
      >
        {text}
      </Markdown>
    </div>
  );
});

function Attachments({ data }: { data?: ChatContext }) {
  if (!data) return null;
  return (
    <div className="chat-attached">
      {data.attachments?.map((f) => (
        <a key={f.id} href={f.url} target="_blank" rel="noreferrer">
          {f.image ? <img src={f.url} alt={f.name} /> : f.name}
        </a>
      ))}
      {data.files?.map((f) => (
        <small key={f}>@{f}</small>
      ))}
      {data.skills?.map((s) => (
        <small key={s}>{"$" + s}</small>
      ))}
      {data.points?.map((point, i) => (
        <small key={i}>
          {point.time.toFixed(2)}s · {point.text || "画面标记"}
        </small>
      ))}
    </div>
  );
}

export type PendingMessage = { message: string; status: string; since: number; files: string[] };

function Progress({ label, since }: { label: string; since: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.floor((now - since) / 1000);
  return (
    <div className="chat-progress">
      <i className="chat-active" aria-hidden="true" />
      <span role="status" aria-atomic="true">{label}</span>
      {seconds >= 3 && <span aria-hidden="true">{formatElapsed(seconds)}</span>}
    </div>
  );
}

export function SendingMessage({ pending }: { pending: PendingMessage }) {
  return (
    <article className="chat-turn">
      <UserMessage text={pending.message} at={new Date(pending.since).toISOString()}>
        {!!pending.files.length && <small>{pending.files.join(" · ")}</small>}
      </UserMessage>
      <Progress label={pending.status} since={pending.since} />
    </article>
  );
}

// Older journals contain stringified Python dictionaries for retry notices.
function retryCount(e: WorkspaceEvent) {
  if (e.type === "agent.reconnecting" && e.payload.attempt)
    return [Number(e.payload.attempt), Number(e.payload.limit)];
  if (e.type === "provider.error") {
    const match = str(e.payload.message).match(/reconnecting.*?(\d+)\s*\/\s*(\d+)/i);
    if (match) return [Number(match[1]), Number(match[2])];
  }
}

function progressLabel(events: WorkspaceEvent[]) {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    const retry = retryCount(e);
    if (retry) return "正在重新连接模型 " + retry.join("/");
    switch (e.type) {
      case "agent.status":
      case "agent.reconnecting": return str(e.payload.message);
      case "agent.approval_request": return "等待你确认";
      case "agent.message_delta":
      case "agent.plan_delta": return "正在回复";
      case "agent.command_started":
      case "agent.output": return "正在执行命令";
      case "agent.tool_started":
      case "agent.tool_progress": return "正在使用工具";
      case "agent.patch":
      case "agent.file_change_started": return "正在修改项目文件";
      case "provider.error":
      case "turn.finished": return "正在保存进度";
      case "agent.usage":
      case "user.context":
      case "user.annotations": break;
      default: return "正在处理";
    }
  }
  return "正在连接 Codex";
}

function failureMessage(raw: string) {
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed?.message === "string") return parsed.message;
  } catch { /* Plain text from the local service. */ }
  return raw;
}

type Row = { key: string; type: string; label: string; text: string; data: Data; entries?: Row[]; createdAt?: string };
function rows(events: WorkspaceEvent[], turn: WorkspaceTurn) {
  const output: Row[] = [];
  const byKey = new Map<string, Row>();
  let part = 0;
  for (const e of events) {
    const d = e.payload;
    if (
      [
        "user.context",
        "user.annotations",
        "turn.finished",
        "agent.usage",
        "agent.status",
        "agent.reconnecting",
        "provider.error",
        "agent.error",
        "workspace.lint",
        "workspace.keyframes",
        "agent.approval_request",
      ].includes(e.type)
    )
      continue;
    let type = e.type.split(".")[1],
      label = str(d.message || d.text || d.status || e.type),
      body = "",
      key = String(e.id);
    if (["message_delta", "message", "plan_delta", "proposal"].includes(type)) {
      const isPlan = type === "proposal" || type === "plan_delta";
      key = (isPlan ? "plan:" : "message:") + (d.itemId || part);
      type = isPlan ? "proposal" : "text";
      body = str(d.text || d.delta);
      if (e.type.endsWith("_delta") && d.delta != null) body = (byKey.get(key)?.text || "") + body;
      else if (!e.type.endsWith("_delta")) part++;
    } else if (type === "plan") {
      key = "steps";
      label = "执行计划";
    } else if (type === "diff") {
      key = "diff";
      label = "本轮文件变更";
      body = str(d.diff);
    } else if (type === "steer") {
      body = str(d.message);
    } else if (
      [
        "command_started",
        "command_completed",
        "output",
        "file_change_started",
        "file_change",
        "patch",
        "tool_started",
        "tool_completed",
        "tool_progress",
        "child",
      ].includes(type)
    ) {
      key = "tool:" + (d.itemId || d.threadId || e.id);
      const old = byKey.get(key);
      if (type === "output" || type === "tool_progress") {
        label = old?.label || "执行中";
        body = ((old?.text || "") + str(d.delta)).slice(-65536);
      } else if (type === "child") {
        label = "子任务 · " + str(d.status || label);
        body = str(d.agents || d.threads || d.threadId);
      } else if (type.startsWith("file") || type === "patch") {
        label = type === "patch" ? "正在修改文件" : label;
        body = Array.isArray(d.changes)
          ? d.changes.map((f) => [f.path, f.diff].filter(Boolean).join("\n")).join("\n\n")
          : str(d.paths);
      } else {
        body =
          type === "command_completed" && !d.output && old?.text
            ? old.text
            : [str(d.command || d.arguments), str(d.output || old?.text)].filter(Boolean).join("\n");
      }
      type = "tool";
    } else if (type === "approval_resolved") {
      label = d.answer
        ? "已回答 · " + str(d.answer)
        : "已处理请求 · " +
          ({ accept: "允许", acceptForSession: "本会话允许", decline: "拒绝", cancel: "取消" }[
            str(d.decision)
          ] || "完成");
    }
    const row = { key, type, label, text: body, data: d, createdAt: e.createdAt };
    const old = byKey.get(key);
    if (old) Object.assign(old, row);
    else {
      byKey.set(key, row);
      output.push(row);
    }
  }
  if (turn.assistantText && !output.some((r) => r.type === "text"))
    output.push({ key: "fallback", type: "text", text: turn.assistantText, label: "", data: {} });
  const grouped: Row[] = [];
  for (const row of output) {
    const last = grouped.at(-1);
    const success = row.type === "tool" && row.data.exitCode === 0;
    const search = row.type === "tool" && row.label === "工具完成：webSearch" && row.data.status !== "failed";
    if (success || search) {
      const type = success ? "commands" : "searches";
      if (last?.type === type && last.entries) last.entries.push(row);
      else grouped.push({ ...row, type, entries: [row] });
    } else {
      grouped.push(row);
    }
  }
  return grouped;
}

function ToolDetail({ row }: { row: Row }) {
  const entries = row.entries;
  const label = entries
    ? row.type === "commands" ? "已执行 " + entries.length + " 条命令" : "已查阅网页 " + entries.length + " 次"
    : row.label;
  return (
    <details className="chat-tool">
      <summary>
        <ChevronDown size={13} aria-hidden="true" />
        <span>{label}</span>
      </summary>
      {entries && entries.length > 1 ? entries.map((entry) =>
        <ToolDetail key={entry.key} row={entry} />) : <pre>{row.text}</pre>}
    </details>
  );
}

function TranscriptRow({ row, active, reply }: {
  row: Row; active: boolean; reply?: (v: string) => void;
}) {
  if (row.type === "text" || row.type === "proposal") {
    const proposal = row.type === "proposal";
    return (
      <div className={proposal ? "chat-plan" : ""}>
        {proposal && <strong>方案</strong>}
        <RichText text={row.text} />
        {proposal && !active && reply && (
          <button className="btn tiny secondary" onClick={() => reply("按上述方案开始制作。")}>
            采用方案
          </button>
        )}
      </div>
    );
  }
  if (row.type === "steer")
    return (
      <UserMessage text={row.text} supplemental at={str(row.data.sentAt) || row.createdAt}>
        <Attachments data={row.data.context as ChatContext} />
      </UserMessage>
    );
  if (row.type === "plan" && Array.isArray(row.data.plan))
    return (
      <div className="chat-steps">
        {row.data.plan.map((s, i) => (
          <div key={i} data-status={s.status}>
            {s.status === "completed" ? <Check size={14} /> : <i />}
            {s.step || s.text}
          </div>
        ))}
      </div>
    );
  if (row.text || row.entries) return <ToolDetail row={row} />;
  return <small>{row.label}</small>;
}

function Transcript({
  turn,
  events,
  reply,
  branch,
  disabled,
  reconnect,
}: {
  turn: WorkspaceTurn;
  events: WorkspaceEvent[];
  reply?: (v: string) => void;
  branch?: (id: string) => void;
  disabled: boolean;
  reconnect?: () => void;
}) {
  const context = (
    events.find((e) => e.type === "user.context") || events.find((e) => e.type === "user.annotations")
  )?.payload as (ChatContext & { sentAt?: string }) | undefined;
  const content = rows(events, turn);
  const active = turn.status === "queued" || turn.status === "running";
  const disconnected = turn.streamDisconnected;
  const attempts = disconnected ? events.map(retryCount).filter(Boolean).at(-1)?.[0] : 0;
  // Keep the final response visible even if post-processing later failed.
  const answer = content.filter(r => r.type === "text" && r.data.phase === "final_answer").at(-1) ??
    content.filter(r => (r.type === "text" && !r.data.phase) || r.type === "proposal").at(-1);
  const activity = content.filter(r => r !== answer && r.type !== "steer");
  const renderRow = (row: Row) => <TranscriptRow key={row.key} row={row} active={active} reply={reply} />;
  // Older records were marked finished only after snapshot creation.
  const timing = turn.durationMs == null && turn.status === "succeeded" &&
    answer?.data.phase === "final_answer" && answer.createdAt
    ? { ...turn, finishedAt: answer.createdAt } : turn;
  return (
    <article className="chat-turn">
      <UserMessage text={turn.userText} at={context?.sentAt || turn.createdAt}>
        <Attachments data={context} />
      </UserMessage>
      {active ? (
        <>
          {content.map(renderRow)}
          <Progress label={progressLabel(events)} since={Date.parse(turn.createdAt)} />
        </>
      ) : (
        <>
          {content.filter(r => r.type === "steer").map(renderRow)}
          <TurnDuration turn={timing}>
            {activity.length > 0 ? activity.map(renderRow) : null}
          </TurnDuration>
          {answer && renderRow(answer)}
        </>
      )}
      {disconnected || turn.legacyTimeout ? (
        <div className="chat-recovery">
          <span role={reconnect ? "alert" : undefined}>
            {turn.legacyTimeout ? "本轮因旧版 1 小时限制中断，进度已保留。" :
              <>模型连接中断{attempts ? "，已重试 " + attempts + " 次" : ""}。项目进度已保留。</>}
          </span>
          {reconnect && (
            <button className="btn secondary tiny" onClick={reconnect} disabled={disabled}
              title={turn.legacyTimeout ? "从已保存的进度继续，工作台不再限制单轮时长" : "在当前项目里新建模型会话，接着上次的进度继续"}>
              <RotateCcw size={13} aria-hidden="true" />{turn.legacyTimeout ? "继续任务" : "重新连接并继续"}
            </button>
          )}
        </div>
      ) : turn.error && <p className={turn.status === "cancelled" ? "ws-muted" : "ws-alert"}>
        {failureMessage(turn.error)}
      </p>}
      <footer className="ws-bar">
        <small>
          {turn.modelId || "Codex"}
          {context?.mode === "plan" ? " · 计划" : ""}
          {context?.effort ? " · " + effortLabel(context.effort) : ""}
        </small>
        {turn.category && <TurnCategory category={turn.category} />}
        {!active && (
          <span className="chat-result-actions">
            {turn.assistantText && <CopyMessage text={turn.assistantText} label="复制回复" />}
            {reply && <button
              title="引用"
              aria-label="引用"
              className="chat-icon"
              onClick={() =>
                reply(
                  "> " +
                    (turn.assistantText || turn.userText).slice(0, 600).replaceAll("\n", "\n> ") +
                    "\n\n",
                )
              }
            >
              <Reply size={15} />
            </button>}
            {branch && turn.status === "succeeded" && turn.turnId && (
              <button
                disabled={disabled}
                className="chat-icon"
                title="从这里创建独立项目分支"
                aria-label="从这里创建分支"
                onClick={() => branch(turn.id)}
              >
                <GitBranch size={14} />
              </button>
            )}
            <FinishedTime turn={timing} />
          </span>
        )}
      </footer>
    </article>
  );
}

export function RequestCard({
  request,
  busy,
  respond,
}: {
  request: WorkspaceApproval;
  busy: boolean;
  respond: (decision: string, answer?: Data) => void;
}) {
  const [answers, setAnswers] = useState<Data>({});
  const data = request.payload;
  const questions = Array.isArray(data.questions) ? data.questions : [];
  const mcp = request.method === "mcpServer/elicitation/request";
  const fields = asData(asData(data.requestedSchema).properties);
  const required = asData(data.requestedSchema).required;
  const url = typeof data.url === "string" && /^https?:\/\//.test(data.url) ? data.url : "";
  const set = (k: string, v: unknown) => setAnswers((a) => ({ ...a, [k]: v }));
  return (
    <form
      className="chat-request"
      onSubmit={(e) => {
        e.preventDefault();
        respond("accept", answers);
      }}
    >
      <strong>
        {mcp
          ? str(data.serverName || data.server || "MCP") + " 请求"
          : questions.length
            ? "需要你确认"
            : "等待审批"}
      </strong>
      {questions.map((q, i) => (
        <fieldset key={q.id}>
          <legend>
            {i + 1}. {q.question}
          </legend>
          {(q.options || []).map((o: { label: string; description: string }) => {
            const checked = q.multiSelect
              ? Array.isArray(answers[q.id]) && (answers[q.id] as string[]).includes(o.label)
              : answers[q.id] === o.label;
            return (
              <label key={o.label} className="chat-choice">
                <input
                  type={q.multiSelect ? "checkbox" : "radio"}
                  name={q.id}
                  checked={checked}
                  onChange={(e) => {
                    const old = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
                    set(
                      q.id,
                      q.multiSelect
                        ? e.target.checked
                          ? [...old, o.label]
                          : old.filter((v) => v !== o.label)
                        : o.label,
                    );
                  }}
                />
                <span>
                  {o.label}
                  {o.description && <small>{o.description}</small>}
                </span>
              </label>
            );
          })}
          {(q.isOther || !q.options?.length) && (
            <input
              aria-label={q.header || q.question}
              type={q.isSecret ? "password" : "text"}
              placeholder="输入回答"
              onChange={(e) => set(q.id, e.target.value)}
            />
          )}
        </fieldset>
      ))}
      {mcp && (
        <>
          <p>{str(data.message)}</p>
          {url && (
            <a target="_blank" rel="noreferrer" href={url}>
              打开请求页面
            </a>
          )}
          {Object.entries(fields).map(([k, value]) => {
            const opt = asData(value),
              title = str(opt.title || k);
            const must = Array.isArray(required) && required.includes(k);
            return (
              <label key={k}>
                {title}
                {opt.description != null && <small>{str(opt.description)}</small>}
                {Array.isArray(opt.enum) ? (
                  <AnimatedSelect
                    label={title}
                    required={must}
                    value={String(answers[k] ?? "")}
                    options={opt.enum.map((v) => ({ value: String(v), label: String(v) }))}
                    onChange={(v) => set(k, v)}
                  />
                ) : opt.type === "boolean" ? (
                  <AnimatedSelect
                    label={title}
                    required={must}
                    value={String(answers[k] ?? "")}
                    options={[
                      { value: "true", label: "是" },
                      { value: "false", label: "否" },
                    ]}
                    onChange={(v) => set(k, v === "true")}
                  />
                ) : (
                  <input
                    required={must}
                    type={["number", "integer"].includes(str(opt.type)) ? "number" : "text"}
                    onChange={(e) =>
                      set(k, e.target.type === "number" ? e.target.valueAsNumber : e.target.value)
                    }
                  />
                )}
              </label>
            );
          })}
        </>
      )}
      {!mcp && !questions.length && (
        <>
          <p>{str(data.reason || data.command || request.method)}</p>
          <details>
            <summary>请求详情</summary>
            <pre>{str(data)}</pre>
          </details>
        </>
      )}
      <div className="ws-bar">
        <button disabled={busy} className="btn primary tiny" type="submit">
          {questions.length ? "提交回答" : mcp ? "确认" : "允许一次"}
        </button>
        {!questions.length && !mcp && (
          <button
            type="button"
            className="btn secondary tiny"
            disabled={busy}
            onClick={() => respond("acceptForSession")}
          >
            本会话允许
          </button>
        )}
        {!questions.length && (
          <button
            type="button"
            className="btn secondary tiny"
            disabled={busy}
            onClick={() => respond("decline")}
          >
            拒绝
          </button>
        )}
        <button
          type="button"
          className="btn secondary tiny"
          disabled={busy}
          onClick={() => respond("cancel")}
        >
          {questions.length ? "跳过" : "取消"}
        </button>
      </div>
    </form>
  );
}

export function Conversation({
  p,
  reply,
  branch,
  disabled,
  pending,
  reconnect,
}: {
  p: WorkspaceProject;
  reply: (s: string) => void;
  branch: (id: string) => void;
  disabled: boolean;
  pending?: PendingMessage;
  reconnect: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [away, setAway] = useState(false);
  const latest = p.events.at(-1)?.id;
  useLayoutEffect(() => {
    if (pending) follow.current = true;
    const el = scroller.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [latest, p.turns.length, p.running, pending]);
  return (
    <div className="chat-history-wrap">
      <div
        ref={scroller}
        className="ws-scroll chat-history"
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 72;
          setAway(!follow.current);
        }}
      >
        <div className="chat-feed">
          {p.parent && (
            <a className="chat-parent" href={"/studio?project=" + p.parent.projectId}>
              分支源自 {p.parent.title} · {p.parent.revision.split("-")[0]}
            </a>
          )}
          {!p.turns.length && !pending && (
            <div className="chat-start">
              <h2>{p.archived ? "暂无消息" : p.parent ? "在分支中继续创作" : "想先改哪里？"}</h2>
            </div>
          )}
          {!!p.parent?.history?.length && (
            <details className="chat-branch">
              <summary>查看分支前的对话 · {p.parent.history.length} 轮</summary>
              {p.parent.history.map((t, i) => (
                <div className="chat-turn" key={i}>
                  <UserMessage text={t.user} at={t.sentAt || t.createdAt} />
                  <TurnDuration turn={t} />
                  <RichText text={t.assistant} />
                  <footer className="ws-bar">
                    {t.category && <TurnCategory category={t.category} />}
                    {t.assistant && <CopyMessage text={t.assistant} label="复制回复" />}
                    <FinishedTime turn={t} />
                  </footer>
                </div>
              ))}
            </details>
          )}
          {p.turns.map((t) => (
            <Transcript
              key={t.id}
              turn={t}
              events={p.events.filter((e) => e.turnId === t.id)}
              reply={p.archived ? undefined : reply}
              branch={p.archived ? undefined : branch}
              disabled={disabled}
              reconnect={!p.archived && t === p.turns.at(-1) && t.resultRevision === p.currentRevision && !pending
                && t.userText.trim() !== "/compact" ? reconnect : undefined}
            />
          ))}
          {pending && <SendingMessage pending={pending} />}
        </div>
      </div>
      {away && (
        <button
          className="chat-jump"
          aria-label="回到最新消息"
          onClick={() => {
            const el = scroller.current;
            if (el) el.scrollTop = el.scrollHeight;
          }}
        >
          <ArrowDown size={15} />
        </button>
      )}
    </div>
  );
}

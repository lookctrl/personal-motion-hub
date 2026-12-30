import { effortLabel } from "../effortMapping";
import { AnimatedSelect } from "./AnimatedSelect";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, GitBranch, Reply, ArrowDown, ChevronDown } from "lucide-react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type {
  ChatContext,
  WorkspaceApproval,
  WorkspaceEvent,
  WorkspaceTurn,
  WorkspaceProject,
} from "../types";
import { useToast } from "./Toast";

type Data = Record<string, unknown>;
const str = (v: unknown) => (v == null ? "" : typeof v === "string" ? v : JSON.stringify(v, null, 2));
const asData = (v: unknown): Data => (v && typeof v === "object" ? (v as Data) : {});
const plugins = [remarkGfm];

export function RichText({ text }: { text: string }) {
  return (
    <div className="chat-md">
      <Markdown
        remarkPlugins={plugins}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
          img: ({ src, alt }) =>
            typeof src === "string" ? (
              <a href={src} target="_blank" rel="noreferrer">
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
}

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

type Row = { key: string; type: string; label: string; text: string; data: Data };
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
    const row = { key, type, label, text: body, data: d };
    const old = byKey.get(key);
    if (old) Object.assign(old, row);
    else {
      byKey.set(key, row);
      output.push(row);
    }
  }
  if (turn.assistantText && !output.some((r) => r.type === "text"))
    output.push({ key: "fallback", type: "text", text: turn.assistantText, label: "", data: {} });
  return output;
}

function Transcript({
  turn,
  events,
  reply,
  branch,
  disabled,
}: {
  turn: WorkspaceTurn;
  events: WorkspaceEvent[];
  reply: (v: string) => void;
  branch: (id: string) => void;
  disabled: boolean;
}) {
  const { toast } = useToast();
  const context = (
    events.find((e) => e.type === "user.context") || events.find((e) => e.type === "user.annotations")
  )?.payload as ChatContext | undefined;
  const content = rows(events, turn);
  const active = turn.status === "queued" || turn.status === "running";
  const progress = events.filter((e) => e.type === "agent.status").at(-1)?.payload.message;
  return (
    <article className="chat-turn">
      <div className="chat-user">
        {turn.userText}
        <Attachments data={context} />
      </div>
      {content.map((r) => {
        if (r.type === "text" || r.type === "proposal")
          return (
            <div className={r.type === "proposal" ? "chat-plan" : ""} key={r.key}>
              {r.type === "proposal" && <strong>方案</strong>}
              <RichText text={r.text} />
              {r.type === "proposal" && !active && (
                <button className="btn tiny secondary" onClick={() => reply("按上述方案开始制作。")}>
                  采用方案
                </button>
              )}
            </div>
          );
        if (r.type === "steer")
          return (
            <div key={r.key} className="chat-user">
              <small>本轮补充</small>
              {r.text}
              <Attachments data={r.data.context as ChatContext} />
            </div>
          );
        if (r.type === "plan" && Array.isArray(r.data.plan))
          return (
            <div className="chat-steps" key={r.key}>
              {r.data.plan.map((s, i) => (
                <div key={i} data-status={s.status}>
                  {s.status === "completed" ? <Check size={14} /> : <i />}
                  {s.step || s.text}
                </div>
              ))}
            </div>
          );
        if (r.text)
          return (
            <details className="chat-tool" key={r.key}>
              <summary>
                <ChevronDown size={13} />
                <span>{r.label}</span>
              </summary>
              <pre>{r.text}</pre>
            </details>
          );
        return <small key={r.key}>{r.label}</small>;
      })}
      {turn.error && <p className="ws-alert">{turn.error}</p>}
      <footer className="ws-bar">
        {active && <i className="chat-active" title={str(progress)} />}
        <small>
          {active ? (turn.status === "running" ? "正在处理" : "正在连接") : turn.modelId || "Codex"}
          {context?.mode === "plan" ? " · 计划" : ""}
          {context?.effort ? " · " + effortLabel(context.effort) : ""}
        </small>
        {!active && (
          <>
            {turn.assistantText && (
              <button
                title="复制回复"
                aria-label="复制回复"
                className="chat-icon"
                onClick={() =>
                  navigator.clipboard
                    .writeText(turn.assistantText)
                    .then(() => toast("已复制", "success"))
                    .catch(() => toast("复制失败", "error"))
                }
              >
                <Copy size={14} />
              </button>
            )}
            <button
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
            </button>
            {turn.status === "succeeded" && turn.turnId && (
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
          </>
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
}: {
  p: WorkspaceProject;
  reply: (s: string) => void;
  branch: (id: string) => void;
  disabled: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [away, setAway] = useState(false);
  const latest = p.events.at(-1)?.id;
  useEffect(() => {
    const el = scroller.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [latest, p.turns.length, p.running]);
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
          {!p.turns.length && (
            <div className="chat-start">
              <h2>{p.parent ? "在分支中继续创作" : "想先改哪里？"}</h2>
            </div>
          )}
          {!!p.parent?.history?.length && (
            <details className="chat-branch">
              <summary>查看分支前的对话 · {p.parent.history.length} 轮</summary>
              {p.parent.history.map((t, i) => (
                <div className="chat-turn" key={i}>
                  <div className="chat-user">{t.user}</div>
                  <RichText text={t.assistant} />
                </div>
              ))}
            </details>
          )}
          {p.turns.map((t) => (
            <Transcript
              key={t.id}
              turn={t}
              events={p.events.filter((e) => e.turnId === t.id)}
              reply={reply}
              branch={branch}
              disabled={disabled}
            />
          ))}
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

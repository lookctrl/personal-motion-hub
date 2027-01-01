import { useActionDialog } from "./ActionDialog";
import { AnimatedSelect } from "./AnimatedSelect";
import { specLabel } from "./VideoSpecMenu";
import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { WorkspaceProject, WorkspaceVariable, WorkspaceRender } from "../types";
import { formatBytes, formatDate } from "../utils";

import { useToast } from "./Toast";
import { WorkspaceFiles } from "./WorkspaceFiles";

type Project = WorkspaceProject;
export type InspectorTab = "预览" | "分镜" | "产物" | "署名" | "变量" | "版本";
const labels: Record<string, string> = {
  create: "创建",
  convert: "旧项目转换",
  fork: "会话分支",
  turn: "对话",
  restore: "恢复",
  variables: "变量修改",
  specs: "视频规格",
};
export const version = (id: string) => id.split("-")[0].toUpperCase();
const text = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value, null, 2));

export function Credits({ project }: { project: Project }) {
  const groups: Record<string, string> = {
    motions: "动效",
    fonts: "字体",
    sounds: "音效",
    bgm: "背景音乐",
  };
  const source = project.resolvedCredits ?? project.credits ?? {};
  return (
    <div className="ws-credits">
      {project.creditsError && <p className="ws-alert">{project.creditsError}</p>}
      {Object.entries(groups).map(([key, label]) => {
        const raw = source[key];
        const entries = Array.isArray(raw)
          ? raw
          : typeof raw === "string"
            ? raw.split(/[,，\n]+/).filter(Boolean)
            : raw && typeof raw === "object"
              ? Object.keys(raw)
              : [];
        return (
          <div key={key}>
            <strong>{label}</strong>
            {entries.length === 0 && <small>无</small>}
            {entries.map((entry, i) => {
              const item = typeof entry === "string" ? { id: entry } : entry || {};
              return (
                <div key={i}>
                  <span>{String(item.title || item.id || "")}</span>
                  <small>{[item.title && item.id, item.license].filter(Boolean).join(" · ")}</small>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function Pending({ project }: { project: Project }) {
  return (
    <>
      {project.pendingSubmissions.length > 0 && (
        <section>
          <h3>待转正动效</h3>
          {project.pendingSubmissions.map((item, i) => (
            <p key={i}>
              {item.title}
              {item.derivedFrom && <small>改编自 {item.derivedFrom}</small>}
            </p>
          ))}
        </section>
      )}
      {project.pendingBgm.length > 0 && (
        <section>
          <h3>待入库音乐</h3>
          {project.pendingBgm.map((b) => (
            <p key={b.id}>{b.title}</p>
          ))}
        </section>
      )}
    </>
  );
}

function Artifacts({
  project,
  onFrame,
  onReference,
}: {
  project: Project;
  onFrame: (url: string, name: string) => void;
  onReference: (path: string) => void;
}) {
  const artifacts = project.artifacts.filter((a) => a.revisionId === project.currentRevision);
  const lint = artifacts.find((a) => a.kind === "lint");
  const error = artifacts.find((a) => a.kind === "snapshot_error");
  const frames = artifacts
    .filter((a) => a.kind === "keyframe")
    .slice(0, 4)
    .reverse();
  const ref = project.reference;
  const submissions = project.submissions.filter((s) => s.revisionId === project.currentRevision);
  return (
    <>
      <WorkspaceFiles project={project} onReference={onReference} />
      {(frames.length > 0 || project.checking || error || lint) && <section>
        <div className="ws-line">
          <h3>关键帧</h3>
          <small>{project.checking ? "生成中…" : version(project.currentRevision)}</small>
        </div>
        {frames.length > 0 ? (
          <div className="ws-frames">
            {frames.map((f) => (
              <div className="chat-frame" key={f.id}>
                <a href={f.url} target="_blank" rel="noreferrer">
                  <img src={f.url} alt={String(f.meta.name)} />
                </a>
                {!project.archived && (
                  <button
                    className="btn tiny secondary"
                    onClick={() => onFrame(f.url, String(f.meta.name))}
                  >
                    加入对话
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          !project.checking && <small>{error ? text(error.meta.message) : "本版本暂无关键帧"}</small>
        )}
        {lint && (
          <details>
            <summary className={lint.meta.ok ? "ws-ok" : "ws-alert"}>
              Lint {lint.meta.ok ? "通过" : "未通过"}
            </summary>
            <pre>{text(lint.meta.result ?? (lint.meta.stderr || lint.meta.stdout))}</pre>
          </details>
        )}
      </section>}
      {ref && (
        <section>
          <h3>参考分析</h3>
          <p>{String(ref.meta.title || "")}</p>
          <div className="ws-frames">
            {ref.frames.map((url, i) => (
              <a href={url} target="_blank" rel="noreferrer" key={url}>
                <img src={url} alt={"参考帧 " + (i + 1)} />
              </a>
            ))}
          </div>
          <details>
            <summary>风格与节奏</summary>
            <pre>{text(ref.analysis)}</pre>
          </details>
        </section>
      )}
      {submissions.length ? (
        <section>
          <h3>动效提交</h3>
          {submissions.map((s) => (
            <p key={s.id}>
              {s.title}
              <small className={s.error ? "ws-alert" : "ws-ok"}>{s.error || "已转正"}</small>
            </p>
          ))}
        </section>
      ) : (
        <Pending project={project} />
      )}
      <details>
        <summary>工作区路径</summary>
        <code>{project.workspacePath}</code>
      </details>
    </>
  );
}

function Variable({
  field,
  value,
  change,
}: {
  field: WorkspaceVariable;
  value: unknown;
  change: (v: unknown) => void;
}) {
  const opts = field.options ?? field.enum ?? field.values;
  if (opts?.length)
    return (
      <AnimatedSelect
        label={field.label || field.id}
        value={String(value ?? "")}
        onChange={change}
        options={opts.map((o) =>
          typeof o === "string" ? { value: o, label: o } : { value: o.value, label: o.label || o.value },
        )}
      />
    );
  if (["boolean", "bool"].includes(field.type))
    return <input type="checkbox" checked={Boolean(value)} onChange={(e) => change(e.target.checked)} />;
  if (["number", "integer", "range"].includes(field.type))
    return (
      <input
        type="number"
        min={field.min}
        max={field.max}
        step={field.step ?? "any"}
        required
        value={String(value ?? "")}
        onChange={(e) => change(e.target.value === "" ? "" : e.target.valueAsNumber)}
      />
    );
  return (
    <input
      type={field.type === "color" ? "color" : "text"}
      value={String(value ?? "")}
      onChange={(e) => change(e.target.value)}
    />
  );
}

type InspectorProps = {
  project: Project;
  disabled: boolean;
  act: (fn: () => Promise<unknown>) => Promise<void>;
};

function Variables({ project, disabled, act }: InspectorProps) {
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const { declarations, overrides } = project.variables;
  if (!declarations.length) return <small>本版本未声明可调变量</small>;
  return (
    <form
      className="ws-fields"
      onSubmit={(e) => {
        e.preventDefault();
        if (disabled) return;
        void act(async () => {
          await api.workspaces.saveVariables(project.id, draft);
          setDraft({});
        });
      }}
    >
      {declarations.map((f) => (
        <label key={f.id}>
          {f.label || f.id}
          {project.archived ? (
            <span>{text(overrides[f.id] ?? f.default ?? "—")}</span>
          ) : (
            <Variable
              field={f}
              value={draft[f.id] ?? overrides[f.id] ?? f.default}
              change={(v) => setDraft({ ...draft, [f.id]: v })}
            />
          )}
          {f.description && <small>{f.description}</small>}
        </label>
      ))}
      {!project.archived && (
        <button className="btn primary" disabled={disabled || !Object.keys(draft).length}>
          保存变量
        </button>
      )}
    </form>
  );
}

function CompareFrames({ project, from }: { project: Project; from: string }) {
  const [seconds, setSeconds] = useState("0.9");
  const [frames, setFrames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const revisions = [from, project.currentRevision];
  async function compare() {
    if (!seconds || Number(seconds) < 0) return;
    setBusy(true);
    try {
      const images = await Promise.all(
        revisions.map((rev) => api.workspaces.frame(project.id, rev, Number(seconds))),
      );
      setFrames(images.map((i) => i.url));
    } catch (e) {
      toast(e instanceof Error ? e.message : "画面对比失败", "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="chat-compare">
      <div className="ws-bar">
        <input
          type="number"
          aria-label="对比时间（秒）"
          min={0}
          step={0.1}
          disabled={busy}
          value={seconds}
          onChange={(e) => {
            setFrames([]);
            setSeconds(e.target.value);
          }}
        />{" "}
        秒
        <button
          className="btn tiny secondary"
          disabled={busy || !seconds || Number(seconds) < 0}
          onClick={compare}
        >
          {busy ? "截帧中…" : "对比画面"}
        </button>
      </div>
      <div className="ws-frames">
        {frames.map((url, i) => (
          <a key={url} href={url} target="_blank" rel="noreferrer">
            <img src={url} alt={version(revisions[i])} />
            <small>
              {version(revisions[i])} · {seconds}s
            </small>
          </a>
        ))}
      </div>
    </div>
  );
}
function Versions({ project, disabled, act }: InspectorProps) {
  const [from, setFrom] = useState("");
  const [diff, setDiff] = useState<string[]>([]);
  const [specChange, setSpecChange] = useState("");
  const [patch, setPatch] = useState("");
  const [filename, setFilename] = useState("");
  const requestId = useRef(0);
  const { confirmAction } = useActionDialog();
  const { toast } = useToast();
  useEffect(() => {
    if (!from) return;
    let alive = true;
    requestId.current++;
    setDiff(["加载中…"]);
    setSpecChange("");
    setPatch("");
    setFilename("");
    api.workspaces
      .diff(project.id, from, project.currentRevision)
      .then((d) => {
        if (alive) {
          if (d.specChange) {
            setSpecChange(specLabel(d.specChange.before) + " → " + specLabel(d.specChange.after));
          }
          setDiff([
            ...d.added.map((p) => "+ " + p),
            ...d.modified.map((p) => "~ " + p),
            ...d.removed.map((p) => "− " + p),
          ]);
        }
      })
      .catch((err) => toast(err.message, "error"));
    return () => {
      alive = false;
    };
  }, [from, project.id, project.currentRevision, toast]);
  return (
    <>
      <section>
        <h3>版本历史</h3>
        {project.revisions.map((rev) => (
          <div key={rev.id} className="ws-version">
            <div className="ws-line">
              <strong>
                {version(rev.id)} · {labels[rev.reason] ?? rev.reason}
              </strong>
              {rev.incomplete && <span className="ws-alert">未完成</span>}
            </div>
            <small>
              {formatDate(rev.createdAt, true)} · {rev.fileCount} 个文件
            </small>
            {rev.id !== project.currentRevision && (
              <div className="ws-bar">
                <button
                  className="btn secondary tiny"
                  onClick={() => setFrom(from === rev.id ? "" : rev.id)}
                >
                  {from === rev.id ? "收起" : "对比当前"}
                </button>
                {!project.archived && <button
                  className="btn secondary tiny"
                  disabled={disabled}
                  onClick={async () => {
                    const confirmed = await confirmAction({
                      title: "恢复 " + version(rev.id) + "？",
                      description: "将以这个版本的内容创建新版本，已保存的版本和对话都会保留。",
                      action: "恢复为新版本",
                    });
                    if (confirmed) void act(() => api.workspaces.restore(project.id, rev.id));
                  }}
                >
                  恢复
                </button>}
              </div>
            )}
            {from === rev.id && (
              <>
                {!project.archived && <CompareFrames project={project} from={from} />}
                {specChange && <p>视频规格 · {specChange}</p>}
                <div className="chat-diffs">
                  {diff.length === 0 && !specChange && <small>文件相同</small>}
                  {diff.map((file) => (
                    <button
                      disabled={file === "加载中…"}
                      key={file}
                      onClick={async () => {
                        const stamp = ++requestId.current;
                        const path = file.slice(2);
                        if (filename === file) {
                          setFilename("");
                          return;
                        }
                        setFilename(file);
                        setPatch("读取中…");
                        try {
                          const result = await api.workspaces.fileDiff(
                            project.id,
                            from,
                            project.currentRevision,
                            path,
                          );
                          if (stamp === requestId.current) setPatch(result.diff || "无文本差异");
                        } catch (err) {
                          if (stamp === requestId.current)
                            setPatch(err instanceof Error ? err.message : "读取失败");
                        }
                      }}
                    >
                      {file}
                    </button>
                  ))}
                  {filename && (
                    <>
                      <strong>{filename}</strong>
                      <pre>{patch}</pre>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
      </section>
      <section>
        <h3>渲染记录</h3>
        {!project.renders.length && <small>暂无成片</small>}
        {project.renders.map((r) => (
          <div key={r.id} className="ws-version">
            <strong>
              {version(r.revisionId)} · {r.kind === "final" ? "成片" : "草稿"}
            </strong>
            <small>{formatDate(r.createdAt, true)}</small>
            {r.videoUrl ? (
              <a href={r.videoUrl} download>
                下载 · {formatBytes(r.filesize)}
              </a>
            ) : (
              <small>{r.error || r.message}</small>
            )}
          </div>
        ))}
      </section>
    </>
  );
}

export function WorkspaceInspector(
  props: InspectorProps & {
    tab: InspectorTab; onFrame: (url: string, name: string) => void; onReference: (path: string) => void;
  },
) {
  const { project, tab } = props;
  return (
    <div className="ws-scroll ws-inspect" key={tab}>
      {tab === "产物" && <Artifacts project={project} onFrame={props.onFrame} onReference={props.onReference} />}
      {tab === "署名" && <Credits project={project} />}
      {tab === "变量" && <Variables key={project.currentRevision} {...props} />}
      {tab === "版本" && <Versions key={project.currentRevision} {...props} />}
    </div>
  );
}

export function ReviewDialog({
  project,
  render,
  close,
  act,
  disabled,
}: InspectorProps & { render: WorkspaceRender; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(project.title);
  const [checked, setChecked] = useState(false);
  const { toast } = useToast();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const [error, setError] = useState("");
  return (
    <dialog className="ws ws-dialog" ref={ref} onCancel={close}>
      <header className="ws-line">
        <h2>{project.workId ? "更新作品" : "收录作品"}</h2>
        <button className="btn secondary tiny" disabled={disabled} onClick={close}>
          关闭
        </button>
      </header>
      <video controls src={render.videoUrl!} poster={render.coverUrl || undefined} />
      <small>
        {version(render.revisionId)} · {render.width} × {render.height} · {render.fps} fps ·{" "}
        {render.durationSeconds != null && render.durationSeconds + "s · "}
        {formatBytes(render.filesize)}
      </small>
      <label>
        作品名称
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <Credits project={project} />
      <Pending project={project} />
      <label className="ws-check">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        我已看完成片，确认满意并同意收录与转正
      </label>
      {error && (
        <p role="alert" className="ws-alert">
          {error}
        </p>
      )}
      <button
        className="btn primary"
        disabled={disabled || !checked || !title.trim() || !!project.creditsError}
        onClick={() =>
          act(async () => {
            try {
              const res = await api.workspaces.approve(project.id, {
                confirmedByUser: checked,
                title,
                description: project.prompt,
                tags: [],
                renderId: render.id,
              });
              const failed = res.workspace.submissions.some(
                (s) => s.revisionId === render.revisionId && s.status === "failed",
              );
              toast(
                failed
                  ? "作品已收录，部分动效转正失败，请检查产物"
                  : res.updatedExistingWork
                    ? "作品已更新，旧版本已保留"
                    : "已加入作品集",
                failed ? "error" : "success",
              );
              close();
            } catch (e) {
              setError(e instanceof Error ? e.message : "收录失败");
            }
          })
        }
      >
        {project.workId ? "确认更新作品" : "确认收录"}
      </button>
    </dialog>
  );
}

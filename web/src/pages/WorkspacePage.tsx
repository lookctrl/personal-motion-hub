import { useActionDialog } from "../components/ActionDialog";
import { defaultVideoSpec } from "../components/VideoSpecMenu";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Settings2 } from "lucide-react";
import { api, notifyDataChanged } from "../api";
import { useToast } from "../components/Toast";
import { Composer, fresh, prepare, type Draft } from "../components/CodexComposer";
import { SendingMessage, type PendingMessage } from "../components/CodexConversation";
import { CategoryPicker, GENERAL, VIBE, useCategories } from "../components/CreationCategories";
import { ArchivedChat } from "../components/ArchivedChat";
import { WorkspaceActions } from "../components/WorkspaceActions";
import { WorkspaceEditor } from "../components/WorkspaceEditor";
import type { CreationCategory, StudioProject, WorkspaceProject, WorkspaceSettings } from "../types";
import { formatDate } from "../utils";

const ws = api.workspaces;
const projectUrl = (id: string) => "/studio?project=" + encodeURIComponent(id);
const archiveUrl = (id: string) => "/studio-legacy?project=" + encodeURIComponent(id);
type Created = { project: WorkspaceProject; draft?: Draft };
export function WorkspacePage() {
  const categories = useCategories();
  const navigate = useNavigate();
  const [created, setCreated] = useState<Created>();
  const [query] = useSearchParams();
  const id = query.get("project");
  const archive = query.get("archive");
  const [settings, setSettings] = useState<WorkspaceSettings>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (id && created) setCreated(undefined);
  }, [id, created]);
  useEffect(() => {
    let alive = true;
    ws.settings()
      .then((data) => {
        if (alive) setSettings(data);
      })
      .catch((err) => {
        if (alive) setError(err.message);
      });
    return () => {
      alive = false;
    };
  }, []);
  if (archive) return <ArchivedChat key={archive} id={archive} />;
  if (error || (categories.error && !categories.items.length))
    return <p className="page-loading ws-alert">{error || categories.error}</p>;
  if (!settings || !categories.items.length) return <div className="page-loading">正在连接工作区…</div>;
  return id
    ? <WorkspaceEditor key={id} id={id} settings={settings} categories={categories.items}
        initial={created?.project.id === id ? created : undefined} />
    : <Projects settings={settings} categories={categories.items} open={(next) => {
        setCreated(next);
        navigate(projectUrl(next.project.id));
      }} />;
}

function Projects({ settings, categories, open }: {
  settings: WorkspaceSettings; categories: CreationCategory[]; open: (next: Created) => void;
}) {
  const [draft, setDraft] = useState(() => fresh("auto"));
  const [generation, newDraft] = useState(0);
  const [spec, setSpec] = useState(defaultVideoSpec);
  const [manualDuration, setManualDuration] = useState(false);
  const [selected, select] = useState(GENERAL);
  const categoryId = categories.some((item) => item.id === selected && !item.archived) ? selected : GENERAL;
  const autoDuration = categories.find((item) => item.id === categoryId)?.autoDuration;
  const videoSpec = manualDuration ? spec : {
    ...spec,
    durationMode: categoryId === VIBE ? "auto" as const : defaultVideoSpec.durationMode,
    durationSeconds: categoryId === VIBE ? null : defaultVideoSpec.durationSeconds,
  };
  const { message: prompt, modelId: model, permission } = draft;
  const title = prompt.trim().split(/[\n。！？]/)[0].slice(0, 32) || "新动效项目";
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const [busy, setBusy] = useState("");
  const [pending, setPending] = useState<PendingMessage>();
  const { confirmAction } = useActionDialog();
  const { toast } = useToast();
  async function reset() {
    if (draft.message || draft.uploads.length) {
      const confirmed = await confirmAction({
        title: "清空草稿并新建创作？",
        description: "未发送的文字和附件将从当前草稿中移除。",
        action: "清空并新建",
        danger: true,
      });
      if (!confirmed) return;
    }
    setDraft(fresh("auto"));
    setSpec(defaultVideoSpec);
    select(GENERAL);
    setManualDuration(false);
    newDraft((v) => v + 1);
    requestAnimationFrame(() =>
      document.querySelector<HTMLTextAreaElement>(".chat-landing textarea")?.focus(),
    );
  }
  async function create(send: boolean) {
    if (busy) return;
    const text = prompt.trim();
    const status = "正在创建项目并准备素材";
    setBusy(status);
    if (send) setPending({
      message: text || "请结合附件和批注继续。", status, since: Date.now(),
      files: draft.uploads.map((file) => file.name),
    });
    const stage = (status: string) => setPending((prev) => prev && { ...prev, status });
    let project: WorkspaceProject | undefined;
    try {
      const prefs = { permission, modelId: model.trim() };
      project = await ws.create({
        prompt: text,
        categoryId,
        title,
        ...prefs,
        ...videoSpec,
      });
      if (send) {
        if (draft.uploads.length) stage("正在上传附件");
        const payload = await prepare(project.id, draft, project.currentRevision, settings.agent);
        stage("正在连接 Codex");
        project = await ws.startTurn(project.id, payload);
      }
      if (active.current) open({ project });
    } catch (err) {
      toast(err instanceof Error ? err.message : "创建失败", "error");
      if (!active.current) return;
      if (project) open({ project, draft });
      else {
        setPending(undefined);
        setBusy("");
      }
    } finally {
      if (project) notifyDataChanged();
    }
  }

  if (pending) {
    const preview = localStorage.getItem("pmh-preview-open") !== "no";
    const width = Number(localStorage.getItem("pmh-preview-width")) || 45;
    return (
      <div className="ws codex-editor chat-opening">
        <header className="chat-header">
          <WorkspaceActions busy />
          <span className="ws-title">{title}</span>
        </header>
        <div className={"chat-split" + (preview ? " open" : "")}
          style={{ gridTemplateColumns: preview ? "minmax(0,1fr) 12px " + width + "%" : "minmax(0,1fr)" }}>
          <section className="chat-column">
            <div className="ws-scroll chat-history">
              <div className="chat-feed"><SendingMessage pending={pending} /></div>
            </div>
            <div className="chat-bottom" aria-hidden="true" inert>
              <Composer
                videoSpec={videoSpec}
                autoDuration={autoDuration}
                saveSpec={() => {}}
                draft={{ ...fresh(permission, model), effort: draft.effort }}
                update={() => {}}
                agent={settings.agent}
                catalog={{ files: [], skills: [] }}
                busy
                send={() => {}}
              />
              <div className="ws-line chat-foot">
                <CategoryPicker items={categories} value={categoryId} onChange={select} disabled />
              </div>
            </div>
          </section>
          {preview && <><div /><aside className="ws-panel chat-preview" aria-hidden="true">
            <div className="chat-tabs"><span>预览</span></div>
            <div className="chat-preview-placeholder" style={{ aspectRatio: videoSpec.width / videoSpec.height }} />
          </aside></>}
        </div>
      </div>
    );
  }

  return (
    <div className="ws codex-home">
      <header className="chat-header">
        <WorkspaceActions onNew={reset} busy={!!busy} />
        <span className="ws-spacer" />
        <Link
          className="chat-icon"
          aria-label="工作区设置"
          title="工作区设置"
          to="/settings?tab=workspace"
        >
          <Settings2 size={17} />
        </Link>
      </header>
      <div className="chat-landing">
        <h1>今天想做什么视频？</h1>
        <Composer
          key={generation}
          videoSpec={videoSpec}
          autoDuration={autoDuration}
          saveSpec={(next) => {
            if (next.durationMode !== videoSpec.durationMode || next.durationSeconds !== videoSpec.durationSeconds)
              setManualDuration(true);
            setSpec(next);
          }}
          draft={draft}
          update={(patch) => setDraft((prev) => ({ ...prev, ...patch }))}
          agent={settings.agent}
          catalog={{ files: [], skills: [] }}
          busy={!!busy}
          send={() => void create(true)}
        />
        <div className="ws-line chat-home-foot">
          <CategoryPicker items={categories} value={categoryId} onChange={select} disabled={!!busy} />
          <span className="ws-spacer" />
          {(busy || !settings.sidecar.available) && <small>{busy || "预览服务离线"}</small>}
          <button onClick={() => create(false)} disabled={!!busy || !!draft.uploads.length}>
            仅建项目
          </button>
        </div>
      </div>
    </div>
  );
}

function Archive({ compact = false }: { compact?: boolean }) {
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [busy, setBusy] = useState("");
  const [query] = useSearchParams();
  const current = query.get("project");
  const { toast } = useToast();
  const navigate = useNavigate();
  useEffect(() => {
    ws.legacyProjects()
      .then((res) => setProjects(res.items))
      .catch((err) => toast(err.message, "error"));
  }, [toast]);
  async function convert(id: string) {
    setBusy(id);
    try {
      const project = await ws.convertLegacy(id);
      navigate(projectUrl(project.id));
    } catch (err) {
      toast(err instanceof Error ? err.message : "转换失败", "error");
    } finally {
      setBusy("");
    }
  }
  if (compact && !projects.length) return null;
  return (
    <div className="ws-archive">
      {compact && <h2 className="ws-heading">旧项目</h2>}
      {projects.map((p) => (
        <details key={p.id} open={!compact && current === p.id}>
          <summary>
            <div>
              <strong>{p.title}</strong>
              <small>
                {p.aspectRatio} · {p.durationSeconds} 秒 · {formatDate(p.updatedAt)}
              </small>
            </div>
            <button
              className="btn secondary"
              disabled={!!busy}
              onClick={(e) => {
                e.preventDefault();
                void convert(p.id);
              }}
            >
              {busy === p.id ? "转换中…" : "转为 HyperFrames 项目"}
            </button>
          </summary>
          <div className="ws-legacy-detail">
            {p.videoUrl && (
              <video controls preload="metadata" src={p.videoUrl} poster={p.coverUrl || undefined} />
            )}
            <section>
              <p>{p.prompt}</p>
              {p.plan.scenes.map((s) => (
                <p key={s.id}>
                  <small>{s.startMs / 1000}s</small>　<strong>{s.headline}</strong> {s.body}
                </p>
              ))}
              {(["script", "storyboard"] as const).map(
                (k) =>
                  p.plan[k] != null && (
                    <details key={k}>
                      <summary>{k === "script" ? "脚本" : "分镜"}</summary>
                      <pre>{JSON.stringify(p.plan[k], null, 2)}</pre>
                    </details>
                  ),
              )}
              {compact && <Link to={archiveUrl(p.id)}>查看归档</Link>}
            </section>
          </div>
        </details>
      ))}
      {!compact && !projects.length && <p className="ws-empty">暂无旧项目</p>}
    </div>
  );
}

export function LegacyPage() {
  return (
    <div className="page ws ws-home">
      <header className="page-head">
        <h1>旧项目归档</h1>
        <Link className="btn secondary" to="/studio">
          <ArrowLeft size={15} />
          动效工作台
        </Link>
      </header>
      <Archive />
    </div>
  );
}

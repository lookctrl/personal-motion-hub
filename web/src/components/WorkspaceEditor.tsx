import { useActionDialog } from "./ActionDialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArchiveRestore,
  Download,
  LoaderCircle,
  MousePointer2,
  RefreshCw,
  PanelRight,
  Maximize2,
  Minimize2,
  Camera,
  X,
  Pencil,
} from "lucide-react";
import { api, notifyDataChanged } from "../api";
import type {
  ChatCatalog,
  ChatContext,
  CreationCategory,
  WorkspaceEvent,
  WorkspaceProject,
  WorkspaceSettings,
} from "../types";
import { Composer, fresh, prepare, type Dispatch, type Draft } from "./CodexComposer";
import { CategoryPicker, VIBE } from "./CreationCategories";
import { VibeStudio } from "./VibeStudio";
import { WorkspaceActions } from "./WorkspaceActions";
import { Conversation, RequestCard, type PendingMessage } from "./CodexConversation";
import { CopyMessage, MessageTime } from "./MessageMeta";
import { ReviewDialog, WorkspaceInspector, version, type InspectorTab } from "./WorkspaceInspector";
import { useToast } from "./Toast";

const ws = api.workspaces;
const tabs: InspectorTab[] = ["预览", "分镜", "产物", "署名", "变量", "版本"];
const errorText = (err: unknown) => (err instanceof Error ? err.message : "请求失败");
const status = (s?: string) => s === "running" || s === "queued";
type Project = WorkspaceProject;
const draftFiles = new Map<string, File[]>();

function savedDraft(data: Project) {
  const context = data.events.filter((e) => e.type === "user.context").at(-1)?.payload as
    ChatContext | undefined;
  const draft = fresh(data.permission, data.modelId);
  draft.message = data.turns.length ? "" : data.prompt;
  draft.effort = context?.effort ?? "medium";
  try {
    const saved = JSON.parse(sessionStorage.getItem("pmh-draft-" + data.id) || "null");
    if (saved) Object.assign(draft, saved, { permission: data.permission, mode: "default", skills: [] });
    draft.uploads = draftFiles.get(data.id) || [];
  } catch {}
  return draft;
}

export function WorkspaceEditor({ id, settings, categories, initial }: {
  id: string; settings: WorkspaceSettings; categories: CreationCategory[];
  initial?: { project: Project; draft?: Draft };
}) {
  const [openedFromSend] = useState(!!initial);
  const [project, setProject] = useState<Project | undefined>(initial?.project);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<(PendingMessage & { fromComposer: boolean; after: number })>();
  const [draft, setDraft] = useState<Draft>(() =>
    initial ? initial.draft || savedDraft(initial.project) : fresh("auto"));
  const update = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));
  const [catalog, setCatalog] = useState<ChatCatalog>({ skills: [], files: [] });
  const [tab, setTab] = useState<InspectorTab>("预览");
  const [open, setOpen] = useState(() => localStorage.getItem("pmh-preview-open") !== "no");
  const [wide, setWide] = useState(false);
  const [width, setWidth] = useState(() => Number(localStorage.getItem("pmh-preview-width")) || 45);
  const [capturing, setCapturing] = useState(false);
  const [online, setOnline] = useState(false);
  const [contextVersion, bumpCatalog] = useState(0);
  const [editId, setEditId] = useState("");
  const [editText, setEditText] = useState("");
  const split = useRef<HTMLDivElement>(null);
  const cursor = useRef(initial?.project.events.at(-1)?.id || 0);
  const playhead = useRef(0);
  const [pointMode, setPointMode] = useState(false);
  const [reload, setReload] = useState(0);
  const [review, setReview] = useState(false);
  const [video, setVideo] = useState(false);
  const [ready, setReady] = useState(false);
  const iframe = useRef<HTMLIFrameElement>(null);
  const generation = useRef(0);
  const navigate = useNavigate();
  const { requestText } = useActionDialog();
  const { toast } = useToast();
  const running = project?.running ?? false;
  const render = project?.renders?.[0];
  const rendering = status(render?.status);
  const current = project?.currentRevision;
  const final = project?.renders.find(
    (r) => r.kind === "final" && r.revisionId === current && r.status === "succeeded" && r.videoUrl,
  );
  const approved =
    !!final && project?.review?.renderId === final.id && project?.review?.status === "approved";
  const url = project?.previewUrl;
  const origin = url ? new URL(url).origin : "";

  const applyProject = useCallback((data: Project) => {
    if (data.archived) {
      setPointMode(false);
      setReview(false);
    }
    const latest = data.events.at(-1)?.id || 0;
    cursor.current = Math.max(cursor.current, latest);
    setProject((prev) => {
      const newer = prev?.events.filter((e) => e.id > latest) || [];
      return newer.length ? { ...data, events: [...data.events, ...newer] } : data;
    });
    setFailure("");
  }, []);

  const refresh = useCallback(async (first = false) => {
    const stamp = ++generation.current;
    const data = await ws.detail(id);
    if (stamp !== generation.current) return;
    applyProject(data);
    if (first) setDraft(savedDraft(data));
  }, [id, applyProject]);

  useEffect(() => {
    if (openedFromSend) return;
    refresh(true).catch(async (err) => {
      if ((await ws.legacyProjects().catch(() => null))?.items.some((i) => i.id === id)) {
        navigate("/studio-legacy?project=" + id, { replace: true });
      } else setFailure(errorText(err));
    });
    return () => {
      generation.current++;
    };
  }, [refresh, id, navigate, openedFromSend]);

  const loaded = !!project;
  useEffect(() => {
    if (!loaded) return;
    try {
      if (draft.uploads.length) draftFiles.set(id, draft.uploads);
      else draftFiles.delete(id);
      sessionStorage.setItem("pmh-draft-" + id, JSON.stringify({ ...draft, uploads: [] }));
    } catch {}
  }, [draft, id, loaded]);
  useEffect(() => {
    if (!loaded || project?.archived) return;
    let active = true;
    const load = () =>
      ws
        .context(id)
        .then((c) => {
          if (active) setCatalog(c);
        })
        .catch(() => {});
    void load();
    const timer = running ? window.setTimeout(load, 1800) : 0;
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, loaded, current, running, contextVersion, project?.archived]);
  useEffect(() => {
    if (!loaded) return;
    let alive = true,
      retry = 0,
      refreshTimer = 0;
    let channel: WebSocket | undefined;
    const sync = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => refresh().catch((err) => setFailure(errorText(err))), 85);
    };
    function connect() {
      channel = new WebSocket(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host +
          "/api/workspaces/" +
          id +
          "/stream?after=" +
          cursor.current,
      );
      channel.onopen = () => {
        if (alive) {
          setOnline(true);
          sync();
        }
      };
      channel.onmessage = (ev) => {
        if (!alive) return;
        const data = JSON.parse(ev.data) as { items: WorkspaceEvent[]; running: boolean };
        const additions = data.items.filter((e) => e.id > cursor.current);
        if (additions.length) {
          cursor.current = additions[additions.length - 1].id;
          setProject(
            (old) =>
              old && {
                ...old,
                events: [...old.events, ...additions.filter((e) => e.id > (old.events.at(-1)?.id || 0))],
              },
          );
        }
        if (!data.items.length && data.running) bumpCatalog((n) => n + 1);
        if (
          !additions.length ||
          additions.some((e) =>
            [
              "agent.approval_request",
              "agent.approval_resolved",
              "user.context",
              "turn.finished",
              "workspace.keyframes",
            ].includes(e.type),
          )
        )
          sync();
      };
      channel.onclose = () => {
        if (alive) {
          setOnline(false);
          retry = window.setTimeout(connect, 2200);
        }
      };
    }
    connect();
    return () => {
      alive = false;
      window.clearTimeout(refreshTimer);
      window.clearTimeout(retry);
      channel?.close();
    };
  }, [loaded, id, refresh]);
  useEffect(() => {
    if (!loaded || busy) return;
    if (online && !rendering && !project?.checking && !running) return;
    const timer = window.setInterval(
      () => void refresh().catch((err) => setFailure(errorText(err))),
      rendering || project?.checking || !online ? 1400 : 6000,
    );
    return () => clearInterval(timer);
  }, [loaded, rendering, project?.checking, running, busy, online, refresh]);
  useEffect(() => {
    const esc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setWide(false);
        setPointMode(false);
      }
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const capture = useCallback(
    async (time: number, revision: string, point?: { x: number; y: number }) => {
      setCapturing(true);
      try {
        const f = await ws.frame(id, revision, time, point);
        setDraft((old) => ({
          ...old,
          attachments: [...old.attachments, f],
          points: point ? [...old.points, { ...point, time, text: "", revision }] : old.points,
        }));
      } catch (err) {
        if (point)
          setDraft((old) => ({
            ...old,
            points: [...old.points, { ...point, time, text: "", revision }],
          }));
        toast(errorText(err) + (point ? "，已保留坐标批注" : ""), "error");
      } finally {
        setCapturing(false);
      }
    },
    [id, toast],
  );
  const syncMode = useCallback(() => {
    if (origin)
      iframe.current?.contentWindow?.postMessage({ type: "pmh:point-mode", enabled: pointMode }, origin);
  }, [pointMode, origin]);
  useEffect(() => {
    syncMode();
  }, [syncMode]);
  useEffect(() => {
    setVideo(false);
    setPointMode(false);
    setReview(false);
    setReady(false);
  }, [current]);
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (
        event.source !== iframe.current?.contentWindow ||
        !origin ||
        event.origin !== origin ||
        !current
      )
        return;
      const data = event.data;
      if (data?.type === "pmh:time" && Number.isFinite(data.time)) {
        playhead.current = data.time;
        return;
      }
      if (data?.type === "pmh:ready") {
        playhead.current = Number(data.time || 0);
        setReady(true);
        syncMode();
        return;
      }
      if (data?.type !== "pmh:point" || !pointMode || data.projectId !== id || data.revision !== current)
        return;
      const { x, y, time } = data;
      if (![x, y, time].every(Number.isFinite) || x < 0 || x > 1 || y < 0 || y > 1 || time < 0) return;
      void capture(time, current, { x, y });
      setWide(false);
      setPointMode(false);
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [origin, current, pointMode, id, syncMode, capture]);

  async function act(fn: () => Promise<unknown>) {
    if (busy) return;
    generation.current++;
    setBusy(true);
    try {
      await fn();
      await refresh();
      notifyDataChanged();
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  if (!project)
    return (
      <div className="page-loading">
        {failure || "正在加载工作区…"}{" "}
        <Link className="btn secondary" to="/studio">
          返回项目
        </Link>
      </div>
    );
  const p = project;
  const autoDuration = categories.find((item) => item.id === p.categoryId)?.autoDuration;
  const previousFilm = p.videoSpec.durationMode === "auto" && autoDuration && p.durationSeconds != null &&
    p.durationSeconds < autoDuration.min && !p.sampleSeconds
    ? final ?? p.renders.find((r) => r.kind === "final" && r.status === "succeeded" && r.videoUrl)
    : undefined;
  const last = p.turns.at(-1);
  const blocked = busy || running || p.archived;
  const disabled = blocked || rendering;
  const building = p.production?.state === "building";
  const pane = tab === "分镜" && p.categoryId !== VIBE ? "预览" : tab;
  function appendDraft(text: string) {
    setDraft(old => ({...old, message: [old.message, text].filter(Boolean).join("\n")}));
    setWide(false);
    requestAnimationFrame(() => split.current?.querySelector<HTMLTextAreaElement>(".deep-composer textarea")?.focus());
    toast("已添加到草稿", "success");
  }
  async function send(dispatch: Dispatch, action?: "recover" | "confirm") {
    if (busy || capturing || p.archived) return;
    const empty = { ...fresh(draft.permission, draft.modelId), effort: draft.effort };
    const outgoing = action ? {
      ...empty,
      message: action === "confirm" ? "确认样片，按当前方向继续制作完整视频。" : "继续上次中断的任务，保留已有进度。",
    } : draft;
    setBusy(true);
    generation.current++;
    if (dispatch === "start") setPending({
      message: outgoing.message.trim() || "请结合附件和批注继续。",
      files: [...outgoing.uploads, ...outgoing.attachments].map((f) => f.name),
      status: outgoing.uploads.length ? "正在上传附件" : last?.streamDisconnected ? "正在重新连接 Codex" : "正在发送消息",
      fromComposer: !action, after: last?.seq || 0,
      since: Date.now(),
    });
    try {
      const payload = await prepare(id, outgoing, p.currentRevision, settings.agent, catalog.models);
      if (outgoing.uploads.length) setPending((prev) => prev && { ...prev, status: "正在发送消息" });
      const next = await ws.startTurn(id, {
        ...payload, dispatch: action === "recover" ? "recover" : dispatch, turnId: last?.id,
        ...(action === "confirm" ? { sampleRevision: p.currentRevision } : {}),
      });
      generation.current++;
      applyProject(next);
      if (cursor.current > (next.events.at(-1)?.id || 0))
        void refresh().catch((err) => setFailure(errorText(err)));
      if (!action) setDraft({ ...empty, effort: payload.attachments.effort });
      setVideo(false);
      notifyDataChanged();
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setPending(undefined);
      setBusy(false);
    }
  }
  async function addFrame(url: string, name: string) {
    setCapturing(true);
    try {
      const res = await fetch(url);
      if (!res.ok) throw Error("读取关键帧失败");
      const file = await ws.upload(id, new File([await res.blob()], name, { type: "image/png" }));
      setDraft((old) => ({ ...old, attachments: [...old.attachments, file] }));
      setWide(false);
      toast("关键帧已加入草稿", "success");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setCapturing(false);
    }
  }
  function resize(next: number) {
    const value = Math.min(66, Math.max(32, next));
    setWidth(value);
    localStorage.setItem("pmh-preview-width", String(value));
  }
  return (
    <div className={"ws codex-editor" + (wide ? " wide" : "") + (openedFromSend ? " chat-opened" : "")}>
      <header className="chat-header">
        <WorkspaceActions current={id} currentArchived={p.archived} busy={busy || capturing} />
        {p.archived ? (
          <strong className="ws-title" title={p.title}>{p.title}</strong>
        ) : (
          <button
            className="ws-title"
            title="修改项目名称"
            disabled={blocked}
            onClick={async () => {
              const title = await requestText({
                title: "修改项目名称",
                initialValue: p.title,
                maxLength: 120,
                action: "保存",
              });
              if (title && title !== p.title) void act(() => ws.update(id, { title }));
            }}
          >
            {p.title}
          </button>
        )}
        <div className="ws-spacer" />
        {failure && <span className="ws-alert">{failure}</span>}
        {approved && (
          <Link className="ws-ok" to="/works">
            已收录
          </Link>
        )}
        {p.archived ? null : rendering ? (
          <button
            className="btn secondary"
            disabled={busy}
            onClick={() => act(() => ws.cancelRender(id))}
          >
            取消渲染
          </button>
        ) : p.sampleSeconds ? (
          <button
            className="btn primary"
            disabled={blocked || !!p.specError || p.durationPending || !settings.agent.executable}
            title={p.specError || "保留样片方向，继续完成整片"}
            onClick={() => send("start", "confirm")}
          >
            确认样片并继续
          </button>
        ) : building ? (
          <button className="btn secondary" title={p.production?.reason}
            disabled={blocked} onClick={() => {
              setOpen(true);
              setTab("分镜");
            }}>查看未完成镜头</button>
        ) : (
          <button
            className="btn secondary"
            disabled={blocked || !!p.specError || p.durationPending || !!(p.production && (p.starterPreview || p.production.state === "checking"))}
            title={p.specError || (p.durationPending ? "待 Agent 确定时长后可渲染" : "渲染成片")}
            onClick={() =>
              act(async () => {
                await ws.startRender(id, { kind: "final" });
                setVideo(false);
              })
            }
          >
            渲染成片
          </button>
        )}
        {final && (
          <a
            className="btn secondary"
            href={final.videoUrl!}
            download={p.title + ".mp4"}
            title="下载成片"
            aria-label="下载成片"
          >
            <Download size={15} />
          </a>
        )}
        {!p.archived && !approved && !p.sampleSeconds && (
          <button
            className="btn primary"
            disabled={!final || disabled || !!p.specError || building}
            title={p.specError || (final ? "检查成片、署名和转正清单" : "请先渲染当前版本")}
            onClick={() => setReview(true)}
          >
            {p.workId ? "更新作品" : "确认满意并收录"}
          </button>
        )}
        <button
          className="chat-icon"
          title={open ? "收起面板" : "展开面板"}
          aria-label={open ? "收起面板" : "展开面板"}
          onClick={() => {
            localStorage.setItem("pmh-preview-open", open ? "no" : "yes");
            setOpen(!open);
            setWide(false);
          }}
        >
          <PanelRight size={17} />
        </button>
      </header>
      <div
        className={"chat-split" + (open ? " open" : "")}
        ref={split}
        style={{ gridTemplateColumns: open ? "minmax(0,1fr) 12px " + width + "%" : "minmax(0,1fr)" }}
      >
        <section className="chat-column">
          <Conversation
            p={p}
            disabled={disabled}
            pending={pending?.after === (last?.seq || 0) ? pending : undefined}
            reconnect={() => void send("start", "recover")}
            reply={(message) => update({ message: draft.message + message, mode: "default" })}
            branch={(turn) =>
              act(async () => {
                const child = await ws.fork(id, turn);
                navigate("/studio?project=" + child.id);
              })
            }
          />
          {p.archived ? (
            <div className="chat-archived">
              <span>对话已归档</span>
              <button
                className="btn secondary tiny"
                disabled={busy}
                onClick={() => act(() => ws.update(id, { archived: false }))}
              >
                <ArchiveRestore size={14} />
                恢复对话
              </button>
            </div>
          ) : <div className="chat-bottom">
            <div className="chat-requests">
              {p.pendingApprovals.map((a) => (
                <RequestCard
                  key={a.id}
                  request={a}
                  busy={busy}
                  respond={(choice, answer) => act(() => ws.resolveApproval(id, a.id, choice, answer))}
                />
              ))}
            </div>
            {!!p.queue.length && (
              <div className="chat-queue">
                {p.queue.map((q) => (
                  <div className="ws-bar" key={q.id}>
                    {editId === q.id ? (
                      <>
                        <input
                          value={editText}
                          aria-label="修改排队消息"
                          onChange={(e) => setEditText(e.target.value)}
                        />
                        <button
                          className="btn tiny secondary"
                          onClick={() =>
                            act(async () => {
                              await ws.queue(id, q.id, "edit", editText);
                              setEditId("");
                            })
                          }
                        >
                          保存
                        </button>
                        <button className="chat-icon" onClick={() => setEditId("")}>
                          取消
                        </button>
                      </>
                    ) : (
                      <>
                        <span title={q.message}>{q.message}</span>
                        <MessageTime at={q.createdAt} label="排队时间" />
                        <CopyMessage text={q.message} label="复制排队消息" />
                        <button
                          disabled={busy}
                          className="btn tiny secondary"
                          onClick={() =>
                            act(() => ws.queue(id, q.id, running ? "steer" : "send", "", last?.id))
                          }
                        >
                          {running ? "立即补充" : "发送"}
                        </button>
                        <button
                          className="chat-icon"
                          aria-label="编辑排队消息"
                          onClick={() => {
                            setEditId(q.id);
                            setEditText(q.message);
                          }}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          disabled={busy}
                          className="chat-icon"
                          aria-label="移除排队消息"
                          onClick={() => act(() => ws.queue(id, q.id, "delete"))}
                        >
                          <X size={13} />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
            <Composer
              videoSpec={p.videoSpec}
              autoDuration={autoDuration}
              specLocked={rendering}
              saveSpec={async (videoSpec) => {
                if (disabled) return;
                generation.current++;
                setBusy(true);
                try {
                  const next = await ws.update(id, { videoSpec });
                  setProject(next);
                  setVideo(false);
                  if (p.currentRevision !== next.currentRevision) {
                    notifyDataChanged();
                    toast(
                      next.specError ? "已保存规格，请让 Agent 调整工程" : "已保存视频规格",
                      "success",
                    );
                  }
                } finally {
                  setBusy(false);
                }
              }}
              draft={pending?.fromComposer ? { ...fresh(draft.permission, draft.modelId), effort: draft.effort } : draft}
              update={update}
              project={p}
              agent={settings.agent}
              catalog={catalog}
              captureBusy={capturing}
              busy={busy}
              send={send}
              stop={() => last && act(() => ws.cancelTurn(id, last.id))}
            />
            <div className="ws-line chat-foot">
              <CategoryPicker
                items={categories}
                value={p.categoryId}
                disabled={blocked}
                onChange={(categoryId) => act(() => ws.update(id, { categoryId }))}
              />
              <small title={[p.workspacePath, ...(catalog.servers || [])].join("\n")}>
                {online ? "本机 Codex" : "正在连接工作台…"}
                {catalog.servers?.length ? " · " + catalog.servers.length + " MCP" : ""}
              </small>
            </div>
          </div>}
        </section>
        {open && (
          <>
            <div
              className="chat-divider"
              role="separator"
              aria-orientation="vertical"
              tabIndex={0}
              aria-label="调整预览宽度"
              aria-valuenow={Math.round(width)}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") resize(width + 2);
                if (e.key === "ArrowRight") resize(width - 2);
              }}
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  const rect = split.current!.getBoundingClientRect();
                  resize((100 * (rect.right - e.clientX)) / rect.width);
                }
              }}
            />
            <aside className="ws-panel chat-preview">
              <div className="chat-tabs" role="tablist" aria-label="项目详情">
                {tabs.filter(name => name !== "分镜" || p.categoryId === VIBE).map((name) => (
                  <button
                    key={name}
                    role="tab"
                    aria-selected={pane === name}
                    onClick={() => {
                      setTab(name);
                      setPointMode(false);
                    }}
                  >
                    {name}
                  </button>
                ))}
                <span className="ws-spacer" />
                <button
                  className="chat-icon"
                  title={wide ? "退出全屏" : "全屏"}
                  aria-label={wide ? "退出全屏" : "全屏"}
                  onClick={() => setWide(!wide)}
                >
                  {wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
              </div>
              {pane === "分镜" ? (
                <VibeStudio key={p.currentRevision} project={p} disabled={busy || p.archived} append={appendDraft} />
              ) : pane === "预览" ? (
                <section className="ws-panel ws-center">
                  <div className="ws-line ws-head">
                    <small>
                      {video && final ? "MP4" : version(p.currentRevision)}
                      {!video && p.starterPreview ? " · 初始模板" : ""}
                      {p.sampleSeconds ? " · 样片 0–" + p.sampleSeconds + "s" : ""}
                      {building ? " · 整片制作中" : p.production?.state === "review" ? " · 可审片" : ""}
                    </small>
                    <div className="ws-bar">
                      {final && (
                        <button
                          className="btn secondary tiny"
                          onClick={() => {
                            setVideo(!video);
                            setPointMode(false);
                          }}
                        >
                          {video ? "返回预览" : "查看成片"}
                        </button>
                      )}
                      {!video && !p.archived && (
                        <>
                          <button
                            className="chat-icon"
                            aria-label="截取当前帧"
                            title="截取当前帧"
                            disabled={!ready || capturing}
                            onClick={() => capture(playhead.current, p.currentRevision)}
                          >
                            <Camera size={15} />
                          </button>
                          <button
                            disabled={capturing || !ready}
                            className={"btn tiny " + (pointMode ? "primary" : "secondary")}
                            aria-pressed={pointMode}
                            onClick={() => setPointMode(!pointMode)}
                          >
                            <MousePointer2 size={13} />
                            {pointMode ? "取消点选" : "点选"}
                          </button>
                        </>
                      )}
                      {!video && (
                        <button
                          className="icon-button ghost tiny"
                          aria-label="刷新预览"
                          title="刷新预览"
                          onClick={() => {
                            setReload(reload + 1);
                            setReady(false);
                            void refresh().catch((err) => toast(errorText(err), "error"));
                          }}
                        >
                          <RefreshCw size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="ws-view">
                    {video && final ? (
                      <video src={final.videoUrl!} controls poster={final.coverUrl || undefined} />
                    ) : (
                      <iframe
                        ref={iframe}
                        key={p.currentRevision + "/" + reload}
                        title="HyperFrames 预览"
                        src={url}
                        allowFullScreen
                        sandbox="allow-scripts allow-same-origin"
                        onLoad={syncMode}
                        style={{
                          aspectRatio: p.width + "/" + p.height,
                          width: "min(100%, " + (100 * p.width) / p.height + "cqh)",
                        }}
                      />
                    )}
                  </div>
                  <div className="ws-line ws-footer">
                    <small>
                      {p.width} × {p.height} · {p.fps} fps
                      {p.videoSpec.durationMode === "auto" ? " · 智能时长" : ""}
                      {p.durationSeconds != null ? " · " + Number(p.durationSeconds.toFixed(3)) + "s" : ""}
                    </small>
                    {rendering ? (
                      <span>
                        <LoaderCircle size={13} className="spin" /> 渲染中{" "}
                        {Math.round((render?.progress ?? 0) * 100)}%
                      </span>
                    ) : (
                      <small>
                        {pointMode
                          ? "点选画面以添加批注"
                          : video
                            ? "MP4"
                            : ready
                              ? "HyperFrames"
                              : settings.sidecar.available
                                ? "预览加载中…"
                                : "预览服务离线"}
                      </small>
                    )}
                  </div>
                  {rendering && <progress value={render?.progress || 0} max={1} />}
                  {building && <div className="ws-alert ws-render-error">{p.production?.reason}</div>}
                  {p.specError && previousFilm && autoDuration ? (
                    <div className="ws-muted ws-render-error">
                      <div className="ws-bar chat-previous-film">
                        <span>{version(previousFilm.revisionId)} 成片已保留</span>
                        <a href={previousFilm.videoUrl!} target="_blank" rel="noreferrer">查看</a>
                        <a href={previousFilm.videoUrl!} download={p.title + "-" + version(previousFilm.revisionId) + ".mp4"}>下载</a>
                      </div>
                      重新渲染需满足智能时长下限 {autoDuration.min} 秒，或改用固定时长。
                    </div>
                  ) : p.specError && (
                    <p role="alert" className="ws-alert ws-render-error">
                      {p.specError}
                    </p>
                  )}
                  {render?.status === "failed" && render.revisionId === current && (
                    <p className="ws-alert ws-render-error">{render.error || render.message}</p>
                  )}
                </section>
              ) : (
                <WorkspaceInspector
                  project={p}
                  disabled={disabled}
                  act={act}
                  tab={pane}
                  onFrame={addFrame}
                  onReference={(path) => {
                    if (busy) return;
                    if (draft.files.length >= 20 && !draft.files.includes(path)) {
                      toast("每条消息最多引用 20 个文件", "error");
                      return;
                    }
                    update({ files: [...new Set([...draft.files, path])] });
                    setWide(false);
                    requestAnimationFrame(() => split.current?.querySelector<HTMLTextAreaElement>(".deep-composer textarea")?.focus());
                  }}
                />
              )}
            </aside>
          </>
        )}
      </div>
      {review && final && (
        <ReviewDialog
          project={p}
          render={final}
          disabled={disabled}
          close={() => setReview(false)}
          act={act}
        />
      )}
    </div>
  );
}

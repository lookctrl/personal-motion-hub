import { useActionDialog } from "../components/ActionDialog";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CirclePlay,
  ChevronDown,
  Clock3,
  Download,
  Frame,
  Gauge,
  Layers3,
  LoaderCircle,
  MessagesSquare,
  PanelsTopLeft,
  RefreshCw,
  Sparkles,
  Trash2,
  Volume2,
  WandSparkles,
} from "lucide-react";
import { api, notifyDataChanged } from "../api";
import { MotionStagger } from "../components/MotionStagger";
import { PlatformSelect } from "../components/PlatformSelect";
import { StudioAgentWorkspace } from "../components/StudioAgentWorkspace";
import { Modal } from "../components/Drawer";
import { StudioCanvas, type StudioCanvasHandle } from "../components/StudioCanvas";
import { useToast } from "../components/Toast";
import type {
  StudioBrief,
  StudioCatalog,
  StudioPalette,
  StudioProject,
  StudioRecipe,
  StudioRenderJob,
} from "../types";
import { formatDuration, relativeTime } from "../utils";

const EMPTY_BRIEF: StudioBrief = {
  title: "",
  prompt: "",
  keyMessage: "",
  cta: "",
  recipeKey: "launch",
  aspectRatio: "16:9",
  width: 1280,
  height: 720,
  fps: 30,
  durationSeconds: 15,
  styleId: "",
  fontId: "",
  motionIds: [],
  referenceMotionIds: [],
  soundId: "",
  soundEnabled: false,
  bgmId: "",
  bgmEnabled: false,
  bgmVolume: 0.18,
  referenceVideoIds: [],
  referenceStyleSummary: "",
};

const ASPECT_RATIOS = ["16:9", "9:16", "1:1"] as const;
const FPS_OPTIONS = [24, 25, 30, 50, 60] as const;
const RESOLUTION_OPTIONS = [
  { key: "720p", label: "HD 720", side: 720 },
  { key: "1080p", label: "Full HD 1080", side: 1080 },
  { key: "1440p", label: "QHD 1440", side: 1440 },
  { key: "4k", label: "4K", side: 2160 },
] as const;

function dimensionsForRatio(ratio: string, shortSide: number): { width: number; height: number } {
  if (ratio === "9:16") return { width: shortSide, height: (shortSide * 16) / 9 };
  if (ratio === "1:1") return { width: shortSide, height: shortSide };
  return { width: (shortSide * 16) / 9, height: shortSide };
}

function briefFromProject(project: StudioProject): StudioBrief {
  return {
    ...EMPTY_BRIEF,
    ...project.brief,
    motionIds: project.brief.motionIds ?? [],
  };
}

function recipeFor(catalog: StudioCatalog | null, key: string): StudioRecipe | undefined {
  return catalog?.recipes.find((recipe) => recipe.key === key);
}

function paletteStyle(palette?: StudioPalette | Record<string, string>): CSSProperties {
  const colors = (palette ?? {}) as Record<string, string>;
  return {
    "--studio-bg": colors.bg ?? "#151619",
    "--studio-bg2": colors.bg2 ?? colors.bgDeep ?? "#0d0e11",
    "--studio-ink": colors.ink ?? "#f5f5f5",
    "--studio-muted": colors.muted ?? "#9b9b9b",
    "--studio-accent": colors.accent ?? "#ff7b52",
    "--studio-accent2": colors.accent2 ?? colors.pair ?? "#6f9bff",
    "--studio-panel": colors.panel ?? colors.surface ?? "#24262b",
  } as CSSProperties;
}

function StudioBriefForm({
  catalog,
  value,
  onChange,
  onSubmit,
  busy,
  submitLabel,
  compact = false,
}: {
  catalog: StudioCatalog;
  value: StudioBrief;
  onChange: (next: StudioBrief) => void;
  onSubmit: () => void;
  busy: boolean;
  submitLabel: string;
  compact?: boolean;
}) {
  const activeRecipe = recipeFor(catalog, value.recipeKey) ?? catalog.recipes[0];
  const shortSide = Math.min(value.width, value.height);
  const resolutionKey =
    RESOLUTION_OPTIONS.find((option) => option.side === shortSide)?.key ?? "720p";
  const set = <Key extends keyof StudioBrief>(key: Key, next: StudioBrief[Key]) =>
    onChange({ ...value, [key]: next });

  const chooseRecipe = (recipe: StudioRecipe) => {
    onChange({
      ...value,
      recipeKey: recipe.key,
      aspectRatio: recipe.aspectRatio,
      ...dimensionsForRatio(recipe.aspectRatio, shortSide),
      durationSeconds: recipe.durationSeconds,
      styleId: "",
      prompt: value.prompt.trim() ? value.prompt : recipe.samplePrompt,
    });
  };

  return (
    <form
      className={`studio-brief-form ${compact ? "is-compact" : ""}`}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="studio-recipe-row" role="group" aria-label="创作类型">
        {catalog.recipes.map((recipe) => (
          <button
            key={recipe.key}
            type="button"
            className={recipe.key === value.recipeKey ? "active" : ""}
            onClick={() => chooseRecipe(recipe)}
          >
            <span>{recipe.title}</span>
            {recipe.key === value.recipeKey ? <Check size={13} /> : null}
          </button>
        ))}
      </div>

      <div className="studio-prompt-box">
        <textarea
          value={value.prompt}
          onChange={(event) => set("prompt", event.target.value)}
          placeholder={activeRecipe?.samplePrompt ?? "描述画面、文案、节奏和需要保留的信息"}
          aria-label="创作需求"
          rows={compact ? 3 : 5}
        />
        <button
          className="studio-submit"
          type="submit"
          disabled={busy || !value.prompt.trim()}
          aria-label={submitLabel}
          title={submitLabel}
        >
          {busy ? <LoaderCircle className="spin" size={18} /> : <ArrowRight size={19} />}
        </button>
      </div>

      <div className="studio-compose-tools">
        <div className="studio-segment" role="group" aria-label="画幅比例">
          {ASPECT_RATIOS.map((ratio) => (
            <button
              key={ratio}
              type="button"
              className={value.aspectRatio === ratio ? "active" : ""}
              onClick={() =>
                onChange({
                  ...value,
                  aspectRatio: ratio,
                  ...dimensionsForRatio(ratio, shortSide),
                })
              }
            >
              {ratio}
            </button>
          ))}
        </div>

        <label className="studio-duration-control">
          <Clock3 size={15} />
          <input
            type="range"
            min={8}
            max={300}
            step={1}
            value={value.durationSeconds}
            onChange={(event) => set("durationSeconds", Number(event.target.value))}
            aria-label="视频时长"
          />
          <input
            className="studio-duration-number"
            type="number"
            min={8}
            max={300}
            value={value.durationSeconds}
            onChange={(event) =>
              set(
                "durationSeconds",
                Math.min(300, Math.max(8, Number(event.target.value) || 8)),
              )
            }
            aria-label="视频时长（秒）"
          />
          <span>{formatDuration(value.durationSeconds)}</span>
        </label>

        <div className="studio-select-control studio-resolution-control">
          <Frame size={15} />
          <PlatformSelect
            label="分辨率"
            value={resolutionKey}
            ariaLabel="视频分辨率"
            options={RESOLUTION_OPTIONS.map((option) => {
              const dimensions = dimensionsForRatio(value.aspectRatio, option.side);
              return {
                value: option.key,
                label: `${option.label} · ${dimensions.width}×${dimensions.height}`,
              };
            })}
            onChange={(next) => {
              const option =
                RESOLUTION_OPTIONS.find((entry) => entry.key === next) ??
                RESOLUTION_OPTIONS[0];
              onChange({
                ...value,
                ...dimensionsForRatio(value.aspectRatio, option.side),
              });
            }}
          />
        </div>

        <div className="studio-select-control">
          <Gauge size={15} />
          <PlatformSelect
            label="帧率"
            value={String(value.fps)}
            ariaLabel="视频帧率"
            options={FPS_OPTIONS.map((fps) => ({
              value: String(fps),
              label: `${fps} fps`,
            }))}
            onChange={(next) => set("fps", Number(next))}
          />
        </div>

        <div className="studio-select-control">
          <Sparkles size={15} />
          <PlatformSelect
            label="风格"
            value={value.styleId}
            ariaLabel="视觉风格"
            options={[
              { value: "", label: "自动视觉风格" },
              ...catalog.options.styles.map((style) => ({
                value: style.id,
                label: style.title,
              })),
            ]}
            onChange={(next) => set("styleId", next)}
          />
        </div>

        <button className="btn primary studio-compose-submit" type="submit" disabled={busy || !value.prompt.trim()}>
          {busy ? <LoaderCircle className="spin" size={15} /> : <WandSparkles size={15} />}
          {submitLabel}
        </button>
      </div>

      {value.durationSeconds >= 120 ? (
        <div className="studio-longform-hint">长视频建议先用 1080p / 30fps 校验节奏，再输出高规格版本。</div>
      ) : null}

      <details className="studio-advanced">
        <summary>高级设置</summary>
        <div className="studio-advanced-body">
          <label className="studio-field">
            <span>项目标题</span>
            <input
              value={value.title}
              onChange={(event) => set("title", event.target.value)}
              placeholder="留空时从需求自动提取"
            />
          </label>
          <label className="studio-field">
            <span>核心信息</span>
            <input
              value={value.keyMessage}
              onChange={(event) => set("keyMessage", event.target.value)}
              placeholder="计划中需要反复强调的一句话"
            />
          </label>
          <label className="studio-field">
            <span>结尾行动</span>
            <input
              value={value.cta}
              onChange={(event) => set("cta", event.target.value)}
              placeholder={activeRecipe?.title}
            />
          </label>
          <div className="studio-field">
            <span>字体</span>
            <PlatformSelect
              label="字体"
              value={value.fontId}
              options={[
                { value: "", label: "自动字体" },
                ...catalog.options.fonts.map((font) => ({
                  value: font.id,
                  label: font.title,
                })),
              ]}
              onChange={(next) => set("fontId", next)}
            />
          </div>

          <div className="studio-motion-picks">
            <span>指定动效</span>
            <div>
              {catalog.options.motions.slice(0, 12).map((motion) => {
                const selected = value.motionIds.includes(motion.id);
                return (
                  <button
                    key={motion.id}
                    type="button"
                    className={selected ? "active" : ""}
                    onClick={() =>
                      set(
                        "motionIds",
                        selected
                          ? value.motionIds.filter((id) => id !== motion.id)
                          : [...value.motionIds, motion.id],
                      )
                    }
                  >
                    {selected ? <Check size={12} /> : null}
                    {motion.title}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="studio-switch-row">
            <span>加入本地音效</span>
            <input
              type="checkbox"
              checked={value.soundEnabled}
              onChange={(event) => set("soundEnabled", event.target.checked)}
            />
            <i aria-hidden="true" />
          </label>
          {value.soundEnabled ? (
            <div className="studio-field">
              <span>音效</span>
              <PlatformSelect
                label="音效"
                value={value.soundId}
                options={[
                  { value: "", label: "自动选择" },
                  ...catalog.options.sounds.map((sound) => ({
                    value: sound.id,
                    label: sound.title,
                  })),
                ]}
                onChange={(next) => set("soundId", next)}
              />
            </div>
          ) : null}

          <label className="studio-switch-row">
            <span>加入背景音乐</span>
            <input
              type="checkbox"
              checked={value.bgmEnabled}
              onChange={(event) => set("bgmEnabled", event.target.checked)}
            />
            <i aria-hidden="true" />
          </label>
          {value.bgmEnabled ? (
            <>
              <div className="studio-field">
                <span>背景音乐</span>
                <PlatformSelect
                  label="音乐"
                  value={value.bgmId}
                  options={[
                    { value: "", label: catalog.options.bgms.length ? "选择背景音乐" : "背景音乐库为空" },
                    ...catalog.options.bgms.map((bgm) => ({
                      value: bgm.id,
                      label: bgm.artist ? `${bgm.title} · ${bgm.artist}` : bgm.title,
                      description: [
                        formatDuration(bgm.durationSeconds),
                        bgm.libraryStatus === "pending" ? "待成片验收" : "",
                      ].filter(Boolean).join(" · "),
                    })),
                  ]}
                  onChange={(next) => set("bgmId", next)}
                />
              </div>
              <label className="studio-volume-control">
                <Volume2 size={15} />
                <input
                  type="range"
                  min={3}
                  max={60}
                  step={1}
                  value={Math.round(value.bgmVolume * 100)}
                  onChange={(event) => set("bgmVolume", Number(event.target.value) / 100)}
                />
                <span>{Math.round(value.bgmVolume * 100)}%</span>
              </label>
            </>
          ) : null}
        </div>
      </details>
    </form>
  );
}

function ProjectCard({
  project,
  onOpen,
}: {
  project: StudioProject;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="studio-project-card"
      onClick={onOpen}
      style={paletteStyle(project.plan?.palette)}
    >
      <span className="studio-project-visual">
        {project.coverUrl ? (
          <img
            src={project.coverUrl}
            alt=""
            loading="lazy"
            style={{
              objectPosition:
                project.plan.width < project.plan.height ? "center 20%" : "center",
            }}
          />
        ) : (
          <>
            <i />
            <i />
            <i />
            <strong>{project.title}</strong>
          </>
        )}
      </span>
      <span className="studio-project-copy">
        <span className="studio-project-meta">
          <span>{project.recipeLabel}</span>
          <span>{project.plan.width}×{project.plan.height}</span>
          <span>{project.plan.fps} fps</span>
          <span>{formatDuration(project.durationSeconds)}</span>
          {project.status === "rendered" ? <span className="is-rendered">已渲染</span> : null}
          {project.status === "rendering" ? <span className="is-rendering">渲染中</span> : null}
          {project.status === "failed" ? <span className="is-failed">失败</span> : null}
        </span>
        <strong>{project.title}</strong>
        <small>更新于 {relativeTime(project.updatedAt)}</small>
      </span>
    </button>
  );
}

function StudioPageSkeleton() {
  return (
    <div className="page studio-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">模板、素材、计划与渲染</div>
          <h1>动效工作台</h1>
        </div>
        <div className="head-actions studio-head-skeleton">
          <i className="shimmer" />
          <i className="shimmer" />
        </div>
      </header>
      <section className="agent-studio agent-studio-skeleton">
        <div className="agent-skeleton-toolbar">
          <i className="shimmer" />
          <i className="shimmer" />
        </div>
        <div className="agent-skeleton-grid">
          <div>
            <i className="shimmer short" />
            <span className="shimmer" />
            <span className="shimmer" />
            <span className="shimmer short" />
          </div>
          <div>
            <i className="shimmer short" />
            <span className="shimmer" />
            <span className="shimmer" />
            <span className="shimmer" />
          </div>
          <div>
            <i className="shimmer short" />
            <span className="shimmer" />
            <span className="shimmer short" />
          </div>
        </div>
      </section>
    </div>
  );
}

export function StudioPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [catalog, setCatalog] = useState<StudioCatalog | null>(null);
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [selected, setSelected] = useState<StudioProject | null>(null);
  const [draft, setDraft] = useState<StudioBrief>(EMPTY_BRIEF);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [renderJob, setRenderJob] = useState<StudioRenderJob | null>(null);
  const [error, setError] = useState("");
  const [landingMode, setLandingMode] = useState<"agent" | "manual">("agent");
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [approvalConfirmed, setApprovalConfirmed] = useState(false);
  const [approvalTitle, setApprovalTitle] = useState("");
  const [approvalDescription, setApprovalDescription] = useState("");
  const [approvalTags, setApprovalTags] = useState("动效工作台, Remotion");
  const [approving, setApproving] = useState(false);
  const canvasRef = useRef<StudioCanvasHandle>(null);
  const { confirmAction } = useActionDialog();
  const { toast } = useToast();
  const projectId = searchParams.get("project");

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.studio.catalog();
      setCatalog(data);
      setProjects(data.projects);
      setDraft((current) => {
        if (current.prompt || current.title) return current;
        const first = data.recipes[0];
        return first
          ? {
              ...current,
              recipeKey: first.key,
              aspectRatio: first.aspectRatio,
              durationSeconds: first.durationSeconds,
            }
          : current;
      });
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载动效工作台失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (!projectId) {
      setSelected(null);
      return;
    }
    let alive = true;
    api.studio
      .detail(projectId)
      .then((project) => {
        if (!alive) return;
        setSelected(project);
        setDraft(briefFromProject(project));
        setRenderJob(project.renderJob ?? null);
      })
      .catch((err) => {
        if (!alive) return;
        toast(err instanceof Error ? err.message : "加载项目失败", "error");
        setSearchParams({}, { replace: true });
      });
    return () => {
      alive = false;
    };
  }, [projectId, setSearchParams, toast]);

  useEffect(() => {
    if (
      !selected ||
      !renderJob ||
      !["queued", "running"].includes(renderJob.status)
    ) {
      return;
    }
    let alive = true;
    let completedJobId = "";
    const poll = async () => {
      try {
        const next = await api.studio.renderStatus(selected.id);
        if (!alive) return;
        if (next.status === "succeeded" || next.status === "failed") {
          if (completedJobId === next.id) return;
          completedJobId = next.id;
          const project = await api.studio.detail(selected.id);
          if (!alive) return;
          setSelected(project);
          setRenderJob(next);
          setProjects((current) =>
            current.map((item) => (item.id === project.id ? project : item)),
          );
          notifyDataChanged();
          if (next.status === "succeeded") {
            toast("Remotion MP4 已生成", "success");
          } else if (next.stage === "cancelled") {
            toast("渲染已取消", "info");
          } else {
            toast(next.error || "Remotion 渲染失败", "error");
          }
        } else {
          setRenderJob(next);
        }
      } catch (err) {
        if (alive) toast(err instanceof Error ? err.message : "读取渲染状态失败", "error");
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 900);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [renderJob?.id, renderJob?.status, selected?.id, toast]);

  const openProject = (project: StudioProject) => {
    setSelected(project);
    setDraft(briefFromProject(project));
    setRenderJob(project.renderJob ?? null);
    setSearchParams({ project: project.id });
  };

  const closeProject = () => {
    setSelected(null);
    setRenderJob(null);
    setSearchParams({});
  };

  const refreshProjects = async () => {
    const response = await api.studio.projects();
    setProjects(response.items);
  };

  const create = async () => {
    if (!draft.prompt.trim()) {
      toast("请先描述要做的动效", "error");
      return;
    }
    setCreating(true);
    try {
      const project = await api.studio.create(draft);
      setSelected(project);
      setDraft(briefFromProject(project));
      setRenderJob(project.renderJob ?? null);
      setProjects((current) => [project, ...current.filter((item) => item.id !== project.id)]);
      setSearchParams({ project: project.id });
      notifyDataChanged();
      toast("创作计划已生成", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "创建失败", "error");
    } finally {
      setCreating(false);
    }
  };

  const replan = async () => {
    if (!selected) return;
    if (!draft.prompt.trim()) {
      toast("请先描述要做的动效", "error");
      return;
    }
    setUpdating(true);
    try {
      const project = await api.studio.update(selected.id, draft);
      setSelected(project);
      setDraft(briefFromProject(project));
      setRenderJob(null);
      setProjects((current) => current.map((item) => (item.id === project.id ? project : item)));
      notifyDataChanged();
      toast("计划已更新", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "更新失败", "error");
    } finally {
      setUpdating(false);
    }
  };

  const renderVideo = async () => {
    if (!selected) return;
    try {
      const job = await api.studio.startRender(selected.id);
      setRenderJob(job);
      setSelected((current) => (current ? { ...current, status: "rendering", renderJob: job } : current));
      toast("Remotion 渲染已开始", "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "无法开始渲染", "error");
    }
  };

  const cancelRender = async () => {
    if (!selected) return;
    try {
      const job = await api.studio.cancelRender(selected.id);
      setRenderJob(job);
      const project = await api.studio.detail(selected.id);
      setSelected(project);
      setProjects((current) =>
        current.map((item) => (item.id === project.id ? project : item)),
      );
      toast("渲染已取消", "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "取消渲染失败", "error");
    }
  };

  const remove = async () => {
    if (!selected) return;
    const confirmed = await confirmAction({
      title: "删除项目？",
      description: `将删除“${selected.title}”和该项目的导出文件。`,
      action: "删除项目",
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.studio.delete(selected.id);
      setProjects((current) => current.filter((item) => item.id !== selected.id));
      closeProject();
      notifyDataChanged();
      toast("项目已删除", "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "删除失败", "error");
    }
  };

  const openApproval = () => {
    if (!selected) return;
    setApprovalTitle(selected.title);
    setApprovalDescription(selected.prompt);
    setApprovalTags("动效工作台, Remotion");
    setApprovalConfirmed(false);
    setApprovalOpen(true);
  };

  const approveVideo = async () => {
    if (!selected || !approvalConfirmed) return;
    setApproving(true);
    try {
      const result = await api.studio.approve(selected.id, {
        confirmedByUser: true,
        title: approvalTitle,
        description: approvalDescription,
        tags: approvalTags
          .split(/[,，\n]+/)
          .map((tag) => tag.trim())
          .filter(Boolean),
      });
      setSelected(result.project);
      setProjects((current) =>
        current.map((project) =>
          project.id === result.project.id ? result.project : project,
        ),
      );
      setApprovalOpen(false);
      notifyDataChanged();
      toast("成片已确认并加入已上作品集", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "作品收录失败", "error");
    } finally {
      setApproving(false);
    }
  };

  if (loading && !catalog) {
    return <StudioPageSkeleton />;
  }

  if (error && !catalog) {
    return (
      <div className="page">
        <div className="inline-error">
          <strong>无法打开动效工作台</strong>
          <span>{error}</span>
          <button className="btn secondary" type="button" onClick={() => void loadCatalog()}>重试</button>
        </div>
      </div>
    );
  }

  if (!catalog) return null;

  if (selected) {
    const plan = selected.plan;
    const referenceMotions = plan.referenceMotions ?? [];
    const referenceVideos = plan.referenceVideos ?? [];
    const activeRender =
      renderJob?.projectId === selected.id ? renderJob : selected.renderJob;
    const finalApproved = selected.finalReview?.status === "approved";
    const rendering = Boolean(
      activeRender && ["queued", "running"].includes(activeRender.status),
    );
    const renderStageLabel =
      {
        queued: "排队中",
        preparing: "准备素材",
        bundling: "编译合成",
        rendering: "逐帧渲染",
        finalizing: "封装成片",
        interrupted: "任务中断",
        cancelled: "已取消",
        failed: "渲染失败",
      }[activeRender?.stage ?? ""] ?? activeRender?.message ?? "";
    return (
      <div className="page studio-page">
        <header className="page-head studio-project-head">
          <div className="studio-back-title">
            <button className="icon-button ghost" type="button" onClick={closeProject} aria-label="返回项目列表">
              <ArrowLeft size={17} />
            </button>
            <div>
              <div className="eyebrow">{selected.recipeLabel} · Revision {selected.revision}</div>
              <h1>{selected.title}</h1>
            </div>
          </div>
          <div className="head-actions">
            <span className="soft-badge">
              {selected.status === "rendering"
                ? "Remotion 渲染中"
                : selected.status === "rendered"
                  ? "Remotion 成片"
                  : selected.status === "failed"
                    ? "渲染失败"
                    : "结构预览"}
            </span>
            {selected.videoUrl ? (
              <a className="btn secondary" href={selected.videoUrl} download>
                <Download size={15} /> 下载成片
              </a>
            ) : null}
            {finalApproved ? (
              <a className="btn primary" href="/works">
                <CirclePlay size={15} /> 已收录作品
              </a>
            ) : selected.videoUrl ? (
              <button className="btn primary" type="button" onClick={openApproval}>
                <Check size={15} /> 确认满意并收录
              </button>
            ) : null}
            <button className="icon-button danger-text" type="button" onClick={() => void remove()} aria-label="删除项目">
              <Trash2 size={16} />
            </button>
          </div>
        </header>

        <div className="studio-editor-grid" style={paletteStyle(plan.palette)}>
          <section className="studio-preview-column">
            <StudioCanvas
              ref={canvasRef}
              project={selected}
              rendering={rendering}
              renderProgress={activeRender?.progress ?? 0}
              renderStage={renderStageLabel}
              onRender={() => void renderVideo()}
              onCancelRender={() => void cancelRender()}
            />
            <div className="studio-scene-strip">
              {plan.scenes.map((scene, index) => (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => {
                    canvasRef.current?.pause();
                    canvasRef.current?.seek(scene.startMs);
                  }}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <strong>{scene.headline}</strong>
                    <small>
                      {formatDuration(scene.durationMs / 1000)}
                      {scene.referenceMotionTitle ? ` · 参考 ${scene.referenceMotionTitle}` : ""}
                    </small>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <aside className="studio-inspector">
            <section className="studio-inspector-block">
              <div className="studio-inspector-title">
                <div>
                  <span>创作计划</span>
                  <strong>{plan.recipeLabel}</strong>
                </div>
                <span className="soft-badge">
                  {plan.width}×{plan.height} · {plan.fps} fps · {formatDuration(plan.durationSeconds)}
                </span>
              </div>
              <p>{selected.prompt}</p>
              {plan.warnings.length ? (
                <div className="studio-plan-warning">{plan.warnings.join(" ")}</div>
              ) : null}
              {activeRender?.status === "failed" && activeRender.error ? (
                <div className="studio-plan-warning">{activeRender.error}</div>
              ) : null}
            </section>

            <section className="studio-inspector-block">
              <div className="studio-section-label"><Layers3 size={14} /><span>计划引用</span></div>
              <div className="studio-asset-list">
                {plan.motions.map((motion) => (
                  <div key={motion.id}>
                    <span>{motion.categoryLabel || motion.category || "动效"}</span>
                    <strong>{motion.title}</strong>
                    <small>
                      {motion.license || "许可待确认"}
                      {motion.qualityScore ? ` · 质量 ${Math.round(motion.qualityScore)}` : ""}
                    </small>
                  </div>
                ))}
                {plan.motions.length === 0 ? <p>暂未匹配正式动效，当前使用内置结构预览。</p> : null}
                {referenceMotions.map((motion) => (
                  <div key={`reference-${motion.id}`} className="is-reference">
                    <span>候选参考</span>
                    <strong>{motion.title}</strong>
                    <small>
                      不进入成片
                      {motion.qualityScore ? ` · 质量 ${Math.round(motion.qualityScore)}` : ""}
                    </small>
                  </div>
                ))}
              </div>
              <div className="studio-tech-rows">
                <div><span>视觉风格</span><strong>{plan.style?.title || "自动"}</strong></div>
                <div><span>字体</span><strong>{plan.font?.title || "系统中文字体"}</strong></div>
                <div><span>音效</span><strong>{plan.sound?.title || "静音"}</strong></div>
                <div>
                  <span>背景音乐</span>
                  <strong>
                    {plan.bgm
                      ? `${plan.bgm.title} · ${Math.round(plan.bgm.volume * 100)}%`
                      : "无"}
                  </strong>
                </div>
                <div><span>可复现摘要</span><code>{plan.planHash.slice(0, 12)}</code></div>
                <div>
                  <span>动效门槛</span>
                  <strong>{Math.round(plan.motionQualityThreshold ?? 80)} 分</strong>
                </div>
              </div>
            </section>

            {referenceVideos.length || plan.referenceStyleSummary ? (
              <section className="studio-inspector-block studio-reference-plan">
                <div className="studio-section-label">
                  <Layers3 size={14} />
                  <span>参考风格</span>
                </div>
                {plan.referenceStyleSummary ? (
                  <p>{plan.referenceStyleSummary}</p>
                ) : null}
                <div className="studio-reference-videos">
                  {referenceVideos.map((video) => (
                    <a
                      key={video.id}
                      href={video.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span>{video.platform}</span>
                      <strong>{video.title}</strong>
                      <small>
                        {video.analysis?.source === "vlm" ? "VLM 分析" : "本机分析"}
                      </small>
                    </a>
                  ))}
                </div>
                <p className="studio-reference-policy">
                  只迁移构图、色彩、层级和节奏，不复用画面、音轨、文案或镜头顺序。
                </p>
              </section>
            ) : null}

            <details className="studio-replan-panel">
              <summary>
                <WandSparkles size={14} />
                调整创作
                <ChevronDown size={14} />
              </summary>
              <StudioBriefForm
                catalog={catalog}
                value={draft}
                onChange={setDraft}
                onSubmit={() => void replan()}
                busy={updating}
                submitLabel="更新计划"
                compact
              />
            </details>

            {selected.outputs?.length ? (
              <section className="studio-inspector-block">
                <div className="studio-section-label"><Download size={14} /><span>导出记录</span></div>
                <div className="studio-output-list">
                  {selected.outputs.map((output) => (
                    <a key={output.id} href={output.videoUrl} download>
                      <span>{output.renderer === "remotion" ? "Remotion" : "浏览器"} · R{output.revision}</span>
                      <strong>
                        {formatDuration(output.durationSeconds)}
                        {output.fps ? ` · ${Number(output.fps.toFixed(2))} fps` : ""}
                        {" · MP4"}
                      </strong>
                      <small>{relativeTime(output.createdAt)}</small>
                    </a>
                  ))}
                </div>
              </section>
            ) : null}
          </aside>
        </div>

        <Modal
          open={approvalOpen}
          onClose={() => setApprovalOpen(false)}
          title="确认成片并收录"
          width={560}
        >
          <div className="studio-approval-form">
            <label className="studio-field">
              <span>作品标题</span>
              <input
                value={approvalTitle}
                onChange={(event) => setApprovalTitle(event.target.value)}
              />
            </label>
            <label className="studio-field">
              <span>作品说明</span>
              <textarea
                rows={4}
                value={approvalDescription}
                onChange={(event) => setApprovalDescription(event.target.value)}
              />
            </label>
            <label className="studio-field">
              <span>标签</span>
              <input
                value={approvalTags}
                onChange={(event) => setApprovalTags(event.target.value)}
              />
            </label>
            <div className="studio-approval-review">
              <div>
                <span>计划哈希</span>
                <code>{plan.planHash.slice(0, 16)}</code>
              </div>
              <div>
                <span>成片哈希</span>
                <code>{selected.outputs?.[0]?.sha256?.slice(0, 16) || "—"}</code>
              </div>
            </div>
            <label className="studio-approval-consent">
              <input
                type="checkbox"
                checked={approvalConfirmed}
                onChange={(event) => setApprovalConfirmed(event.target.checked)}
              />
              <span>我已看完当前成片，确认满意并同意加入“已上作品集”</span>
            </label>
            <footer>
              <button
                className="btn secondary"
                type="button"
                onClick={() => setApprovalOpen(false)}
              >
                取消
              </button>
              <button
                className="btn primary"
                type="button"
                disabled={!approvalConfirmed || approving || !approvalTitle.trim()}
                onClick={() => void approveVideo()}
              >
                {approving ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}
                确认并收录
              </button>
            </footer>
          </div>
        </Modal>
      </div>
    );
  }

  return (
    <div className="page studio-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">模板、素材、计划与渲染</div>
          <h1>动效工作台</h1>
        </div>
        <div className="head-actions">
          <div className="studio-mode-switch" role="tablist" aria-label="创作方式">
            <button
              type="button"
              role="tab"
              aria-selected={landingMode === "agent"}
              className={landingMode === "agent" ? "active" : ""}
              onClick={() => setLandingMode("agent")}
            >
              <MessagesSquare size={14} />
              Agent 创作
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={landingMode === "manual"}
              className={landingMode === "manual" ? "active" : ""}
              onClick={() => setLandingMode("manual")}
            >
              <PanelsTopLeft size={14} />
              结构化编辑
            </button>
          </div>
          <span className="soft-badge">{catalog.counts.motions} 个正式动效</span>
        </div>
      </header>

      {landingMode === "agent" ? (
        <StudioAgentWorkspace
          onOpenProject={openProject}
          onProjectsChanged={refreshProjects}
        />
      ) : (
        <>
          <section className="studio-launch">
            <div className="studio-launch-head">
              <div>
                <span>从创作需求开始</span>
                <strong>先规划，再渲染</strong>
              </div>
              <span>{catalog.counts.styles} 套视觉风格 · {catalog.counts.fonts} 款字体</span>
            </div>
            <StudioBriefForm
              catalog={catalog}
              value={draft}
              onChange={setDraft}
              onSubmit={() => void create()}
              busy={creating}
              submitLabel="生成计划"
            />
          </section>

          <section className="studio-projects-section">
            <div className="studio-section-head">
              <div>
                <h2>最近项目</h2>
                <span>{projects.length} 个项目</span>
              </div>
              <button className="btn secondary tiny" type="button" onClick={() => void refreshProjects()}>
                <RefreshCw size={14} /> 刷新
              </button>
            </div>
            {projects.length ? (
              <MotionStagger className="studio-project-grid">
                {projects.map((project) => (
                  <ProjectCard key={project.id} project={project} onOpen={() => openProject(project)} />
                ))}
              </MotionStagger>
            ) : (
              <div className="studio-empty-projects">
                <WandSparkles size={24} />
                <div>
                  <strong>还没有创作项目</strong>
                  <span>填写上面的需求，生成第一份可编辑动效计划。</span>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

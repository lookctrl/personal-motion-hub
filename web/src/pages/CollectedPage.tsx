import { useActionDialog } from "../components/ActionDialog";
import {AnimatedSelect} from "../components/AnimatedSelect";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  FileVideo2,
  Film,
  Image as ImageIcon,
  Link2,
  LoaderCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { api, notifyDataChanged } from "../api";
import { DetailLayout } from "../components/DetailLayout";
import { Drawer, Modal } from "../components/Drawer";
import { MotionFilterDropdown, type MotionFilterOption } from "../components/MotionFilterDropdown";
import { MotionStagger } from "../components/MotionStagger";
import { useToast } from "../components/Toast";
import type { CollectedVideo, DownloadJob, DownloaderSettings } from "../types";
import { formatBytes, formatDate, formatDuration, relativeTime, useDebounced } from "../utils";

const ACTIVE_STATUSES = new Set(["queued", "resolving", "downloading", "processing"]);
const PLATFORM_OPTIONS: MotionFilterOption[] = [
  { value: "", label: "全部平台" },
  { value: "douyin", label: "抖音" },
  { value: "bilibili", label: "哔哩哔哩" },
  { value: "youtube", label: "YouTube" },
  { value: "xiaohongshu", label: "小红书" },
  { value: "generic", label: "其他平台" },
];

function statusLabel(status: string): string {
  if (status === "queued") return "排队中";
  if (status === "resolving") return "解析中";
  if (status === "downloading") return "下载中";
  if (status === "processing") return "处理中";
  if (status === "success") return "已完成";
  if (status === "failed") return "失败";
  return status;
}

function formatCutTimestamp(seconds: number): string {
  const value = Math.max(0, Number(seconds) || 0);
  if (value < 60) return `${value.toFixed(2)}s`;
  const minutes = Math.floor(value / 60);
  const remainder = value - minutes * 60;
  return `${minutes}:${remainder.toFixed(2).padStart(5, "0")}`;
}

function JobIcon({ status }: { status: string }) {
  if (status === "success") return <CheckCircle2 size={16} />;
  if (status === "failed") return <XCircle size={16} />;
  if (ACTIVE_STATUSES.has(status)) return <LoaderCircle className="spin" size={16} />;
  return <Clock3 size={16} />;
}

function CollectedCard({ video, onOpen }: { video: CollectedVideo; onOpen: (video: CollectedVideo, origin: HTMLElement) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  return (
    <article
      className="video-card"
      tabIndex={0}
      role="button"
      onClick={(event) => onOpen(video, event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          onOpen(video, event.currentTarget);
        }
      }}
      onMouseEnter={() => {
        const el = videoRef.current;
        if (el) {
          el.muted = true;
          void el.play().catch(() => undefined);
        }
      }}
      onMouseLeave={() => videoRef.current?.pause()}
    >
      <div className="video-card-thumb">
        {video.proxyUrl ? (
          <video ref={videoRef} src={video.proxyUrl} poster={video.coverUrl ?? undefined} muted loop playsInline preload="metadata" />
        ) : video.coverUrl ? (
          <img src={video.coverUrl} alt={video.title} loading="lazy" />
        ) : (
          <div className="video-placeholder"><Film size={32} /></div>
        )}
        <span className="duration-chip">{formatDuration(video.duration)}</span>
        <span className="platform-chip">{video.platformLabel}</span>
        <span className="video-play-overlay"><Play size={18} fill="currentColor" /></span>
      </div>
      <div className="video-card-body">
        <h3>{video.title}</h3>
        <div className="video-card-meta">
          <span>{video.author || "未知作者"}</span>
          <span>{relativeTime(video.createdAt)}</span>
        </div>
        {video.tags.length > 0 ? (
          <div className="tag-row compact">{video.tags.slice(0, 3).map((tag) => <span className="tag-chip" key={tag}>{tag}</span>)}</div>
        ) : null}
      </div>
    </article>
  );
}

export function CollectedPage() {
  const [items, setItems] = useState<CollectedVideo[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounced(query, 280);
  const [platform, setPlatform] = useState("");
  const [platformMenuOpen, setPlatformMenuOpen] = useState(false);
  const [inputText, setInputText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [jobs, setJobs] = useState<DownloadJob[]>([]);
  const [retryingId, setRetryingId] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [detail, setDetail] = useState<CollectedVideo | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [framesBusy, setFramesBusy] = useState(false);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<DownloaderSettings | null>(null);
  const [cookieMode, setCookieMode] = useState("none");
  const [browser, setBrowser] = useState("chrome");
  const [cookieText, setCookieText] = useState("");
  const [settingsSaving, setSettingsSaving] = useState(false);
  const { confirmAction } = useActionDialog();
  const { toast } = useToast();
  const previousJobStatus = useRef<Record<string, string>>({});
  const detailOriginRef = useRef<HTMLElement | null>(null);
  const hasActiveJobs = useMemo(() => jobs.some((job) => ACTIVE_STATUSES.has(job.status)), [jobs]);

  const applyJobs = useCallback(
    (incoming: DownloadJob[], announce: boolean) => {
      let completed = 0;
      let failed = 0;
      for (const job of incoming) {
        const before = previousJobStatus.current[job.id];
        if (announce && before && ACTIVE_STATUSES.has(before)) {
          if (job.status === "success") completed += 1;
          if (job.status === "failed") failed += 1;
        }
        previousJobStatus.current[job.id] = job.status;
      }
      setJobs(incoming);
      if (announce && completed > 0) {
        toast(`${completed} 条已入库`, "success");
        setRefreshTick((value) => value + 1);
        notifyDataChanged();
      }
      if (announce && failed > 0) toast(`${failed} 个任务失败`, "error");
    },
    [toast],
  );

  useEffect(() => {
    api.collected.jobs().then((response) => {
      response.items.forEach((job) => {
        previousJobStatus.current[job.id] = job.status;
      });
      setJobs(response.items);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!platformMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && !target.closest(".list-toolbar .filter-dropdown")) {
        setPlatformMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPlatformMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [platformMenuOpen]);

  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = window.setInterval(async () => {
      try {
        const response = await api.collected.jobs();
        applyJobs(response.items, true);
      } catch {
        // Transient local errors are ignored; the next tick recovers.
      }
    }, 1200);
    return () => window.clearInterval(timer);
  }, [hasActiveJobs, applyJobs]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.collected.list({ q: debouncedQuery, platform, limit: 120 })
      .then((response) => {
        if (!alive) return;
        setItems(response.items);
        setTotal(response.total);
        setError("");
      })
      .catch((err) => alive && setError(err instanceof Error ? err.message : "加载失败"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [debouncedQuery, platform, refreshTick]);

  const handleDownload = async () => {
    if (!inputText.trim() || submitting) return;
    setSubmitting(true);
    try {
      const response = await api.collected.download(inputText);
      response.jobs.forEach((job) => {
        previousJobStatus.current[job.id] = job.status;
      });
      const latest = await api.collected.jobs();
      setJobs(latest.items);
      setInputText("");
      toast(`已加入 ${response.count} 个任务`, "success");
      notifyDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "提交下载失败", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const retryJob = async (job: DownloadJob) => {
    setRetryingId(job.id);
    try {
      await api.collected.retry(job.id);
      previousJobStatus.current[job.id] = "queued";
      const latest = await api.collected.jobs();
      setJobs(latest.items);
      toast("已重试", "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "重试失败", "error");
    } finally {
      setRetryingId("");
    }
  };

  const openDetail = async (video: CollectedVideo, origin: HTMLElement) => {
    detailOriginRef.current = origin;
    setDetail(video);
    setEditTitle(video.title);
    setEditTags(video.tags.join("，"));
    setEditNotes(video.notes || "");
    setDetailLoading(true);
    try {
      const full = await api.collected.detail(video.id);
      setDetail(full);
      setEditTitle(full.title);
      setEditTags(full.tags.join("，"));
      setEditNotes(full.notes || "");
    } catch (err) {
      toast(err instanceof Error ? err.message : "加载详情失败", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const saveDetail = async () => {
    if (!detail) return;
    setSaving(true);
    try {
      const tags = editTags.split(/[,，\n]+/).map((tag) => tag.trim()).filter(Boolean);
      const updated = await api.collected.update(detail.id, { title: editTitle, tags, notes: editNotes });
      setDetail(updated);
      setItems((current) => current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
      toast("已保存", "success");
      notifyDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "保存失败", "error");
    } finally {
      setSaving(false);
    }
  };

  const generateFrames = async () => {
    if (!detail || framesBusy) return;
    setFramesBusy(true);
    try {
      const response = await api.collected.frames(detail.id, 6);
      setDetail(response.video);
      toast(`已生成 ${response.frames.length} 张参考帧`, "success");
      notifyDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "抽帧失败", "error");
    } finally {
      setFramesBusy(false);
    }
  };

  const analyzeVideo = async () => {
    if (!detail || analysisBusy) return;
    setAnalysisBusy(true);
    try {
      const analyzed = await api.collected.analyze(detail.id);
      setDetail(analyzed);
      setEditTags((analyzed.tags || []).join("，"));
      setItems((current) =>
        current.map((item) => (item.id === analyzed.id ? { ...item, ...analyzed } : item)),
      );
      toast("参考风格分析完成", "success");
      notifyDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "参考视频分析失败", "error");
    } finally {
      setAnalysisBusy(false);
    }
  };

  const removeVideo = async () => {
    if (!detail) return;
    const confirmed = await confirmAction({
      title: "移除视频？",
      description: `“${detail.title}”将从优秀视频集移除，同时删除本地视频和相关文件。`,
      action: "移除视频",
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.collected.delete(detail.id);
      setDetail(null);
      setRefreshTick((value) => value + 1);
      toast("已移除", "info");
      notifyDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "移除失败", "error");
    }
  };

  const openSettings = async () => {
    setSettingsOpen(true);
    try {
      const current = await api.collected.settings();
      setSettings(current);
      setCookieMode(current.cookieMode || "none");
      setBrowser(current.browser || "chrome");
      setCookieText("");
    } catch (err) {
      toast(err instanceof Error ? err.message : "加载 Cookie 设置失败", "error");
    }
  };

  const saveSettings = async () => {
    if (cookieMode === "file" && !cookieText.trim() && !settings?.hasCookieFile) {
      toast("请粘贴 Cookie，或先选择已保存的 Cookie 文件", "error");
      return;
    }
    setSettingsSaving(true);
    try {
      const updated = await api.collected.saveSettings({ cookieMode, browser, cookieText: cookieText || undefined });
      setSettings(updated);
      setCookieText("");
      toast("已保存", "success");
      setSettingsOpen(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : "保存设置失败", "error");
    } finally {
      setSettingsSaving(false);
    }
  };

  const visibleJobs = useMemo(() => {
    const rank = (job: DownloadJob) => (job.status === "failed" ? 0 : ACTIVE_STATUSES.has(job.status) ? 1 : 2);
    return [...jobs].sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  }, [jobs]);

  return (
    <div className="page collected-page">
      <header className="page-head">
        <div>
          <h1>优秀视频集</h1>
        </div>
        <div className="head-actions">
          <button className="btn secondary" type="button" onClick={() => void openSettings()}><Settings2 size={15} /> Cookie 设置</button>
        </div>
      </header>

      <section className="panel import-panel">
        <div className="import-form">
          <textarea
            value={inputText}
            onChange={(event) => setInputText(event.target.value)}
            placeholder={"粘贴抖音分享文本或视频链接，每行一条"}
            rows={3}
          />
          <button className="btn primary import-submit" type="button" onClick={() => void handleDownload()} disabled={!inputText.trim() || submitting}>
            {submitting ? <LoaderCircle className="spin" size={16} /> : <Download size={16} />}
            {submitting ? "正在提交" : "解析并下载"}
          </button>
        </div>
      </section>

      {visibleJobs.length > 0 ? (
        <section className="panel jobs-panel">
          <div className="panel-head">
            <div>
              <h2>下载任务</h2>
            </div>
            <button className="icon-button ghost" type="button" title="刷新任务" onClick={() => void api.collected.jobs().then((response) => applyJobs(response.items, true))}><RefreshCw size={15} /></button>
          </div>
          <div className="job-list">
            {visibleJobs.map((job) => {
              const active = ACTIVE_STATUSES.has(job.status);
              return (
                <div className={`job-row status-${job.status}`} key={job.id}>
                  <span className="job-icon"><JobIcon status={job.status} /></span>
                  <div className="job-main">
                    <div className="job-title-line">
                      <strong>{job.platformLabel}</strong>
                      <span className="job-url">{job.stage || statusLabel(job.status)}{job.message ? ` · ${job.message}` : ""}</span>
                      <span className="job-status-text">{statusLabel(job.status)}</span>
                    </div>
                    <div className="job-url-line">{job.inputUrl}</div>
                    {active ? (
                      <div className="progress-track thin"><div className="progress-fill" style={{ width: `${Math.max(3, Math.round(job.progress * 100))}%` }} /></div>
                    ) : null}
                  </div>
                  {job.status === "failed" ? (
                    <button className="btn tiny secondary" type="button" onClick={() => void retryJob(job)} disabled={retryingId === job.id}>
                      {retryingId === job.id ? <LoaderCircle className="spin" size={13} /> : <RotateCcw size={13} />} 重试
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="list-toolbar">
        <div className="search-box">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、作者、标签、笔记" />
          {query ? <button type="button" className="icon-button ghost tiny" onClick={() => setQuery("")} aria-label="清空搜索"><X size={14} /></button> : null}
        </div>
        <MotionFilterDropdown
          label="平台"
          hint="按来源平台筛选"
          value={platform}
          options={PLATFORM_OPTIONS}
          open={platformMenuOpen}
          align="right"
          onToggle={() => setPlatformMenuOpen((value) => !value)}
          onClose={() => setPlatformMenuOpen(false)}
          onChange={setPlatform}
        />
        <span className="list-count">{total} 条</span>
      </div>

      {error ? <div className="inline-error"><strong>无法加载收集库</strong><span>{error}</span></div> : null}

      {loading ? (
        <div className="video-grid">{[0, 1, 2, 3].map((index) => <div className="video-card skeleton-card" key={index}><div className="skeleton-thumb shimmer" /><div className="skeleton-lines"><i className="shimmer" /><i className="short shimmer" /></div></div>)}</div>
      ) : items.length === 0 ? (
        <div className="empty-panel">
          <span className="empty-icon"><Bookmark size={27} /></span>
          <h3>{query || platform ? "无匹配视频" : "暂无视频"}</h3>
          {query || platform ? <button className="btn secondary" type="button" onClick={() => { setQuery(""); setPlatform(""); }}>清除筛选</button> : null}
        </div>
      ) : (
        <MotionStagger className="video-grid">
          {items.map((video) => <CollectedCard key={video.id} video={video} onOpen={(item, origin) => void openDetail(item, origin)} />)}
        </MotionStagger>
      )}

      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        width="wide"
        originRef={detailOriginRef}
      >
        {detail ? (
          <DetailLayout
            header={(
              <div className="detail-heading">
                <input
                  className="title-edit-input detail-title-input"
                  value={editTitle}
                  onChange={(event) => setEditTitle(event.target.value)}
                  aria-label="视频标题"
                  title={editTitle}
                />
                <div className="detail-badges">
                  <span className="source-badge source-shotcraft">{detail.platformLabel}</span>
                  {detailLoading ? <LoaderCircle className="spin" size={14} /> : null}
                  <span className="detail-date">收集于 {formatDate(detail.createdAt, true)}</span>
                </div>
                <div className="detail-subline">
                  <span>作者：{detail.author || "未知"}</span>
                  <a href={detail.sourceUrl} target="_blank" rel="noreferrer">打开来源链接 <ExternalLink size={12} /></a>
                </div>
              </div>
            )}
            media={(
              <div className="detail-preview video-detail-player">
                {detail.proxyUrl ? (
                  <video controls playsInline poster={detail.coverUrl ?? undefined} src={detail.proxyUrl} />
                ) : (
                  <div className="motion-placeholder"><Film size={34} /><span>代理预览尚未生成</span></div>
                )}
              </div>
            )}
            mediaFooter={detail.frames && detail.frames.length > 0 ? (
              <div className="detail-frames-block">
                <div className="detail-frames-head">
                  <strong>参考帧</strong>
                  <span>{detail.frames.length} 张</span>
                </div>
                <div className="detail-frame-strip">
                  {detail.frames.map((frame) => (
                    <a key={frame.url || frame.timestampSeconds} href={frame.url} target="_blank" rel="noreferrer" className="frame-item" title={frame.path}>
                      {frame.url ? <img src={frame.url} alt={`参考帧 ${frame.timestampSeconds}s`} loading="lazy" /> : null}
                      <span>{Number(frame.timestampSeconds).toFixed(1)}s</span>
                    </a>
                  ))}
                </div>
              </div>
            ) : null}
          >
            <div className="detail-facts" data-detail-item>
              <div><span>时长</span><strong>{formatDuration(detail.duration)}</strong></div>
              <div><span>分辨率</span><strong>{detail.width && detail.height ? `${detail.width} × ${detail.height}` : "—"}</strong></div>
              <div><span>帧率</span><strong>{detail.fps ? `${Number(detail.fps.toFixed(2))} fps` : "—"}</strong></div>
              <div><span>文件大小</span><strong>{formatBytes(detail.filesize)}</strong></div>
            </div>

            {detail.analysis && Object.keys(detail.analysis).length > 0 ? (
              <section className="detail-block collected-analysis" data-detail-item>
                <h4>抽象风格分析</h4>
                <p>{detail.analysis.visualStyle || "已生成分析"}</p>
                {detail.analysis.palette?.length ? (
                  <div className="analysis-palette">
                    {detail.analysis.palette.map((color) => (
                      <span key={color} style={{ background: color }} title={color} />
                    ))}
                  </div>
                ) : null}
                <div className="analysis-cutline">
                  <span>镜头切点</span>
                  {detail.analysis.cutTimestamps?.length ? (
                    <div>
                      {detail.analysis.cutTimestamps.map((timestamp) => (
                        <code key={timestamp}>{formatCutTimestamp(timestamp)}</code>
                      ))}
                    </div>
                  ) : (
                    <em>未检测到明显切点</em>
                  )}
                </div>
                <div className="analysis-grid">
                  <div><span>镜头数</span><strong>{detail.analysis.shotCount ?? "—"}</strong></div>
                  <div><span>节奏</span><strong>{detail.analysis.pacing || "—"}</strong></div>
                  <div><span>字体层级</span><strong>{detail.analysis.typography || "—"}</strong></div>
                  <div><span>转场</span><strong>{detail.analysis.transitions || "—"}</strong></div>
                  <div><span>分析源</span><strong>{detail.analysis.source === "vlm" ? detail.analysis.model || "VLM" : "本机图像分析"}</strong></div>
                </div>
                {detail.analysis.safeTransferNotes?.length ? (
                  <ul className="analysis-notes">
                    {detail.analysis.safeTransferNotes.map((note) => <li key={note}>{note}</li>)}
                  </ul>
                ) : null}
              </section>
            ) : null}

            <section className="detail-block">
              <h4>标签</h4>
              <input className="text-input" value={editTags} onChange={(event) => setEditTags(event.target.value)} placeholder="开场，大字，电影感" />
            </section>
            <section className="detail-block">
              <h4>借鉴点笔记</h4>
              <textarea className="text-area" rows={5} value={editNotes} onChange={(event) => setEditNotes(event.target.value)} placeholder="构图、节奏、运镜、转场..." />
            </section>
            <div className="detail-actions split" data-detail-item>
              <button className="btn primary" type="button" onClick={() => void saveDetail()} disabled={saving}>
                {saving ? <LoaderCircle className="spin" size={15} /> : <Save size={15} />} 保存标签与笔记
              </button>
              <button className="btn secondary" type="button" onClick={() => void generateFrames()} disabled={framesBusy}>
                {framesBusy ? <LoaderCircle className="spin" size={15} /> : <ImageIcon size={15} />}
                {detail.frames && detail.frames.length > 0 ? `补充参考帧（现有 ${detail.frames.length} 张）` : "生成 6 张参考帧"}
              </button>
              <button className="btn secondary" type="button" onClick={() => void analyzeVideo()} disabled={analysisBusy}>
                {analysisBusy ? <LoaderCircle className="spin" size={15} /> : <Sparkles size={15} />}
                分析参考风格
              </button>
            </div>

            {detail.description ? <section className="detail-block" data-detail-item><h4>原始描述</h4><p className="pre-line">{detail.description}</p></section> : null}
            <section className="detail-block" data-detail-item>
              <h4>本地文件</h4>
              <div className="file-path-box"><FileVideo2 size={15} /><code>{detail.localPath}</code></div>
            </section>
            <div className="detail-footer-actions" data-detail-item>
              <button className="btn secondary danger-text" type="button" onClick={() => void removeVideo()}><Trash2 size={15} /> 移除视频</button>
            </div>
          </DetailLayout>
        ) : null}
      </Drawer>

      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title="Cookie 设置" width={560}>
        <div className="settings-form">
          <label className={`radio-card ${cookieMode === "none" ? "selected" : ""}`}>
            <input type="radio" name="cookieMode" value="none" checked={cookieMode === "none"} onChange={() => setCookieMode("none")} />
            <span><strong>匿名下载</strong></span>
          </label>
          <label className={`radio-card ${cookieMode === "file" ? "selected" : ""}`}>
            <input type="radio" name="cookieMode" value="file" checked={cookieMode === "file"} onChange={() => setCookieMode("file")} />
            <span>
              <strong>粘贴本机 Cookie {settings?.hasCookieFile ? <em>已有保存</em> : null}</strong>
              <small><code>name=value; ...</code> 或 cookies.txt，仅存本机</small>
            </span>
          </label>
          {cookieMode === "file" ? (
            <textarea className="text-area cookie-area" rows={5} value={cookieText} onChange={(event) => setCookieText(event.target.value)} placeholder={settings?.hasCookieFile ? "已保存，可粘贴新的 Cookie" : "粘贴 Cookie"} />
          ) : null}
          <label className={`radio-card ${cookieMode === "browser" ? "selected" : ""}`}>
            <input type="radio" name="cookieMode" value="browser" checked={cookieMode === "browser"} onChange={() => setCookieMode("browser")} />
            <span><strong>读取本机浏览器 Cookie</strong><small>读取本机已登录会话</small></span>
          </label>
          {cookieMode === "browser" ? (
            <AnimatedSelect label="浏览器" value={browser} onChange={setBrowser}
              options={["Google Chrome","Safari","Microsoft Edge","Firefox","Brave","Chromium"].map((label,i)=>({label,value:["chrome","safari","edge","firefox","brave","chromium"][i]}))}/>
          ) : null}
          <p className="settings-note">仅用于本机公开内容下载。</p>
          <div className="modal-actions">
            <button className="btn secondary" type="button" onClick={() => setSettingsOpen(false)}>取消</button>
            <button className="btn primary" type="button" onClick={() => void saveSettings()} disabled={settingsSaving}>
              {settingsSaving ? <LoaderCircle className="spin" size={15} /> : <Save size={15} />} 保存设置
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

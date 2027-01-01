import { useActionDialog } from "../components/ActionDialog";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AudioWaveform,
  FileAudio,
  Copy,
  Link2,
  LoaderCircle,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api, notifyDataChanged } from "../api";
import { Drawer } from "../components/Drawer";
import { LibrarySearch } from "../components/LibrarySearch";
import { MotionFilterDropdown } from "../components/MotionFilterDropdown";
import { MotionNavPill } from "../components/MotionNavPill";
import { MotionStagger } from "../components/MotionStagger";
import { DetailLayout } from "../components/DetailLayout";
import { useToast } from "../components/Toast";
import type { BackgroundMusic } from "../types";
import { formatDuration, formatBytes, formatDate, useDebounced } from "../utils";

type ImportMode = "upload" | "url" | "ai";

const originLabels: Record<string, string> = { upload: "本地上传", url: "链接下载", generated: "AI 生成" };
type BgmResults = Awaited<ReturnType<typeof api.bgm.list>>;
let initialLibrary: BgmResults | undefined;
let pendingLibrary: Promise<BgmResults> | undefined;
function fetchLibrary() {
  if (!pendingLibrary)
    pendingLibrary = api.bgm
      .list({ limit: 100 })
      .then((data) => {
        initialLibrary = data;
        return data;
      })
      .finally(() => {
        pendingLibrary = undefined;
      });
  return pendingLibrary;
}
export function warmMusicLibrary() {
  if (!initialLibrary) void fetchLibrary().catch(() => {});
}

function timecode(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

function analysisTime(seconds: number) {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const whole = Math.floor(safe);
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

function splitTags(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(/[,，\n]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

function BgmAnalysisSection({
  item,
  busy,
  onAnalyze,
}: {
  item: BackgroundMusic;
  busy: boolean;
  onAnalyze: () => void;
}) {
  const summary = item.analysisSummary;
  const sections = summary?.sections || [];
  const duration = summary?.durationSeconds || item.durationSeconds || 0;
  const statusText = !summary
    ? "尚未分析"
    : item.analysisStatus === "ready"
      ? "已保存，可供 Agent 复用"
      : item.analysisStatus === "stale"
        ? "音频已变化，需重新分析"
        : "分析未完成";
  return (
    <section className="detail-block bgm-analysis-block" data-detail-item>
      <div className="bgm-path-head">
        <h4>
          <AudioWaveform size={14} />
          音乐分析
        </h4>
        <button
          type="button"
          className="btn tiny secondary"
          onClick={onAnalyze}
          disabled={busy}
        >
          {busy ? <LoaderCircle size={13} className="spin" /> : <RefreshCw size={13} />}
          {busy ? "分析中…" : summary ? "重新分析" : "分析音乐"}
        </button>
      </div>
      {summary ? (
        <div className="bgm-analysis">
          <p className="bgm-analysis-meta">
            <span className={item.analysisStatus === "ready" ? "is-ready" : "is-stale"}>{statusText}</span>
            <span>{item.analysisUpdatedAt ? formatDate(item.analysisUpdatedAt) : ""}</span>
          </p>
          <div className="bgm-analysis-facts">
            <div>
              <span>BPM</span>
              <strong>{summary.bpm != null ? summary.bpm.toFixed(1) : "—"}</strong>
            </div>
            <div>
              <span>拍号</span>
              <strong>{summary.meter ? `${summary.meter}/4` : "—"}</strong>
            </div>
            <div>
              <span>拍点 / 强拍</span>
              <strong>{summary.beatCount} / {summary.downbeatCount}</strong>
            </div>
            <div>
              <span>响度</span>
              <strong>
                {summary.loudness?.lufsIntegrated != null
                  ? `${summary.loudness.lufsIntegrated.toFixed(1)} LUFS`
                  : "—"}
              </strong>
            </div>
            <div>
              <span>削波</span>
              <strong>{summary.clipping?.detected ? `${summary.clipping.count} 处` : "未检出"}</strong>
            </div>
            <div>
              <span>内部停顿</span>
              <strong>{summary.breakCount} 段</strong>
            </div>
          </div>
          {sections.length > 0 ? (
            <>
              <div className="bgm-section-timeline" aria-label="段落时间条">
                {sections.map((section, index) => {
                  const start = Math.max(0, section.start);
                  const end = Math.max(start, section.end);
                  const left = duration > 0 ? (start / duration) * 100 : 0;
                  const width = duration > 0 ? Math.max(1.5, ((end - start) / duration) * 100) : 0;
                  return (
                    <span
                      key={`${section.label}-${section.start}-${index}`}
                      className={`bgm-section-seg tone-${index % 4}`}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      title={`${section.label} ${analysisTime(section.start)}–${analysisTime(section.end)}`}
                    >
                      {width >= 10 ? section.label : ""}
                    </span>
                  );
                })}
              </div>
              <ol className="bgm-section-list">
                {sections.map((section, index) => (
                  <li key={`${section.label}-${section.start}-${index}`}>
                    <span className={`bgm-section-dot tone-${index % 4}`} />
                    <strong>{section.label || `段落 ${index + 1}`}</strong>
                    <span>{analysisTime(section.start)} – {analysisTime(section.end)}</span>
                    <em>{Math.max(0, section.end - section.start).toFixed(1)} 秒</em>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
          <p className="bgm-analysis-foot">
            信号分析 v{summary.analyzerVersion} · 仅保存节拍、段落与响度等可复现数据，不生成情绪结论。
          </p>
        </div>
      ) : (
        <p className="bgm-analysis-empty">
          点击“分析音乐”在本机提取 BPM、拍点、强拍、段落、重音、内部停顿与响度。结果会覆盖保存到曲库，后续 Agent 使用这首音乐时直接复用。
        </p>
      )}
    </section>
  );
}

function BgmRow({
  item,
  playing,
  progress,
  onPlay,
  onEdit,
  onDelete,
}: {
  item: BackgroundMusic;
  playing: boolean;
  progress: number;
  onPlay: () => void;
  onEdit: (trigger: HTMLElement) => void;
  onDelete: () => void;
}) {
  return (
    <article className={`bgm-row ${playing ? "is-playing" : ""}`}>
      <button
        type="button"
        className="bgm-play"
        onClick={onPlay}
        aria-label={playing ? "暂停" : "播放"}
        title={playing ? "暂停" : "播放"}
      >
        {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>
      <button
        type="button"
        className="bgm-main"
        data-bgm-id={item.id}
        onClick={(event) => onEdit(event.currentTarget)}
      >
        <span>
          <strong>{item.title}</strong>
          <small>{item.artist || item.tags.join(" · ") || "本地背景音乐"}</small>
          {item.libraryStatus === "pending" ? <em className="bgm-pending">待成片验收</em> : null}
        </span>
      </button>
      <span className="bgm-origin">{originLabels[item.origin]}</span>
      <span className="bgm-duration">{formatDuration(item.durationSeconds)}</span>
      <button
        type="button"
        className="icon-button tiny danger-text"
        aria-label={`删除 ${item.title}`}
        title="删除"
        onClick={onDelete}
      >
        <Trash2 size={14} />
      </button>
      {playing ? (
        <span className="bgm-row-progress" aria-hidden="true">
          <i style={{ width: `${Math.max(2, Math.min(100, progress * 100))}%` }} />
        </span>
      ) : null}
    </article>
  );
}

export function BgmPage() {
  const { confirmAction } = useActionDialog();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [origin, setOrigin] = useState("");
  const search = useDebounced(query.trim(), 170);
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [items, setItems] = useState<BackgroundMusic[]>(() => initialLibrary?.items || []);
  const [total, setTotal] = useState(() => initialLibrary?.total || 0);
  const [loading, setLoading] = useState(!initialLibrary);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const latestRequest = useRef(0);
  async function more() {
    if (loadingMore || loading) return;
    const generation = latestRequest.current;
    setLoadingMore(true);
    try {
      const res = await api.bgm.list({ q: search, origin, offset: items.length, limit: 100 });
      if (generation !== latestRequest.current) return;
      setItems((existing) => [
        ...existing,
        ...res.items.filter((item) => !existing.some((prev) => prev.id === item.id)),
      ]);
      setTotal(res.total);
    } catch (e) {
      toast(e instanceof Error ? e.message : "加载失败", "error");
    } finally {
      setLoadingMore(false);
    }
  }
  const [importMode, setImportMode] = useState<ImportMode>("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiDuration, setAiDuration] = useState(30);
  const [aiConfirmed, setAiConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [detail, setDetail] = useState<BackgroundMusic | null>(null);
  const [detailTitle, setDetailTitle] = useState("");
  const [detailArtist, setDetailArtist] = useState("");
  const [detailTags, setDetailTags] = useState("");
  const [detailNotes, setDetailNotes] = useState("");
  const [detailSaving, setDetailSaving] = useState(false);
  const [analysisBusyId, setAnalysisBusyId] = useState("");
  const [playingId, setPlayingId] = useState("");
  const [track, setTrack] = useState("");
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const originRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    latestRequest.current++;
    setLoading(true);
    setLoadError("");
    const timer = window.setTimeout(() => {
      if (active) setShowSkeleton(true);
    }, 180);
    const result = !search && !origin ? fetchLibrary() : api.bgm.list({ q: search, origin, limit: 100 });
    result
      .then((response) => {
        if (!active) return;
        setItems(response.items);
        setTotal(response.total);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : "加载背景音乐失败");
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (active) {
          setLoading(false);
          setShowSkeleton(false);
        }
      });
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [origin, search, refreshTick]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (!event.target.closest(".filter-dropdown")) setOpenFilter(null);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  useEffect(
    () => () => {
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.src = "";
      }
    },
    [],
  );

  const ensureAudio = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = "auto";
      audio.addEventListener("timeupdate", () => {
        if (audio.duration && Number.isFinite(audio.duration)) {
          setProgress(audio.currentTime / audio.duration);
        }
      });
      audio.addEventListener("ended", () => {
        setPlayingId("");
        setProgress(0);
      });
      audio.addEventListener("error", () => {
        setPlayingId("");
        setProgress(0);
      });
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  const togglePlay = async (item: BackgroundMusic) => {
    const audio = ensureAudio();
    if (track === item.id) {
      if (audio.paused) {
        await audio
          .play()
          .then(() => setPlayingId(item.id))
          .catch(() => toast("播放失败", "error"));
      } else {
        audio.pause();
        setPlayingId("");
      }
      return;
    }
    audio.pause();
    audio.src = item.fileUrl;
    setTrack(item.id);
    audio.currentTime = 0;
    setProgress(0);
    try {
      await audio.play();
      setPlayingId(item.id);
    } catch {
      toast("播放失败", "error");
    }
  };

  const resetImport = () => {
    setSelectedFile(null);
    setSourceUrl("");
    setTitle("");
    setArtist("");
    setTags("");
    setNotes("");
    setAiPrompt("");
    setAiConfirmed(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const submitImport = async () => {
    if (importMode === "upload" && !selectedFile) {
      toast("请选择音频文件", "error");
      return;
    }
    if (importMode === "url" && !sourceUrl.trim()) {
      toast("请输入音频链接", "error");
      return;
    }
    if (importMode === "ai" && !aiPrompt.trim()) {
      toast("请描述需要的背景音乐", "error");
      return;
    }
    if (importMode === "ai" && !aiConfirmed) {
      toast("请确认后调用 AI 生成背景音乐", "error");
      return;
    }
    setSubmitting(true);
    try {
      if (importMode === "upload" && selectedFile) {
        const form = new FormData();
        form.set("file", selectedFile);
        form.set("title", title);
        form.set("artist", artist);
        form.set("tags", tags);
        form.set("notes", notes);
        await api.bgm.upload(form);
      } else if (importMode === "url") {
        await api.bgm.fromUrl({
          url: sourceUrl.trim(),
          title,
          artist,
          tags: splitTags(tags),
          notes,
        });
      } else {
        await api.bgm.generate({
          confirmedByUser: true,
          prompt: aiPrompt.trim(),
          durationSeconds: aiDuration,
          title,
          tags: splitTags(tags),
        });
      }
      initialLibrary = undefined;
      resetImport();
      setRefreshTick((value) => value + 1);
      notifyDataChanged();
      toast("背景音乐已入库", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "导入失败", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = (item: BackgroundMusic, trigger: HTMLElement) => {
    originRef.current = trigger;
    if (playingId && playingId !== item.id) {
      audioRef.current?.pause();
      setPlayingId("");
    }
    setDetail(item);
    setDetailTitle(item.title);
    setDetailArtist(item.artist);
    setDetailTags(item.tags.join("，"));
    setDetailNotes(item.notes);
    setAnalysisBusyId("");
  };

  const analyzeDetail = async () => {
    if (!detail || analysisBusyId) return;
    const targetId = detail.id;
    setAnalysisBusyId(targetId);
    try {
      const next = await api.bgm.analyze(targetId);
      initialLibrary = undefined;
      setDetail((current) => (current?.id === targetId ? next : current));
      setItems((current) => current.map((item) => (item.id === next.id ? next : item)));
      if (search) setRefreshTick((v) => v + 1);
      toast("音乐分析已完成并保存", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "音乐分析失败", "error");
    } finally {
      setAnalysisBusyId((current) => (current === targetId ? "" : current));
    }
  };

  const saveDetail = async () => {
    if (!detail) return;
    setDetailSaving(true);
    try {
      const next = await api.bgm.update(detail.id, {
        title: detailTitle,
        artist: detailArtist,
        tags: splitTags(detailTags),
        notes: detailNotes,
      });
      initialLibrary = undefined;
      setDetail(next);
      setItems((current) => current.map((item) => (item.id === next.id ? next : item)));
      if (search) setRefreshTick((v) => v + 1);
      toast("音乐信息已保存", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "保存失败", "error");
    } finally {
      setDetailSaving(false);
    }
  };

  const remove = async (item: BackgroundMusic) => {
    const confirmed = await confirmAction({
      title: "删除背景音乐？",
      description: `将从音乐库移除“${item.title}”，同时删除本地音频文件。`,
      action: "删除音乐",
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.bgm.delete(item.id);
      initialLibrary = undefined;
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      if (detail?.id === item.id) setDetail(null);
      if (track === item.id) {
        setTrack("");
        audioRef.current?.pause();
        setPlayingId("");
      }
      setTotal((value) => Math.max(0, value - 1));
      notifyDataChanged();
      toast("背景音乐已删除", "info");
    } catch (error) {
      toast(error instanceof Error ? error.message : "删除失败", "error");
    }
  };

  const activeFilters = [query.trim(), origin].filter(Boolean).length;
  const originOptions = [
    { value: "", label: "全部来源" },
    { value: "upload", label: "本地上传" },
    { value: "url", label: "链接下载" },
    { value: "generated", label: "AI 生成" },
  ];
  const detailPlaying = !!detail && playingId === detail.id;
  const playPosition = detail?.id === track ? progress : 0;
  function seek(item: BackgroundMusic, ratio: number) {
    const audio = ensureAudio();
    if (track !== item.id) {
      audio.pause();
      setPlayingId("");
      audio.src = item.fileUrl;
      setTrack(item.id);
    }
    audio.currentTime = ratio * (item.durationSeconds || 0);
    setProgress(ratio);
  }

  return (
    <div className="page bgm-page">
      <header className="page-head">
        <div>
          <h1>背景音乐</h1>
        </div>
        <div className="head-actions">
          <span className="catalog-count">{total} 首</span>
        </div>
      </header>

      <section className={"bgm-import-band" + (importMode === "ai" ? " bgm-is-ai" : "")}>
        <div className="bgm-import-head">
          <MotionNavPill
            className="category-switch bgm-import-switch"
            ariaLabel="导入方式"
            value={importMode}
            onChange={setImportMode}
            items={[
              {
                value: "upload",
                label: "上传音乐",
                content: (
                  <>
                    <Upload size={14} /> 上传音乐
                  </>
                ),
              },
              {
                value: "url",
                label: "音频链接",
                content: (
                  <>
                    <Link2 size={14} /> 音频链接
                  </>
                ),
              },
              {
                value: "ai",
                label: "AI 生成",
                content: (
                  <>
                    <Sparkles size={14} /> AI 生成
                  </>
                ),
              },
            ]}
          />
          <button
            className="btn primary"
            type="button"
            disabled={submitting}
            onClick={() => void submitImport()}
          >
            {submitting ? <LoaderCircle className="spin" size={15} /> : <Plus size={15} />}
            {importMode === "ai" ? "生成待验收音乐" : "加入音乐库"}
          </button>
        </div>

        <div className="bgm-import-form">
          {importMode === "upload" ? (
            <button
              type="button"
              className={`bgm-file-drop ${selectedFile ? "has-file" : ""}`}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus,.webm"
                hidden
                onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
              />
              {selectedFile ? <FileAudio size={20} /> : <Upload size={20} />}
              <span>
                <strong>{selectedFile?.name || "选择音频文件"}</strong>
                <small>
                  {selectedFile
                    ? `${(selectedFile.size / 1024 / 1024).toFixed(1)} MB`
                    : "MP3、WAV、M4A、FLAC，最大 80 MB"}
                </small>
              </span>
            </button>
          ) : importMode === "url" ? (
            <label className="studio-field bgm-url-field">
              <span>音频链接</span>
              <input
                value={sourceUrl}
                onChange={(event) => setSourceUrl(event.target.value)}
                placeholder="https://example.com/music.mp3"
              />
            </label>
          ) : (
            <div className="bgm-ai-prompt">
              <label className="studio-field">
                <span>音乐描述</span>
                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(event) => setAiPrompt(event.target.value)}
                  placeholder="轻快、电子、有清晰节拍，适合产品发布开场，不要人声"
                />
              </label>
              <label className="studio-field bgm-ai-duration">
                <span>时长（秒）</span>
                <input
                  type="number"
                  min={8}
                  max={300}
                  value={aiDuration}
                  onChange={(event) =>
                    setAiDuration(Math.min(300, Math.max(8, Number(event.target.value) || 30)))
                  }
                />
              </label>
            </div>
          )}
          <label className="studio-field">
            <span>标题</span>
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="可选" />
          </label>
          {importMode !== "ai" ? (
            <>
              <label className="studio-field">
                <span>作者</span>
                <input value={artist} onChange={(event) => setArtist(event.target.value)} placeholder="可选" />
              </label>
            </>
          ) : null}
          <label className="studio-field bgm-tags-field">
            <span>标签</span>
            <input
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="轻快，电子，开场"
            />
          </label>
        </div>
        {importMode === "ai" ? (
          <label className="bgm-ai-consent">
            <input
              type="checkbox"
              checked={aiConfirmed}
              onChange={(event) => setAiConfirmed(event.target.checked)}
            />
            <span>
              确认调用已配置的 AI
              音乐服务生成背景音乐。该音乐会先进入待验收状态，成片确认满意后才加入正式音乐库。
            </span>
          </label>
        ) : null}
      </section>

      <section className="motion-discovery bgm-discovery">
        <LibrarySearch
          value={query}
          onChange={setQuery}
          placeholder="搜索标题、作者、标签"
          ariaLabel="搜索背景音乐"
          suggestions={["轻快", "电子", "氛围", "史诗", "开场"]}
          footer="搜索标题、作者或标签"
        />
        <div className="motion-toolbar-row">
          <div className="motion-filter-group">
            <MotionFilterDropdown
              label="来源"
              hint="按导入方式筛选"
              value={origin}
              options={originOptions}
              open={openFilter === "origin"}
              onToggle={() => setOpenFilter((value) => (value === "origin" ? null : "origin"))}
              onClose={() => setOpenFilter(null)}
              onChange={setOrigin}
            />
            {activeFilters ? (
              <button
                type="button"
                className="filter-reset"
                onClick={() => {
                  setQuery("");
                  setOrigin("");
                }}
              >
                <X size={13} /> 重置
              </button>
            ) : null}
          </div>
          <span className="library-total" aria-live="polite">
            <strong>{loading ? "—" : total.toLocaleString("zh-CN")}</strong>
            <span>首</span>
          </span>
        </div>
      </section>

      <div className="bgm-results-stage" aria-busy={loading}>
        {loadError ? (
          <div className="inline-error">
            <span>{loadError}</span>
            <button className="btn secondary" onClick={() => setRefreshTick((v) => v + 1)}>
              重试
            </button>
          </div>
        ) : loading && !items.length && !showSkeleton ? null : loading && !items.length ? (
          <div className="bgm-list">
            {Array.from({ length: 7 }).map((_, index) => (
              <div className="bgm-row skeleton-card" key={index}>
                <i className="bgm-skeleton-play shimmer" />
                <i className="bgm-skeleton-copy shimmer" />
                <i className="bgm-skeleton-badge shimmer" />
              </div>
            ))}
          </div>
        ) : items.length ? (
          <MotionStagger className="bgm-list" maxDelayMs={145}>
            {items.map((item) => (
              <BgmRow
                key={item.id}
                item={item}
                playing={playingId === item.id}
                progress={progress}
                onPlay={() => void togglePlay(item)}
                onEdit={(trigger) => openDetail(item, trigger)}
                onDelete={() => void remove(item)}
              />
            ))}
          </MotionStagger>
        ) : (
          <div className="empty-panel">
            <span className="empty-icon">
              <Music2 size={26} />
            </span>
            <h3>{activeFilters ? "没有匹配的背景音乐" : "还没有背景音乐"}</h3>
          </div>
        )}
      </div>

      {!loading && items.length > 0 && items.length < total && (
        <div className="load-more-row">
          <button className="btn secondary" disabled={loadingMore} onClick={more}>
            {loadingMore ? "加载中…" : "加载更多 · 还剩 " + (total - items.length) + " 首"}
          </button>
        </div>
      )}
      <Drawer
        open={Boolean(detail)}
        onClose={() => {
          if (detail?.id === playingId) {
            audioRef.current?.pause();
            setPlayingId("");
          }
          setDetail(null);
        }}
        width="wide"
        originRef={originRef}
      >
        {detail && (
          <DetailLayout
            className="bgm-detail-layout"
            header={
              <div className="detail-heading">
                <h2>{detail.title}</h2>
                <div className="detail-badges">
                  <span className="source-badge source-remocn">{originLabels[detail.origin]}</span>
                  <span className="category-pill">{detail.localPath.split(".").pop()?.toUpperCase()}</span>
                  {detail.libraryStatus === "pending" && <span className="candidate-chip">待成片验收</span>}
                  <span className="detail-id">
                    <code>{detail.id}</code>
                  </span>
                </div>
              </div>
            }
            media={
              <div className={"sound-stage bgm-stage" + (detailPlaying ? " is-active" : "")} data-detail-item>
                <button
                  type="button"
                  className="sound-stage-play"
                  aria-label={detailPlaying ? "暂停试听" : "播放试听"}
                  onClick={() => void togglePlay(detail)}
                >
                  {detailPlaying ? (
                    <Pause size={25} fill="currentColor" />
                  ) : (
                    <Play size={25} fill="currentColor" />
                  )}
                </button>
                <div className="sound-stage-copy">
                  <strong title={detail.title}>{detail.title}</strong>
                  <span>{detail.artist || originLabels[detail.origin]}</span>
                </div>
                <input
                  className="bgm-seek"
                  type="range"
                  min={0}
                  max={1}
                  step={0.001}
                  value={playPosition}
                  style={{ backgroundSize: playPosition * 100 + "% 4px, 100% 4px" }}
                  aria-valuetext={timecode(playPosition * (detail.durationSeconds || 0))}
                  disabled={!detail.durationSeconds}
                  aria-label="播放进度"
                  onChange={(e) => seek(detail, e.target.valueAsNumber)}
                />
                <div className="sound-stage-time">
                  <span>{timecode((detail.durationSeconds || 0) * playPosition)}</span>
                  <span>{timecode(detail.durationSeconds || 0)}</span>
                </div>
              </div>
            }
            mediaFooter={
              <>
                <div className="detail-facts" data-detail-item>
                  <div>
                    <span>来源</span>
                    <strong>{originLabels[detail.origin]}</strong>
                  </div>
                  <div>
                    <span>时长</span>
                    <strong>{formatDuration(detail.durationSeconds)}</strong>
                  </div>
                  <div>
                    <span>文件大小</span>
                    <strong>{formatBytes(detail.filesize)}</strong>
                  </div>
                  <div>
                    <span>入库日期</span>
                    <strong>{formatDate(detail.createdAt)}</strong>
                  </div>
                </div>
                <BgmAnalysisSection
                  item={detail}
                  busy={analysisBusyId === detail.id}
                  onAnalyze={() => void analyzeDetail()}
                />
                <section className="detail-block" data-detail-item>
                  <div className="bgm-path-head">
                    <h4>本地路径</h4>
                    <button
                      className="btn tiny secondary"
                      onClick={() =>
                        navigator.clipboard
                          .writeText(detail.localPath)
                          .then(() => toast("路径已复制", "success"))
                          .catch(() => toast("复制失败", "error"))
                      }
                    >
                      <Copy size={13} />
                      复制路径
                    </button>
                  </div>
                  <div className="detail-block-body">
                    <code className="sound-file-path">{detail.localPath}</code>
                  </div>
                </section>
              </>
            }
          >
            <form
              className="bgm-edit"
              onSubmit={(e) => {
                e.preventDefault();
                void saveDetail();
              }}
            >
              <label className="studio-field" data-detail-item>
                <span>标题</span>
                <input required value={detailTitle} onChange={(e) => setDetailTitle(e.target.value)} />
              </label>
              <label className="studio-field" data-detail-item>
                <span>作者</span>
                <input value={detailArtist} onChange={(e) => setDetailArtist(e.target.value)} />
              </label>
              <label className="studio-field" data-detail-item>
                <span>标签</span>
                <input
                  value={detailTags}
                  onChange={(e) => setDetailTags(e.target.value)}
                  placeholder="用逗号分隔"
                />
              </label>
              <label className="studio-field" data-detail-item>
                <span>备注</span>
                <textarea value={detailNotes} onChange={(e) => setDetailNotes(e.target.value)} rows={5} />
              </label>
              <footer data-detail-item>
                <button className="btn secondary danger-text" type="button" onClick={() => void remove(detail)}>
                  <Trash2 size={14} />
                  删除
                </button>
                <button className="btn primary" type="submit" disabled={detailSaving || !detailTitle.trim()}>
                  {detailSaving ? <LoaderCircle className="spin" size={15} /> : <Save size={14} />}保存
                </button>
              </footer>
            </form>
          </DetailLayout>
        )}
      </Drawer>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  AudioLines,
  ExternalLink,
  LoaderCircle,
  Pause,
  Play,
  TriangleAlert,
  X,
} from "lucide-react";
import { api } from "../api";
import { DetailLayout } from "../components/DetailLayout";
import { Drawer } from "../components/Drawer";
import { LibrarySearch } from "../components/LibrarySearch";
import { MotionFilterDropdown, type MotionFilterOption } from "../components/MotionFilterDropdown";
import { MotionNavPill } from "../components/MotionNavPill";
import { MotionStagger } from "../components/MotionStagger";
import { useToast } from "../components/Toast";
import type { SoundAsset, SoundFacets } from "../types";
import { formatDuration, useDebounced } from "../utils";

type Scope = "local" | "online" | "all";

const SEARCH_SUGGESTIONS = ["快门", "转场", "打字机", "界面提示", "胶片倒带", "冲击"] as const;

function licenseLabel(sound: Pick<SoundAsset, "license">): string {
  if (sound.license === "BY") return "CC BY";
  if (sound.license === "待核验") return "许可待核验";
  return sound.license || "许可见原站";
}

function SoundCard({
  sound,
  active,
  playing,
  progress,
  onToggle,
  onOpen,
}: {
  sound: SoundAsset;
  active: boolean;
  playing: boolean;
  progress: number;
  onToggle: (sound: SoundAsset) => void;
  onOpen: (sound: SoundAsset, origin: HTMLElement) => void;
}) {
  const playable = sound.local || Boolean(sound.previewUrl);
  const showActive = active;
  return (
    <article
      className={`sound-card ${active ? "is-active" : ""}`}
      tabIndex={0}
      role="button"
      onClick={(event) => onOpen(sound, event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget) {
          event.preventDefault();
          onOpen(sound, event.currentTarget);
        }
      }}
    >
      {playable ? (
        <button
          type="button"
          className={`sound-play ${active && playing ? "is-playing" : ""}`}
          aria-label={active && playing ? `暂停 ${sound.titleZh || sound.title}` : `播放 ${sound.titleZh || sound.title}`}
          onClick={(event) => {
            event.stopPropagation();
            onToggle(sound);
          }}
        >
          {active && playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
        </button>
      ) : (
        <a
          className="sound-play sound-play-link"
          href={sound.pageUrl || undefined}
          target="_blank"
          rel="noreferrer"
          aria-label={`前往 ${sound.originLabel} 试听 ${sound.title}`}
          onClick={(event) => event.stopPropagation()}
        >
          <ExternalLink size={17} />
        </a>
      )}
      <div className="sound-main">
        <div className="sound-title-row">
          <h3 title={sound.titleZh || sound.title}>{sound.titleZh || sound.title}</h3>
          {showActive && playing ? <span className="sound-eq" aria-hidden="true"><i /><i /><i /></span> : null}
        </div>
        <p className="sound-sub">{[sound.titleZh ? sound.title : "", sound.description || (sound.titleZh ? sound.author : "")].filter(Boolean).join(" · ") || sound.originLabel}</p>
        <div className="sound-meta">
          <span className="category-pill">{sound.categoryLabel || sound.originLabel}</span>
          <span className="sound-duration">{formatDuration(sound.durationSeconds)}</span>
          <span className={`sound-license ${sound.license === "待核验" ? "is-warn" : ""}`}>
            {sound.license === "待核验" ? <TriangleAlert size={11} /> : null}
            {licenseLabel(sound)}
          </span>
        </div>
        {active ? (
          <div className="sound-progress" aria-hidden="true"><i style={{ width: `${Math.max(2, Math.min(100, progress * 100))}%` }} /></div>
        ) : null}
      </div>
    </article>
  );
}

export function SoundsPage() {
  const [scope, setScope] = useState<Scope>("local");
  const [category, setCategory] = useState("");
  const [origin, setOrigin] = useState("");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounced(query, 260);
  const [facets, setFacets] = useState<SoundFacets | null>(null);
  const [items, setItems] = useState<SoundAsset[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [detail, setDetail] = useState<SoundAsset | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [playingId, setPlayingId] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const originRef = useRef<HTMLElement | null>(null);
  const requestRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { toast } = useToast();
  const limit = 48;

  const ensureAudio = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = "auto";
      audio.addEventListener("timeupdate", () => {
        if (audio.duration && Number.isFinite(audio.duration)) setProgress(audio.currentTime / audio.duration);
      });
      audio.addEventListener("play", () => setIsPlaying(true));
      audio.addEventListener("pause", () => setIsPlaying(false));
      audio.addEventListener("ended", () => {
        setPlayingId("");
        setIsPlaying(false);
        setProgress(0);
      });
      audio.addEventListener("error", () => {
        if (audio.src) {
          setPlayingId("");
          setIsPlaying(false);
          setProgress(0);
        }
      });
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  const stopAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    setPlayingId("");
    setIsPlaying(false);
    setProgress(0);
  }, []);

  useEffect(() => () => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.src = "";
    }
    audioRef.current = null;
  }, []);

  const toggleSound = useCallback(async (sound: SoundAsset) => {
    const src = sound.local ? sound.fileUrl : sound.previewUrl;
    if (!src) {
      if (sound.pageUrl) window.open(sound.pageUrl, "_blank", "noopener,noreferrer");
      return;
    }
    const audio = ensureAudio();
    if (playingId === sound.id) {
      if (audio.paused) {
        try {
          await audio.play();
        } catch {
          toast("试听加载失败，可打开原站试听", "error");
        }
      } else {
        audio.pause();
      }
      return;
    }
    audio.pause();
    audio.src = src;
    audio.currentTime = 0;
    setProgress(0);
    setPlayingId(sound.id);
    try {
      await audio.play();
    } catch {
      setPlayingId("");
      setIsPlaying(false);
      toast("试听加载失败，可打开原站试听", "error");
    }
  }, [ensureAudio, playingId, toast]);

  useEffect(() => {
    api.sounds.facets().then(setFacets).catch(() => undefined);
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.closest(".filter-dropdown")) setOpenFilter(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await api.sounds.search({
          q: debouncedQuery,
          scope,
          origin: scope === "local" ? "" : origin,
          category: scope === "online" ? "" : category,
          limit,
          offset: 0,
        });
        if (!alive) return;
        setItems(response.items);
        setTotal(response.total);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "加载音效失败");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [debouncedQuery, scope, origin, category, refreshTick]);

  const loadMore = async () => {
    if (loadingMore || items.length >= total) return;
    const requestId = ++requestRef.current;
    setLoadingMore(true);
    try {
      const response = await api.sounds.search({
        q: debouncedQuery,
        scope,
        origin: scope === "local" ? "" : origin,
        category: scope === "online" ? "" : category,
        limit,
        offset: items.length,
      });
      if (requestId === requestRef.current) {
        setItems((current) => [...current, ...response.items.filter((item) => !current.some((old) => old.id === item.id))]);
        setTotal(response.total);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "加载更多失败", "error");
    } finally {
      setLoadingMore(false);
    }
  };

  const openDetail = async (sound: SoundAsset, trigger: HTMLElement) => {
    originRef.current = trigger;
    setDetail(sound);
    setDetailLoading(true);
    try {
      const full = await api.sounds.detail(sound.id);
      setDetail(full);
    } catch (err) {
      toast(err instanceof Error ? err.message : "加载详情失败", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const changeScope = (next: Scope) => {
    setScope(next);
    stopAudio();
    if (next === "online") setCategory("");
    if (next === "local") setOrigin("");
    if (next === "online" && origin === "local") setOrigin("");
  };

  const categoryOptions = useMemo<MotionFilterOption[]>(() => {
    if (!facets) return [];
    return facets.categories.map((entry) => ({ value: entry.key, label: entry.label }));
  }, [facets]);

  const originOptions = useMemo<MotionFilterOption[]>(() => {
    if (!facets) return [];
    return facets.origins
      .filter((entry) => (scope === "local" ? entry.key === "local" : scope === "online" ? entry.key !== "local" : true))
      .map((entry) => ({ value: entry.key, label: entry.label }));
  }, [facets, scope]);

  const activeFilterCount = [
    query.trim(),
    scope !== "local" ? scope : "",
    origin,
    category,
  ].filter(Boolean).length;
  const clearFilters = () => {
    stopAudio();
    setQuery("");
    setOrigin("");
    setCategory("");
    setScope("local");
    setOpenFilter(null);
  };

  const scopeItems = useMemo(
    () => [
      { value: "local" as const, label: "本地可试听", count: facets?.local ?? 0, apiLabel: "本地可试听" },
      { value: "online" as const, label: "外站索引", count: facets?.online ?? 0, apiLabel: "外站索引" },
      { value: "all" as const, label: "全部", count: facets?.total ?? 0, apiLabel: "全部" },
    ],
    [facets],
  );

  const detailActive = detail ? playingId === detail.id : false;
  const detailPlaying = detailActive && isPlaying;

  return (
    <div className="page sounds-page">
      <header className="page-head">
        <div><h1>音效</h1></div>
        <div className="head-actions">
          <span className="catalog-count"><AudioLines size={15} /> {facets ? `${facets.total} 条` : "加载中"}</span>
        </div>
      </header>

      <section className="motion-discovery">
        <LibrarySearch
          value={query}
          onChange={setQuery}
          placeholder="搜索音效，比如 快门、转场、打字机、界面提示"
          ariaLabel="搜索音效"
          suggestions={SEARCH_SUGGESTIONS}
          categories={categoryOptions.slice(0, 8)}
          activeCategory={category}
          onPickCategory={(value) => {
            setCategory(value);
            if (scope === "online") setScope("local");
          }}
          onOpenChange={() => setOpenFilter(null)}
          footer="本地 160 条可直接试听 · 外站索引跳转原站获取"
        />

        <div className="motion-toolbar-row">
          <MotionNavPill
            className="category-switch"
            ariaLabel="音效范围"
            value={scope}
            onChange={changeScope}
            items={scopeItems.map((entry) => ({
              value: entry.value,
              label: entry.apiLabel,
              content: <>{entry.label} <span>{entry.count || "—"}</span></>,
            }))}
          />
          <div className="motion-filter-group">
            {scope !== "online" && categoryOptions.length > 1 ? (
              <MotionFilterDropdown
                label="分类"
                hint="按声音材质与使用场景筛选本地音效"
                value={category}
                options={[{ value: "", label: "全部分类" }, ...categoryOptions]}
                open={openFilter === "category"}
                onToggle={() => setOpenFilter((current) => (current === "category" ? null : "category"))}
                onClose={() => setOpenFilter(null)}
                onChange={setCategory}
              />
            ) : null}
            {scope !== "local" && originOptions.length > 1 ? (
              <MotionFilterDropdown
                label="来源"
                hint="按音效索引来源筛选"
                value={origin}
                options={[{ value: "", label: "全部来源" }, ...originOptions]}
                open={openFilter === "origin"}
                align="right"
                onToggle={() => setOpenFilter((current) => (current === "origin" ? null : "origin"))}
                onClose={() => setOpenFilter(null)}
                onChange={setOrigin}
              />
            ) : null}
          </div>
          <div className="motion-toolbar-end">
            {activeFilterCount > 0 ? (
              <button type="button" className="filter-reset" onClick={clearFilters}><X size={13} /> 重置</button>
            ) : null}
            <span className="library-total" aria-live="polite">
              <strong>{loading ? "—" : total.toLocaleString("zh-CN")}</strong><span>条</span>
            </span>
          </div>
        </div>
      </section>

      <div className="motion-results-stage">
        {error ? (
          <div className="inline-error"><strong>无法加载音效</strong><span>{error}</span><button className="btn secondary" type="button" onClick={() => setRefreshTick((value) => value + 1)}>重试</button></div>
        ) : null}
        {loading ? (
          <div className="sound-grid">
            {Array.from({ length: 8 }).map((_, index) => (
              <div className="sound-card skeleton-card" key={index}>
                <span className="skeleton-circle shimmer" />
                <div className="skeleton-lines"><i className="shimmer" /><i className="short shimmer" /></div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="empty-panel">
            <span className="empty-icon"><AudioLines size={26} /></span>
            <h3>无匹配音效</h3>
            <div className="empty-actions">
              {activeFilterCount > 0 ? <button className="btn secondary" type="button" onClick={clearFilters}>清除筛选</button> : null}
            </div>
          </div>
        ) : (
          <>
            <MotionStagger className="sound-grid">
              {items.map((sound) => (
                <SoundCard
                  key={sound.id}
                  sound={sound}
                  active={playingId === sound.id}
                  playing={playingId === sound.id && isPlaying}
                  progress={playingId === sound.id ? progress : 0}
                  onToggle={(item) => void toggleSound(item)}
                  onOpen={(item, trigger) => void openDetail(item, trigger)}
                />
              ))}
            </MotionStagger>
            {items.length < total ? (
              <div className="load-more-row">
                <button className="btn secondary" type="button" onClick={() => void loadMore()} disabled={loadingMore}>
                  {loadingMore ? <LoaderCircle className="spin" size={15} /> : null}
                  {loadingMore ? "加载中" : `加载更多 · 还剩 ${total - items.length} 条`}
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>

      <Drawer open={Boolean(detail)} onClose={() => setDetail(null)} width="wide" originRef={originRef}>
        {detail ? (
          <DetailLayout
            header={(
              <div className="detail-heading">
                <h2>{detail.titleZh || detail.title}</h2>
                <div className="detail-badges">
                  <span className={`source-badge ${detail.local ? "source-remocn" : "source-effects"}`}>{detail.local ? "本地可试听" : detail.originLabel}</span>
                  {detail.categoryLabel ? <span className="category-pill">{detail.categoryLabel}</span> : null}
                  {detail.license === "待核验" ? <span className="candidate-chip sound-warn-chip"><TriangleAlert size={11} /> 许可待核验</span> : null}
                  {detailLoading ? <LoaderCircle className="spin" size={14} /> : null}
                  <span className="detail-id"><code>{detail.id}</code></span>
                </div>
              </div>
            )}
            media={(
              <div className={`sound-stage ${detailActive ? "is-active" : ""}`}>
                <button
                  type="button"
                  className="sound-stage-play"
                  aria-label={detailPlaying ? "暂停试听" : "播放试听"}
                  onClick={() => void toggleSound(detail)}
                >
                  {detailPlaying ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" />}
                </button>
                <div className="sound-stage-copy">
                  <strong>{detail.titleZh || detail.title}</strong>
                  <span>{detail.titleZh ? detail.title : detail.author || detail.originLabel}</span>
                </div>
                <div className="sound-stage-track">
                  <i style={{ width: `${detailActive && isPlaying ? Math.max(2, progress * 100) : 0}%` }} />
                </div>
                <div className="sound-stage-time">
                  <span>{detailActive && isPlaying ? formatDuration((detail.durationSeconds || 0) * progress) : "0.0s"}</span>
                  <span>{formatDuration(detail.durationSeconds)}</span>
                </div>
              </div>
            )}
          >
            {detail.description ? <p className="detail-lead" data-detail-item>{detail.description}</p> : null}
            <div className="detail-actions" data-detail-item>
              {detail.pageUrl ? (
                <a className="btn secondary" href={detail.pageUrl} target="_blank" rel="noreferrer">
                  {detail.local ? "原始音频地址" : "前往原站试听"} <ArrowUpRight size={14} />
                </a>
              ) : null}
              {detail.licenseUrl ? (
                <a className="btn secondary" href={detail.licenseUrl} target="_blank" rel="noreferrer">
                  许可说明 <ArrowUpRight size={14} />
                </a>
              ) : null}
            </div>

            <div className="detail-facts" data-detail-item>
              <div><span>来源</span><strong>{detail.originLabel}</strong></div>
              <div><span>分类</span><strong>{detail.categoryLabel || "—"}</strong></div>
              <div><span>时长</span><strong>{formatDuration(detail.durationSeconds)}</strong></div>
              <div><span>许可</span><strong>{licenseLabel(detail)}</strong></div>
              <div><span>作者</span><strong>{detail.author || "—"}</strong></div>
              <div><span>文件</span><strong>{detail.local ? "已固定到本机" : "外站索引"}</strong></div>
            </div>

            {detail.local ? (
              <section className="detail-block" data-detail-item>
                <h4>本地文件</h4>
                <div className="detail-block-body">
                  <code className="sound-file-path">{detail.fileUrl}</code>
                  {detail.sha256 ? <code className="detail-checksum" title={detail.sha256}>SHA-256 {detail.sha256.slice(0, 16)}…</code> : null}
                </div>
              </section>
            ) : null}

            {detail.previewUrl && !detail.local ? (
              <section className="detail-block" data-detail-item>
                <h4>原站试听</h4>
                <div className="detail-block-body">
                  <p>该条目只保存了原站链接，音频不随本库分发。</p>
                  <p><a href={detail.previewUrl} target="_blank" rel="noreferrer">打开试听地址 <ArrowUpRight size={12} /></a></p>
                </div>
              </section>
            ) : null}

            <section className="detail-block" data-detail-item>
              <h4>署名与许可</h4>
              <div className="detail-block-body">
                <p>{[detail.author, detail.credit].filter(Boolean).join(" · ") || "见原站条目"}</p>
                <p>{detail.license === "待核验" ? "这条音效的原始出处与许可尚未核实，正式使用前请先确认。" : `${licenseLabel(detail)}${detail.licenseUrl ? "" : " · 许可见原站"}`}</p>
              </div>
            </section>

            {detail.tags.length > 0 ? (
              <div className="tag-row" data-detail-item>{detail.tags.map((tag) => <span className="tag-chip" key={tag}>{tag}</span>)}</div>
            ) : null}
          </DetailLayout>
        ) : null}
      </Drawer>
    </div>
  );
}

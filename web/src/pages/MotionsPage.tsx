import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { animate, createSpring, createTimeline, stagger } from "animejs";
import {
  ArrowUpRight,
  Check,
  CirclePlus,
  Copy,
  FolderCheck,
  FlaskConical,
  Layers3,
  LoaderCircle,
  MinusCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { api, notifyDataChanged } from "../api";
import { playBookmarkBurst } from "../components/BookmarkBurst";
import { DetailLayout } from "../components/DetailLayout";
import { Drawer } from "../components/Drawer";
import { MotionFilterDropdown, type MotionFilterOption } from "../components/MotionFilterDropdown";
import { MotionNavPill } from "../components/MotionNavPill";
import { MotionStagger } from "../components/MotionStagger";
import { MotionPreview } from "../components/MotionPreview";
import { useToast } from "../components/Toast";
import { clearMotionStyles, prefersReducedMotion } from "../motion";
import { MOTION_TOKENS } from "../motionTokens";
import type { Motion, MotionFacets, SyncState } from "../types";
import { formatDuration, sourceLabel, useDebounced } from "../utils";

type StatusFilter = "all" | "candidate" | "adopted";
type FilterKey = "source" | "category" | "vibe";
type SearchAnimation = ReturnType<typeof createTimeline>;

const SEARCH_SUGGESTIONS = [
  "文字从模糊变清晰",
  "镜头推近转场",
  "卡片翻面展开",
  "数据图表增长",
  "粒子消散",
  "Logo 描边出现",
] as const;

const VIBE_ORDER = ["premium", "tech", "clean", "playful", "editorial", "cinematic", "social", "motion-graphics"] as const;
const VIBE_LABELS: Record<string, string> = {
  premium: "高级质感",
  tech: "科技理性",
  clean: "干净克制",
  playful: "俏皮活力",
  editorial: "编辑设计",
  cinematic: "电影感",
  social: "社媒传播",
  "motion-graphics": "动态图形",
};

const RUNTIME_LABELS: Record<string, string> = {
  runnable: "可渲染",
  reference_only: "仅参考",
  incompatible: "不兼容",
  unverified: "待审计",
};

function SourceBadge({ source }: { source: string }) {
  return <span className={`source-badge source-${source}`}>{sourceLabel(source)}</span>;
}

function MotionCard({
  motion,
  busy,
  onOpen,
  onToggleAdopt,
}: {
  motion: Motion;
  busy: boolean;
  onOpen: (motion: Motion, origin: HTMLElement) => void;
  onToggleAdopt: (motion: Motion, trigger: HTMLButtonElement) => void;
}) {
  const adopted = motion.status === "adopted";
  const canAdopt =
    adopted ||
    (motion.runtimeStatus === "runnable" && Boolean(motion.smokeRenderedAt));
  return (
    <article
      className={`motion-card ${adopted ? "is-adopted" : ""}`}
      tabIndex={0}
      role="button"
      onClick={(event) => onOpen(motion, event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          onOpen(motion, event.currentTarget);
        }
      }}
    >
      <div className="motion-thumb">
        <MotionPreview motion={motion} />
        <div className="thumb-top">
          <SourceBadge source={motion.source} />
          {adopted ? <span className="adopted-chip"><Check size={12} /> 已收录</span> : null}
          <span className={`runtime-chip status-${motion.runtimeStatus}`}>
            {RUNTIME_LABELS[motion.runtimeStatus] || motion.runtimeStatus}
          </span>
        </div>
        {motion.durationSeconds ? <span className="duration-chip">{formatDuration(motion.durationSeconds)}</span> : null}
        {motion.previewKind === "video" ? <span className="play-hint">悬停播放</span> : null}
      </div>
      <div className="motion-body">
        <div className="motion-title-row">
          <h3 title={motion.title}>{motion.title}</h3>
        </div>
        <p className="motion-summary">{motion.looksLike || motion.summary || "暂无描述"}</p>
        <div className="motion-foot">
          <div className="motion-meta">
            <span className="category-pill">{motion.categoryLabel || motion.category}</span>
            {motion.vibe ? <span className="meta-text">{motion.vibe}</span> : null}
          </div>
          <button
            type="button"
            className={`quick-adopt ${adopted ? "adopted" : ""}`}
            disabled={busy || !canAdopt}
            title={
              adopted
                ? "从正式库移除"
                : canAdopt
                  ? "收录到正式库"
                  : "候选素材需先通过冒烟渲染"
            }
            onClick={(event) => {
              event.stopPropagation();
              onToggleAdopt(motion, event.currentTarget);
            }}
          >
            {busy ? <LoaderCircle className="spin" size={15} /> : adopted ? <Check size={15} /> : <CirclePlus size={16} />}
          </button>
        </div>
      </div>
    </article>
  );
}

function DetailBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="detail-block" data-detail-item>
      <h4>{title}</h4>
      <div className="detail-block-body">{children}</div>
    </section>
  );
}

export function MotionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get("status");
  const [status, setStatusState] = useState<StatusFilter>(
    initialStatus === "adopted" || initialStatus === "candidate" ? initialStatus : "all",
  );
  const [source, setSource] = useState("");
  const [category, setCategory] = useState("");
  const [vibe, setVibe] = useState("");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounced(query, 300);
  const [facets, setFacets] = useState<MotionFacets | null>(null);
  const [items, setItems] = useState<Motion[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<Motion | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [smokeBusy, setSmokeBusy] = useState(false);
  const [sync, setSync] = useState<SyncState | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [openFilter, setOpenFilter] = useState<FilterKey | null>(null);
  const { toast } = useToast();
  const listRequest = useRef(0);
  const detailOriginRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchPopoverRef = useRef<HTMLDivElement>(null);
  const searchTimelineRef = useRef<SearchAnimation | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const resultsAnimRef = useRef<ReturnType<typeof animate> | null>(null);
  const limit = 24;

  const playStatusContent = useCallback(() => {
    const stage = resultsRef.current;
    if (!stage || prefersReducedMotion()) return;
    resultsAnimRef.current?.cancel();
    resultsAnimRef.current = animate(stage, {
      opacity: [0.35, 1],
      y: [8, 0],
      duration: 260,
      ease: "outCubic",
      onComplete: () => {
        stage.style.removeProperty("opacity");
        stage.style.removeProperty("transform");
        resultsAnimRef.current = null;
      },
    });
  }, []);

  useEffect(() => () => {
    resultsAnimRef.current?.cancel();
    resultsAnimRef.current = null;
  }, []);

  const setStatus = (next: StatusFilter) => {
    if (next !== status) playStatusContent();
    setStatusState(next);
    const params = new URLSearchParams(searchParams);
    if (next === "all") params.delete("status");
    else params.set("status", next);
    setSearchParams(params, { replace: true });
  };

  const refreshFacets = useCallback(async () => {
    try {
      setFacets(await api.motions.facets());
    } catch {
      // The list error state is sufficient for connectivity failures.
    }
  }, []);

  useEffect(() => {
    void refreshFacets();
    api.motions.syncStatus().then(setSync).catch(() => undefined);
  }, [refreshFacets]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.closest(".motion-search-dock")) setSearchOpen(false);
      if (!target.closest(".filter-dropdown")) setOpenFilter(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (document.activeElement === searchInputRef.current) searchInputRef.current?.blur();
        setSearchOpen(false);
        setOpenFilter(null);
        return;
      }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.matches("input, textarea, select") || target.isContentEditable)) return;
      if (document.querySelector(".drawer-layer, .modal-layer, .command-layer")) return;
      event.preventDefault();
      searchInputRef.current?.focus();
      setOpenFilter(null);
      setSearchOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useLayoutEffect(() => {
    if (!searchOpen) return;
    const panel = searchPopoverRef.current;
    if (!panel) return;
    searchTimelineRef.current?.cancel();
    const sections = Array.from(panel.querySelectorAll<HTMLElement>("[data-search-section]"));
    const chips = Array.from(panel.querySelectorAll<HTMLElement>("[data-search-chip]"));

    if (prefersReducedMotion()) {
      clearMotionStyles([panel, ...sections, ...chips]);
      return;
    }

    panel.style.opacity = "0";
    panel.style.transform = "translateY(-12px) scale(0.98)";
    sections.forEach((section) => {
      section.style.opacity = "0";
      section.style.transform = "scale(0.98)";
    });
    chips.forEach((chip) => {
      chip.style.opacity = "0";
      chip.style.transform = "scale(0.96)";
    });

    const timeline = createTimeline();
    timeline.add(
      panel,
      {
        opacity: [0, 1],
        y: [-12, 0],
        scale: [0.98, 1],
        ease: createSpring(MOTION_TOKENS.surfaceSpring),
      },
      0,
    );
    if (sections.length) {
      timeline.add(
        sections,
        { opacity: [0, 1], scale: [0.98, 1], delay: stagger(36), duration: 220, ease: "outCubic" },
        45,
      );
    }
    if (chips.length) {
      const step = Math.min(24, 320 / Math.max(1, chips.length - 1));
      timeline.add(
        chips,
        {
          opacity: [0, 1],
          scale: [0.96, 1],
          delay: stagger(step),
          duration: 220,
          ease: "outCubic",
        },
        85,
      );
    }
    searchTimelineRef.current = timeline;
    return () => {
      timeline.cancel();
      if (searchTimelineRef.current === timeline) searchTimelineRef.current = null;
    };
  }, [searchOpen]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await api.motions.search({
          q: debouncedQuery,
          source,
          category,
          status,
          vibe,
          limit,
          offset: 0,
        });
        if (!alive) return;
        setItems(response.items);
        setTotal(response.total);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "加载动效失败");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [debouncedQuery, source, category, status, vibe, refreshTick]);

  useEffect(() => {
    if (!sync?.running) return;
    const timer = window.setInterval(async () => {
      try {
        const next = await api.motions.syncStatus();
        setSync(next);
        if (!next.running) {
          window.clearInterval(timer);
          await refreshFacets();
          setRefreshTick((value) => value + 1);
          notifyDataChanged();
          if (next.stage === "done") toast("同步完成", "success");
          else if (next.error) toast(`同步失败：${next.error}`, "error");
        }
      } catch {
        // Keep polling on transient errors.
      }
    }, 1200);
    return () => window.clearInterval(timer);
  }, [sync?.running, refreshFacets, toast]);

  const handleSync = async () => {
    try {
      const response = await api.motions.triggerSync();
      setSync(response.sync);
      toast("开始同步", "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "无法开始同步", "error");
    }
  };

  const copyPrompt = async (text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast("已复制提示词", "success");
    } catch {
      toast("复制失败", "error");
    }
  };

  const openDetail = async (motion: Motion, origin: HTMLElement) => {
    detailOriginRef.current = origin;
    setDetail(motion);
    setDetailLoading(true);
    try {
      const full = await api.motions.detail(motion.id);
      setDetail(full);
    } catch (err) {
      toast(err instanceof Error ? err.message : "加载详情失败", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleAdopt = async (motion: Motion, trigger?: HTMLElement | null) => {
    if (busyId) return;
    const adopted = motion.status === "adopted";
    setBusyId(motion.id);
    try {
      const updated = adopted ? await api.motions.unadopt(motion.id) : await api.motions.adopt(motion.id);
      setItems((current) => current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
      setDetail((current) => (current?.id === updated.id ? updated : current));
      if (!adopted) {
        window.requestAnimationFrame(() => playBookmarkBurst(trigger ?? null));
      }
      toast(adopted ? `已移除：${updated.title}` : `已收录：${updated.title}`, "success");
      await refreshFacets();
      notifyDataChanged();
      setRefreshTick((value) => value + 1);
    } catch (err) {
      toast(err instanceof Error ? err.message : "操作失败", "error");
    } finally {
      setBusyId("");
    }
  };

  const auditRuntime = async (motion: Motion) => {
    if (busyId) return;
    setBusyId(motion.id);
    try {
      const updated = await api.motions.auditRuntime(motion.id);
      setItems((current) =>
        current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      );
      setDetail((current) => (current?.id === updated.id ? updated : current));
      toast(
        `运行审计：${RUNTIME_LABELS[updated.runtimeStatus] || updated.runtimeStatus}`,
        "success",
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : "运行审计失败", "error");
    } finally {
      setBusyId("");
    }
  };

  const smokeRender = async (motion: Motion) => {
    if (smokeBusy) return;
    setSmokeBusy(true);
    try {
      const response = await api.motions.smokeRender(motion.id);
      const updated = response.motion;
      setItems((current) =>
        current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      );
      setDetail(updated);
      toast(
        `冒烟渲染通过：${response.smoke.width}×${response.smoke.height} · ${response.smoke.fps} fps`,
        "success",
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : "冒烟渲染失败", "error");
    } finally {
      setSmokeBusy(false);
    }
  };

  const loadMore = async () => {
    if (loadingMore || items.length >= total) return;
    const requestId = ++listRequest.current;
    setLoadingMore(true);
    try {
      const response = await api.motions.search({
        q: debouncedQuery,
        source,
        category,
        status,
        vibe,
        limit,
        offset: items.length,
      });
      if (requestId === listRequest.current) {
        setItems((current) => [...current, ...response.items.filter((item) => !current.some((old) => old.id === item.id))]);
        setTotal(response.total);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "加载更多失败", "error");
    } finally {
      setLoadingMore(false);
    }
  };

  const categoryOptions = useMemo<MotionFilterOption[]>(() => {
    if (!facets) return [];
    const grouped = new Map<string, MotionFilterOption>();
    for (const entry of facets.categories) {
      if (source && entry.source !== source) continue;
      const current = grouped.get(entry.key);
      if (current) current.count = (current.count ?? 0) + entry.count;
      else grouped.set(entry.key, { value: entry.key, label: entry.label, count: entry.count });
    }
    return Array.from(grouped.values()).sort(
      (left, right) => (right.count ?? 0) - (left.count ?? 0) || left.label.localeCompare(right.label, "zh-CN"),
    );
  }, [facets, source]);

  const sourceFilterOptions = useMemo<MotionFilterOption[]>(() => [
    { value: "", label: "全部来源" },
    ...(facets?.sources.map((entry) => ({
      value: entry.key,
      label: sourceLabel(entry.key),
    })) ?? []),
  ], [facets]);

  const categoryFilterOptions = useMemo<MotionFilterOption[]>(() => [
    { value: "", label: "全部分类" },
    ...categoryOptions.map((entry) => ({ value: entry.value, label: entry.label })),
  ], [categoryOptions]);

  const vibeFilterOptions = useMemo<MotionFilterOption[]>(() => {
    const counts = new Map((facets?.vibes ?? []).map((entry) => [entry.key, entry.count]));
    return [
      { value: "", label: "全部气质" },
      ...VIBE_ORDER.filter((key) => counts.has(key)).map((key) => ({
        value: key,
        label: VIBE_LABELS[key] ?? key,
      })),
    ];
  }, [facets]);

  const quickCategories = categoryOptions.slice(0, 8);
  const activeFilterCount = [source, category, vibe, query.trim(), status !== "all" ? status : ""].filter(Boolean).length;
  const clearFilters = () => {
    setQuery("");
    setSource("");
    setCategory("");
    setVibe("");
    setStatus("all");
    setSearchOpen(false);
    setOpenFilter(null);
    searchInputRef.current?.blur();
  };

  return (
    <div className="page motions-page">
      <header className="page-head">
        <div>
          <h1>动效素材库</h1>
        </div>
        <div className="head-actions">
          <span className="catalog-count"><Layers3 size={15} /> {facets ? `${facets.adopted} 已收录 / ${facets.total} 已索引` : "加载中"}</span>
          <button className="btn secondary" type="button" onClick={handleSync} disabled={Boolean(sync?.running)}>
            {sync?.running ? <LoaderCircle className="spin" size={15} /> : <RefreshCw size={15} />}
            {sync?.running ? "同步中" : "同步上游"}
          </button>
        </div>
      </header>

      {sync?.running ? (
        <div className="sync-banner">
          <div className="sync-copy"><LoaderCircle className="spin" size={16} /><span>{sync.message || "正在同步上游"}</span><strong>{Math.round((sync.progress || 0) * 100)}%</strong></div>
          <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.max(2, (sync.progress || 0) * 100)}%` }} /></div>
        </div>
      ) : null}

      <section className="motion-discovery">
        <div className={`motion-search-dock ${searchOpen ? "is-open" : ""}`}>
          <div className="motion-search-field" onClick={() => setSearchOpen(true)}>
            <Search size={20} aria-hidden="true" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => {
                setOpenFilter(null);
                setSearchOpen(true);
              }}
              placeholder="搜索动效、动作描述或使用场景"
              aria-label="搜索动效素材"
              aria-expanded={searchOpen}
              aria-controls="motion-search-popover"
            />
            {query ? (
              <button
                type="button"
                className="motion-search-clear"
                onClick={() => {
                  setQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label="清空搜索"
              >
                <X size={16} />
              </button>
            ) : (
              <kbd className="motion-search-key">/</kbd>
            )}
          </div>

          {searchOpen ? (
            <div ref={searchPopoverRef} id="motion-search-popover" className="motion-search-popover">
              <div className="search-popover-section" data-search-section>
                <div className="search-popover-label">
                  <span>{query.trim() ? "继续缩小范围" : "你可以这样搜"}</span>
                </div>
                <div className="search-chip-row">
                  {SEARCH_SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      data-search-chip
                      className={`search-suggestion-chip ${query === suggestion ? "is-selected" : ""}`}
                      onClick={() => {
                        setQuery(suggestion);
                        setSearchOpen(false);
                        searchInputRef.current?.blur();
                      }}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>

              <div className="search-popover-section" data-search-section>
                <div className="search-popover-label">
                  <span>按分类快速定位</span>
                </div>
                <div className="search-chip-row">
                  {quickCategories.length > 0 ? quickCategories.map((entry) => (
                    <button
                      key={entry.value}
                      type="button"
                      data-search-chip
                      className={`search-suggestion-chip search-category-chip ${category === entry.value ? "is-selected" : ""}`}
                      onClick={() => {
                        setCategory(entry.value);
                        setSearchOpen(false);
                        searchInputRef.current?.blur();
                      }}
                    >
                      <span>{entry.label}</span>
                    </button>
                  )) : <span className="search-popover-empty">正在读取分类目录...</span>}
                </div>
              </div>

              <div className="search-popover-footer">
                <span>本机语义检索 · 可直接描述动作、节奏或使用场景</span>
                <kbd>Esc</kbd>
              </div>
            </div>
          ) : null}
        </div>

        <div className="motion-toolbar-row">
          <MotionNavPill
            className="category-switch"
            ariaLabel="素材状态"
            value={status}
            onChange={setStatus}
            items={[
              {
                value: "all",
                label: "全部素材",
                content: <>全部素材 <span>{facets?.total ?? "—"}</span></>,
              },
              {
                value: "candidate",
                label: "候选池",
                content: <>候选池 <span>{facets?.candidate ?? "—"}</span></>,
              },
              {
                value: "adopted",
                label: "正式库",
                content: <>正式库 <span>{facets?.adopted ?? "—"}</span></>,
              },
            ]}
          />

          <div className="motion-filter-group">
            <MotionFilterDropdown
              label="来源"
              hint="按上游素材库筛选"
              value={source}
              options={sourceFilterOptions}
              open={openFilter === "source"}
              onToggle={() => {
                setSearchOpen(false);
                setOpenFilter((current) => current === "source" ? null : "source");
              }}
              onClose={() => setOpenFilter(null)}
              onChange={(next) => {
                setSource(next);
                setCategory("");
              }}
            />
            <MotionFilterDropdown
              label="分类"
              hint="按动效类型或画面用途筛选"
              value={category}
              options={categoryFilterOptions}
              open={openFilter === "category"}
              onToggle={() => {
                setSearchOpen(false);
                setOpenFilter((current) => current === "category" ? null : "category");
              }}
              onClose={() => setOpenFilter(null)}
              onChange={setCategory}
            />
            <MotionFilterDropdown
              label="气质"
              hint="按整体节奏与视觉气质筛选"
              value={vibe}
              options={vibeFilterOptions}
              open={openFilter === "vibe"}
              align="right"
              onToggle={() => {
                setSearchOpen(false);
                setOpenFilter((current) => current === "vibe" ? null : "vibe");
              }}
              onClose={() => setOpenFilter(null)}
              onChange={setVibe}
            />
          </div>

          <div className="motion-toolbar-end">
            {activeFilterCount > 0 ? (
              <button type="button" className="filter-reset" onClick={clearFilters}>
                <X size={13} /> 重置
              </button>
            ) : null}
            <span className="library-total" aria-live="polite">
              <strong>{loading ? "—" : total.toLocaleString("zh-CN")}</strong>
              <span>条</span>
            </span>
          </div>
        </div>
      </section>

      <div ref={resultsRef} className="motion-results-stage">
        {error ? (
          <div className="inline-error"><strong>无法加载素材</strong><span>{error}</span><button className="btn secondary" type="button" onClick={() => setRefreshTick((value) => value + 1)}>重试</button></div>
        ) : null}

        {loading ? (
          <div className="motion-grid">
            {Array.from({ length: 8 }).map((_, index) => <div className="motion-card skeleton-card" key={index}><div className="skeleton-thumb shimmer" /><div className="skeleton-lines"><i className="shimmer" /><i className="short shimmer" /><i className="shimmer" /></div></div>)}
          </div>
        ) : items.length === 0 ? (
          <div className="empty-panel">
            <span className="empty-icon"><Layers3 size={26} /></span>
            <h3>{status === "adopted" && !query && !source && !category ? "正式库为空" : "无匹配素材"}</h3>
            <div className="empty-actions">
              {status === "adopted" ? <button className="btn primary" type="button" onClick={() => setStatus("candidate")}>去候选池</button> : null}
              {activeFilterCount > 0 ? <button className="btn secondary" type="button" onClick={clearFilters}>清除筛选</button> : null}
            </div>
          </div>
        ) : (
          <>
            <MotionStagger className="motion-grid">
              {items.map((motion) => (
                <MotionCard
                  key={motion.id}
                  motion={motion}
                  busy={busyId === motion.id}
                  onOpen={(item, origin) => void openDetail(item, origin)}
                  onToggleAdopt={(item, trigger) => void toggleAdopt(item, trigger)}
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
                <h2>{detail.title}</h2>
                <div className="detail-badges">
                  <SourceBadge source={detail.source} />
                  <span className="category-pill">{detail.categoryLabel || detail.category}</span>
                  {detail.status === "adopted" ? <span className="adopted-chip"><Check size={12} /> 正式库</span> : <span className="candidate-chip">候选素材</span>}
                  {detailLoading ? <LoaderCircle className="spin" size={14} /> : null}
                  <span className="detail-id"><code>{detail.id}</code></span>
                </div>
              </div>
            )}
            media={(
              <div className="detail-preview">
                <MotionPreview motion={detail} controls autoPlay className="detail-media" />
              </div>
            )}
          >
            {detail.looksLike || detail.summary ? (
              <p className="detail-lead" data-detail-item>{detail.looksLike || detail.summary}</p>
            ) : null}
            <div className="detail-actions" data-detail-item>
              <button
                className={`btn ${detail.status === "adopted" ? "secondary danger-text" : "primary"}`}
                type="button"
                onClick={(event) => void toggleAdopt(detail, event.currentTarget)}
                disabled={
                  busyId === detail.id ||
                  (detail.status !== "adopted" &&
                    (detail.runtimeStatus !== "runnable" || !detail.smokeRenderedAt))
                }
                title={
                  detail.status !== "adopted" &&
                  (detail.runtimeStatus !== "runnable" || !detail.smokeRenderedAt)
                    ? "候选素材需先通过冒烟渲染"
                    : undefined
                }
              >
                {busyId === detail.id
                  ? <LoaderCircle className="spin" size={15} />
                  : detail.status === "adopted"
                    ? <MinusCircle size={15} />
                    : <CirclePlus size={16} />}
                <span>
                  {detail.status === "adopted"
                    ? "从正式库移除"
                    : detail.runtimeStatus === "runnable" && detail.smokeRenderedAt
                      ? "收录到本地正式库"
                      : "先完成冒烟渲染"}
                </span>
              </button>
              {detail.prompt ? (
                <button className="btn secondary" type="button" onClick={() => void copyPrompt(detail.prompt || "")}>
                  <Copy size={14} /> 复制提示词
                </button>
              ) : null}
              {detail.docsUrl ? <a className="btn secondary" href={detail.docsUrl} target="_blank" rel="noreferrer">查看上游文档 <ArrowUpRight size={14} /></a> : null}
              {detail.status === "adopted" ? (
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => void auditRuntime(detail)}
                  disabled={busyId === detail.id}
                >
                  {busyId === detail.id
                    ? <LoaderCircle className="spin" size={14} />
                    : <RefreshCw size={14} />}
                  重新审计
                </button>
              ) : null}
              {detail.status === "candidate" ? (
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => void smokeRender(detail)}
                  disabled={smokeBusy}
                >
                  {smokeBusy
                    ? <LoaderCircle className="spin" size={14} />
                    : <FlaskConical size={14} />}
                  冒烟渲染
                </button>
              ) : null}
            </div>

            <div className="detail-facts" data-detail-item>
              <div><span>来源库</span><strong>{sourceLabel(detail.source)}</strong></div>
              <div><span>自然时长</span><strong>{detail.durationSeconds ? formatDuration(detail.durationSeconds) : detail.durationText || "按场景驱动"}</strong></div>
              {detail.width && detail.height ? (
                <div><span>画面</span><strong>{detail.width} × {detail.height}</strong></div>
              ) : (
                <div><span>气质</span><strong>{detail.vibe || "—"}</strong></div>
              )}
              <div><span>许可</span><strong>{detail.license || "—"}</strong></div>
              <div><span>上游版本</span><strong title={detail.upstreamRevision}>{detail.upstreamRevision ? detail.upstreamRevision.slice(0, 8) : "—"}</strong></div>
              <div><span>分类</span><strong>{detail.categoryLabel || detail.category || "—"}</strong></div>
              <div>
                <span>运行状态</span>
                <strong title={detail.runtimeNote}>
                  {RUNTIME_LABELS[detail.runtimeStatus] || detail.runtimeStatus}
                </strong>
              </div>
              <div>
                <span>冒烟渲染</span>
                <strong>{detail.smokeRenderedAt ? "已通过" : "未执行"}</strong>
              </div>
              <div>
                <span>运行方式</span>
                <strong>
                  {detail.runtimeMode === "native"
                    ? "原生 Remotion 组件"
                    : detail.runtimeMode === "native_pending"
                      ? "原生入口待冒烟"
                      : "SceneGraph Recipe"}
                </strong>
              </div>
            </div>

            {detail.useFor ? <DetailBlock title="适用"><p>{detail.useFor}</p></DetailBlock> : null}
            {detail.avoidFor ? <DetailBlock title="避免"><p>{detail.avoidFor}</p></DetailBlock> : null}
            {detail.intention ? <DetailBlock title="意图"><p>{detail.intention}</p></DetailBlock> : null}
            {detail.energy ? <DetailBlock title="能量"><p>{detail.energy}</p></DetailBlock> : null}
            {detail.prompt ? (
              <DetailBlock title={detail.source === "effects" ? "提示与设计要点" : "复用提示"}>
                <p className="detail-prompt">{detail.prompt}</p>
              </DetailBlock>
            ) : null}
            {detail.attribution ? <DetailBlock title="署名与许可"><p>{detail.attribution}{detail.licenseUrl ? <> · <a href={detail.licenseUrl} target="_blank" rel="noreferrer">许可原文 <ArrowUpRight size={12} /></a></> : null}</p></DetailBlock> : null}
            {detail.tags.length > 0 ? <div className="tag-row" data-detail-item>{detail.tags.map((tag) => <span className="tag-chip" key={tag}>{tag}</span>)}</div> : null}
            {detail.dependencies.length > 0 ? (
              <DetailBlock title="依赖"><div className="code-chip-row">{detail.dependencies.map((dep) => <code key={dep}>{dep}</code>)}</div></DetailBlock>
            ) : null}
            {detail.status === "adopted" && detail.adoption ? (
              <DetailBlock title="本地正式库">
                <div className="adoption-box">
                  <div><FolderCheck size={17} /><span>已固定 {detail.adoption.fileCount ?? detail.adoption.files?.length ?? 0} 个源码/文档文件</span></div>
                  <code>{detail.adoption.localDir || detail.localDir}</code>
                  {detail.adoption.files && detail.adoption.files.length > 0 ? <ul>{detail.adoption.files.slice(0, 12).map((file) => <li key={file}>{file}</li>)}</ul> : null}
                </div>
              </DetailBlock>
            ) : null}
          </DetailLayout>
        ) : null}
      </Drawer>
    </div>
  );
}

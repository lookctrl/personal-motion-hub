import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  CirclePlus,
  CloudDownload,
  Code2,
  Filter,
  FolderCheck,
  Layers3,
  LoaderCircle,
  MinusCircle,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { api, notifyDataChanged } from "../api";
import { Drawer } from "../components/Drawer";
import { MotionPreview } from "../components/MotionPreview";
import { useToast } from "../components/Toast";
import type { Motion, MotionFacets, SyncState } from "../types";
import { formatDuration, sourceLabel, useDebounced } from "../utils";

type StatusFilter = "all" | "candidate" | "adopted";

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
  onOpen: (motion: Motion) => void;
  onToggleAdopt: (motion: Motion) => void;
}) {
  const adopted = motion.status === "adopted";
  return (
    <article
      className={`motion-card ${adopted ? "is-adopted" : ""}`}
      tabIndex={0}
      role="button"
      onClick={() => onOpen(motion)}
      onKeyDown={(event) => {
        if (event.key === "Enter") onOpen(motion);
      }}
    >
      <div className="motion-thumb">
        <MotionPreview motion={motion} />
        <div className="thumb-top">
          <SourceBadge source={motion.source} />
          {adopted ? <span className="adopted-chip"><Check size={12} /> 已收录</span> : null}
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
            disabled={busy}
            title={adopted ? "从正式库移除" : "收录到正式库"}
            onClick={(event) => {
              event.stopPropagation();
              onToggleAdopt(motion);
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
    <section className="detail-block">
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
  const [sync, setSync] = useState<SyncState | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [searchFocused, setSearchFocused] = useState(false);
  const { toast } = useToast();
  const listRequest = useRef(0);
  const limit = 24;

  const setStatus = (next: StatusFilter) => {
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

  const openDetail = async (motion: Motion) => {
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

  const toggleAdopt = async (motion: Motion) => {
    if (busyId) return;
    const adopted = motion.status === "adopted";
    setBusyId(motion.id);
    try {
      const updated = adopted ? await api.motions.unadopt(motion.id) : await api.motions.adopt(motion.id);
      setItems((current) => current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
      setDetail((current) => (current?.id === updated.id ? updated : current));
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

  const categoryOptions = useMemo(() => {
    if (!facets) return [];
    return facets.categories.filter((entry) => !source || entry.source === source);
  }, [facets, source]);

  const activeFilterCount = [source, category, vibe, query.trim(), status !== "all" ? status : ""].filter(Boolean).length;
  const clearFilters = () => {
    setQuery("");
    setSource("");
    setCategory("");
    setVibe("");
    setStatus("all");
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

      <section className="library-toolbar panel">
        <div className="search-hero">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder="描述动作，例如：大字从模糊变清晰"
            aria-label="搜索动效素材"
          />
          {query ? (
            <button type="button" className="icon-button ghost tiny" onClick={() => setQuery("")} aria-label="清空搜索">
              <X size={15} />
            </button>
          ) : (
            <span className="semantic-tag"><Sparkles size={13} /> 本机语义检索</span>
          )}
        </div>
        <div className="toolbar-row">
          <div className="segmented-tabs" role="tablist" aria-label="素材状态">
            <button type="button" className={status === "all" ? "active" : ""} onClick={() => setStatus("all")}>
              全部 <span>{facets?.total ?? "—"}</span>
            </button>
            <button type="button" className={status === "candidate" ? "active" : ""} onClick={() => setStatus("candidate")}>
              候选池 <span>{facets?.candidate ?? "—"}</span>
            </button>
            <button type="button" className={status === "adopted" ? "active" : ""} onClick={() => setStatus("adopted")}>
              正式库 <span>{facets?.adopted ?? "—"}</span>
            </button>
          </div>
          <div className="filter-selects">
            <div className="select-wrap">
              <Filter size={14} />
              <select value={source} onChange={(event) => { setSource(event.target.value); setCategory(""); }} aria-label="来源库">
                <option value="">全部来源</option>
                <option value="remocn">Remocn · 925</option>
                <option value="shotcraft">video-shotcraft · 150</option>
              </select>
              <ChevronDown size={14} />
            </div>
            <div className="select-wrap">
              <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="素材分类">
                <option value="">全部分类</option>
                {categoryOptions.map((entry) => (
                  <option key={`${entry.source}-${entry.key}`} value={entry.key}>
                    {source ? entry.label : `${sourceLabel(entry.source)} · ${entry.label}`} ({entry.count})
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </div>
            <div className="select-wrap">
              <select value={vibe} onChange={(event) => setVibe(event.target.value)} aria-label="气质">
                <option value="">全部气质</option>
                {facets?.vibes.filter((entry) => ["premium", "tech", "clean", "playful", "editorial", "cinematic", "social", "motion-graphics"].includes(entry.key)).map((entry) => (
                  <option key={entry.key} value={entry.key}>{entry.key} ({entry.count})</option>
                ))}
              </select>
              <ChevronDown size={14} />
            </div>
            {activeFilterCount > 0 ? (
              <button type="button" className="clear-filters" onClick={clearFilters}>清除筛选 {activeFilterCount}</button>
            ) : null}
          </div>
        </div>
      </section>

      <div className="results-bar">
        <span>{loading ? "加载中..." : `${total} 条`}</span>
      </div>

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
          <div className="motion-grid">
            {items.map((motion) => (
              <MotionCard
                key={motion.id}
                motion={motion}
                busy={busyId === motion.id}
                onOpen={(item) => void openDetail(item)}
                onToggleAdopt={(item) => void toggleAdopt(item)}
              />
            ))}
          </div>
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

      <Drawer open={Boolean(detail)} onClose={() => setDetail(null)} width="wide">
        {detail ? (
          <div className="motion-detail">
            <div className="detail-preview">
              <MotionPreview motion={detail} controls autoPlay className="detail-media" />
            </div>
            <div className="detail-heading">
              <div className="detail-badges">
                <SourceBadge source={detail.source} />
                <span className="category-pill">{detail.categoryLabel || detail.category}</span>
                {detail.status === "adopted" ? <span className="adopted-chip"><Check size={12} /> 正式库</span> : <span className="candidate-chip">候选素材</span>}
                {detailLoading ? <LoaderCircle className="spin" size={14} /> : null}
              </div>
              <h2>{detail.title}</h2>
              <p className="detail-id"><code>{detail.id}</code></p>
            </div>

            <div className="detail-actions">
              {detail.status === "adopted" ? (
                <button className="btn secondary danger-text" type="button" onClick={() => void toggleAdopt(detail)} disabled={busyId === detail.id}>
                  {busyId === detail.id ? <LoaderCircle className="spin" size={15} /> : <MinusCircle size={15} />} 从正式库移除
                </button>
              ) : (
                <button className="btn primary" type="button" onClick={() => void toggleAdopt(detail)} disabled={busyId === detail.id}>
                  {busyId === detail.id ? <LoaderCircle className="spin" size={15} /> : <CirclePlus size={16} />} 收录到本地正式库
                </button>
              )}
              {detail.docsUrl ? <a className="btn secondary" href={detail.docsUrl} target="_blank" rel="noreferrer">查看上游文档 <ArrowUpRight size={14} /></a> : null}
            </div>

            {detail.looksLike || detail.summary ? <DetailBlock title="画面"><p>{detail.looksLike || detail.summary}</p></DetailBlock> : null}
            {detail.useFor ? <DetailBlock title="适用"><p>{detail.useFor}</p></DetailBlock> : null}
            {detail.avoidFor ? <DetailBlock title="避免"><p>{detail.avoidFor}</p></DetailBlock> : null}
            {detail.intention ? <DetailBlock title="意图"><p>{detail.intention}</p></DetailBlock> : null}

            <div className="detail-facts">
              <div><span>来源库</span><strong>{sourceLabel(detail.source)}</strong></div>
              <div><span>自然时长</span><strong>{detail.durationSeconds ? formatDuration(detail.durationSeconds) : detail.durationText || "按场景驱动"}</strong></div>
              <div><span>气质</span><strong>{detail.vibe || "—"}</strong></div>
              <div><span>许可</span><strong>{detail.license || "—"}</strong></div>
              <div><span>上游版本</span><strong title={detail.upstreamRevision}>{detail.upstreamRevision ? detail.upstreamRevision.slice(0, 8) : "—"}</strong></div>
              <div><span>分类</span><strong>{detail.categoryLabel || detail.category || "—"}</strong></div>
            </div>

            {detail.energy ? <DetailBlock title="能量"><p>{detail.energy}</p></DetailBlock> : null}
            {detail.attribution ? <DetailBlock title="署名与许可"><p>{detail.attribution}{detail.licenseUrl ? <> · <a href={detail.licenseUrl} target="_blank" rel="noreferrer">许可原文 <ArrowUpRight size={12} /></a></> : null}</p></DetailBlock> : null}
            {detail.tags.length > 0 ? <div className="tag-row">{detail.tags.map((tag) => <span className="tag-chip" key={tag}>{tag}</span>)}</div> : null}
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
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}

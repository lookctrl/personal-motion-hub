import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  LoaderCircle,
  Palette,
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
import type { StyleDetail, StyleFacets, StyleSummary } from "../types";
import { useDebounced } from "../utils";

type GroupKey = "all" | "atlas" | "palette";

const SEARCH_SUGGESTIONS = [
  "故障 扫描线 录像带",
  "胶片颗粒",
  "半调网点 印刷",
  "黑白点阵",
  "霓虹 光晕",
  "水彩",
] as const;

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const BODY_LABELS: Record<string, string> = {
  Identify: "识别",
  Principle: "原理",
  Example: "范例",
  "Try it out": "试试看",
};

type StyleDetailData = {
  decade?: string;
  kind?: string;
  dating?: string;
  caption?: string;
  funFact?: string;
  credit?: string;
  sourceUrl?: string;
  distinction?: string;
  aftermath?: string;
  highlights?: unknown;
  margin?: unknown;
  sources?: unknown;
  instructions?: string;
  source?: string;
  article?: string;
};

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asColor(value: unknown, fallback: string): string {
  return typeof value === "string" && HEX_COLOR.test(value) ? value : fallback;
}

function safeCss(value: unknown, limit = 240): string | undefined {
  return typeof value === "string" && value.length <= limit && !/[;{}<>]/.test(value) ? value : undefined;
}

function fontStack(value: unknown, fallback: string): string {
  const name = typeof value === "string" ? value.replace(/[^a-zA-Z0-9 \-]/g, "").trim().slice(0, 40) : "";
  const head = name || fallback;
  return `"${head}", "PingFang SC", "Hiragino Sans GB", sans-serif`;
}

function readableOn(hex: string): string {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((ch) => ch + ch).join("") : raw;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#11141a" : "#ffffff";
}

function pickColors(style: StyleSummary): { name: string; color: string }[] {
  const tokens = style.tokens || {};
  const palette = style.palette || {};
  const rows: { name: string; color: string }[] = [];
  if (Object.keys(palette).length > 0) {
    for (const [name, color] of Object.entries(palette)) {
      if (HEX_COLOR.test(color)) rows.push({ name, color });
    }
    return rows;
  }
  const labels: [string, string][] = [
    ["bg", "背景"],
    ["surface", "卡片面"],
    ["ink", "主文字"],
    ["accent", "强调色"],
    ["pair", "辅助色"],
  ];
  const seen = new Set<string>();
  for (const [key, label] of labels) {
    const value = tokens[key];
    if (typeof value === "string" && HEX_COLOR.test(value) && !seen.has(value)) {
      seen.add(value);
      rows.push({ name: label, color: value });
    }
  }
  const series = Array.isArray(tokens.series) ? tokens.series : [];
  series.forEach((value, index) => {
    if (typeof value === "string" && HEX_COLOR.test(value) && !seen.has(value) && rows.length < 10) {
      seen.add(value);
      rows.push({ name: `序列 ${index + 1}`, color: value });
    }
  });
  const extras: [string, string][] = [
    ["edge", "描边"],
    ["panel", "面板"],
    ["paper", "纸面"],
  ];
  for (const [key, label] of extras) {
    const value = tokens[key];
    if (typeof value === "string" && HEX_COLOR.test(value) && !seen.has(value) && rows.length < 10) {
      seen.add(value);
      rows.push({ name: label, color: value });
    }
  }
  return rows;
}

function StyleBoard({ style }: { style: StyleSummary | StyleDetail }) {
  const tokens = style.tokens || {};
  const palette = style.palette || {};
  const isTheme = typeof tokens.display === "string";
  const isStudio = !isTheme && typeof tokens.texture === "string" && typeof tokens.font === "string";
  const paletteColors = Object.values(palette).filter((value) => HEX_COLOR.test(value));
  const bg = asColor(tokens.bg, paletteColors[0] || "#151821");
  const ink = asColor(tokens.ink, paletteColors[1] || "#f4f1e8");
  const accent = asColor(tokens.accent, paletteColors[2] || "#ff7a59");
  const surface = asColor(tokens.surface ?? tokens.panel, bg);
  const edge = asColor(tokens.edge, ink);
  const rawRadius = typeof tokens.radius === "number" ? tokens.radius : 12;
  const radius = Math.max(0, Math.min(26, rawRadius));
  const seriesRaw = Array.isArray(tokens.series)
    ? tokens.series
    : isStudio
      ? [accent, edge, surface, ink]
      : paletteColors;
  const series = seriesRaw.filter((value): value is string => typeof value === "string" && HEX_COLOR.test(value)).slice(0, 8);
  const display = fontStack(tokens.display, "Archivo");
  const body = fontStack(tokens.text ?? tokens.font, "Inter");

  if (isStudio) {
    const texture = safeCss(tokens.texture);
    const textureSize = safeCss(tokens.textureSize, 80);
    const shadow = safeCss(tokens.shadow, 120);
    return (
      <div className="style-board style-board-studio" style={{ background: bg }}>
        <div
          className="style-board-fill"
          style={{
            backgroundImage: texture,
            backgroundSize: textureSize,
            color: ink,
            fontFamily: body,
          }}
        >
          <div
            className="style-board-frame"
            style={{
              background: surface,
              borderColor: edge,
              borderRadius: `${radius}px`,
              boxShadow: shadow,
            }}
          >
            <div className="style-board-aa" style={{ color: ink }}>Aa</div>
            <span className="style-board-cn">动效</span>
            <span className="style-board-accent" style={{ background: accent }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="style-board" style={{ background: bg, color: ink }}>
      <div
        className="style-board-frame"
        style={{
          background: surface,
          borderColor: isTheme ? undefined : edge,
          borderRadius: `${radius}px`,
          borderWidth: isTheme ? 0 : 1.5,
          borderStyle: isTheme ? "none" : "solid",
        }}
      >
        <div className="style-board-aa" style={{ fontFamily: display, color: ink }}>Aa</div>
        <div className="style-board-side">
          <span className="style-board-cn" style={{ fontFamily: body, color: ink }}>动效</span>
          <span className="style-board-accent" style={{ background: accent, color: readableOn(accent) }} />
        </div>
        {series.length > 0 ? (
          <div className="style-board-series" aria-hidden="true">
            {series.map((color, index) => (
              <i key={`${color}-${index}`} style={{ background: color }} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function originBadge(origin: string): { label: string; className: string } {
  if (origin === "atlas") return { label: "Atlas", className: "source-remocn" };
  if (origin === "effects") return { label: "主题", className: "source-effects" };
  if (origin === "studio") return { label: "风格", className: "source-shots" };
  return { label: "配色", className: "source-palette" };
}

function StyleCard({
  style,
  onOpen,
}: {
  style: StyleSummary;
  onOpen: (style: StyleSummary, origin: HTMLElement) => void;
}) {
  const badge = originBadge(style.origin);
  return (
    <article
      className={`motion-card style-card ${style.group === "palette" ? "is-palette" : "is-atlas"}`}
      tabIndex={0}
      role="button"
      onClick={(event) => onOpen(style, event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          onOpen(style, event.currentTarget);
        }
      }}
    >
      {style.group === "palette" ? (
        <div className="style-card-board">
          <StyleBoard style={style} />
        </div>
      ) : (
        <div className="motion-thumb style-thumb">
          {style.posterUrl ? (
            <img className="motion-media" src={style.posterUrl} alt={style.title} loading="lazy" />
          ) : (
            <div className="motion-media motion-placeholder"><Palette size={30} strokeWidth={1.5} /></div>
          )}
          <div className="thumb-top"><span className={`source-badge ${badge.className}`}>{badge.label}</span></div>
        </div>
      )}
      <div className="motion-body style-body">
        <div className="motion-title-row">
          <h3 title={style.title}>{style.title}</h3>
          {style.titleZh && style.titleZh !== style.title ? <span className="style-alias">{style.titleZh}</span> : null}
        </div>
        <p className="motion-summary">{style.summary || style.titleZh || style.categoryLabel}</p>
        <div className="motion-foot">
          <div className="motion-meta">
            <span className="category-pill">{style.categoryLabel}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

function NoteBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="detail-block" data-detail-item>
      <h4>{title}</h4>
      <div className="detail-block-body">{children}</div>
    </section>
  );
}

export function StylesPage() {
  const [group, setGroup] = useState<GroupKey>("all");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounced(query, 300);
  const [facets, setFacets] = useState<StyleFacets | null>(null);
  const [items, setItems] = useState<StyleSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [detail, setDetail] = useState<StyleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const originRef = useRef<HTMLElement | null>(null);
  const requestRef = useRef(0);
  const { toast } = useToast();
  const limit = 24;

  const copy = useCallback(async (text: string, label: string, key: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? "" : current)), 1600);
      toast(`已复制${label}`, "success");
    } catch {
      toast("复制失败", "error");
    }
  }, [toast]);

  useEffect(() => {
    api.styles.facets().then(setFacets).catch(() => undefined);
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
        const response = await api.styles.search({
          q: debouncedQuery,
          group,
          category,
          limit,
          offset: 0,
        });
        if (!alive) return;
        setItems(response.items);
        setTotal(response.total);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "加载视觉风格失败");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [debouncedQuery, group, category, refreshTick]);

  const loadMore = async () => {
    if (loadingMore || items.length >= total) return;
    const requestId = ++requestRef.current;
    setLoadingMore(true);
    try {
      const response = await api.styles.search({ q: debouncedQuery, group, category, limit, offset: items.length });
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

  const openDetail = async (style: StyleSummary, origin: HTMLElement) => {
    originRef.current = origin;
    setDetail({ ...style, body: [], detail: {}, sourceText: "" });
    setDetailLoading(true);
    try {
      const full = await api.styles.detail(style.id);
      setDetail(full);
    } catch (err) {
      toast(err instanceof Error ? err.message : "加载详情失败", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const categoryOptions = useMemo<MotionFilterOption[]>(() => {
    if (!facets) return [];
    return facets.categories
      .filter((entry) => group === "all" || entry.group === group)
      .map((entry) => ({ value: entry.key, label: entry.label }));
  }, [facets, group]);

  const categoryFilterOptions = useMemo<MotionFilterOption[]>(
    () => [{ value: "", label: "全部分类" }, ...categoryOptions],
    [categoryOptions],
  );
  const quickCategories = categoryOptions.slice(0, 8);

  const changeGroup = (next: GroupKey) => {
    setGroup(next);
    if (category && facets && next !== "all") {
      const match = facets.categories.find((entry) => entry.key === category);
      if (match && match.group !== next) setCategory("");
    }
  };

  const activeFilterCount = [query.trim(), category, group !== "all" ? group : ""].filter(Boolean).length;
  const clearFilters = () => {
    setQuery("");
    setCategory("");
    setGroup("all");
    setOpenFilter(null);
  };

  const groupItems = useMemo(() => {
    const counts = new Map((facets?.groups ?? []).map((entry) => [entry.key, entry.count]));
    return [
      { value: "all" as const, label: "全部", count: counts.get("all") ?? facets?.total ?? 0 },
      { value: "palette" as const, label: "配色主题", count: counts.get("palette") ?? 0 },
      { value: "atlas" as const, label: "参考图谱", count: counts.get("atlas") ?? 0 },
    ];
  }, [facets]);

  const detailData = (detail?.detail ?? {}) as StyleDetailData;
  const detailHighlights = Array.isArray(detailData.highlights)
    ? detailData.highlights.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    : [];
  const detailMargin = Array.isArray(detailData.margin)
    ? detailData.margin.filter((value): value is { term?: string; note?: string } => Boolean(value) && typeof value === "object")
    : [];
  const detailSources = Array.isArray(detailData.sources)
    ? detailData.sources.filter((value): value is { label?: string; url?: string } => Boolean(value) && typeof value === "object")
    : [];
  const swatches = detail ? pickColors(detail) : [];
  const detailBadge = detail ? originBadge(detail.origin) : { label: "", className: "" };
  const backgroundNotes: { label: string; text: string }[] = detail
    ? [
        { label: "年代与定位", text: asString(detailData.dating) },
        { label: "背景", text: asString(detailData.aftermath) },
        { label: "辨析", text: asString(detailData.distinction) },
        { label: "冷知识", text: asString(detailData.funFact) },
      ].filter((entry) => entry.text)
    : [];
  const showPrompt = Boolean(detail?.prompt) && !(detail?.group === "palette" && detail.origin !== "user");

  return (
    <div className="page styles-page">
      <header className="page-head">
        <div><h1>视觉风格</h1></div>
        <div className="head-actions">
          <span className="catalog-count"><Palette size={15} /> {facets ? `${facets.total} 条` : "加载中"}</span>
        </div>
      </header>

      <section className="motion-discovery">
        <LibrarySearch
          value={query}
          onChange={setQuery}
          placeholder="搜索画面风格、质感或配色，比如 胶片颗粒、故障扫描线"
          ariaLabel="搜索视觉风格"
          suggestions={SEARCH_SUGGESTIONS}
          categories={quickCategories}
          activeCategory={category}
          onPickCategory={(value) => {
            setCategory(value);
            if (group !== "all" && facets) {
              const match = facets.categories.find((entry) => entry.key === value);
              if (value && match && match.group !== group) setGroup("all");
            }
          }}
          onOpenChange={() => setOpenFilter(null)}
          footer="本机语义检索 · 图谱条目附带 Atlas 画面提示词"
        />

        <div className="motion-toolbar-row">
          <MotionNavPill
            className="category-switch"
            ariaLabel="风格类型"
            value={group}
            onChange={changeGroup}
            items={groupItems.map((entry) => ({
              value: entry.value,
              label: entry.label,
              content: <>{entry.label} <span>{entry.count || "—"}</span></>,
            }))}
          />
          <div className="motion-filter-group">
            {categoryOptions.length > 1 ? (
              <MotionFilterDropdown
                label="分类"
                hint="按图谱年代、计算图像分组或配色用途筛选"
                value={category}
                options={categoryFilterOptions}
                open={openFilter === "category"}
                onToggle={() => setOpenFilter((current) => (current === "category" ? null : "category"))}
                onClose={() => setOpenFilter(null)}
                onChange={setCategory}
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
          <div className="inline-error"><strong>无法加载视觉风格</strong><span>{error}</span><button className="btn secondary" type="button" onClick={() => setRefreshTick((value) => value + 1)}>重试</button></div>
        ) : null}
        {loading ? (
          <div className="motion-grid">
            {Array.from({ length: 8 }).map((_, index) => (
              <div className="motion-card skeleton-card" key={index}><div className="skeleton-thumb shimmer" /><div className="skeleton-lines"><i className="shimmer" /><i className="short shimmer" /><i className="shimmer" /></div></div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="empty-panel">
            <span className="empty-icon"><Palette size={26} /></span>
            <h3>无匹配风格</h3>
            <div className="empty-actions">
              {activeFilterCount > 0 ? <button className="btn secondary" type="button" onClick={clearFilters}>清除筛选</button> : null}
            </div>
          </div>
        ) : (
          <>
            <MotionStagger className="motion-grid">
              {items.map((style) => (
                <StyleCard key={style.id} style={style} onOpen={(item, origin) => void openDetail(item, origin)} />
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
                <h2>{detail.title}</h2>
                <div className="detail-badges">
                  <span className={`source-badge ${detailBadge.className}`}>{detailBadge.label}</span>
                  <span className="category-pill">{detail.categoryLabel}</span>
                  {detail.titleZh ? <span className="tag-chip">{detail.titleZh}</span> : null}
                  {detailLoading ? <LoaderCircle className="spin" size={14} /> : null}
                  <span className="detail-id"><code>{detail.id}</code></span>
                </div>
              </div>
            )}
            media={(
              <>
                {detail.group === "atlas" ? (
                  <div className="detail-preview style-poster">
                    {detail.posterUrl ? (
                      <img src={detail.posterUrl} alt={detail.title} />
                    ) : (
                      <div className="motion-placeholder"><Palette size={34} strokeWidth={1.5} /><span>预览尚未缓存</span></div>
                    )}
                  </div>
                ) : (
                  <div className="style-detail-board">
                    <StyleBoard style={detail} />
                  </div>
                )}
                {swatches.length > 0 ? (
                  <div className="style-swatch-grid">
                    {swatches.map((entry) => (
                      <button
                        key={`${entry.name}-${entry.color}`}
                        type="button"
                        className="style-swatch"
                        onClick={() => void copy(entry.color, ` ${entry.name} ${entry.color}`, `swatch-${entry.name}`)}
                        title={`复制 ${entry.color}`}
                      >
                        <i style={{ background: entry.color }} />
                        <span className="style-swatch-name">{entry.name}</span>
                        <code>{entry.color}</code>
                        {copiedKey === `swatch-${entry.name}` ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          >
            {detail.summary && (detail.group === "palette" || detail.body.length === 0) ? (
              <p className="detail-lead" data-detail-item>{detail.summary}</p>
            ) : null}
            <div className="detail-actions" data-detail-item>
              {showPrompt ? (
                <button className="btn primary" type="button" onClick={() => void copy(detail.prompt, "提示词", "prompt")}>
                  {copiedKey === "prompt" ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copiedKey === "prompt" ? "已复制" : "复制提示词"}</span>
                </button>
              ) : null}
              {detail.group === "palette" && detail.tokens && Object.keys(detail.tokens).length > 0 ? (
                <button
                  className={`btn ${showPrompt ? "secondary" : "primary"}`}
                  type="button"
                  onClick={() => void copy(JSON.stringify({ tokens: detail.tokens, palette: detail.palette }, null, 2), "色板令牌", "tokens")}
                >
                  {copiedKey === "tokens" ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copiedKey === "tokens" ? "已复制" : "复制色板令牌"}</span>
                </button>
              ) : null}
              {detail.sourceUrl ? (
                <a className="btn secondary" href={detail.sourceUrl} target="_blank" rel="noreferrer">
                  {detail.group === "atlas" ? "打开 Atlas 原文" : "查看上游文件"} <ArrowUpRight size={14} />
                </a>
              ) : null}
            </div>

            <div className="detail-facts" data-detail-item>
              <div><span>分类</span><strong>{detail.categoryLabel}</strong></div>
              {detail.group === "atlas" ? (
                <>
                  <div><span>中文名</span><strong>{detail.titleZh || "—"}</strong></div>
                  <div><span>年代</span><strong>{asString(detailData.decade) || asString(detailData.dating).split(/[.。;；]/)[0] || "—"}</strong></div>
                  <div><span>许可</span><strong>{detail.license}</strong></div>
                </>
              ) : (
                <>
                  <div><span>类型</span><strong>{detail.origin === "effects" ? "主题令牌" : detail.origin === "studio" ? "模板风格" : "配色色板"}</strong></div>
                  <div><span>字体</span><strong>{asString(detail.tokens.display) || asString(detail.tokens.font) || "—"}</strong></div>
                  <div><span>许可</span><strong>{detail.license}</strong></div>
                </>
              )}
            </div>

            {detail.group === "atlas" && detail.body.length > 0 ? (
              <NoteBlock title="图谱说明">
                <div className="style-notes">
                  {detail.body.map((part, index) => (
                    <div className="style-note" key={`${part.label || "note"}-${index}`}>
                      {part.label ? <span>{BODY_LABELS[part.label] || part.label}</span> : null}
                      <p>{part.text}</p>
                    </div>
                  ))}
                </div>
              </NoteBlock>
            ) : null}

            {showPrompt ? (
              <NoteBlock title={detail.group === "atlas" ? "画面提示词" : "复用提示词"}>
                <div className="style-prompt-box">{detail.prompt}</div>
              </NoteBlock>
            ) : detail.group === "atlas" && !detail.prompt ? (
              <NoteBlock title="画面提示词"><p>本机还没有这项图谱的说明与提示词，重新运行导入即可补全。</p></NoteBlock>
            ) : null}

            {detailHighlights.length > 0 ? (
              <NoteBlock title="识别要点">
                <div className="tag-row compact">{detailHighlights.map((value) => <span className="tag-chip" key={value}>{value}</span>)}</div>
              </NoteBlock>
            ) : null}

            {detailMargin.length > 0 ? (
              <NoteBlock title="术语">
                <dl className="style-margin-list">
                  {detailMargin.map((entry, index) => (
                    <div key={`${entry.term || "term"}-${index}`}>
                      <dt>{entry.term}</dt>
                      <dd>{entry.note}</dd>
                    </div>
                  ))}
                </dl>
              </NoteBlock>
            ) : null}

            {backgroundNotes.length > 0 ? (
              <NoteBlock title="背景">
                <div className="style-notes">
                  {backgroundNotes.map((entry) => (
                    <div className="style-note" key={entry.label}>
                      <span>{entry.label}</span>
                      <p>{entry.text}</p>
                    </div>
                  ))}
                </div>
              </NoteBlock>
            ) : null}

            {detail.group === "palette" && asString(detailData.instructions) ? (
              <NoteBlock title="调用方式"><p>{asString(detailData.instructions)}</p></NoteBlock>
            ) : null}

            {detail.group === "palette" && detail.sourceText ? (
              <NoteBlock title="上游源码">
                <pre className="style-code">{detail.sourceText}</pre>
                <button
                  className="btn secondary tiny style-code-copy"
                  type="button"
                  onClick={() => void copy(detail.sourceText, "源码", "source")}
                >
                  {copiedKey === "source" ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedKey === "source" ? "已复制" : "复制源码"}</span>
                </button>
              </NoteBlock>
            ) : null}

            {detail.attribution || detailSources.length > 0 || detail.group === "atlas" ? (
              <NoteBlock title="出处与署名">
                {asString(detailData.caption) ? <p className="style-credit-line">{asString(detailData.caption)}</p> : null}
                {detail.attribution ? <p>{detail.attribution}</p> : null}
                {detailSources.length > 0 ? (
                  <ul className="style-source-list">
                    {detailSources.map((entry, index) => (
                      <li key={`${entry.url || "src"}-${index}`}>
                        <ExternalLink size={12} />
                        {entry.url ? <a href={entry.url} target="_blank" rel="noreferrer">{entry.label || entry.url}</a> : <span>{entry.label}</span>}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {detail.group === "atlas" ? <p className="style-license-note">图谱图片与文字版权归原署名方所有，本机仅缓存作参考。</p> : null}
              </NoteBlock>
            ) : null}
          </DetailLayout>
        ) : null}
      </Drawer>
    </div>
  );
}

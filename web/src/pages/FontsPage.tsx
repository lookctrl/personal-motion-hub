import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  LoaderCircle,
  Type,
  X,
} from "lucide-react";
import { api } from "../api";
import { DetailLayout } from "../components/DetailLayout";
import { Drawer } from "../components/Drawer";
import { LibrarySearch } from "../components/LibrarySearch";
import { MotionNavPill } from "../components/MotionNavPill";
import { MotionStagger } from "../components/MotionStagger";
import { useToast } from "../components/Toast";
import type { FontAsset, FontFacets } from "../types";
import { useDebounced } from "../utils";

type KindKey = "all" | "bundled" | "system";

const SEARCH_SUGGESTIONS = ["窄体标题", "衬线正文", "圆润无衬线", "等宽代码", "手写", "粗黑"] as const;

const fontFacePromises = new Map<string, Promise<void>>();

function fontFamilyKey(id: string): string {
  return `PMH-${id.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

function fontStack(font: Pick<FontAsset, "id" | "family" | "bundled">): string {
  const family = font.bundled ? fontFamilyKey(font.id) : font.family;
  return `"${family}", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
}

function ensureFontFace(font: FontAsset): Promise<void> {
  if (!font.bundled || !font.mediaUrl) return Promise.resolve();
  const family = fontFamilyKey(font.id);
  const cached = fontFacePromises.get(family);
  if (cached) return cached;
  if (typeof FontFace === "undefined") return Promise.resolve();
  const face = new FontFace(family, `url("${font.mediaUrl}")`, { display: "swap" });
  const promise = face
    .load()
    .then((loaded) => {
      document.fonts.add(loaded);
    })
    .catch(() => undefined);
  fontFacePromises.set(family, promise);
  return promise;
}

function FontCard({
  font,
  onOpen,
}: {
  font: FontAsset;
  onOpen: (font: FontAsset, origin: HTMLElement) => void;
}) {
  return (
    <article
      className="font-card"
      tabIndex={0}
      role="button"
      onClick={(event) => onOpen(font, event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          onOpen(font, event.currentTarget);
        }
      }}
    >
      <div className="font-specimen" aria-hidden="true">
        <span className="font-specimen-aa" style={{ fontFamily: fontStack(font) }}>Aa</span>
        <span className="font-specimen-word" style={{ fontFamily: fontStack(font) }}>VibeMotion</span>
      </div>
      <div className="font-body">
        <div className="motion-title-row">
          <h3 title={font.family}>{font.title}</h3>
        </div>
        <p className="font-summary">{font.descriptionZh || font.description || "字体样例"}</p>
        <div className="motion-foot">
          <div className="motion-meta">
            <span className="category-pill">{font.bundled ? "随附字形" : "本机字体"}</span>
            <span className="meta-text font-meta">{font.bundled ? font.category : font.family}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function FontsPage() {
  const [kind, setKind] = useState<KindKey>("all");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounced(query, 260);
  const [facets, setFacets] = useState<FontFacets | null>(null);
  const [items, setItems] = useState<FontAsset[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<FontAsset | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const originRef = useRef<HTMLElement | null>(null);
  const { toast } = useToast();

  const copy = async (text: string, label: string, key: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? "" : current)), 1600);
      toast(`已复制${label}`, "success");
    } catch {
      toast("复制失败", "error");
    }
  };

  useEffect(() => {
    api.fonts.facets().then(setFacets).catch(() => undefined);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await api.fonts.search({ q: debouncedQuery, kind: kind === "all" ? "" : kind, limit: 200 });
        if (!alive) return;
        setItems(response.items);
        setTotal(response.total);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "加载字体失败");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [debouncedQuery, kind, refreshTick]);

  // Lazily load each bundled woff2 subset once and let the browser repaint.
  useEffect(() => {
    for (const item of items) {
      if (item.bundled) void ensureFontFace(item);
    }
  }, [items]);

  const openDetail = async (font: FontAsset, origin: HTMLElement) => {
    originRef.current = origin;
    setDetail(font);
    setDetailLoading(true);
    try {
      const full = await api.fonts.detail(font.id);
      void ensureFontFace(full);
      setDetail(full);
    } catch (err) {
      toast(err instanceof Error ? err.message : "加载详情失败", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const activeFilterCount = [query.trim(), kind !== "all" ? kind : ""].filter(Boolean).length;
  const clearFilters = () => {
    setQuery("");
    setKind("all");
  };

  const kindItems = useMemo(
    () => [
      { value: "all" as const, label: "全部", count: facets?.total ?? 0 },
      { value: "bundled" as const, label: "随附字形", count: facets?.bundled ?? 0 },
      { value: "system" as const, label: "本机字体", count: facets?.system ?? 0 },
    ],
    [facets],
  );

  const stack = detail ? fontStack(detail) : undefined;

  return (
    <div className="page fonts-page">
      <header className="page-head">
        <div><h1>字体</h1></div>
        <div className="head-actions">
          <span className="catalog-count"><Type size={15} /> {facets ? `${facets.total} 款` : "加载中"}</span>
        </div>
      </header>

      <section className="motion-discovery">
        <LibrarySearch
          value={query}
          onChange={setQuery}
          placeholder="搜索字体气质或名称，比如 窄体标题、衬线正文、等宽"
          ariaLabel="搜索字体"
          suggestions={SEARCH_SUGGESTIONS}
          footer="随附字形来自 Google Fonts · 本机字体按系统安装情况显示"
        />

        <div className="motion-toolbar-row">
          <MotionNavPill
            className="category-switch"
            ariaLabel="字体类型"
            value={kind}
            onChange={setKind}
            items={kindItems.map((entry) => ({
              value: entry.value,
              label: entry.label,
              content: <>{entry.label} <span>{entry.count || "—"}</span></>,
            }))}
          />
          <div className="motion-filter-group" />
          <div className="motion-toolbar-end">
            {activeFilterCount > 0 ? (
              <button type="button" className="filter-reset" onClick={clearFilters}><X size={13} /> 重置</button>
            ) : null}
            <span className="library-total" aria-live="polite">
              <strong>{loading ? "—" : total.toLocaleString("zh-CN")}</strong><span>款</span>
            </span>
          </div>
        </div>
      </section>

      <div className="motion-results-stage">
        {error ? (
          <div className="inline-error"><strong>无法加载字体</strong><span>{error}</span><button className="btn secondary" type="button" onClick={() => setRefreshTick((value) => value + 1)}>重试</button></div>
        ) : null}
        {loading ? (
          <div className="font-grid">
            {Array.from({ length: 8 }).map((_, index) => (
              <div className="font-card skeleton-card" key={index}><div className="font-specimen skeleton-thumb shimmer" /><div className="skeleton-lines"><i className="shimmer" /><i className="short shimmer" /></div></div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="empty-panel">
            <span className="empty-icon"><Type size={26} /></span>
            <h3>无匹配字体</h3>
            <div className="empty-actions">
              {activeFilterCount > 0 ? <button className="btn secondary" type="button" onClick={clearFilters}>清除筛选</button> : null}
            </div>
          </div>
        ) : (
          <MotionStagger className="font-grid">
            {items.map((font) => (
              <FontCard key={font.id} font={font} onOpen={(item, origin) => void openDetail(item, origin)} />
            ))}
          </MotionStagger>
        )}
      </div>

      <Drawer open={Boolean(detail)} onClose={() => setDetail(null)} width="wide" originRef={originRef}>
        {detail ? (
          <DetailLayout
            header={(
              <div className="detail-heading">
                <h2>{detail.title}</h2>
                <div className="detail-badges">
                  <span className="category-pill">{detail.bundled ? "随附字形" : "本机字体"}</span>
                  {detail.bundled ? <span className="source-badge source-remocn">Google Fonts</span> : <span className="source-badge source-shots">System</span>}
                  {detailLoading ? <LoaderCircle className="spin" size={14} /> : null}
                  <span className="detail-id"><code>{detail.id}</code></span>
                </div>
              </div>
            )}
            media={(
              <div className="font-detail-stage" style={{ fontFamily: stack }}>
                <div className="font-detail-hero">Aa 动效</div>
                <div className="font-detail-line">VibeMotion 2026</div>
                <div className="font-detail-glyphs">ABCDEFGHIJKLMNOPQRSTUVWXYZ<br />abcdefghijklmnopqrstuvwxyz<br />0123456789 !?&amp; @#%</div>
              </div>
            )}
          >
            <p className="detail-lead" data-detail-item>
              {detail.descriptionZh ? `${detail.descriptionZh}${detail.description ? ` · ${detail.description}` : ""}` : detail.description || "字体样例"}
            </p>
            <div className="detail-actions" data-detail-item>
              <button className="btn primary" type="button" onClick={() => void copy(detail.call.fontFamily || detail.family, "字体族", "family")}>
                {copiedKey === "family" ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedKey === "family" ? "已复制" : "复制字体族"}</span>
              </button>
              {detail.call.module ? (
                <button className="btn secondary" type="button" onClick={() => void copy(String(detail.call.module), "导入模块", "module")}>
                  {copiedKey === "module" ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copiedKey === "module" ? "已复制" : "复制导入模块"}</span>
                </button>
              ) : null}
              {detail.sourceUrl ? (
                <a className="btn secondary" href={detail.sourceUrl} target="_blank" rel="noreferrer">上游文件 <ArrowUpRight size={14} /></a>
              ) : null}
            </div>

            <div className="detail-facts" data-detail-item>
              <div><span>字体族</span><strong>{detail.family}</strong></div>
              <div><span>类型</span><strong>{detail.bundled ? "随附 woff2 字形" : "调用本机字体"}</strong></div>
              <div><span>版本</span><strong>{detail.version || "—"}</strong></div>
              <div><span>来源</span><strong>{detail.origin === "studio" ? "江小道模板用字" : "Remocn 组件用字"}</strong></div>
              <div><span>许可</span><strong>{detail.license}</strong></div>
              <div><span>上游版本</span><strong title={detail.id}>{detail.bundled ? "@remotion/google-fonts" : "系统字体"}</strong></div>
            </div>

            <section className="detail-block" data-detail-item>
              <h4>调用配置</h4>
              <div className="detail-block-body">
                <pre className="style-code">{JSON.stringify(detail.call, null, 2)}</pre>
                {detail.sourceText ? <pre className="style-code">{detail.sourceText}</pre> : null}
              </div>
            </section>

            {detail.description ? (
              <section className="detail-block" data-detail-item>
                <h4>说明</h4>
                <div className="detail-block-body"><p>{detail.description}</p></div>
              </section>
            ) : null}

            <section className="detail-block" data-detail-item>
              <h4>许可与署名</h4>
              <div className="detail-block-body">
                <p>{detail.attribution}</p>
                {detail.licenseUrl ? (
                  <p><a href={detail.licenseUrl} target="_blank" rel="noreferrer">许可原文 <ArrowUpRight size={12} /></a></p>
                ) : null}
                {!detail.bundled ? <p className="style-license-note">本机字体未随库分发；若未安装，浏览器会显示替代字形。</p> : null}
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

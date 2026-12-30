import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowUpRight,
  Check,
  CloudDownload,
  Copy,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import { api, notifyDataChanged } from "../api";
import { MotionStagger } from "../components/MotionStagger";
import { StatCard } from "../components/StatCard";
import { useToast } from "../components/Toast";
import type { Overview } from "../types";
import { compactNumber, relativeTime, titleForToday } from "../utils";

const SOURCE_COLORS: Record<string, string> = {
  remocn: "var(--orange)",
  shotcraft: "var(--green)",
  effects: "var(--blue)",
  shots: "var(--yellow)",
  other: "var(--blue)",
};

function ActivityChart({ data }: { data: Overview["trend"] }) {
  const width = 680;
  const height = 228;
  const left = 34;
  const right = 18;
  const top = 18;
  const bottom = 38;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const maxValue = Math.max(1, ...data.map((point) => point.count));
  const points = data.map((point, index) => ({
    ...point,
    x: left + (data.length <= 1 ? plotW / 2 : (index / (data.length - 1)) * plotW),
    y: top + plotH - (point.count / maxValue) * plotH,
  }));
  const hasData = data.some((point) => point.count > 0);
  const linePath = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  const areaPath = `${linePath} L ${points[points.length - 1]?.x ?? left} ${top + plotH} L ${points[0]?.x ?? left} ${top + plotH} Z`;
  const ticks = maxValue <= 2 ? [0, 1] : [0, 0.5, 1];
  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="activity-chart" role="img" aria-label="近 7 天入库动态">
        <defs>
          <linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--orange)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="var(--orange)" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {ticks.map((ratio) => {
          const y = top + plotH - ratio * plotH;
          const value = Math.round(maxValue * ratio);
          return (
            <g key={ratio}>
              <line x1={left} x2={width - right} y1={y} y2={y} stroke="var(--line)" strokeDasharray={ratio === 0 ? undefined : "3 5"} />
              <text x={left - 10} y={y + 4} textAnchor="end" className="chart-tick">{value}</text>
            </g>
          );
        })}
        {hasData ? (
          <>
            <path d={areaPath} fill="url(#activity-fill)" />
            <path d={linePath} fill="none" stroke="var(--orange)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : null}
        {points.map((point) => (
          <g key={point.date}>
            <circle cx={point.x} cy={point.y} r={point.count > 0 ? 4.5 : 3.5} fill="var(--surface)" stroke={point.count > 0 ? "var(--orange)" : "var(--line-strong)"} strokeWidth="2.2" />
            <text x={point.x} y={height - 12} textAnchor="middle" className="chart-label">{point.label}</text>
          </g>
        ))}
      </svg>
      {!hasData ? <div className="chart-empty">暂无数据</div> : null}
    </div>
  );
}

function SourceDonut({ sources }: { sources: Overview["sources"] }) {
  const total = sources.reduce((sum, item) => sum + item.count, 0);
  const radius = 55;
  const stroke = 18;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="donut-layout">
      <div className="donut-ring">
        <svg viewBox="0 0 140 140" aria-label="素材来源分布">
          <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
          {sources.map((source) => {
            const fraction = total ? source.count / total : 0;
            const length = fraction * circumference;
            const dashOffset = -offset;
            offset += length;
            return (
              <circle
                key={source.key}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={SOURCE_COLORS[source.key] ?? SOURCE_COLORS.other}
                strokeWidth={stroke}
                strokeDasharray={`${Math.max(0, length - 3)} ${circumference - Math.max(0, length - 3)}`}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
                transform="rotate(-90 70 70)"
              />
            );
          })}
        </svg>
        <div className="donut-center">
          <strong>{compactNumber(total)}</strong>
          <span>条候选素材</span>
        </div>
      </div>
      <div className="donut-legend">
        {sources.map((source) => {
          const percent = total ? Math.round((source.count / total) * 100) : 0;
          return (
            <div className="legend-row" key={source.key}>
              <span className="legend-dot" style={{ background: SOURCE_COLORS[source.key] ?? SOURCE_COLORS.other }} />
              <div className="legend-copy">
                <strong>{source.label}</strong>
                <span>{source.adopted} 个已收录</span>
              </div>
              <div className="legend-value">
                <strong>{compactNumber(source.count)}</strong>
                <span>{percent}%</span>
              </div>
            </div>
          );
        })}
        {sources.length === 0 ? <div className="muted">尚未同步素材目录</div> : null}
      </div>
    </div>
  );
}

export function OverviewPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const load = useCallback(async (quiet = false) => {
    try {
      const data = await api.overview();
      setOverview(data);
      setError("");
    } catch (err) {
      if (!quiet) setError(err instanceof Error ? err.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => void load(true);
    window.addEventListener("pmh:data-changed", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("pmh:data-changed", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  useEffect(() => {
    if (!overview?.sync.running) return;
    const timer = window.setInterval(() => void load(true), 1300);
    return () => window.clearInterval(timer);
  }, [overview?.sync.running, load]);

  const handleSync = async () => {
    try {
      await api.motions.triggerSync();
      toast("已开始同步上游目录", "info");
      window.setTimeout(() => void load(true), 200);
    } catch (err) {
      toast(err instanceof Error ? err.message : "同步失败", "error");
    }
  };

  const semanticCopy = useMemo(() => {
    if (!overview) return "加载中";
    const semantic = overview.semantic;
    if (semantic.ready) return `${semantic.vectors}/${semantic.motions}`;
    if (semantic.model_ready) return "建索引中";
    return "未就绪";
  }, [overview]);

  if (loading && !overview) {
    return (
      <div className="page page-loading">
        <LoaderCircle className="spin" size={24} />
        <span>正在打开工作台...</span>
      </div>
    );
  }
  if (error && !overview) {
    return (
      <div className="page">
        <div className="inline-error">
          <strong>无法连接本地服务</strong>
          <span>{error}</span>
          <button className="btn secondary" type="button" onClick={() => void load()}>重试</button>
        </div>
      </div>
    );
  }
  if (!overview) return null;
  const counts = overview.counts;
  const sync = overview.sync;

  return (
    <div className="page overview-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">{titleForToday()}</div>
          <h1>工作台总览</h1>
        </div>
        <div className="head-actions">
          <button className="btn secondary" type="button" onClick={() => void load()}>
            <RefreshCw size={15} /> 刷新
          </button>
          <button className="btn primary" type="button" onClick={handleSync} disabled={sync.running}>
            {sync.running ? <LoaderCircle className="spin" size={16} /> : <CloudDownload size={16} />}
            {sync.running ? "同步中" : "同步上游"}
          </button>
        </div>
      </header>

      {sync.running ? (
        <div className="sync-banner">
          <div className="sync-copy"><LoaderCircle className="spin" size={16} /><span>{sync.message || "正在同步上游目录"}</span></div>
          <div className="progress-track"><div className="progress-fill" style={{ width: `${Math.max(2, sync.progress * 100)}%` }} /></div>
        </div>
      ) : null}
      {sync.stage === "error" && sync.error ? (
        <div className="inline-error compact"><strong>同步失败</strong><span>{sync.error}</span></div>
      ) : null}

      <MotionStagger className="stat-grid" from="center">
        <StatCard featured label="素材目录" value={compactNumber(counts.motionsTotal)} caption={`${counts.motionsCandidates} 候选 · ${counts.motionsAdopted} 正式`} />
        <StatCard label="正式动效库" value={counts.motionsAdopted} />
        <StatCard label="优秀视频集" value={counts.collected} caption={counts.activeJobs > 0 ? `${counts.activeJobs} 个任务下载中` : counts.failedJobs > 0 ? `${counts.failedJobs} 个任务失败` : undefined} />
        <StatCard label="已上作品集" value={counts.works} />
      </MotionStagger>

      <MotionStagger className="asset-strip" from="center">
        <Link className="asset-link" to="/styles">
          <span className="asset-copy">
            <span>视觉风格</span>
            <strong>{compactNumber(counts.styles)}</strong>
            <small>{counts.stylesAtlas} 条图谱 · {counts.stylesPalette} 套配色主题</small>
          </span>
          <ArrowUpRight size={15} />
        </Link>
        <Link className="asset-link" to="/fonts">
          <span className="asset-copy">
            <span>字体</span>
            <strong>{compactNumber(counts.fonts)}</strong>
            <small>{counts.fontsBundled} 随附字形 · {counts.fontsSystem} 本机字体</small>
          </span>
          <ArrowUpRight size={15} />
        </Link>
        <Link className="asset-link" to="/sounds">
          <span className="asset-copy">
            <span>音效</span>
            <strong>{compactNumber(counts.sounds)}</strong>
            <small>{counts.soundsLocal} 本地可试听 · {counts.soundsOnline} 外站索引</small>
          </span>
          <ArrowUpRight size={15} />
        </Link>
        <Link className="asset-link" to="/bgm">
          <span className="asset-copy">
            <span>背景音乐</span>
            <strong>{compactNumber(counts.bgm)}</strong>
            <small>{counts.bgm-counts.bgmGenerated} 首导入 · {counts.bgmGenerated} 首 AI 生成</small>
          </span>
          <ArrowUpRight size={15} />
        </Link>
      </MotionStagger>

      <section className="overview-grid main-charts">
        <div className="panel chart-panel">
          <div className="panel-head">
            <div>
              <h2>近 7 天入库动态</h2>
            </div>
            <div className="legend-pill"><i /> 入库事件</div>
          </div>
          <ActivityChart data={overview.trend} />
        </div>
        <div className="panel donut-panel">
          <div className="panel-head">
            <div>
              <h2>素材来源</h2>
            </div>
          </div>
          <SourceDonut sources={overview.sources} />
        </div>
      </section>

      <section className="overview-grid bottom-grid">
        <div className="panel recent-panel">
          <div className="panel-head">
            <div>
              <h2>最近动态</h2>
            </div>
            <span className="soft-badge">{overview.recent.length} 条</span>
          </div>
          {overview.recent.length === 0 ? (
            <div className="empty-inline">
              <Activity size={20} />
              <strong>暂无动态</strong>
            </div>
          ) : (
            <div className="activity-list">
              {overview.recent.slice(0, 7).map((item) => (
                <div className="activity-row" key={item.id}>
                  <div className="activity-copy">
                    <strong>{item.message || item.action}</strong>
                    <span>{item.actor === "agent" ? "Agent" : item.actor === "system" ? "系统" : "你"} · {relativeTime(item.createdAt)}</span>
                  </div>
                  {item.actor === "agent" ? <span className="ai-tag">AI</span> : null}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="overview-side">
          <div className="panel quick-panel">
            <div className="panel-head"><div><h2>快捷操作</h2></div></div>
            <MotionStagger className="quick-grid">
              <Link className="quick-action" to="/studio">
                <span><strong>动效工作台</strong></span>
                <ArrowUpRight size={15} />
              </Link>
              <Link className="quick-action" to="/motions">
                <span><strong>动效素材库</strong></span>
                <ArrowUpRight size={15} />
              </Link>
              <Link className="quick-action" to="/collected">
                <span><strong>优秀视频集</strong></span>
                <ArrowUpRight size={15} />
              </Link>
              <Link className="quick-action" to="/works">
                <span><strong>添加作品</strong></span>
                <ArrowUpRight size={15} />
              </Link>
            </MotionStagger>
          </div>

          <div className="panel agent-panel">
            <div className="agent-head">
              <div><strong>Agent 接入</strong><span>Codex App Server</span></div>
              <span className="online-pill"><i /> 在线</span>
            </div>
            <div className="agent-rows">
              <div><span>素材库</span><code>/api/motions</code></div>
              <div><span>背景音乐</span><code>/api/bgm</code></div>
              <div><span>视频集</span><code>/api/collected</code></div>
              <div><span>作品集</span><code>/api/works</code></div>
              <div><span>语义索引</span><strong className={overview.semantic.ready ? "ok" : ""}>{semanticCopy}</strong></div>
            </div>
            <button
              className="copy-endpoint"
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText("http://127.0.0.1:4780");
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              }}
            >
              <code>http://127.0.0.1:4780</code>
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

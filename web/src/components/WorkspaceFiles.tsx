import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Download, FileCode2, FileText, Film, Music2, Plus, RefreshCw, Search, X } from "lucide-react";
import { api } from "../api";
import type { WorkspaceFile, WorkspaceProject } from "../types";
import { formatBytes, formatDuration } from "../utils";
import { MotionNavPill } from "./MotionNavPill";
import { RichText } from "./CodexConversation";
import "./WorkspaceFiles.css";

const groups = ["全部", "文档", "视频", "音频", "图片", "工程"] as const;
type Group = typeof groups[number];
const tabs = groups.map((value) => ({ value, label: value, content: value }));
const ws = api.workspaces;

function describe(file: WorkspaceFile) {
  const name = file.path.split("/").at(-1)!;
  const ext = name.split(".").at(-1)!.toLowerCase();
  const html = ["html", "htm"].includes(ext);
  const group: Group =
    /^(mp4|mov|webm|m4v|avi|mkv)$/.test(ext) ? "视频" :
    /^(mp3|wav|m4a|aac|ogg|flac|opus|aif|aiff)$/.test(ext) ? "音频" :
    /^(jpg|jpeg|png|webp|gif|svg|avif|bmp|tif|tiff)$/.test(ext) ? "图片" :
    /^(md|mdx|markdown|txt|csv|srt|vtt|pdf|docx?|pptx?|xlsx?)$/.test(ext) ||
      (html && name !== "index.html") ? "文档" : "工程";
  // Prefer authored documents and previews over scaffold, code and source assets.
  const rank = /^(AGENTS\.md|submissions\/README\.md|vendor\/)/.test(file.path) ? 8 :
    /^(notes\/)?(分镜|storyboard|脚本|script)[^/]*\.(md|html?|txt)$/i.test(file.path) ? 0 :
    group === "文档" && !file.path.startsWith("notes/src/") ? 1 :
    group === "视频" ? 2 : group === "音频" ? 3 : group === "图片" ? 4 : 5;
  return { ...file, group, name, ext, html, rank };
}
type Item = ReturnType<typeof describe>;

function liveUrl(project: WorkspaceProject, item: Item) {
  const file = item.path === "index.html" ? "__preview" : item.path.split("/").map(encodeURIComponent).join("/");
  const url = new URL(file, project.livePreviewUrl);
  url.searchParams.set("v", String(item.modified));
  return url.href;
}

function FileTextPreview({ item, project }: { item: Item; project: WorkspaceProject }) {
  const [result, setResult] = useState<{ text: string; truncated: boolean }>();
  const [error, setError] = useState("");
  const binary = /^(woff2?|ttf|otf|pdf|zip|docx?|xlsx?|pptx?|bin|psd|blend|glb)$/.test(item.ext);
  useEffect(() => {
    if (binary) return;
    const task = new AbortController();
    ws.fileText(project.id, item.path, task.signal)
      .then(setResult)
      .catch((err) => { if (!task.signal.aborted) setError(err.message); });
    return () => task.abort();
  }, [project.id, item.path, binary]);
  if (binary) return <small>此格式可下载后查看。</small>;
  if (error) return <p className="ws-muted">{error}，可下载查看。</p>;
  if (!result) return <small role="status">正在读取…</small>;
  if (!result.text) return <small>文件为空</small>;
  return <>
    {result.truncated && <small>仅预览前 512 KB</small>}
    {["md", "markdown"].includes(item.ext)
      ? <RichText text={result.text} baseUrl={liveUrl(project, item)} />
      : <pre tabIndex={0}>{result.text}</pre>}
  </>;
}

function FilePreview({ item, project, close }: { item: Item; project: WorkspaceProject; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [source, setSource] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const url = liveUrl(project, item);
  const error = () => setFailed(true);
  return (
    <dialog ref={dialog} aria-label={item.name} className="ws ws-dialog output-preview"
      onCancel={close} onKeyDown={(e) => { if (e.key === "Escape") e.stopPropagation(); }}
      onClick={(e) => { if (e.target === dialog.current) close(); }}>
      <header className="ws-bar">
        <strong title={item.path}>{item.name}</strong>
        {item.html && <button className="btn secondary tiny" onClick={() => setSource(!source)}>
          {source ? "预览" : "源码"}
        </button>}
        {(item.html || ["图片", "视频", "音频"].includes(item.group)) &&
          <a className="chat-icon" href={url} target="_blank" rel="noreferrer"
            aria-label="在新标签页打开" title="在新标签页打开"><ArrowUpRight size={17} /></a>}
        <a href={ws.fileUrl(project.id, item.path)} download={item.name}
          className="chat-icon" aria-label="下载文件" title="下载文件"><Download size={16} /></a>
        <button className="chat-icon" aria-label="关闭预览" title="关闭预览" onClick={close}><X size={18} /></button>
      </header>
      <div className="output-content">
        {failed ? <small role="alert">无法预览此文件，可下载查看。</small>
          : item.html && !source ? <iframe src={url} title={item.name}
              sandbox="allow-scripts allow-same-origin allow-downloads allow-popups" allowFullScreen />
          : item.group === "视频" ? <video key={url} controls playsInline src={url} onError={error} />
          : item.group === "音频" ? <audio controls src={url} onError={error} />
          : item.group === "图片" ? <img src={url} alt={item.name} onError={error} />
          : <FileTextPreview project={project} item={item} />}
      </div>
    </dialog>
  );
}

type CheckReport = {
  error?: string;
  hasAudio: boolean;
  peakDb: number | null;
  intervals: { kind: "black" | "freeze" | "silence"; start: number; end: number }[];
};

function VideoCheck({ report, url }: { report: CheckReport; url: string }) {
  if (report.error) return <small className="ws-muted">{report.error}</small>;
  const { intervals, peakDb, hasAudio } = report;
  const labels = { black: "近黑画面", freeze: "画面静止", silence: "静音" };
  const audio = !hasAudio ? "无音轨" : peakDb == null ? "峰值未测得" : `峰值 ${peakDb} dBFS`;
  const summary = <>视听检查 · {audio}{peakDb != null && peakDb > -1 ? "（偏高）" : ""}</>;
  if (!intervals.length) return <small className="ws-muted">{summary}</small>;
  return (
    <details className="output-check">
      <summary>{summary} · {intervals.length} 处可复查</summary>
      {intervals.map(({ kind, start, end }, i) => (
        <a key={i} href={url + "#t=" + Math.max(0, start - 0.5)} target="_blank" rel="noreferrer">
          {labels[kind]} · {start.toFixed(2)}–{end.toFixed(2)} 秒
        </a>
      ))}
    </details>
  );
}

function RenderedFiles({ project }: { project: WorkspaceProject }) {
  const rendered = project.renders.filter(r =>
    r.status === "succeeded" && r.videoUrl && r.revisionId === project.currentRevision);
  if (!rendered.length) return null;
  return (
    <section className="output-renders">
      {rendered.map(r => {
        const name = r.kind === "final" ? "成片" : "预览视频";
        const check = project.artifacts.find(a => a.kind === "av_check" && a.meta.renderId === r.id);
        return (
          <div key={r.id}>
            <div className="ws-line">
              <a href={r.videoUrl!} target="_blank" rel="noreferrer" className="output-render" title="打开视频">
                {r.coverUrl && <img src={r.coverUrl} alt="" />}
                <span><strong>{name} · {r.revisionId.split("-")[0].toUpperCase()}</strong>
                  <small>MP4 · {formatDuration(r.durationSeconds)} · {formatBytes(r.filesize)}</small>
                </span>
              </a>
              <a className="btn secondary tiny" href={r.videoUrl!} download={project.title + ".mp4"}>
                <Download size={14} />下载
              </a>
            </div>
            {check && <VideoCheck report={check.meta as CheckReport} url={r.videoUrl!} />}
          </div>
        );
      })}
    </section>
  );
}

export function WorkspaceFiles({ project, onReference }: {
  project: WorkspaceProject;
  onReference: (path: string) => void;
}) {
  const [files, setFiles] = useState<Item[]>();
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const [busy, setBusy] = useState(true);
  const [filter, setFilter] = useState<Group>("全部");
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(8);
  const [view, open] = useState<Item>();
  const { id, currentRevision, running } = project;
  useEffect(() => {
    const task = new AbortController();
    let timer = 0;
    async function load() {
      try {
        const { items } = await ws.files(id, task.signal);
        if (task.signal.aborted) return;
        setFiles(items.map(describe).sort((a, b) =>
          a.rank - b.rank || b.modified - a.modified || a.path.localeCompare(b.path, "zh-CN")));
        setError("");
      } catch (err) {
        if (!task.signal.aborted) setError(err instanceof Error ? err.message : "文件列表读取失败");
      } finally {
        if (!task.signal.aborted) {
          setBusy(false);
          if (running) timer = window.setTimeout(load, 3000);
        }
      }
    }
    void load();
    return () => { task.abort(); window.clearTimeout(timer); };
  }, [id, currentRevision, running, revision]);

  const term = query.trim().toLowerCase();
  const matching = (files || []).filter(f =>
    (filter === "全部" || f.group === filter) && f.path.toLowerCase().includes(term));
  const show = matching.slice(0, limit);
  return (
    <>
      <RenderedFiles project={project} />
      <section className="output-files">
        <div className="ws-line">
          <h3>工作区文件</h3>
          {files && <small>{matching.length}</small>}
          {running && <small className="output-live" role="status">实时更新</small>}
          <span className="ws-spacer" />
          <button className="chat-icon" title="搜索文件" aria-label="搜索文件" aria-expanded={search}
            onClick={() => { setSearch(!search); setQuery(""); setLimit(8); }}><Search size={15} /></button>
          <button className="chat-icon" title="刷新文件" aria-label="刷新文件" disabled={busy}
            onClick={() => { setBusy(true); refresh(v => v + 1); }}>
            <RefreshCw size={15} className={busy ? "spin" : ""} />
          </button>
        </div>
        {search && <input autoFocus type="search" value={query} placeholder="搜索文件名或路径"
          aria-label="搜索文件名或路径" onChange={(e) => { setQuery(e.target.value); setLimit(8); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") { e.stopPropagation(); setQuery(""); setSearch(false); }
          }} />}
        <div className="category-scroll">
          <MotionNavPill items={tabs} className="category-pills" value={filter} ariaLabel="文件类型"
            onChange={(next, control) => {
              setFilter(next); setLimit(8);
              control?.scrollIntoView({ block: "nearest", inline: "nearest" });
            }} />
        </div>
        {error && <small className="ws-alert" role="alert">{error}</small>}
        {!files && !error && <small role="status">正在读取文件…</small>}
        {files && !matching.length && <small>{files.length ? "没有匹配的文件" : "工作区暂无文件"}</small>}
        <div key={filter} className="output-list">
          {show.map((item) => {
            const Icon = item.group === "文档" ? FileText : item.group === "视频" ? Film :
              item.group === "音频" ? Music2 : FileCode2;
            return (
              <div className="output-row" key={item.path}>
                <button className="output-open" title={item.path} onClick={() => open(item)}>
                  {item.group === "图片"
                    ? <img loading="lazy" alt="" src={liveUrl(project, item)} />
                    : <Icon size={17} aria-hidden="true" />}
                  <span>
                    <strong>{item.name}</strong>
                    <small>{item.path.slice(0, -item.name.length) || "./"}</small>
                  </span>
                </button>
                <small>{item.size ? formatBytes(item.size) : "0 B"}</small>
                {!project.archived && (
                  <button className="chat-icon" title="引用到对话" aria-label={"引用 " + item.path}
                    onClick={() => onReference(item.path)}><Plus size={16} /></button>
                )}
                <a className="chat-icon" title="下载" aria-label={"下载 " + item.path}
                  href={ws.fileUrl(id, item.path)} download={item.name}><Download size={15} /></a>
              </div>
            );
          })}
        </div>
        {matching.length > 8 && (
          <button className="output-more"
            onClick={() => setLimit(limit < matching.length ? limit + 40 : 8)}>
            {limit < matching.length ? "显示更多（剩余 " + (matching.length - limit) + "）" : "收起文件"}
          </button>
        )}
      </section>
      {view && <FilePreview item={view} project={project} close={() => open(undefined)} />}
    </>
  );
}

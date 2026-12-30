import { useActionDialog } from "../components/ActionDialog";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  CalendarDays,
  CheckCircle2,
  CirclePlay,
  Clapperboard,
  FileUp,
  Film,
  FolderOpen,
  Layers3,
  LoaderCircle,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  WandSparkles,
  X,
} from "lucide-react";
import { api, notifyDataChanged } from "../api";
import { DetailLayout } from "../components/DetailLayout";
import { Drawer, Modal } from "../components/Drawer";
import { MotionStagger } from "../components/MotionStagger";
import { useToast } from "../components/Toast";
import type { Work } from "../types";
import { formatBytes, formatDate, formatDuration, relativeTime, useDebounced } from "../utils";

type UploadForm = {
  title: string;
  description: string;
  tags: string;
  project: string;
  tools: string;
  models: string;
  script: string;
  prompt: string;
  projectPath: string;
  motionIds: string;
};

const emptyForm: UploadForm = {
  title: "",
  description: "",
  tags: "",
  project: "",
  tools: "",
  models: "",
  script: "",
  prompt: "",
  projectPath: "",
  motionIds: "",
};

function WorkCard({ work, onOpen }: { work: Work; onOpen: (work: Work, origin: HTMLElement) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  return (
    <article
      className="work-card"
      tabIndex={0}
      role="button"
      onClick={(event) => onOpen(work, event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          onOpen(work, event.currentTarget);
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
      <div className="work-card-thumb">
        {work.proxyUrl ? (
          <video ref={videoRef} src={work.proxyUrl} poster={work.coverUrl ?? undefined} muted loop playsInline preload="metadata" />
        ) : work.coverUrl ? (
          <img src={work.coverUrl} alt={work.title} loading="lazy" />
        ) : (
          <div className="video-placeholder"><Clapperboard size={32} /></div>
        )}
        <span className="duration-chip">{formatDuration(work.duration)}</span>
        <span className={`publisher-chip ${work.publishedBy}`}>
          {work.publishedBy === "agent" ? <Bot size={12} /> : <UserRound size={12} />}
          {work.publishedBy === "agent" ? "Agent 发布" : "手动添加"}
        </span>
        <span className="video-play-overlay"><CirclePlay size={19} /></span>
      </div>
      <div className="work-card-body">
        <h3>{work.title}</h3>
        {work.description ? <p>{work.description}</p> : null}
        <div className="work-card-meta">
          <span><CalendarDays size={13} /> {relativeTime(work.createdAt)}</span>
          {work.motions.length > 0 ? <span><Layers3 size={13} /> {work.motions.length} 个动效</span> : null}
        </div>
        {work.tags.length > 0 ? <div className="tag-row compact">{work.tags.slice(0, 3).map((tag) => <span className="tag-chip" key={tag}>{tag}</span>)}</div> : null}
      </div>
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><strong>{value}</strong></div>;
}

export function WorksPage() {
  const [items, setItems] = useState<Work[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounced(query, 260);
  const [refreshTick, setRefreshTick] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [form, setForm] = useState<UploadForm>(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [detail, setDetail] = useState<Work | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const { confirmAction } = useActionDialog();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const detailOriginRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.works.list(debouncedQuery)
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
  }, [debouncedQuery, refreshTick]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const chooseFile = (next: File | null) => {
    if (!next) return;
    if (!next.type.startsWith("video/") && !/\.(mp4|mov|m4v|webm|mkv)$/i.test(next.name)) {
      toast("请选择视频文件", "error");
      return;
    }
    setFile(next);
    setForm((current) => ({
      ...current,
      title: current.title || next.name.replace(/\.[^.]+$/, ""),
    }));
  };

  const closeUpload = () => {
    if (uploading) return;
    setUploadOpen(false);
    setFile(null);
    setForm(emptyForm);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const openUpload = () => {
    setForm(emptyForm);
    setFile(null);
    setUploadOpen(true);
  };

  const submitUpload = async () => {
    if (!file) {
      toast("请先选择一条最终成片", "error");
      return;
    }
    if (!form.title.trim()) {
      toast("请填写作品标题", "error");
      return;
    }
    setUploading(true);
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("title", form.title.trim());
      data.append("description", form.description);
      data.append("tags", form.tags);
      data.append("project", form.project);
      data.append("tools", form.tools);
      data.append("models", form.models);
      data.append("script", form.script);
      data.append("prompt", form.prompt);
      data.append("project_path", form.projectPath);
      data.append("motion_ids", form.motionIds);
      const created = await api.works.upload(data);
      toast(`已添加：${created.title}`, "success");
      setUploading(false);
      closeUpload();
      setRefreshTick((value) => value + 1);
      notifyDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "作品入库失败", "error");
      setUploading(false);
    }
  };

  const openDetail = async (work: Work, origin: HTMLElement) => {
    detailOriginRef.current = origin;
    setDetail(work);
    setDetailLoading(true);
    try {
      setDetail(await api.works.detail(work.id));
    } catch (err) {
      toast(err instanceof Error ? err.message : "加载详情失败", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const removeWork = async () => {
    if (!detail) return;
    const confirmed = await confirmAction({
      title: "移除作品？",
      description: `将从作品集移除“${detail.title}”，同时删除平台保存的成片、代理文件和封面。`,
      action: "移除作品",
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.works.delete(detail.id);
      setDetail(null);
      setRefreshTick((value) => value + 1);
      toast("已移除作品", "info");
      notifyDataChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "移除失败", "error");
    }
  };

  const setField = (key: keyof UploadForm, value: string) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <div className="page works-page">
      <header className="page-head">
        <div>
          <h1>已上作品集</h1>
        </div>
        <div className="head-actions">
          <button className="btn primary" type="button" onClick={openUpload}><Plus size={16} /> 添加作品</button>
        </div>
      </header>

      <div className="list-toolbar">
        <div className="search-box">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索作品、标签、工具" />
          {query ? <button className="icon-button ghost tiny" type="button" onClick={() => setQuery("")}><X size={14} /></button> : null}
        </div>
        <span className="list-count">{total} 条</span>
      </div>

      {error ? <div className="inline-error"><strong>无法加载作品</strong><span>{error}</span></div> : null}

      {loading ? (
        <div className="work-grid">{[0, 1, 2].map((index) => <div className="work-card skeleton-card" key={index}><div className="skeleton-thumb shimmer" /><div className="skeleton-lines"><i className="shimmer" /><i className="short shimmer" /></div></div>)}</div>
      ) : items.length === 0 ? (
        <div className="empty-panel works-empty">
          <span className="empty-icon"><Clapperboard size={28} /></span>
          <h3>{query ? "无匹配作品" : "暂无作品"}</h3>
          {query ? <button className="btn secondary" type="button" onClick={() => setQuery("")}>清除搜索</button> : null}
        </div>
      ) : (
        <MotionStagger className="work-grid">
          {items.map((work) => <WorkCard key={work.id} work={work} onOpen={(item, origin) => void openDetail(item, origin)} />)}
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
                <h2>{detail.title}</h2>
                <div className="detail-badges">
                  <span className={`publisher-chip static ${detail.publishedBy}`}>{detail.publishedBy === "agent" ? <Bot size={12} /> : <UserRound size={12} />}{detail.publishedBy === "agent" ? "Agent 发布" : "手动添加"}</span>
                  <span className="detail-date">收录于 {formatDate(detail.createdAt, true)}</span>
                  {detailLoading ? <LoaderCircle className="spin" size={14} /> : null}
                </div>
              </div>
            )}
            media={(
              <div className="detail-preview work-detail-player">
                {detail.proxyUrl ? <video controls playsInline poster={detail.coverUrl ?? undefined} src={detail.proxyUrl} /> : <div className="video-placeholder"><Film size={34} /></div>}
              </div>
            )}
          >
            {detail.description ? <p className="detail-lead detail-description" data-detail-item>{detail.description}</p> : null}
            {detail.tags.length > 0 ? <div className="tag-row detail-leading-tags" data-detail-item>{detail.tags.map((tag) => <span className="tag-chip" key={tag}>{tag}</span>)}</div> : null}
            <div className="detail-facts" data-detail-item>
              <Fact label="时长" value={formatDuration(detail.duration)} />
              <Fact label="分辨率" value={detail.width && detail.height ? `${detail.width} × ${detail.height}` : "—"} />
              <Fact label="帧率" value={detail.fps ? `${Number(detail.fps.toFixed(2))} fps` : "—"} />
              <Fact label="画幅" value={detail.aspectRatio || "—"} />
              <Fact label="文件大小" value={formatBytes(detail.filesize)} />
              <Fact label="项目" value={detail.project || "—"} />
            </div>

            <section className="detail-block" data-detail-item>
              <h4><Layers3 size={15} /> 本次使用的动效素材</h4>
              {detail.motions.length > 0 ? (
                <div className="linked-motion-list">
                  {detail.motions.map((motion) => (
                    <div className="linked-motion" key={motion.id}>
                      <span className="linked-icon"><WandSparkles size={15} /></span>
                      <div><strong>{motion.title || motion.id}</strong><code>{motion.id}{motion.version ? ` · ${motion.version.slice(0, 8)}` : ""}</code></div>
                    </div>
                  ))}
                </div>
              ) : <p className="muted">这条作品没有关联动效素材。</p>}
            </section>

            {detail.tools.length > 0 || detail.models.length > 0 ? (
              <section className="detail-block" data-detail-item>
                <h4><Sparkles size={15} /> 工具与模型</h4>
                {detail.tools.length > 0 ? <div className="labeled-chips"><span>工具</span>{detail.tools.map((tool) => <span className="tag-chip" key={tool}>{tool}</span>)}</div> : null}
                {detail.models.length > 0 ? <div className="labeled-chips"><span>模型</span>{detail.models.map((model) => <span className="tag-chip" key={model}>{model}</span>)}</div> : null}
              </section>
            ) : null}
            {detail.script ? <section className="detail-block" data-detail-item><h4>脚本</h4><p className="pre-line">{detail.script}</p></section> : null}
            {detail.prompt ? <section className="detail-block" data-detail-item><h4>提示词</h4><p className="pre-line">{detail.prompt}</p></section> : null}
            {detail.projectPath ? <section className="detail-block" data-detail-item><h4><FolderOpen size={15} /> 源工程路径</h4><div className="file-path-box"><FolderOpen size={15} /><code>{detail.projectPath}</code></div></section> : null}
            <section className="detail-block" data-detail-item>
              <h4><CheckCircle2 size={15} /> 受管成片</h4>
              <div className="file-path-box"><Film size={15} /><code>{detail.localPath}</code></div>
              <p className="detail-checksum">SHA-256 · {detail.sha256}</p>
            </section>
            <div className="detail-footer-actions" data-detail-item>
              <button className="btn secondary danger-text" type="button" onClick={() => void removeWork()}><Trash2 size={15} /> 移除作品</button>
            </div>
          </DetailLayout>
        ) : null}
      </Drawer>

      <Modal open={uploadOpen} onClose={closeUpload} title="添加作品" width={720}>
        <div className="upload-form">
          {!file ? (
            <div
              className={`dropzone ${dragOver ? "dragover" : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(event) => event.key === "Enter" && fileInputRef.current?.click()}
              onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragOver(false);
                chooseFile(event.dataTransfer.files?.[0] ?? null);
              }}
            >
              <span className="dropzone-icon"><FileUp size={24} /></span>
              <strong>拖入成片或点击选择</strong>
              <span>MP4 · MOV · WebM · MKV</span>
              <input ref={fileInputRef} type="file" accept="video/*,.mp4,.mov,.m4v,.webm,.mkv" hidden onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
            </div>
          ) : (
            <div className="selected-file">
              <div className="selected-preview">
                {previewUrl ? <video src={previewUrl} controls muted playsInline /> : null}
              </div>
              <div className="selected-file-info">
                <span className="soft-badge"><CheckCircle2 size={13} /> 已选择</span>
                <strong>{file.name}</strong>
                <span>{formatBytes(file.size)} · {file.type || "video"}</span>
                <button className="btn tiny secondary" type="button" onClick={() => { setFile(null); setForm(emptyForm); if (fileInputRef.current) fileInputRef.current.value = ""; }}>重新选择</button>
              </div>
            </div>
          )}

          <div className="form-grid">
            <label className="field span-2"><span>作品标题 <em>*</em></span><input value={form.title} onChange={(event) => setField("title", event.target.value)} placeholder="标题" /></label>
            <label className="field span-2"><span>简介</span><textarea rows={2} value={form.description} onChange={(event) => setField("description", event.target.value)} placeholder="可选" /></label>
            <label className="field"><span>标签</span><input value={form.tags} onChange={(event) => setField("tags", event.target.value)} placeholder="发布片，产品演示" /></label>
            <label className="field"><span>项目 / 客户</span><input value={form.project} onChange={(event) => setField("project", event.target.value)} placeholder="可选" /></label>
            <label className="field span-2"><span>关联动效素材 ID</span><input value={form.motionIds} onChange={(event) => setField("motionIds", event.target.value)} placeholder="remocn:soft-blur-in, shotcraft:flying-words" /></label>
          </div>

          <details className="more-fields">
            <summary>更多信息</summary>
            <div className="form-grid">
              <label className="field"><span>使用工具</span><input value={form.tools} onChange={(event) => setField("tools", event.target.value)} placeholder="Remotion, Codex" /></label>
              <label className="field"><span>使用模型</span><input value={form.models} onChange={(event) => setField("models", event.target.value)} placeholder="可选" /></label>
              <label className="field span-2"><span>源工程路径</span><input value={form.projectPath} onChange={(event) => setField("projectPath", event.target.value)} placeholder="/abs/path/to/project" /></label>
              <label className="field span-2"><span>脚本</span><textarea rows={2} value={form.script} onChange={(event) => setField("script", event.target.value)} placeholder="可选" /></label>
              <label className="field span-2"><span>提示词</span><textarea rows={2} value={form.prompt} onChange={(event) => setField("prompt", event.target.value)} placeholder="可选" /></label>
            </div>
          </details>

          <div className="modal-actions">
            <button className="btn secondary" type="button" onClick={closeUpload} disabled={uploading}>取消</button>
            <button className="btn primary" type="button" onClick={() => void submitUpload()} disabled={uploading || !file || !form.title.trim()}>
              {uploading ? <LoaderCircle className="spin" size={15} /> : <Upload size={15} />}
              {uploading ? "正在处理" : "添加到作品集"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

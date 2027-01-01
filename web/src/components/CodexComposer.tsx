import { VideoSpecMenu, specLabel } from "./VideoSpecMenu";
import { useActionDialog } from "./ActionDialog";
import { prefersReducedMotion } from "../motion";
import { effortLabel, modelSelection } from "../effortMapping";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, ChevronDown, Plus, Square, X, Lightbulb, SlidersHorizontal } from "lucide-react";
import type {
  ChatCatalog,
  ChatContext,
  ChatModel,
  CreationCategory,
  VideoSpec,
  WorkspaceProject,
  WorkspaceSettings,
} from "../types";
import { api } from "../api";
import { AccessMenu, ModelMenu, ComposerPopup, rights, contextUse } from "./ComposerTools";
import { useToast } from "./Toast";

export type Draft = ChatContext & {
  message: string;
  modelId: string;
  permission: string;
  uploads: File[];
};
export const fresh = (permission: string, modelId = ""): Draft => ({
  message: "",
  modelId,
  permission,
  files: [],
  skills: [],
  attachments: [],
  points: [],
  uploads: [],
  effort: "medium",
  mode: "default",
});
export type Dispatch = "start" | "queue" | "steer";
export async function prepare(
  id: string,
  draft: Draft,
  revision: string,
  agent: WorkspaceSettings["agent"],
  live?: ChatModel[],
) {
  const { effort } = modelSelection(agent, draft, live);
  const { message, permission, modelId, uploads, ...context } = draft;
  const files = await Promise.all(uploads.map((file) => api.workspaces.upload(id, file)));
  return {
    message: message.trim() || "请结合附件和批注继续。",
    permission,
    modelId: modelId.trim(),
    attachments: {
      ...context,
      effort,
      mode: "default",
      skills: [],
      revision,
      attachments: [...context.attachments, ...files],
    },
  };
}
type Props = {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  agent: WorkspaceSettings["agent"];
  catalog: ChatCatalog;
  busy: boolean;
  send: (dispatch: Dispatch) => void;
  project?: WorkspaceProject;
  stop?: () => void;
  videoSpec: VideoSpec;
  autoDuration?: CreationCategory["autoDuration"];
  saveSpec: (next: VideoSpec) => void | Promise<void>;
  specLocked?: boolean;
  captureBusy?: boolean;
};
function Photo({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return <img alt={file.name} src={url} />;
}

export function Composer({
  draft: d,
  update,
  agent,
  catalog,
  busy,
  send,
  project: p,
  stop,
  videoSpec,
  autoDuration,
  saveSpec,
  specLocked,
  captureBusy,
}: Props) {
  const [menu, setMenu] = useState("");
  const [selected, setSelected] = useState(0);
  const root = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    picker = useRef<HTMLInputElement>(null);
  const { confirmAction } = useActionDialog();
  const { toast } = useToast();
  const { models, fallback, current, efforts, effort } = modelSelection(agent, d, catalog.models);
  const specs = specLabel(videoSpec, autoDuration);
  const usage = contextUse(p?.events);
  const access = rights.find((r) => r.value === d.permission) || rights[0];
  const [dragging, setDragging] = useState(false);
  const [ignoreTrigger, ignore] = useState("");
  const running = !!p?.running;
  const sendable = !!(
    d.message.trim() ||
    d.uploads.length ||
    d.attachments.length ||
    d.points.some((pt) => pt.text.trim())
  );
  const noVision =
    !!current?.modalities?.length &&
    !current.modalities.includes("image") &&
    (d.attachments.some((a) => a.image) || d.uploads.some((f) => f.type.startsWith("image/")));
  const canSend = !busy && !captureBusy && !!agent.executable && sendable && !noVision;
  const matches = d.message.match(/(?:^|\s)@([^\s]*)$/);
  const category = menu || (matches && p && d.message !== ignoreTrigger ? "files" : "");
  const query = (matches?.[1] || "").toLowerCase();
  const change = (value: string) => {
    setMenu(value);
    setSelected(0);
  };
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest("[data-select-portal]")) return;
      if (!root.current?.contains(e.target as Node)) {
        change("");
        ignore(input.current?.value || "");
      }
    };
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape" && category) {
        change("");
        ignore(input.current?.value || "");
        input.current?.focus();
      }
    };
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", dismiss);
    };
  }, [category]);
  useEffect(() => {
    if (input.current) {
      input.current.style.height = "auto";
      input.current.style.height = Math.min(184, input.current.scrollHeight) + "px";
    }
  }, [d.message]);
  const addFiles = (list: FileList | File[]) => {
    if (busy) return;
    const files = Array.from(list);
    if (
      files.some((f) => f.size > 64 * 1024 * 1024) ||
      files.length + d.attachments.length + d.uploads.length > 20
    ) {
      toast("每个文件最多 64 MB，每条消息最多 20 个附件", "error");
      return;
    }
    update({ uploads: [...d.uploads, ...files] });
    change("");
    input.current?.focus();
  };
  const options =
    category === "files"
      ? catalog.files.filter((name) => name.toLowerCase().includes(query)).slice(0, 80)
      : [];
  function addReference(name: string) {
    update({ files: [...new Set([...d.files, name])], message: d.message.slice(0, -(query.length + 1)) });
    change("");
    input.current?.focus();
  }
  const chips = useRef<HTMLDivElement>(null);
  const chipHeight = useRef(0);
  useLayoutEffect(() => {
    const el = chips.current;
    if (!el) return;
    const after = el.offsetHeight,
      before = chipHeight.current;
    chipHeight.current = after;
    if (prefersReducedMotion() || after === before) return;
    const growing = after > before;
    const anim = el.animate(
      [
        { height: before + "px", opacity: growing && before === 0 ? 0 : 1 },
        { height: after + "px", opacity: 1 },
      ],
      { duration: 330, easing: "cubic-bezier(.2,.82,.25,1)" },
    );
    return () => anim.cancel();
  }, [d.uploads, d.files, d.attachments, captureBusy]);
  function keys(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return;
    if (menu) return;
    if (category) {
      if (e.key === "Escape") {
        e.preventDefault();
        change("");
        ignore(d.message);
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const idx = Math.max(
          0,
          Math.min(options.length - 1, selected + (e.key === "ArrowDown" ? 1 : -1)),
        );
        setSelected(idx);
        root.current?.querySelectorAll(".chat-options button")[idx]?.scrollIntoView({ block: "nearest" });
        return;
      }
      if (e.key === "Enter" && (e.target as HTMLElement).tagName === "BUTTON") return;
      if ((e.key === "Enter" || e.key === "Tab") && options[selected]) {
        e.preventDefault();
        addReference(options[selected]);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      if (canSend) send(running ? (e.metaKey || e.ctrlKey ? "steer" : "queue") : "start");
    }
  }
  function chip(label: string, remove: () => void, thumb?: ReactNode, key = label) {
    return (
      <div key={key} className="chat-chip" title={label}>
        {thumb}
        <span>{label}</span>
        <button type="button" aria-label={"移除 " + label} onClick={remove}>
          <X size={12} />
        </button>
      </div>
    );
  }
  return (
    <div
      className={"codex-composer deep-composer" + (dragging ? " dragging" : "")}
      ref={root}
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes("Files")) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
      }}
    >
      {category && (
        <ComposerPopup key={category} kind={category} root={root} onKeyDown={keys}>
          {category === "models" ? (
            <ModelMenu
              models={models}
              selected={d.modelId}
              effort={effort}
              efforts={efforts}
              fallback={fallback}
              choose={(modelId) => {
                const { effort } = modelSelection(agent, { modelId, effort: d.effort }, catalog.models);
                update({ modelId, effort });
              }}
              changeEffort={(effort) => update({ effort })}
            />
          ) : category === "permission" ? (
            <AccessMenu
              selected={d.permission}
              choose={async (permission) => {
                change("");
                root.current?.querySelector<HTMLButtonElement>('[data-anchor="permission"]')?.focus();
                if (permission === "full" && d.permission !== "full") {
                  const confirmed = await confirmAction({
                    title: "开启完全访问？",
                    description: "Codex 将能读写工作区以外的文件，并在本机执行命令，无需逐次审批。",
                    action: "开启完全访问",
                  });
                  if (!confirmed) return;
                }
                update({ permission });
              }}
            />
          ) : category === "context" ? (
            <div className="deep-stats">
              <strong>上下文容量</strong>
              <p>
                {usage.capacity
                  ? usage.percent +
                    "% · " +
                    usage.used.toLocaleString() +
                    " / " +
                    usage.capacity.toLocaleString() +
                    " tokens"
                  : "尚无用量数据"}
              </p>
              {p?.threadId && (
                <button
                  className="btn secondary tiny"
                  disabled={running}
                  onClick={() => {
                    update({ message: "/compact" });
                    change("");
                    input.current?.focus();
                  }}
                >
                  压缩上下文
                </button>
              )}
            </div>
          ) : category === "specs" ? (
            <VideoSpecMenu
              key={p?.currentRevision}
              value={videoSpec}
              autoDuration={autoDuration}
              actualDuration={p?.durationSeconds}
              editing={!!p}
              disabled={!!specLocked || running || busy}
              onSave={async (next) => {
                try {
                  await saveSpec(next);
                  change("");
                  input.current?.focus();
                } catch (error) {
                  toast(error instanceof Error ? error.message : "保存视频规格失败", "error");
                }
              }}
            />
          ) : (
            <div className="chat-options">
              {options.map((name, i) => (
                <button
                  className={i === selected ? "selected" : ""}
                  key={name}
                  onClick={() => addReference(name)}
                >
                  {name}
                </button>
              ))}
              {!options.length && <small>没有匹配的项目文件</small>}
            </div>
          )}
        </ComposerPopup>
      )}
      <input
        ref={picker}
        hidden
        type="file"
        multiple
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="chip-reveal" ref={chips}>
        <div className="chat-chips">
          {d.files.map((n) => chip("@" + n, () => update({ files: d.files.filter((s) => s !== n) })))}
          {d.uploads.map((f, i) =>
            chip(
              f.name,
              () => update({ uploads: d.uploads.filter((_, j) => i !== j) }),
              f.type.startsWith("image/") ? <Photo file={f} /> : null,
              "upload-" + f.name + f.lastModified + i,
            ),
          )}
          {d.attachments.map((f) =>
            chip(
              f.name,
              () => update({ attachments: d.attachments.filter((a) => a.id !== f.id) }),
              f.image ? <img src={f.url} alt="" /> : null,
              f.id,
            ),
          )}
          {captureBusy && <small>截帧中…</small>}
        </div>
      </div>
      {!!d.points.length && (
        <div className="ws-points">
          {d.points.map((pt, i) => (
            <div className="ws-point" key={i}>
              <small>{pt.time.toFixed(2)}s</small>
              <input
                autoFocus
                aria-label={"批注 " + (i + 1)}
                placeholder="描述这里的修改"
                value={pt.text}
                onChange={(e) =>
                  update({
                    points: d.points.map((item, j) =>
                      i === j ? { ...item, text: e.target.value } : item,
                    ),
                  })
                }
              />
              <button
                className="chat-icon"
                aria-label="移除批注"
                onClick={() => update({ points: d.points.filter((_, j) => i !== j) })}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
      <textarea
        readOnly={busy}
        aria-busy={busy}
        onPointerDown={() => change("")}
        rows={2}
        ref={input}
        value={d.message}
        aria-label={p ? "对话输入" : "创作需求"}
        maxLength={20000}
        placeholder={
          running
            ? "补充要求，或排队等下一轮…"
            : p
              ? "继续修改，输入 @ 引用项目文件…"
              : "描述画面、节奏，或拖入素材…"
        }
        onPaste={(e) => {
          if (e.clipboardData.files.length) {
            e.preventDefault();
            addFiles(e.clipboardData.files);
          }
        }}
        onKeyDown={keys}
        onChange={(e) => {
          const value = e.target.value;
          ignore("");
          change("");
          update({ message: value });
        }}
      />
      <div className="chat-controls">
        <button
          data-anchor="actions"
          className="deep-btn deep-add"
          aria-label="添加文件"
          title="添加文件"
          disabled={busy}
          onClick={() => {
            change("");
            ignore(d.message);
            picker.current?.click();
          }}
        >
          <Plus size={17} />
        </button>
        <button
          data-anchor="permission"
          className={"deep-btn deep-permission " + d.permission}
          aria-label="权限"
          aria-expanded={category === "permission"}
          title={access.description}
          disabled={busy || running}
          onClick={() => change(menu === "permission" ? "" : "permission")}
        >
          <access.Icon size={14} />
          <span>{access.label}</span>
          <ChevronDown size={12} />
        </button>
        <button
          data-anchor="specs"
          disabled={busy || running || specLocked}
          className="deep-btn deep-video"
          aria-label="视频规格"
          aria-expanded={category === "specs"}
          title={specs}
          onClick={() => change(menu === "specs" ? "" : "specs")}
        >
          <SlidersHorizontal size={14} />
          <span>{specs}</span>
        </button>
        <span className="ws-spacer" />
        <button
          data-anchor="context"
          className="deep-meter"
          aria-label="上下文容量"
          title={"上下文 " + usage.percent + "%"}
          aria-expanded={category === "context"}
          onClick={() => change(menu === "context" ? "" : "context")}
        >
          <svg width="20" height="20" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="7" />
            <circle
              cx="10"
              cy="10"
              r="7"
              pathLength="100"
              strokeDasharray={Math.min(usage.percent, 100) + " 100"}
            />
          </svg>
        </button>
        <button
          data-anchor="models"
          disabled={busy || running}
          className="deep-btn deep-model"
          aria-label="选择模型与推理强度"
          aria-expanded={category === "models"}
          title={d.modelId || fallback || "本机默认模型"}
          onClick={() => change(menu === "models" ? "" : "models")}
        >
          <Lightbulb size={14} />
          <strong>{d.modelId || fallback || "默认模型"}</strong>
          {effort && <span>{effortLabel(effort)}</span>}
          <ChevronDown size={12} />
        </button>
        {running && (
          <button
            className="chat-icon"
            disabled={busy}
            title="停止本轮"
            aria-label="停止本轮"
            onClick={stop}
          >
            <Square size={14} fill="currentColor" />
          </button>
        )}
        {running && sendable && (
          <button
            className="btn secondary tiny"
            disabled={!canSend}
            onClick={() => send("steer")}
            title="⌘ / Ctrl + Enter"
          >
            立即补充
          </button>
        )}
        <button
          className="chat-send"
          title={running ? "排队发送" : p ? "发送" : "开始创作"}
          aria-label={running ? "排队发送" : p ? "发送" : "开始创作"}
          disabled={!canSend}
          onClick={() => send(running ? "queue" : "start")}
        >
          <ArrowUp size={17} />
        </button>
      </div>

      {noVision && <small className="ws-alert">当前模型不支持图片，请切换模型或移除图片。</small>}
      {!agent.executable && <small className="ws-alert">未找到本机 Codex</small>}
    </div>
  );
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createSpring, createTimeline, stagger } from "animejs";
import { AudioLines, Bookmark, CirclePlay, CornerDownLeft, LayoutDashboard, Layers3, Music2, Palette, Search, Settings, Sparkles, Type } from "lucide-react";
import { clearMotionStyles, prefersReducedMotion } from "../motion";
import { MOTION_TOKENS } from "../motionTokens";

const commands = [
  { path: "/", label: "工作台总览", icon: LayoutDashboard, keywords: "overview home dashboard 总览 首页" },
  { path: "/studio", label: "动效工作台", icon: Sparkles, keywords: "studio create compose project render 动效 创作 工作台 生成 导出" },
  { path: "/motions", label: "动效素材库", icon: Layers3, keywords: "motion assets library 素材 动效 模板" },
  { path: "/motions?status=adopted", label: "正式动效库", icon: Layers3, keywords: "adopted formal 正式库 收藏" },
  { path: "/styles", label: "视觉风格", icon: Palette, keywords: "style palette color atlas prompt 风格 配色 色板 提示词 图谱" },
  { path: "/fonts", label: "字体", icon: Type, keywords: "font typography type 字体 字形 排版" },
  { path: "/sounds", label: "音效", icon: AudioLines, keywords: "sound sfx audio music 音效 声音 配乐" },
  { path: "/bgm", label: "背景音乐", icon: Music2, keywords: "bgm music soundtrack audio 背景音乐 配乐 上传 下载" },
  { path: "/works", label: "已上作品集", icon: CirclePlay, keywords: "works videos approved 作品 成片" },
  { path: "/collected", label: "优秀视频集", icon: Bookmark, keywords: "references collected 参考 优秀 视频 抖音" },
  { path: "/settings", label: "设置", icon: Settings, keywords: "settings codex app server 设置 工作区 Agent" },
];

type PaletteAnimation = ReturnType<typeof createTimeline>;

function resetPaletteStyles(
  panel: HTMLElement | null,
  backdrop: HTMLElement | null,
  animated: Element[],
): void {
  if (panel) {
    panel.style.removeProperty("opacity");
    panel.style.removeProperty("transform");
  }
  if (backdrop) backdrop.style.removeProperty("opacity");
  clearMotionStyles(animated);
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [rendered, setRendered] = useState(open);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLButtonElement>(null);
  const timelineRef = useRef<PaletteAnimation | null>(null);
  const navigate = useNavigate();
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((command) =>
      `${command.label} ${command.keywords}`.toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setRendered(true);
  }, [open]);

  useEffect(() => {
    if (!open || !rendered) return;
    const timer = window.setTimeout(
      () => inputRef.current?.focus(),
      prefersReducedMotion() ? 0 : 70,
    );
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useLayoutEffect(() => {
    if (!rendered) return;
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (!panel || !backdrop) return;
    timelineRef.current?.cancel();
    timelineRef.current = null;
    const inputRow = panel.querySelector<HTMLElement>(".command-input-row");
    const items = Array.from(panel.querySelectorAll<HTMLElement>("[data-command-item]"));
    const choreographed = [inputRow, ...items].filter((element): element is HTMLElement => Boolean(element));

    if (open) {
      if (prefersReducedMotion()) {
        resetPaletteStyles(panel, backdrop, choreographed);
        return;
      }
      if (inputRow) {
        inputRow.style.opacity = "0";
        inputRow.style.transform = "translateY(-8px)";
      }
      items.forEach((item) => {
        item.style.opacity = "0";
        item.style.transform = "translateY(8px)";
      });

      const timeline = createTimeline();
      timeline.add(backdrop, { opacity: [0, 1], duration: 180, ease: "outQuad" }, 0);
      timeline.add(
        panel,
        {
          opacity: [0, 1],
          y: [-MOTION_TOKENS.travelY, 0],
          scale: [0.94, 1],
          ease: createSpring(MOTION_TOKENS.surfaceSpring),
        },
        0,
      );
      if (inputRow) {
        timeline.add(
          inputRow,
          { opacity: [0, 1], y: [-8, 0], duration: 240, ease: "outCubic" },
          55,
        );
      }
      if (items.length) {
        const step = Math.min(
          MOTION_TOKENS.staggerMs,
          300 / Math.max(1, items.length - 1),
        );
        timeline.add(
          items,
          {
            opacity: [0, 1],
            y: [8, 0],
            delay: stagger(step),
            duration: 230,
            ease: "outCubic",
          },
          95,
        );
      }
      timelineRef.current = timeline;
      return () => {
        timeline.cancel();
        if (timelineRef.current === timeline) timelineRef.current = null;
      };
    }

    const finishClose = () => setRendered(false);
    if (prefersReducedMotion()) {
      finishClose();
      return;
    }
    const timeline = createTimeline({ onComplete: finishClose });
    if (choreographed.length) {
      timeline.add(choreographed, { opacity: 0, y: -5, duration: 110, ease: "inQuad" }, 0);
    }
    timeline.add(backdrop, { opacity: 0, duration: 170, ease: "inQuad" }, 0);
    timeline.add(panel, { opacity: 0, y: -12, scale: 0.97, duration: 180, ease: "inCubic" }, 0);
    timelineRef.current = timeline;
    return () => {
      timeline.cancel();
      if (timelineRef.current === timeline) timelineRef.current = null;
    };
  }, [open, rendered]);

  if (!rendered) return null;
  const go = (path: string) => {
    navigate(path);
    onClose();
  };
  return (
    <div
      className="command-layer"
      role="dialog"
      aria-modal="true"
      onKeyDown={(event) => {
        if (event.key === "Enter" && filtered[0]) go(filtered[0].path);
      }}
    >
      <button
        ref={backdropRef}
        className="command-backdrop"
        type="button"
        aria-label="关闭命令面板"
        onClick={onClose}
      />
      <div ref={panelRef} className="command-panel">
        <div className="command-input-row">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="跳转到页面..."
          />
          <kbd>ESC</kbd>
        </div>
        <div className="command-list">
          {filtered.map((command, index) => {
            const Icon = command.icon;
            return (
              <button
                key={command.label}
                type="button"
                data-command-item
                className={`command-item ${index === 0 ? "first" : ""}`}
                onClick={() => go(command.path)}
              >
                <span className="command-icon"><Icon size={17} /></span>
                <span className="command-copy">
                  <strong>{command.label}</strong>
                </span>
                {index === 0 ? <CornerDownLeft size={15} /> : null}
              </button>
            );
          })}
          {filtered.length === 0 ? <div className="command-empty">没有匹配的页面</div> : null}
        </div>
      </div>
    </div>
  );
}

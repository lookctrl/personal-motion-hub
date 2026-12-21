import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bookmark, CirclePlay, CornerDownLeft, LayoutDashboard, Layers3, Search } from "lucide-react";

const commands = [
  { path: "/", label: "工作台总览", icon: LayoutDashboard, keywords: "overview home dashboard 总览 首页" },
  { path: "/motions", label: "动效素材库", icon: Layers3, keywords: "motion assets library 素材 动效 模板" },
  { path: "/motions?status=adopted", label: "正式动效库", icon: Layers3, keywords: "adopted formal 正式库 收藏" },
  { path: "/works", label: "已上作品集", icon: CirclePlay, keywords: "works videos approved 作品 成片" },
  { path: "/collected", label: "优秀视频集", icon: Bookmark, keywords: "references collected 参考 优秀 视频 抖音" },
];

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((command) =>
      `${command.label} ${command.keywords}`.toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;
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
        if (event.key === "Escape") onClose();
        if (event.key === "Enter" && filtered[0]) go(filtered[0].path);
      }}
    >
      <button className="command-backdrop" type="button" aria-label="关闭命令面板" onClick={onClose} />
      <div className="command-panel">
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
              <button key={command.label} type="button" className={`command-item ${index === 0 ? "first" : ""}`} onClick={() => go(command.path)}>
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

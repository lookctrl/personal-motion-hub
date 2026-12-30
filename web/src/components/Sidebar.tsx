import {warmMusicLibrary} from "../pages/BgmPage";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { animate, createScope, createSpring, type Scope } from "animejs";
import {
  AudioLines,
  Bookmark,
  CirclePlay,
  Clapperboard,
  LayoutDashboard,
  Layers3,
  Music2,
  Monitor,
  Moon,
  Palette,
  Search,
  Settings,
  Sparkles,
  Sun,
  Type,
} from "lucide-react";
import { api } from "../api";
import { prefersReducedMotion } from "../motion";
import { MOTION_TOKENS } from "../motionTokens";
import { useTheme, type ThemeMode } from "../theme";
import { warmThemeBand } from "../themeBand";
import type { Overview } from "../types";
import { MotionNavPill } from "./MotionNavPill";

type NavAnimation = ReturnType<typeof animate>;
type PlateRect = { x: number; y: number; width: number; height: number };

const HOVER_PILL_OPACITY = 0.08;

function measureItem(item: HTMLElement): PlateRect {
  const parent = item.parentElement;
  const itemRect = item.getBoundingClientRect();
  const parentRect = parent ? parent.getBoundingClientRect() : { left: 0, top: 0 };
  return {
    x: itemRect.left - parentRect.left,
    y: itemRect.top - parentRect.top,
    width: itemRect.width,
    height: itemRect.height,
  };
}

function snapPlate(plate: HTMLElement, rect: PlateRect, opacity: number): void {
  plate.style.width = `${rect.width}px`;
  plate.style.height = `${rect.height}px`;
  plate.style.transform = `translate3d(${rect.x}px, ${rect.y}px, 0)`;
  plate.style.opacity = String(opacity);
}

const navigation = [
  { to: "/", label: "工作台总览", icon: LayoutDashboard, end: true, badge: null },
  { to: "/studio", label: "动效工作台", icon: Sparkles, end: false, badge: null },
  { to: "/motions", label: "动效素材库", icon: Layers3, end: false, badge: "motions" },
  { to: "/styles", label: "视觉风格", icon: Palette, end: false, badge: null },
  { to: "/fonts", label: "字体", icon: Type, end: false, badge: null },
  { to: "/sounds", label: "音效", icon: AudioLines, end: false, badge: null },
  { to: "/bgm", label: "背景音乐", icon: Music2, end: false, badge: null },
  { to: "/works", label: "已上作品集", icon: CirclePlay, end: false, badge: "works" },
  { to: "/collected", label: "优秀视频集", icon: Bookmark, end: false, badge: "collected" },
] as const;

const themeOptions: { mode: ThemeMode; icon: typeof Sun; label: string }[] = [
  { mode: "light", icon: Sun, label: "浅色模式" },
  { mode: "dark", icon: Moon, label: "深色模式" },
  { mode: "system", icon: Monitor, label: "跟随系统" },
];

export function Sidebar({ onOpenCommand }: { onOpenCommand: () => void }) {
  const { mode, setMode, switching } = useTheme();
  const location = useLocation();
  const [overview, setOverview] = useState<Overview | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const hoverPlateRef = useRef<HTMLSpanElement>(null);
  const activePlateRef = useRef<HTMLSpanElement>(null);
  const scopeRef = useRef<Scope | null>(null);
  const hoverAnimRef = useRef<NavAnimation | null>(null);
  const activeAnimRef = useRef<NavAnimation | null>(null);
  const hoverVisibleRef = useRef(false);
  const activeInitializedRef = useRef(false);
  const activeIndex = navigation.findIndex((item) =>
    item.end
      ? location.pathname === item.to
      : location.pathname === item.to ||
        location.pathname.startsWith(`${item.to}/`) ||
        (item.to === "/studio" && location.pathname === "/studio-legacy"),
  );
  const activeNavIndex = activeIndex;
  const activeIndexRef = useRef(activeNavIndex);
  activeIndexRef.current = activeNavIndex;

  useEffect(() => {
    let alive = true;
    const load = () => {
      api.overview().then((data) => alive && setOverview(data)).catch(() => undefined);
    };
    load();
    window.addEventListener("pmh:data-changed", load);
    return () => {
      alive = false;
      window.removeEventListener("pmh:data-changed", load);
    };
  }, [location.pathname]);

  useEffect(() => {
    const scope = createScope({ root: navRef });
    scopeRef.current = scope;
    return () => {
      activeAnimRef.current?.pause();
      hoverAnimRef.current?.pause();
      activeAnimRef.current = null;
      hoverAnimRef.current = null;
      activeInitializedRef.current = false;
      hoverVisibleRef.current = false;
      scope.revert();
      scopeRef.current = null;
    };
  }, []);

  const runScoped = useCallback((callback: () => void) => {
    if (scopeRef.current) scopeRef.current.execute(callback);
    else callback();
  }, []);

  useLayoutEffect(() => {
    const plate = activePlateRef.current;
    const item = itemRefs.current[activeNavIndex];
    if (!plate) return;
    if (activeNavIndex < 0 || !item) {
      activeAnimRef.current?.pause();
      activeAnimRef.current = null;
      plate.style.opacity = "0";
      return;
    }
    const rect = measureItem(item);
    activeAnimRef.current?.pause();
    activeAnimRef.current = null;
    if (!activeInitializedRef.current || prefersReducedMotion()) {
      snapPlate(plate, rect, 1);
      activeInitializedRef.current = true;
      return;
    }
    runScoped(() => {
      activeAnimRef.current = animate(plate, {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        opacity: 1,
        ease: createSpring(MOTION_TOKENS.spring),
      });
    });
  }, [location.pathname, activeNavIndex, runScoped]);

  useEffect(() => {
    const snapToLayout = () => {
      const plate = activePlateRef.current;
      const item = itemRefs.current[activeIndexRef.current];
      const hoverPlate = hoverPlateRef.current;
      activeAnimRef.current?.pause();
      activeAnimRef.current = null;
      hoverAnimRef.current?.pause();
      hoverAnimRef.current = null;
      hoverVisibleRef.current = false;
      if (plate && item && activeIndexRef.current >= 0) {
        snapPlate(plate, measureItem(item), 1);
        activeInitializedRef.current = true;
      } else if (plate) {
        plate.style.opacity = "0";
      }
      if (hoverPlate) hoverPlate.style.opacity = "0";
    };
    window.addEventListener("resize", snapToLayout);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && navRef.current) {
      observer = new ResizeObserver(snapToLayout);
      observer.observe(navRef.current);
      itemRefs.current.forEach((item) => item && observer?.observe(item));
    }
    return () => {
      window.removeEventListener("resize", snapToLayout);
      observer?.disconnect();
    };
  }, []);

  const hideHoverPlate = useCallback(() => {
    if (!hoverVisibleRef.current) return;
    hoverVisibleRef.current = false;
    hoverAnimRef.current?.pause();
    hoverAnimRef.current = null;
    const plate = hoverPlateRef.current;
    if (!plate) return;
    if (prefersReducedMotion()) {
      plate.style.opacity = "0";
      return;
    }
    runScoped(() => {
      hoverAnimRef.current = animate(plate, {
        opacity: 0,
        duration: 160,
        ease: "outQuad",
      });
    });
  }, [runScoped]);

  const moveHoverPlate = useCallback(
    (index: number) => {
      if (index === activeNavIndex) {
        hideHoverPlate();
        return;
      }
      const plate = hoverPlateRef.current;
      const item = itemRefs.current[index];
      if (!plate || !item) return;
      const rect = measureItem(item);
      hoverAnimRef.current?.pause();
      hoverAnimRef.current = null;
      if (prefersReducedMotion()) {
        hoverVisibleRef.current = true;
        snapPlate(plate, rect, HOVER_PILL_OPACITY);
        return;
      }
      if (!hoverVisibleRef.current) {
        snapPlate(plate, rect, 0);
        hoverVisibleRef.current = true;
        runScoped(() => {
          hoverAnimRef.current = animate(plate, {
            opacity: [0, HOVER_PILL_OPACITY],
            x: rect.x,
            y: rect.y,
            scale: [0.96, 1],
            duration: 180,
            ease: "outCubic",
          });
        });
        return;
      }
      hoverVisibleRef.current = true;
      runScoped(() => {
        hoverAnimRef.current = animate(plate, {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          opacity: HOVER_PILL_OPACITY,
          scale: 1,
          ease: createSpring(MOTION_TOKENS.hoverSpring),
        });
      });
    },
    [activeNavIndex, hideHoverPlate, runScoped],
  );

  const badgeValue = (key: string | null): string | null => {
    if (!overview || !key) return null;
    if (key === "motions") return overview.counts.motionsAdopted > 0 ? String(overview.counts.motionsAdopted) : null;
    if (key === "works") return overview.counts.works > 0 ? String(overview.counts.works) : null;
    if (key === "collected") {
      const total = overview.counts.collected + overview.counts.activeJobs;
      return total > 0 ? String(total) : null;
    }
    return null;
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Clapperboard size={21} strokeWidth={2.2} />
        </div>
        <div className="brand-copy">
          <strong>VibeMotion</strong>
        </div>
      </div>

      <button className="sidebar-search" type="button" onClick={onOpenCommand}>
        <Search size={15} />
        <span>快速搜索</span>
        <kbd>⌘ K</kbd>
      </button>

      <div className="nav-label">工作区</div>
      <nav className="nav-list" ref={navRef} onPointerLeave={hideHoverPlate} aria-label="主导航">
        <span ref={hoverPlateRef} className="nav-plate nav-hover-plate" aria-hidden="true" />
        <span ref={activePlateRef} className="nav-plate nav-active-plate" aria-hidden="true" />
        {navigation.map((item, index) => {
          const Icon = item.icon;
          const badge = badgeValue(item.badge);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              ref={(node) => {
                itemRefs.current[index] = node;
              }}
              className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
              onPointerEnter={(event) => {
                if (item.to==="/bgm")warmMusicLibrary();
                if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") return;
                moveHoverPlate(index);
              }}
              onClick={hideHoverPlate}
            >
              <Icon size={18} />
              <span className="nav-text">{item.label}</span>
              {badge ? <span className="nav-badge">{badge}</span> : null}
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar-spacer" />

      <NavLink className="sidebar-status" to="/settings">
        <div className="local-avatar">V</div>
        <div className="local-copy">
          <strong>本地工作台</strong>
          <span><i className="status-dot" /> 127.0.0.1 · 在线</span>
        </div>
        <Settings className="sidebar-settings-icon" size={15} />
      </NavLink>

      <MotionNavPill
        className="theme-switch"
        ariaLabel="主题模式"
        value={mode}
        onChange={setMode}
        onIntent={warmThemeBand}
        elastic={false}
        disabled={switching}
        items={themeOptions.map((option) => {
          const Icon = option.icon;
          return {
            value: option.mode,
            label: option.label,
            title: option.label,
            content: <Icon size={15} />,
          };
        })}
      />
    </aside>
  );
}

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { createSpring, createTimeline, stagger } from "animejs";
import { X } from "lucide-react";
import { clearMotionStyles, isRectVisible, prefersReducedMotion } from "../motion";
import { MOTION_TOKENS } from "../motionTokens";

type TimelineAnimation = ReturnType<typeof createTimeline>;
type OriginRef = RefObject<HTMLElement | null>;

function useRenderedPresence(open: boolean): [boolean, (value: boolean) => void] {
  const [rendered, setRendered] = useState(open);
  useEffect(() => {
    if (open) setRendered(true);
  }, [open]);
  return [rendered, setRendered];
}

function originRectOf(originRef?: OriginRef): DOMRect | null {
  const origin = originRef?.current;
  if (!origin || !origin.isConnected) return null;
  const rect = origin.getBoundingClientRect();
  return isRectVisible(rect) ? rect : null;
}

function clearPanelMotion(panel: HTMLElement | null, backdrop: HTMLElement | null): void {
  if (panel) {
    panel.style.removeProperty("opacity");
    panel.style.removeProperty("transform");
    panel.style.removeProperty("transform-origin");
    panel.style.removeProperty("border-radius");
  }
  if (backdrop) backdrop.style.removeProperty("opacity");
}

function detailItems(scroll: HTMLElement | null): HTMLElement[] {
  if (!scroll) return [];
  return Array.from(scroll.querySelectorAll<HTMLElement>("[data-detail-item]"));
}

function prepareItems(items: HTMLElement[], travelY: number): void {
  items.forEach((item) => {
    item.style.opacity = "0";
    item.style.transform = `translateY(${travelY}px)`;
  });
}

type DrawerProps = {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  width?: "wide" | "normal";
  originRef?: OriginRef;
};

export function Drawer({ open, onClose, children, width = "normal", originRef }: DrawerProps) {
  const [rendered, setRendered] = useRenderedPresence(open);
  const panelRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<TimelineAnimation | null>(null);
  const layoutRectRef = useRef<DOMRect | null>(null);
  const contentRef = useRef<ReactNode>(children);
  if (open && children) contentRef.current = children;
  const displayedChildren = open ? children : contentRef.current;

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  useLayoutEffect(() => {
    if (!rendered) return;
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (!panel || !backdrop) return;
    const items = detailItems(scrollRef.current);
    timelineRef.current?.cancel();
    timelineRef.current = null;

    if (open) {
      const panelRect = panel.getBoundingClientRect();
      layoutRectRef.current = panelRect;
      const origin = originRectOf(originRef);

      if (prefersReducedMotion() || panelRect.width < 2) {
        clearPanelMotion(panel, backdrop);
        clearMotionStyles(items);
        return;
      }

      const travelY = MOTION_TOKENS.detailTravelY;
      prepareItems(items, travelY);
      const timeline = createTimeline();
      timeline.add(backdrop, { opacity: [0, 1], duration: 200, ease: "outQuad" }, 0);

      if (origin) {
        const dx = origin.left + origin.width / 2 - (panelRect.left + panelRect.width / 2);
        const dy = origin.top + origin.height / 2 - (panelRect.top + panelRect.height / 2);
        const sx = Math.max(0.08, origin.width / panelRect.width);
        const sy = Math.max(0.08, origin.height / panelRect.height);
        panel.style.transformOrigin = "center center";
        timeline.add(
          panel,
          {
            x: [dx, 0],
            y: [dy, 0],
            scaleX: [sx, 1],
            scaleY: [sy, 1],
            opacity: [0.72, 1],
            borderRadius: ["12px", "18px"],
            ease: createSpring(MOTION_TOKENS.surfaceSpring),
          },
          0,
        );
      } else {
        timeline.add(
          panel,
          {
            y: [MOTION_TOKENS.travelY, 0],
            opacity: [0, 1],
            scale: [0.96, 1],
            ease: createSpring(MOTION_TOKENS.surfaceSpring),
          },
          0,
        );
      }

      if (items.length) {
        const step = Math.min(
          MOTION_TOKENS.detailStaggerMs,
          380 / Math.max(1, items.length - 1),
        );
        timeline.add(
          items,
          {
            opacity: [0, 1],
            y: [travelY, 0],
            delay: stagger(step),
            duration: 280,
            ease: "outCubic",
          },
          origin ? 135 : 75,
        );
      }
      timelineRef.current = timeline;
      return () => {
        timeline.cancel();
        if (timelineRef.current === timeline) timelineRef.current = null;
      };
    }

    // Keep the fully faded styles until React removes the portal; clearing first exposes a flash frame.
    const finishClose = () => setRendered(false);

    if (prefersReducedMotion()) {
      finishClose();
      return;
    }

    const layoutRect = layoutRectRef.current;
    const origin = originRectOf(originRef);
    const timeline = createTimeline({ onComplete: finishClose });
    if (items.length) {
      timeline.add(items, { opacity: 0, y: 8, duration: 130, ease: "inQuad" }, 0);
    }
    timeline.add(backdrop, { opacity: 0, duration: 190, ease: "inQuad" }, 0);

    if (origin && layoutRect) {
      const dx = origin.left + origin.width / 2 - (layoutRect.left + layoutRect.width / 2);
      const dy = origin.top + origin.height / 2 - (layoutRect.top + layoutRect.height / 2);
      const sx = Math.max(0.08, origin.width / layoutRect.width);
      const sy = Math.max(0.08, origin.height / layoutRect.height);
      timeline.add(
        panel,
        {
          x: dx,
          y: dy,
          scaleX: sx,
          scaleY: sy,
          borderRadius: "12px",
          opacity: 0,
          duration: 250,
          ease: "inOutCubic",
        },
        20,
      );
    } else {
      timeline.add(panel, { y: 18, scale: 0.97, opacity: 0, duration: 210, ease: "inCubic" }, 20);
    }
    timelineRef.current = timeline;
    return () => {
      timeline.cancel();
      if (timelineRef.current === timeline) timelineRef.current = null;
    };
  }, [open, originRef, rendered, setRendered]);

  if (!rendered) return null;
  return createPortal(
    <div className="drawer-layer" role="dialog" aria-modal="true">
      <button
        ref={backdropRef}
        className="drawer-backdrop"
        type="button"
        aria-label="关闭详情"
        onClick={onClose}
      />
      <aside ref={panelRef} className={`drawer-panel drawer-${width}`}>
        <div ref={scrollRef} className="drawer-scroll">
          {displayedChildren}
        </div>
        <button className="icon-button drawer-close" type="button" onClick={onClose} aria-label="关闭">
          <X size={18} />
        </button>
      </aside>
    </div>,
    document.body,
  );
}

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  width?: number;
};

export function Modal({ open, onClose, title, description, children, width = 520 }: ModalProps) {
  const [rendered, setRendered] = useRenderedPresence(open);
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLButtonElement>(null);
  const timelineRef = useRef<TimelineAnimation | null>(null);
  const contentRef = useRef<ReactNode>(children);
  if (open && children) contentRef.current = children;
  const displayedChildren = open ? children : contentRef.current;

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
    const items = Array.from(panel.querySelectorAll<HTMLElement>("[data-modal-item]"));

    if (open) {
      if (prefersReducedMotion()) {
        clearPanelMotion(panel, backdrop);
        clearMotionStyles(items);
        return;
      }
      prepareItems(items, 8);
      const timeline = createTimeline();
      timeline.add(backdrop, { opacity: [0, 1], duration: 190, ease: "outQuad" }, 0);
      timeline.add(
        panel,
        {
          opacity: [0, 1],
          y: [MOTION_TOKENS.travelY, 0],
          scale: [0.94, 1],
          ease: createSpring(MOTION_TOKENS.surfaceSpring),
        },
        0,
      );
      if (items.length) {
        timeline.add(
          items,
          {
            opacity: [0, 1],
            y: [8, 0],
            delay: stagger(MOTION_TOKENS.modalStaggerMs),
            duration: 240,
            ease: "outCubic",
          },
          80,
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
    if (items.length) timeline.add(items, { opacity: 0, duration: 100, ease: "inQuad" }, 0);
    timeline.add(backdrop, { opacity: 0, duration: 180, ease: "inQuad" }, 0);
    timeline.add(panel, { opacity: 0, y: 10, scale: 0.97, duration: 180, ease: "inCubic" }, 0);
    timelineRef.current = timeline;
    return () => {
      timeline.cancel();
      if (timelineRef.current === timeline) timelineRef.current = null;
    };
  }, [open, rendered, setRendered]);

  if (!rendered) return null;
  return createPortal(
    <div className="modal-layer" role="dialog" aria-modal="true">
      <button
        ref={backdropRef}
        className="modal-backdrop"
        type="button"
        aria-label="关闭弹窗"
        onClick={onClose}
      />
      <div ref={panelRef} className="modal-panel" style={{ maxWidth: width }}>
        <div className="modal-head">
          <div data-modal-item>
            <h2>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <button
            className="icon-button ghost"
            type="button"
            onClick={onClose}
            aria-label="关闭"
            data-modal-item
          >
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{displayedChildren}</div>
      </div>
    </div>,
    document.body,
  );
}

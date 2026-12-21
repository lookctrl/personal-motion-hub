import { useLayoutEffect, useRef, type ReactNode } from "react";
import { animate, createScope, createSpring, stagger, type Scope } from "animejs";
import { prefersReducedMotion } from "../motion";
import { MOTION_TOKENS } from "../motionTokens";

type MotionStaggerProps = {
  children: ReactNode;
  className?: string;
  from?: "first" | "center" | "last";
  maxDelayMs?: number;
};

export function MotionStagger({
  children,
  className,
  from = "first",
  maxDelayMs = 420,
}: MotionStaggerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scopeRef = useRef<Scope | null>(null);
  const seenRef = useRef(new WeakSet<Element>());

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const scope = createScope({ root });
    scopeRef.current = scope;
    return () => {
      scope.revert();
      scopeRef.current = null;
      seenRef.current = new WeakSet<Element>();
    };
  }, []);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const fresh = Array.from(root.children).filter(
      (child): child is HTMLElement =>
        child instanceof HTMLElement &&
        !child.classList.contains("skeleton-card") &&
        !child.classList.contains("empty-inline") &&
        !seenRef.current.has(child),
    );
    if (!fresh.length) return;
    fresh.forEach((child) => seenRef.current.add(child));
    if (prefersReducedMotion()) return;

    const step = Math.min(MOTION_TOKENS.staggerMs, maxDelayMs / Math.max(1, fresh.length - 1));
    scopeRef.current?.execute(() => {
      animate(fresh, {
        opacity: [0, 1],
        y: [MOTION_TOKENS.travelY, 0],
        scale: [0.97, 1],
        delay: stagger(step, { from }),
        ease: createSpring(MOTION_TOKENS.spring),
        onComplete: () => {
          fresh.forEach((child) => {
            child.style.removeProperty("opacity");
            child.style.removeProperty("transform");
          });
        },
      });
    });
  });

  return (
    <div ref={rootRef} className={className}>
      {children}
    </div>
  );
}

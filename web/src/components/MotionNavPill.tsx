import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { animate, createScope, createSpring, type Scope } from "animejs";
import { prefersReducedMotion } from "../motion";
import { MOTION_TOKENS } from "../motionTokens";

export type MotionNavPillItem<T extends string> = {
  value: T;
  content: ReactNode;
  label: string;
  title?: string;
};

type MotionNavPillProps<T extends string> = {
  items: readonly MotionNavPillItem<T>[];
  value: T;
  onChange: (value: T, control?: HTMLButtonElement) => void;
  onIntent?: () => void;
  elastic?: boolean;
  disabled?: boolean;
  ariaLabel: string;
  className?: string;
};

type PillAnimation = ReturnType<typeof animate>;

function snapPill(pill: HTMLElement, button: HTMLElement): void {
  pill.style.width = `${button.offsetWidth}px`;
  pill.style.height = `${button.offsetHeight}px`;
  pill.style.transform = `translate3d(${button.offsetLeft}px, ${button.offsetTop}px, 0)`;
  pill.style.opacity = "1";
}

function readScaleX(element: HTMLElement): number {
  const transform = window.getComputedStyle(element).transform;
  if (!transform || transform === "none") return 1;
  try {
    return new DOMMatrixReadOnly(transform).a;
  } catch {
    return 1;
  }
}

export function MotionNavPill<T extends string>({
  items,
  value,
  onChange,
  onIntent,
  elastic = true,
  disabled = false,
  ariaLabel,
  className = "",
}: MotionNavPillProps<T>) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const scopeRef = useRef<Scope | null>(null);
  const pillAnimRef = useRef<PillAnimation | null>(null);
  const buttonAnimRef = useRef<PillAnimation | null>(null);
  const initializedRef = useRef(false);
  const previousButtonRef = useRef<HTMLButtonElement | null>(null);
  const activeIndex = Math.max(0, items.findIndex((item) => item.value === value));
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const layoutKey = items.map((item) => item.value).join("|");

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const scope = createScope({ root });
    scopeRef.current = scope;
    return () => {
      pillAnimRef.current?.cancel();
      buttonAnimRef.current?.cancel();
      scope.revert();
      scopeRef.current = null;
      initializedRef.current = false;
      previousButtonRef.current = null;
    };
  }, []);

  const runScoped = useCallback((callback: () => void) => {
    if (scopeRef.current) scopeRef.current.execute(callback);
    else callback();
  }, []);

  useLayoutEffect(() => {
    const pill = pillRef.current;
    const button = buttonRefs.current[activeIndex];
    if (!pill || !button) return;
    const reduced = prefersReducedMotion();
    const startScaleX = initializedRef.current && !reduced
      ? Math.min(1.13, Math.max(0.92, readScaleX(pill)))
      : 1;
    pillAnimRef.current?.cancel();
    buttonAnimRef.current?.cancel();
    pillAnimRef.current = null;
    buttonAnimRef.current = null;
    previousButtonRef.current?.style.removeProperty("transform");

    if (!initializedRef.current || reduced) {
      snapPill(pill, button);
      button.style.removeProperty("transform");
      previousButtonRef.current = button;
      initializedRef.current = true;
      return;
    }

    previousButtonRef.current = button;
    runScoped(() => {
      pillAnimRef.current = animate(pill, {
        x: button.offsetLeft,
        y: button.offsetTop,
        width: button.offsetWidth,
        height: button.offsetHeight,
        opacity: 1,
        scaleX: elastic ? [startScaleX, 1.13, 1] : 1,
        ease: createSpring(MOTION_TOKENS.spring),
      });
      if (elastic) {
        buttonAnimRef.current = animate(button, {
          scale: [0.95, 1.04, 1],
          ease: createSpring(MOTION_TOKENS.microSpring),
        });
      }
    });
  }, [activeIndex, elastic, layoutKey, runScoped, value]);

  useEffect(() => {
    const snapToLayout = () => {
      const pill = pillRef.current;
      const button = buttonRefs.current[activeIndexRef.current];
      if (!pill || !button) return;
      pillAnimRef.current?.cancel();
      buttonAnimRef.current?.cancel();
      pillAnimRef.current = null;
      buttonAnimRef.current = null;
      previousButtonRef.current?.style.removeProperty("transform");
      snapPill(pill, button);
      previousButtonRef.current = button;
    };
    window.addEventListener("resize", snapToLayout);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && rootRef.current) {
      observer = new ResizeObserver(snapToLayout);
      observer.observe(rootRef.current);
      buttonRefs.current.forEach((button) => button && observer?.observe(button));
    }
    return () => {
      window.removeEventListener("resize", snapToLayout);
      observer?.disconnect();
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let nextIndex = activeIndex;
    if (event.key === "ArrowLeft") nextIndex = (activeIndex - 1 + items.length) % items.length;
    if (event.key === "ArrowRight") nextIndex = (activeIndex + 1) % items.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = items.length - 1;
    const next = items[nextIndex];
    if (!next) return;
    onChange(next.value, buttonRefs.current[nextIndex] ?? undefined);
    window.requestAnimationFrame(() => buttonRefs.current[nextIndex]?.focus());
  };

  return (
    <div
      ref={rootRef}
      role="tablist"
      aria-label={ariaLabel}
      aria-busy={disabled || undefined}
      className={`motion-nav-pill ${className} ${disabled ? "is-busy" : ""}`.trim()}
      onKeyDown={onKeyDown}
    >
      <span ref={pillRef} className="motion-nav-pill-thumb" aria-hidden="true" />
      {items.map((item, index) => (
        <button
          key={item.value}
          ref={(node) => {
            buttonRefs.current[index] = node;
          }}
          type="button"
          role="tab"
          aria-label={item.label}
          aria-selected={item.value === value}
          title={item.title}
          tabIndex={item.value === value ? 0 : -1}
          disabled={disabled}
          className={item.value === value ? "active" : ""}
          onPointerEnter={onIntent}
          onFocus={onIntent}
          onClick={(event) => onChange(item.value, event.currentTarget)}
        >
          {item.content}
        </button>
      ))}
    </div>
  );
}

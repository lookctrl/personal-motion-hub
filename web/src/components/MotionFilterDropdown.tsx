import { useId, useLayoutEffect, useRef } from "react";
import { createSpring, createTimeline, stagger } from "animejs";
import { Check, ChevronDown, X } from "lucide-react";
import { clearMotionStyles, prefersReducedMotion } from "../motion";
import { MOTION_TOKENS } from "../motionTokens";

export type MotionFilterOption = {
  value: string;
  label: string;
  count?: number;
};

type MotionFilterDropdownProps = {
  label: string;
  hint: string;
  value: string;
  options: readonly MotionFilterOption[];
  open: boolean;
  align?: "left" | "right";
  onToggle: () => void;
  onClose: () => void;
  onChange: (value: string) => void;
};

type DropdownAnimation = ReturnType<typeof createTimeline>;

export function MotionFilterDropdown({
  label,
  hint,
  value,
  options,
  open,
  align = "left",
  onToggle,
  onClose,
  onChange,
}: MotionFilterDropdownProps) {
  const popoverId = useId();
  const popoverRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<DropdownAnimation | null>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useLayoutEffect(() => {
    if (!open) return;
    const popover = popoverRef.current;
    if (!popover) return;
    timelineRef.current?.cancel();
    const chips = Array.from(popover.querySelectorAll<HTMLElement>("[data-filter-option]"));

    if (prefersReducedMotion()) {
      clearMotionStyles([popover, ...chips]);
      return;
    }

    popover.style.opacity = "0";
    popover.style.transform = "translateY(-10px) scale(0.97)";
    chips.forEach((chip) => {
      chip.style.opacity = "0";
      chip.style.transform = "translateY(8px)";
    });

    const timeline = createTimeline();
    timeline.add(
      popover,
      {
        opacity: [0, 1],
        y: [-10, 0],
        scale: [0.97, 1],
        ease: createSpring(MOTION_TOKENS.surfaceSpring),
      },
      0,
    );
    if (chips.length) {
      const step = Math.min(24, 240 / Math.max(1, chips.length - 1));
      timeline.add(
        chips,
        {
          opacity: [0, 1],
          y: [8, 0],
          delay: stagger(step),
          duration: 210,
          ease: "outCubic",
        },
        35,
      );
    }
    timelineRef.current = timeline;
    return () => {
      timeline.cancel();
      if (timelineRef.current === timeline) timelineRef.current = null;
    };
  }, [open]);

  return (
    <div className={`filter-dropdown align-${align} ${open ? "is-open" : ""}`}>
      <button
        type="button"
        className={`filter-trigger ${value ? "is-active" : ""}`}
        aria-label={`${label}筛选：${selected?.label ?? "全部"}`}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? popoverId : undefined}
        onClick={onToggle}
      >
        <span className="filter-trigger-label">{label}</span>
        <strong>{selected?.label ?? "全部"}</strong>
        <ChevronDown className="filter-trigger-chevron" size={15} />
      </button>

      {open ? (
        <div
          ref={popoverRef}
          id={popoverId}
          className="filter-popover"
          role="listbox"
          aria-label={`${label}筛选`}
        >
          <div className="filter-popover-head">
            <div>
              <strong>{label}</strong>
              <span>{hint}</span>
            </div>
            <button type="button" className="icon-button ghost tiny" onClick={onClose} aria-label={`关闭${label}筛选`}>
              <X size={14} />
            </button>
          </div>
          <div className="filter-option-grid">
            {options.map((option) => {
              const isSelected = option.value === value;
              return (
                <button
                  key={option.value || "all"}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-filter-option
                  className={`filter-option ${isSelected ? "is-selected" : ""}`}
                  onClick={() => {
                    onChange(option.value);
                    onClose();
                  }}
                >
                  <span>{option.label}</span>
                  {isSelected ? <Check size={14} /> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

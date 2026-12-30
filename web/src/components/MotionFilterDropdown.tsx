import { useId, useLayoutEffect, useRef } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { revealMenu } from "../motion";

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
  const selected = options.find((option) => option.value === value) ?? options[0];

  useLayoutEffect(() => {
    if (!open) return;
    const popover = popoverRef.current;
    if (!popover) return;
    const stop = revealMenu(popover);
    const chips = Array.from(popover.querySelectorAll<HTMLElement>("[data-filter-option]"));
    // Scaling inwards leaves each chip inside the grid's scroll bounds.
    const anims = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? []
      : chips.slice(0, 24).map((chip, i) =>
          chip.animate(
            [
              { opacity: 0, transform: "scale(.94)" },
              { opacity: 1, transform: "scale(1)" },
            ],
            { duration: 225, delay: 36 + i * 9, easing: "cubic-bezier(.2,.76,.25,1)", fill: "backwards" },
          ),
        );
    return () => {
      stop();
      anims.forEach((a) => a.cancel());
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
            <button
              type="button"
              className="icon-button ghost tiny"
              onClick={onClose}
              aria-label={`关闭${label}筛选`}
            >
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

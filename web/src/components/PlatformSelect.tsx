import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { revealMenu } from "../motion";

export type PlatformSelectOption = {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
};

type PlatformSelectProps = {
  label: string;
  value: string;
  options: PlatformSelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  align?: "left" | "right";
  className?: string;
  disabled?: boolean;
  placeholder?: string;
};

export function PlatformSelect({
  label,
  value,
  options,
  onChange,
  ariaLabel,
  align = "left",
  className = "",
  disabled = false,
  placeholder = "请选择",
}: PlatformSelectProps) {
  const popoverId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  useLayoutEffect(() => {
    if (!open || !popoverRef.current) return;
    return revealMenu(popoverRef.current);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`filter-dropdown platform-select align-${align} ${open ? "is-open" : ""} ${className}`.trim()}
    >
      <button
        type="button"
        className={`filter-trigger platform-select-trigger ${selected ? "is-active" : ""}`}
        aria-label={ariaLabel || label}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? popoverId : undefined}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="filter-trigger-label">{label}</span>
        <strong>{selected?.label || placeholder}</strong>
        <ChevronDown className="filter-trigger-chevron" size={15} />
      </button>

      {open ? (
        <div
          ref={popoverRef}
          id={popoverId}
          className="filter-popover platform-select-popover"
          role="listbox"
          aria-label={ariaLabel || label}
        >
          <div className="filter-popover-head">
            <div>
              <strong>{label}</strong>
            </div>
            <button
              type="button"
              className="icon-button ghost tiny"
              onClick={() => setOpen(false)}
              aria-label="关闭"
            >
              <X size={14} />
            </button>
          </div>
          <div className="platform-select-options">
            {options.map((option) => {
              const isSelected = option.value === value;
              return (
                <button
                  key={option.value || "empty"}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={option.disabled}
                  className={isSelected ? "is-selected" : ""}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  <span>
                    <strong>{option.label}</strong>
                    {option.description ? <small>{option.description}</small> : null}
                  </span>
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

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { revealMenu } from "../motion";

type Choice = { value: string; label: string; description?: string; disabled?: boolean };
type Props = {
  label: string;
  value: string;
  options: readonly Choice[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  required?: boolean;
  ariaLabel?: string;
  align?: "left" | "right";
};

export function AnimatedSelect({
  label,
  value,
  options,
  onChange,
  disabled,
  placeholder = "请选择",
  className = "",
  required,
  ariaLabel,
  align,
}: Props) {
  const button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const current = options.findIndex((o) => o.value === value);
  const [focus, setFocus] = useState(0);
  const close = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };
  function choose(index: number) {
    const opt = options[index];
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    close();
  }
  useLayoutEffect(() => {
    const el = panel.current,
      trigger = button.current;
    if (!open || !el || !trigger) return;
    const place = () => {
      const anchor = trigger.getBoundingClientRect();
      const width = Math.min(innerWidth - 20, Math.max(anchor.width, 158));
      el.style.width = width + "px";
      el.style.left =
        Math.max(
          10,
          Math.min(innerWidth - width - 10, align === "right" ? anchor.right - width : anchor.left),
        ) + "px";
      const down = innerHeight - anchor.bottom - 14;
      const above = down < Math.min(258, el.scrollHeight) && anchor.top > down;
      el.style.maxHeight = Math.min(280, Math.max(64, above ? anchor.top - 14 : down)) + "px";
      el.style.top = (above ? anchor.top - 6 - el.offsetHeight : anchor.bottom + 6) + "px";
      el.style.transformOrigin = above ? "50% 100%" : "50% 0%";
    };
    place();
    const end = revealMenu(el);
    const onScroll = (e: Event) => {
      if (e.target !== el) place();
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      end();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, align]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  useLayoutEffect(() => {
    const el = panel.current,
      row = el?.children[focus] as HTMLElement | undefined;
    if (!el || !row) return;
    if (row.offsetTop < el.scrollTop) el.scrollTop = row.offsetTop;
    if (row.offsetTop + row.offsetHeight > el.clientHeight + el.scrollTop)
      el.scrollTop = row.offsetTop + row.offsetHeight - el.clientHeight;
  }, [focus, open]);
  return (
    <span className={"motion-select " + className}>
      <button
        type="button"
        ref={button}
        className="motion-select-trigger"
        role="combobox"
        aria-label={ariaLabel || label}
        aria-required={required}
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        disabled={disabled}
        aria-activedescendant={open ? id + "-" + focus : undefined}
        onClick={() => {
          setFocus(Math.max(0, current));
          setOpen(!open);
        }}
        onKeyDown={(e) => {
          if (e.key === "Tab") {
            setOpen(false);
            return;
          }
          if (e.key === "Escape" && open) {
            e.preventDefault();
            e.stopPropagation();
            close();
            return;
          }
          if (["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            if (!open) {
              setOpen(true);
              setFocus(Math.max(0, current));
              return;
            }
            setFocus((i) =>
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? options.length - 1
                  : Math.max(0, Math.min(options.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))),
            );
          }
          if (open && ["Enter", " "].includes(e.key)) {
            e.preventDefault();
            choose(focus);
          }
        }}
      >
        <span>{options[current]?.label || placeholder}</span>
        <ChevronDown size={14} />
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            className="motion-select-panel"
            role="listbox"
            aria-label={ariaLabel || label}
            id={id}
            data-select-portal=""
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => e.stopPropagation()}
          >
            {options.map((opt, i) => (
              <button
                type="button"
                key={opt.value}
                role="option"
                id={id + "-" + i}
                tabIndex={-1}
                disabled={opt.disabled}
                aria-selected={i === current}
                data-focused={focus === i}
                onPointerMove={() => setFocus(i)}
                onClick={() => choose(i)}
              >
                <span>
                  {opt.label}
                  {opt.description && <small>{opt.description}</small>}
                </span>
                {i === current && <Check size={14} />}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </span>
  );
}

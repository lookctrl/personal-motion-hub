import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createSpring, createTimeline, stagger } from "animejs";
import { Search, X } from "lucide-react";
import { clearMotionStyles, prefersReducedMotion } from "../motion";
import { MOTION_TOKENS } from "../motionTokens";

type SearchTimeline = ReturnType<typeof createTimeline>;

type CategoryChip = { value: string; label: string };

type LibrarySearchProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  suggestions: readonly string[];
  footer: string;
  categories?: CategoryChip[];
  activeCategory?: string;
  onPickCategory?: (value: string) => void;
  onOpenChange?: (open: boolean) => void;
};

/**
 * Full-width capsule search shared by the style, font and sound libraries.
 * Mirrors the motion library search: "/" focus shortcut, clear button, and a
 * spring-expanded suggestion panel of chip rows.
 */
export function LibrarySearch({
  value,
  onChange,
  placeholder,
  ariaLabel,
  suggestions,
  footer,
  categories = [],
  activeCategory = "",
  onPickCategory,
  onOpenChange,
}: LibrarySearchProps) {
  const popoverId = useId();
  const dockRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<SearchTimeline | null>(null);
  const [open, setOpen] = useState(false);

  const openSearch = () => {
    setOpen(true);
    onOpenChange?.(true);
  };

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.closest(".motion-search-dock")) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (document.activeElement === inputRef.current) inputRef.current?.blur();
        setOpen(false);
        return;
      }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.matches("input, textarea, select") || target.isContentEditable)) return;
      if (document.querySelector(".drawer-layer, .modal-layer, .command-layer")) return;
      event.preventDefault();
      inputRef.current?.focus();
      openSearch();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const panel = popoverRef.current;
    if (!panel) return;
    timelineRef.current?.cancel();
    const sections = Array.from(panel.querySelectorAll<HTMLElement>("[data-search-section]"));
    const chips = Array.from(panel.querySelectorAll<HTMLElement>("[data-search-chip]"));

    if (prefersReducedMotion()) {
      clearMotionStyles([panel, ...sections, ...chips]);
      return;
    }

    panel.style.opacity = "0";
    panel.style.transform = "translateY(-12px) scale(0.98)";
    sections.forEach((section) => {
      section.style.opacity = "0";
      section.style.transform = "translateY(6px)";
    });
    chips.forEach((chip) => {
      chip.style.opacity = "0";
      chip.style.transform = "translateY(8px) scale(0.96)";
    });

    const timeline = createTimeline();
    timeline.add(
      panel,
      {
        opacity: [0, 1],
        y: [-12, 0],
        scale: [0.98, 1],
        ease: createSpring(MOTION_TOKENS.surfaceSpring),
      },
      0,
    );
    if (sections.length) {
      timeline.add(sections, { opacity: [0, 1], y: [6, 0], delay: stagger(36), duration: 220, ease: "outCubic" }, 45);
    }
    if (chips.length) {
      const step = Math.min(24, 320 / Math.max(1, chips.length - 1));
      timeline.add(
        chips,
        {
          opacity: [0, 1],
          y: [8, 0],
          scale: [0.96, 1],
          delay: stagger(step),
          duration: 220,
          ease: "outCubic",
        },
        85,
      );
    }
    timelineRef.current = timeline;
    return () => {
      timeline.cancel();
      if (timelineRef.current === timeline) timelineRef.current = null;
    };
  }, [open]);

  const closeAndBlur = () => {
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div ref={dockRef} className={`motion-search-dock ${open ? "is-open" : ""}`}>
        <div className="motion-search-field" onClick={openSearch}>
          <Search size={20} aria-hidden="true" />
          <input
            ref={inputRef}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onFocus={openSearch}
            placeholder={placeholder}
            aria-label={ariaLabel}
            aria-expanded={open}
            aria-controls={open ? popoverId : undefined}
          />
          {value ? (
            <button
              type="button"
              className="motion-search-clear"
              onClick={() => {
                onChange("");
                inputRef.current?.focus();
              }}
              aria-label="清空搜索"
            >
              <X size={16} />
            </button>
          ) : (
            <kbd className="motion-search-key">/</kbd>
          )}
        </div>

        {open ? (
          <div ref={popoverRef} id={popoverId} className="motion-search-popover">
            <div className="search-popover-section" data-search-section>
              <div className="search-popover-label">
                <span>{value.trim() ? "继续缩小范围" : "你可以这样搜"}</span>
              </div>
              <div className="search-chip-row">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    data-search-chip
                    className={`search-suggestion-chip ${value === suggestion ? "is-selected" : ""}`}
                    onClick={() => {
                      onChange(suggestion);
                      closeAndBlur();
                    }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>

            {categories.length > 0 && onPickCategory ? (
              <div className="search-popover-section" data-search-section>
                <div className="search-popover-label">
                  <span>按分类快速定位</span>
                </div>
                <div className="search-chip-row">
                  {categories.map((entry) => (
                    <button
                      key={entry.value || "all"}
                      type="button"
                      data-search-chip
                      className={`search-suggestion-chip search-category-chip ${activeCategory === entry.value ? "is-selected" : ""}`}
                      onClick={() => {
                        onPickCategory(entry.value);
                        closeAndBlur();
                      }}
                    >
                      <span>{entry.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="search-popover-footer">
              <span>{footer}</span>
              <kbd>Esc</kbd>
            </div>
          </div>
        ) : null}
    </div>
  );
}

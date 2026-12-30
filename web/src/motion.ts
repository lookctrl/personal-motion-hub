export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function isRectVisible(rect: DOMRect): boolean {
  if (rect.width < 2 || rect.height < 2) return false;
  return rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
}

export function clearMotionStyles(elements: Iterable<Element>): void {
  for (const element of elements) {
    if (!(element instanceof HTMLElement || element instanceof SVGElement)) continue;
    element.style.removeProperty("opacity");
    element.style.removeProperty("transform");
  }
}

// Animate the containing surface instead of translating children past a scroll boundary.
export function revealMenu(panel: HTMLElement, source?: DOMRect) {
  if (prefersReducedMotion()) return () => {};
  const from = source
    ? "scale(" +
      Math.max(0.16, Math.min(1, source.width / panel.offsetWidth)) +
      "," +
      Math.max(0.1, Math.min(1, source.height / panel.offsetHeight)) +
      ")"
    : "scale(.948,.86)";
  const surface = panel.animate(
    [
      { transform: from, opacity: 0.1, borderRadius: source ? "32px" : "15px" },
      { transform: "scale(1.012,1.018)", opacity: 1, offset: 0.76 },
      { transform: "scale(1)", opacity: 1 },
    ],
    { duration: source ? 390 : 305, easing: "cubic-bezier(.2,.77,.22,1)" },
  );
  const rows = Array.from(panel.children)
    .slice(0, 18)
    .map((row, i) =>
      row.animate(
        [
          { opacity: 0, transform: "scale(.975)" },
          { opacity: 1, transform: "scale(1)" },
        ],
        {
          delay: (source ? 80 : 26) + i * 10,
          duration: 215,
          easing: "cubic-bezier(.21,.74,.2,1)",
          fill: "backwards",
        },
      ),
    );
  return () => {
    surface.cancel();
    rows.forEach((a) => a.cancel());
  };
}

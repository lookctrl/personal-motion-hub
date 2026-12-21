export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function isRectVisible(rect: DOMRect): boolean {
  if (rect.width < 2 || rect.height < 2) return false;
  return (
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < window.innerHeight &&
    rect.left < window.innerWidth
  );
}

export function clearMotionStyles(elements: Iterable<Element>): void {
  for (const element of elements) {
    if (!(element instanceof HTMLElement || element instanceof SVGElement)) continue;
    element.style.removeProperty("opacity");
    element.style.removeProperty("transform");
  }
}

import { animate, createSpring } from "animejs";
import { prefersReducedMotion } from "../motion";
import { MOTION_TOKENS } from "../motionTokens";

const BURST_COLORS = [
  "var(--orange)",
  "var(--green)",
  "var(--blue)",
  "var(--yellow)",
  "var(--red)",
];
const DOT_COUNT = 10;
const activeButtonAnimations = new WeakMap<HTMLElement, Array<ReturnType<typeof animate>>>();

export function playBookmarkBurst(button: HTMLElement | null): void {
  if (!button || !button.isConnected || prefersReducedMotion()) return;
  const rect = button.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;

  const layer = document.createElement("span");
  layer.className = "bookmark-burst-layer";
  layer.setAttribute("aria-hidden", "true");
  layer.style.left = `${rect.left + rect.width / 2}px`;
  layer.style.top = `${rect.top + rect.height / 2}px`;

  const dots: HTMLSpanElement[] = [];
  for (let index = 0; index < DOT_COUNT; index += 1) {
    const dot = document.createElement("span");
    dot.className = "bookmark-burst-dot";
    dot.style.background = BURST_COLORS[index % BURST_COLORS.length];
    layer.appendChild(dot);
    dots.push(dot);
  }
  document.body.appendChild(layer);

  let remaining = dots.length;
  dots.forEach((dot, index) => {
    const angle = (Math.PI * 2 * index) / dots.length - Math.PI / 2;
    const distance = 30 + (index % 2) * 11;
    animate(dot, {
      x: [0, Math.cos(angle) * distance],
      y: [0, Math.sin(angle) * distance],
      scale: [1, 0.18],
      opacity: [1, 0],
      duration: 560,
      ease: "outExpo",
      onComplete: () => {
        remaining -= 1;
        if (remaining === 0) layer.remove();
      },
    });
  });

  activeButtonAnimations.get(button)?.forEach((animation) => animation.cancel());
  const buttonAnimations: Array<ReturnType<typeof animate>> = [];
  const icon = button.querySelector<SVGElement>("svg");
  if (icon) {
    buttonAnimations.push(
      animate(icon, {
        scale: [0.72, 1.32, 1],
        rotate: [-12, 8, 0],
        ease: createSpring(MOTION_TOKENS.microSpring),
      }),
    );
  }
  // Generic buttons use a CSS active transform, so only the compact icon buttons pulse as a surface.
  if (!button.classList.contains("btn")) {
    buttonAnimations.push(
      animate(button, {
        scale: [0.94, 1.08, 1],
        ease: createSpring(MOTION_TOKENS.microSpring),
      }),
    );
  }
  activeButtonAnimations.set(button, buttonAnimations);
}

import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { EffortSlider, type SliderOptions, type ThinkingDepth } from "./ReasoningEffortSliderEngine.js";

export type {
  ThinkingDepth,
  SliderOptions,
  ThinkingChangeEvent,
  ThinkingErrorEvent,
} from "./ReasoningEffortSliderEngine.js";

export interface SliderInstance<T extends string = ThinkingDepth> {
  update(options: Partial<SliderOptions<T>>): void;
  replace(options: SliderOptions<T>): void;
  destroy(): void;
}

const mounted = new WeakMap<HTMLElement, { destroy(): void }>();

/** Call from the host framework's mount phase, once the host node exists. */
export function mountReasoningEffortSlider<T extends string = ThinkingDepth>(
  element: HTMLElement,
  options: SliderOptions<T> = {},
): SliderInstance<T> {
  if (!element || element.nodeType !== 1) throw new TypeError("需要一个有效的挂载元素");
  const existing = mounted.get(element) as SliderInstance<T> | undefined;
  if (existing) {
    existing.update(options);
    return existing;
  }
  const root = createRoot(element);
  let current = { ...options };
  let disposed = false;
  function render() {
    root.render(createElement(EffortSlider<T>, current));
  }
  const instance: SliderInstance<T> = {
    update(next) {
      if (disposed) return;
      current = { ...current, ...next };
      render();
    },
    replace(next) {
      if (disposed) return;
      current = { ...next };
      render();
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      mounted.delete(element);
      root.unmount();
    },
  };
  mounted.set(element, instance);
  render();
  return instance;
}

export const mount = mountReasoningEffortSlider;

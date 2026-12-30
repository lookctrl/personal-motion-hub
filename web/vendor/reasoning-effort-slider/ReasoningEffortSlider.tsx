"use client";
import { createElement } from "react";
import { EffortSlider, type SliderOptions, type ThinkingDepth } from "./ReasoningEffortSliderEngine.js";

export type {
  SliderOptions,
  ThinkingDepth,
  ThinkingChangeEvent,
  ThinkingErrorEvent,
} from "./ReasoningEffortSliderEngine.js";

export type ReasoningEffortSliderProps<T extends string = ThinkingDepth> = SliderOptions<T> & {
  options?: SliderOptions<T>;
};

export function ReasoningEffortSlider<T extends string = ThinkingDepth>({
  options,
  ...props
}: ReasoningEffortSliderProps<T>) {
  return createElement(EffortSlider<T>, { ...options, ...props });
}

export default ReasoningEffortSlider;

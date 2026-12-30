import type { ReactElement } from "react";

export type ThinkingDepth = "simple" | "medium" | "deep";

export interface SliderOptions<T extends string = ThinkingDepth> {
  /** Ordered, unique stops. Omitting this keeps the original three choices. */
  levels?: readonly { value: T; label: string }[];
  value?: NoInfer<T>;
  onValueChange?: (value: NoInfer<T>) => void | Promise<void>;
  disabled?: boolean;
  /** Minimum height of the scene in CSS pixels. Use 0 for an inline menu. */
  height?: number;
  /** Omit to follow the OS setting. */
  reducedMotion?: boolean;
}

export type ThinkingChangeEvent<T extends string = ThinkingDepth> = CustomEvent<{ value: T }>;
export type ThinkingErrorEvent<T extends string = ThinkingDepth> = CustomEvent<{
  value: T;
  error: unknown;
}>;

export declare function EffortSlider<T extends string = ThinkingDepth>(
  props: SliderOptions<T>,
): ReactElement | null;

export declare function createEffortField(canvas: HTMLCanvasElement): {
  resize(width: number, dpr: number): void;
  paint(ratio: number, velocity: number, seconds: number): void;
};

export declare function createEffortMotion(
  block: HTMLElement,
  track: HTMLElement,
  body: HTMLElement,
  dots: HTMLElement,
  canvas: HTMLCanvasElement,
  initial: number,
): {
  move(ratio: number, direct?: boolean): void;
  position(): number;
  configure(disabled: boolean, reducedMotion: boolean): void;
  press(pressed: boolean): void;
  destroy(): void;
};

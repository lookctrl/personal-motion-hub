import type React from "react";

export type StudioPalette = {
  bg: string;
  bg2: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  panel: string;
};

export type StudioScene = {
  id: string;
  kind: string;
  startMs: number;
  durationMs: number;
  eyebrow: string;
  headline: string;
  body: string;
  direction?: string;
  motionId?: string | null;
  motionTitle?: string | null;
  motionCategory?: string;
  motionQualityScore?: number | null;
  motionRuntimeStatus?: string | null;
  nativeMotionId?: string | null;
  nativeMotionKey?: string;
  nativeMotionEntry?: string;
  nativeMotionExport?: string;
  referenceMotionId?: string | null;
  referenceMotionTitle?: string | null;
};

export type RenderPlan = {
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  palette: StudioPalette;
  font?: { family?: string; mediaUrl?: string | null } | null;
  sound?: { fileUrl?: string; durationSeconds?: number | null } | null;
  bgm?: {
    fileUrl?: string;
    durationSeconds?: number | null;
    volume?: number;
  } | null;
  scenes: StudioScene[];
};

export type MotionStudioProps = {
  plan: RenderPlan;
  fontAsset?: string;
  soundAsset?: string;
  bgmAsset?: string;
  nativeRegistry?: Record<
    string,
    {
      Component: React.ComponentType<Record<string, unknown>>;
      exportName: string;
    }
  >;
};

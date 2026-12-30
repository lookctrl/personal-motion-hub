import { Composition } from "remotion";
import { MotionStudio } from "./MotionStudio";
import type { MotionStudioProps } from "./types";

export const defaultProps: MotionStudioProps = {
  plan: {
    width: 1280,
    height: 720,
    fps: 30,
    durationSeconds: 8,
    palette: {
      bg: "#14131a",
      bg2: "#0b0a10",
      ink: "#ffffff",
      muted: "#a8a4b5",
      accent: "#c77dff",
      accent2: "#ffd166",
      panel: "#221f2c",
    },
    font: null,
    sound: null,
    scenes: [
      {
        id: "scene-1",
        kind: "open",
        startMs: 0,
        durationMs: 4000,
        eyebrow: "品牌发布",
        headline: "VibeMotion",
        body: "先规划，再渲染",
      },
      {
        id: "scene-2",
        kind: "outro",
        startMs: 4000,
        durationMs: 4000,
        eyebrow: "NEXT",
        headline: "现在，开始创作",
        body: "VibeMotion",
      },
    ],
  },
};

export function RemotionRoot() {
  return (
    <Composition
      id="MotionStudio"
      component={MotionStudio}
      defaultProps={defaultProps}
      width={defaultProps.plan.width}
      height={defaultProps.plan.height}
      fps={defaultProps.plan.fps}
      durationInFrames={defaultProps.plan.durationSeconds * defaultProps.plan.fps}
      calculateMetadata={({ props }) => {
        const plan = props.plan;
        return {
          durationInFrames: Math.max(1, Math.round(plan.durationSeconds * plan.fps)),
          width: plan.width,
          height: plan.height,
          fps: plan.fps,
        };
      }}
    />
  );
}

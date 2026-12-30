import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { MotionStudioProps, StudioPalette, StudioScene } from "./types";
import { NativeMotionRenderer } from "./NativeMotionRenderer";

function rgba(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  const expanded =
    value.length === 3
      ? value
          .split("")
          .map((part) => `${part}${part}`)
          .join("")
      : value.slice(0, 6);
  const parsed = Number.parseInt(expanded, 16);
  if (!Number.isFinite(parsed)) return `rgba(255,255,255,${alpha})`;
  return `rgba(${(parsed >> 16) & 255},${(parsed >> 8) & 255},${parsed & 255},${alpha})`;
}

function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function Grid({ palette, frame }: { palette: StudioPalette; frame: number }) {
  const drift = (frame * 0.15) % 80;
  return (
    <AbsoluteFill
      style={{
        opacity: 0.14,
        backgroundImage: `linear-gradient(${rgba(palette.muted, 0.32)} 1px, transparent 1px),
          linear-gradient(90deg, ${rgba(palette.muted, 0.32)} 1px, transparent 1px)`,
        backgroundSize: "80px 80px",
        backgroundPosition: `${drift}px ${drift}px`,
      }}
    />
  );
}

function OpenGraphic({ palette, size }: { palette: StudioPalette; size: number }) {
  return (
    <div
      style={{
        position: "absolute",
        right: size * 0.04,
        bottom: size * 0.02,
        width: size * 0.48,
        aspectRatio: "1",
        transform: "rotate(-10deg)",
      }}
    >
      {[0.22, 0.34, 0.46].map((radius, index) => (
        <div
          key={radius}
          style={{
            position: "absolute",
            inset: `${50 - radius * 100}%`,
            borderRadius: "50%",
            border: `${Math.max(2, size * 0.003)}px solid ${
              index === 1 ? rgba(palette.accent2, 0.78) : rgba(palette.accent, 0.6)
            }`,
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          width: size * 0.07,
          height: size * 0.07,
          borderRadius: "50%",
          background: palette.accent,
          transform: "translate(-50%, -50%)",
        }}
      />
    </div>
  );
}

function Bars({ palette, size, frame, progress }: { palette: StudioPalette; size: number; frame: number; progress: number }) {
  const values = [0.42, 0.68, 0.52, 0.92];
  const graphWidth = size * 0.34;
  const graphHeight = size * 0.26;
  return (
    <div
      style={{
        position: "absolute",
        right: size * 0.06,
        bottom: size * 0.19,
        display: "flex",
        width: graphWidth,
        height: graphHeight,
        alignItems: "flex-end",
        gap: size * 0.016,
      }}
    >
      {values.map((value, index) => {
        const delayed = clamp(progress * 1.8 - index * 0.1);
        return (
          <div
            key={value}
            style={{
              flex: 1,
              height: `${value * delayed * 100}%`,
              borderRadius: size * 0.009,
              background: index === values.length - 1 ? palette.accent : rgba(palette.accent2, 0.48),
              transform: `translateY(${Math.sin((frame + index * 8) / 14) * 1.5}px)`,
            }}
          />
        );
      })}
    </div>
  );
}

function ProcessGraphic({ palette, size, progress }: { palette: StudioPalette; size: number; progress: number }) {
  const nodes = [0, 1, 2];
  return (
    <div
      style={{
        position: "absolute",
        right: size * 0.04,
        bottom: size * 0.16,
        display: "flex",
        width: size * 0.4,
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      {nodes.map((node) => {
        const visible = clamp(progress * 1.7 - node * 0.16);
        return (
          <div key={node} style={{ display: "flex", alignItems: "center", flex: node < 2 ? 1 : "none" }}>
            <div
              style={{
                display: "grid",
                width: size * 0.056,
                height: size * 0.056,
                placeItems: "center",
                borderRadius: "50%",
                background: node === 1 ? palette.accent2 : palette.accent,
                color: palette.bg,
                fontSize: size * 0.018,
                fontWeight: 800,
                opacity: visible,
                transform: `scale(${0.7 + visible * 0.3})`,
              }}
            >
              {node + 1}
            </div>
            {node < 2 ? (
              <div
                style={{
                  height: Math.max(1, size * 0.002),
                  flex: 1,
                  background: rgba(palette.muted, 0.42),
                  opacity: visible,
                }}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function FeatureGraphic({ palette, size, progress }: { palette: StudioPalette; size: number; progress: number }) {
  return (
    <div style={{ position: "absolute", right: size * 0.05, bottom: size * 0.12, width: size * 0.36, height: size * 0.34 }}>
      {[0, 1, 2].map((index) => {
        const visible = clamp(progress * 1.5 - index * 0.1);
        return (
          <div
            key={index}
            style={{
              position: "absolute",
              top: size * (0.03 + index * 0.075),
              right: size * (0.02 + index * 0.025),
              width: size * 0.27,
              height: size * 0.1,
              border: `${Math.max(1, size * 0.0018)}px solid ${
                index === 2 ? palette.accent : rgba(palette.ink, 0.18)
              }`,
              borderRadius: size * 0.015,
              background: index === 1 ? palette.panel : rgba(palette.panel, 0.86),
              opacity: visible,
              transform: `translateY(${(1 - visible) * size * 0.025}px)`,
            }}
          >
            <div
              style={{
                position: "absolute",
                top: size * 0.02,
                bottom: size * 0.02,
                left: size * 0.02,
                width: size * 0.012,
                borderRadius: size * 0.005,
                background: index === 1 ? palette.accent2 : palette.accent,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

function TextBlock({
  scene,
  palette,
  size,
  width,
  fontFamily,
  enter,
}: {
  scene: StudioScene;
  palette: StudioPalette;
  size: number;
  width: number;
  fontFamily: string;
  enter: number;
}) {
  const isHero = scene.kind === "open" || scene.kind === "outro";
  return (
    <div
      style={{
        position: "absolute",
        top: size * 0.19,
        left: size * 0.08,
        width,
        opacity: enter,
        transform: `translateX(${(1 - enter) * size * 0.025}px)`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: size * 0.018,
          color: palette.accent,
          fontSize: size * 0.018,
          fontWeight: 700,
          letterSpacing: 0,
          textTransform: "uppercase",
        }}
      >
        <span style={{ width: size * 0.026, height: Math.max(2, size * 0.004), background: palette.accent }} />
        {scene.eyebrow}
      </div>
      <div
        style={{
          marginTop: size * 0.045,
          color: palette.ink,
          fontFamily,
          fontSize: size * (isHero ? 0.074 : 0.058),
          fontWeight: 780,
          lineHeight: 1.08,
        }}
      >
        {scene.headline}
      </div>
      <div
        style={{
          maxWidth: width * 0.92,
          marginTop: size * 0.035,
          color: palette.muted,
          fontFamily,
          fontSize: size * 0.024,
          fontWeight: 450,
          lineHeight: 1.6,
        }}
      >
        {scene.body}
      </div>
    </div>
  );
}

function SceneCanvas({
  scene,
  sceneIndex,
  sceneCount,
  palette,
  fontFamily,
}: {
  scene: StudioScene;
  sceneIndex: number;
  sceneCount: number;
  palette: StudioPalette;
  fontFamily: string;
}) {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const size = Math.min(width, height);
  const sceneFrames = Math.max(1, Math.round((scene.durationMs / 1000) * fps));
  const enter = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 130, mass: 0.8 },
  });
  const exit = interpolate(frame, [sceneFrames - 10, sceneFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.in(Easing.cubic),
  });
  const progress = clamp(frame / Math.min(sceneFrames * 0.65, fps * 1.4));
  const contentWidth = width * 0.5;
  const isPortrait = width < height;
  const motionCategory = scene.motionCategory || "";
  const cameraScale =
    motionCategory === "camera" ? 1 + progress * 0.045 : 1;
  const motionBlur =
    motionCategory === "camera" ? Math.max(0, 0.8 - progress) * 2.2 : 0;
  const accentGlow =
    motionCategory === "effects" ? 0.08 + progress * 0.12 : 0;

  let graphic: ReactNode = null;
  if (scene.kind === "data") graphic = <Bars palette={palette} size={size} frame={frame} progress={progress} />;
  else if (scene.kind === "process") graphic = <ProcessGraphic palette={palette} size={size} progress={progress} />;
  else if (scene.kind === "feature") graphic = <FeatureGraphic palette={palette} size={size} progress={progress} />;
  else graphic = <OpenGraphic palette={palette} size={size} />;

  const textTop = isPortrait ? height * 0.16 : height * 0.19;
  return (
    <AbsoluteFill
      style={{
        opacity: exit,
        filter: `blur(${motionBlur}px) drop-shadow(0 0 ${accentGlow * size}px ${rgba(palette.accent, accentGlow)})`,
        transform: `scale(${cameraScale})`,
      }}
    >
      <Grid palette={palette} frame={frame} />
      {graphic}
      <div style={{ position: "absolute", top: textTop, left: 0, right: 0 }}>
        <TextBlock
          scene={scene}
          palette={palette}
          size={size}
          width={isPortrait ? width * 0.84 : contentWidth}
          fontFamily={fontFamily}
          enter={
            motionCategory === "typography"
              ? clamp(enter * 1.18)
              : enter
          }
        />
      </div>
      <div
        style={{
          position: "absolute",
          top: height * 0.07,
          right: width * 0.072,
          color: rgba(palette.ink, 0.46),
          fontFamily,
          fontSize: size * 0.014,
          fontWeight: 600,
        }}
      >
        {String(sceneIndex).padStart(2, "0")} / {String(sceneCount).padStart(2, "0")}
      </div>
    </AbsoluteFill>
  );
}

export function MotionStudio({
  plan,
  fontAsset,
  soundAsset,
  bgmAsset,
  nativeRegistry,
}: MotionStudioProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [fontHandle] = useState(() => delayRender("Loading Motion Studio font"));
  const fontFamily = `"${plan.font?.family || "PingFang SC"}", "PingFang SC", "Hiragino Sans GB", sans-serif`;

  useEffect(() => {
    if (!fontAsset) {
      continueRender(fontHandle);
      return;
    }
    document.fonts
      .load(`700 72px "${plan.font?.family || "PMHFont"}"`)
      .then(() => continueRender(fontHandle))
      .catch(() => continueRender(fontHandle));
  }, [fontAsset, fontHandle, plan.font?.family]);

  const totalFrames = plan.durationSeconds * fps;
  const progress = clamp(frame / Math.max(1, totalFrames - 1));
  const fontStyle = fontAsset
    ? `@font-face { font-family: "${plan.font?.family || "PMHFont"}"; src: url("${staticFile(fontAsset)}"); font-display: block; }`
    : "";
  const background: CSSProperties = {
    background: `linear-gradient(135deg, ${plan.palette.bg}, ${plan.palette.bg2})`,
  };

  return (
    <AbsoluteFill style={background}>
      <style>{fontStyle}</style>
      {bgmAsset ? (
        <Audio
          src={staticFile(bgmAsset)}
          loop
          volume={plan.bgm?.volume ?? 0.18}
        />
      ) : null}
      {plan.scenes.map((scene, index) => {
        const from = Math.round((scene.startMs / 1000) * fps);
        const durationInFrames = Math.max(1, Math.round((scene.durationMs / 1000) * fps));
        return (
          <Sequence key={scene.id} from={from} durationInFrames={durationInFrames}>
            {scene.nativeMotionId ? (
              <NativeMotionRenderer
                scene={scene}
                palette={plan.palette}
                fontFamily={fontFamily}
                registry={nativeRegistry}
              />
            ) : (
              <SceneCanvas
                scene={scene}
                sceneIndex={index + 1}
                sceneCount={plan.scenes.length}
                palette={plan.palette}
                fontFamily={fontFamily}
              />
            )}
            {soundAsset && index % 2 === 0 ? <Audio src={staticFile(soundAsset)} volume={index === 0 ? 0.34 : 0.22} /> : null}
          </Sequence>
        );
      })}
      <div
        style={{
          position: "absolute",
          right: "7.2%",
          bottom: "8%",
          left: "7.2%",
          height: Math.max(2, Math.min(plan.width, plan.height) * 0.0025),
          borderRadius: 999,
          background: rgba(plan.palette.ink, 0.14),
        }}
      >
        <div
          style={{
            width: `${progress * 100}%`,
            height: "100%",
            borderRadius: 999,
            background: plan.palette.accent,
          }}
        />
      </div>
    </AbsoluteFill>
  );
}

import React, { useId } from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { StudioPalette, StudioScene } from "./types";

type BuiltinMotionProps = {
  scene: StudioScene;
  palette: StudioPalette;
  fontFamily: string;
};

type BuiltinMotionComponent = React.ComponentType<BuiltinMotionProps>;

const clamp = (value: number, minimum = 0, maximum = 1) =>
  Math.min(maximum, Math.max(minimum, value));

const smoothstep = (minimum: number, maximum: number, value: number) => {
  const progress = clamp((value - minimum) / Math.max(0.0001, maximum - minimum));
  return progress * progress * (3 - 2 * progress);
};

const seeded = (value: number) => {
  const result = Math.sin(value * 127.3) * 43758.5453;
  return result - Math.floor(result);
};

const rgba = (hex: string, alpha: number) => {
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
};

function FrameLabel({
  scene,
  palette,
  fontFamily,
}: BuiltinMotionProps) {
  return (
    <div
      style={{
        position: "absolute",
        top: "6%",
        left: "7%",
        display: "flex",
        alignItems: "center",
        gap: 14,
        color: rgba(palette.ink, 0.58),
        fontFamily,
        fontSize: 16,
        fontWeight: 650,
      }}
    >
      <span style={{ width: 34, height: 3, background: palette.accent }} />
      {scene.eyebrow || "MOTION"}
    </div>
  );
}

function LetterDropPhysics({
  scene,
  palette,
  fontFamily,
}: BuiltinMotionProps) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const localFrame = (frame * 30) / fps;
  const durationAt30 = Math.max(1, (scene.durationMs / 1000) * 30);
  const snapFrame = Math.max(28, durationAt30 - 28);
  const snap = smoothstep(snapFrame, snapFrame + 8, localFrame);
  const characters = Array.from(scene.headline || scene.body || "MOTION");
  const fontSize = Math.min(
    height * (isPortrait ? 0.19 : 0.235),
    (width * 0.8) / Math.max(3.4, characters.length * 0.66),
  );
  const rowTop = height * 0.48 - fontSize * 0.45;
  const floorY = height * 0.645;
  const fallFrames = 24;
  const firstBounce = 16;
  const secondBounce = 8;
  const startOf = (index: number) =>
    4 +
    34 *
      (1 -
        Math.pow(
          1 - index / Math.max(1, characters.length - 1),
          1.42,
        ));
  const dropY = (time: number) => {
    if (time <= 0) return -height * 0.66;
    if (time < fallFrames) {
      return (
        -height * 0.66 +
        height * 0.66 * Math.pow(time / fallFrames, 2)
      );
    }
    if (time < fallFrames + firstBounce) {
      const progress = (time - fallFrames) / firstBounce;
      return -height * 0.2 * 4 * progress * (1 - progress);
    }
    if (time < fallFrames + firstBounce + secondBounce) {
      const progress =
        (time - fallFrames - firstBounce) / secondBounce;
      return -height * 0.06 * 4 * progress * (1 - progress);
    }
    return 0;
  };

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: `radial-gradient(circle at 50% 34%, ${rgba(
          palette.panel,
          0.92,
        )}, ${palette.bg} 52%, ${palette.bg2})`,
        fontFamily,
      }}
    >
      <FrameLabel
        scene={scene}
        palette={palette}
        fontFamily={fontFamily}
      />
      {[0.18, 0.42, 0.7].map((position, index) => {
        const travel = interpolate(
          localFrame,
          [2 + index * 5, 34 + index * 5],
          [width * 0.96, width * 0.52],
          {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.out(Easing.cubic),
          },
        );
        return (
          <div
            key={position}
            style={{
              position: "absolute",
              top: `${position * 100}%`,
              left: travel,
              width: width * (0.24 + index * 0.05),
              height: Math.max(2, height * 0.0025),
              background: `linear-gradient(90deg, ${rgba(
                index === 1 ? palette.accent2 : palette.accent,
                0.72,
              )}, transparent)`,
              transform: "translateX(-100%)",
            }}
          />
        );
      })}
      <div
        style={{
          position: "absolute",
          top: floorY,
          left: width * 0.08,
          right: width * 0.08,
          height: 1,
          background: `linear-gradient(90deg, transparent, ${rgba(
            palette.ink,
            0.22,
          )} 20%, ${rgba(palette.ink, 0.34)} 50%, ${rgba(
            palette.ink,
            0.22,
          )} 80%, transparent)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: rowTop,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          color: palette.ink,
          fontFamily,
          fontSize,
          fontWeight: 850,
          letterSpacing: 0,
          lineHeight: 1,
        }}
      >
        {characters.map((character, index) => {
          const time = localFrame - startOf(index);
          const y = dropY(time);
          const velocity = dropY(time + 0.5) - dropY(time - 0.5);
          const lift = clamp(Math.abs(y) / (height * 0.38));
          const tilt = (seeded(index + 4) - 0.5) * 13 * (1 - snap);
          const stretch =
            time > 0 && time < fallFrames
              ? clamp(Math.abs(velocity) / (height * 0.035)) * 0.13
              : 0;
          const landDistance = Math.abs(
            time - fallFrames,
          );
          const impact =
            time >= fallFrames
              ? Math.exp(-landDistance / 3.4) *
                Math.cos(landDistance * 0.9) *
                0.14
              : 0;
          const scaleY = 1 + stretch - impact;
          const scaleX = 1 - stretch * 0.55 + impact * 0.7;
          return (
            <span
              key={`${character}-${index}`}
              style={{
                position: "relative",
                display: "inline-block",
                width: "0.7em",
                textAlign: "center",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: "0.96em",
                  left: "50%",
                  width: "0.55em",
                  height: "0.055em",
                  borderRadius: "50%",
                  background: palette.bg2,
                  filter: `blur(${6 + lift * 16}px)`,
                  opacity: 0.28 * (1 - lift * 0.72),
                  transform: `translateX(-50%) scaleX(${1 + lift * 0.85})`,
                }}
              />
              <span
                style={{
                  display: "inline-block",
                  transform: `translateY(${y}px) rotate(${tilt}deg) scale(${scaleX.toFixed(
                    4,
                  )}, ${scaleY.toFixed(4)})`,
                  transformOrigin: "50% 88%",
                  textShadow:
                    time > 0 && time < fallFrames
                      ? `0 ${Math.max(6, Math.abs(velocity) * 0.16)}px ${rgba(
                          palette.accent2,
                          0.2,
                        )}`
                      : undefined,
                }}
              >
                {character}
              </span>
            </span>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          top: floorY + height * 0.075,
          left: width * 0.12,
          right: width * 0.12,
          color: palette.muted,
          fontFamily,
          fontSize: Math.min(height * 0.022, width * 0.034),
          fontWeight: 480,
          lineHeight: 1.55,
          textAlign: "center",
          opacity: smoothstep(snapFrame + 4, snapFrame + 20, localFrame),
          transform: `translateY(${
            (1 - smoothstep(snapFrame + 4, snapFrame + 20, localFrame)) * 16
          }px)`,
        }}
      >
        {scene.body}
      </div>
      <div
        style={{
          position: "absolute",
          right: "7%",
          bottom: "7%",
          color: rgba(palette.ink, 0.4),
          fontFamily,
          fontSize: height * 0.017,
          fontWeight: 650,
        }}
      >
        LETTER DROP PHYSICS
      </div>
    </AbsoluteFill>
  );
}

function ImpactShake({ scene, palette, fontFamily }: BuiltinMotionProps) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const localFrame = (frame * 30) / fps;
  const durationAt30 = Math.max(1, (scene.durationMs / 1000) * 30);
  const hitFrame = Math.min(8, durationAt30 * 0.28);
  const fall = clamp(localFrame / Math.max(1, hitFrame));
  const sinceHit = Math.max(0, localFrame - hitFrame);
  const landed = localFrame >= hitFrame;
  const squashSpring = landed
    ? spring({
        frame: sinceHit,
        fps: 30,
        config: { damping: 9, stiffness: 260, mass: 0.8 },
      })
    : 0;
  const squash = landed ? 1 - squashSpring : 0;
  const decay = landed ? Math.exp(-sinceHit / 3.6) : 0;
  const shakeX = decay * Math.sin(sinceHit * 3.1 + 0.7) * 26;
  const shakeY = decay * Math.cos(sinceHit * 4.1) * 20;
  const rotation = decay * Math.sin(sinceHit * 2.6) * 1.1;
  const split = sinceHit >= 0 && sinceHit < 3 ? (3 - sinceHit) * 8 : 0;
  const fallY = interpolate(fall, [0, 1], [-height * 0.88, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.in(Easing.quad),
  });
  const fontSize = Math.min(
    width * (isPortrait ? 0.19 : 0.23),
    (width * 0.82) / Math.max(3, Array.from(scene.headline).length * 0.95),
  );

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: `radial-gradient(circle at 50% 58%, ${rgba(
          palette.panel,
          0.94,
        )}, ${palette.bg2} 58%, ${palette.bg})`,
        fontFamily,
      }}
    >
      <FrameLabel
        scene={scene}
        palette={palette}
        fontFamily={fontFamily}
      />
      <AbsoluteFill
        style={{
          transform: `translate(${shakeX}px, ${shakeY}px) rotate(${rotation}deg) scale(${
            1 + decay * 0.035
          })`,
        }}
      >
        <div
          style={{
            position: "absolute",
            top: height * 0.61,
            left: width * 0.08,
            right: width * 0.08,
            height: 2,
            background: `linear-gradient(90deg, transparent, ${rgba(
              palette.accent2,
              0.72,
            )}, transparent)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            width: "100%",
            color: palette.ink,
            fontFamily,
            fontSize,
            fontWeight: 900,
            letterSpacing: 0,
            lineHeight: 1,
            textAlign: "center",
            transform: `translate(-50%, -50%) translateY(${fallY}px) scale(${
              1 + squash * 0.16
            }, ${1 - squash * 0.2})`,
            transformOrigin: "50% 78%",
          }}
        >
          {split > 0 ? (
            <>
              <span
                style={{
                  position: "absolute",
                  inset: 0,
                  color: palette.accent,
                  opacity: 0.78,
                  transform: `translateX(${-split}px)`,
                  mixBlendMode: "screen",
                }}
              >
                {scene.headline}
              </span>
              <span
                style={{
                  position: "absolute",
                  inset: 0,
                  color: palette.accent2,
                  opacity: 0.72,
                  transform: `translateX(${split}px)`,
                  mixBlendMode: "screen",
                }}
              >
                {scene.headline}
              </span>
            </>
          ) : null}
          <span style={{ position: "relative" }}>{scene.headline}</span>
        </div>
        <div
          style={{
            position: "absolute",
            top: isPortrait ? "55%" : "69%",
            left: "16%",
            right: "16%",
            color: palette.muted,
            fontSize: Math.min(height * 0.022, width * 0.032),
            lineHeight: 1.55,
            textAlign: "center",
            opacity: landed ? clamp(sinceHit / 6) : 0,
          }}
        >
          {scene.body}
        </div>
        {Array.from({ length: 32 }, (_, index) => {
          if (!landed || sinceHit > 22) return null;
          const side = index % 2 === 0 ? -1 : 1;
          const velocityX = 0.3 + seeded(index + 2) * 0.8;
          const velocityY = 0.25 + seeded(index + 9) * 0.75;
          const size = 2 + seeded(index + 15) * 8;
          const x =
            width * 0.5 +
            side * (width * 0.1 + velocityX * sinceHit * 18);
          const y =
            height * 0.62 -
            velocityY * sinceHit * 12 +
            sinceHit * sinceHit * 0.9;
          return (
            <span
              key={index}
              style={{
                position: "absolute",
                left: x,
                top: y,
                width: size,
                height: size * (index % 3 === 0 ? 2.2 : 1),
                background: index % 4 === 0 ? palette.accent2 : palette.muted,
                opacity: clamp(1 - sinceHit / 24) * 0.65,
                transform: `rotate(${seeded(index + 30) * 120}deg)`,
              }}
            />
          );
        })}
      </AbsoluteFill>
      <div
        style={{
          position: "absolute",
          right: "7%",
          bottom: "7%",
          color: rgba(palette.ink, 0.4),
          fontFamily,
          fontSize: height * 0.017,
          fontWeight: 650,
        }}
      >
        IMPACT SHAKE
      </div>
    </AbsoluteFill>
  );
}

function MisregistrationHit({
  scene,
  palette,
  fontFamily,
}: BuiltinMotionProps) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;
  const durationAt30 = Math.max(1, (scene.durationMs / 1000) * 30);
  const localFrame = (frame * 30) / fps;
  const impactFrame = Math.min(14, durationAt30 * 0.25);
  const sinceImpact = localFrame - impactFrame;
  const slam = interpolate(localFrame, [0, impactFrame], [4.4, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.2, 0.88, 0.12, 1),
    output: "perceptual-scale",
  });
  const settle = smoothstep(impactFrame, impactFrame + 16, localFrame);
  const split =
    sinceImpact >= 0 && sinceImpact < 12
      ? (1 - sinceImpact / 12) * 20
      : 0;
  const jitter = sinceImpact >= 0 ? Math.exp(-sinceImpact / 3) : 0;
  const fontSize = Math.min(
    width * (isPortrait ? 0.17 : 0.26),
    (width * 0.84) /
      Math.max(3, Array.from(scene.headline).length * 0.92),
  );

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: `radial-gradient(circle at 50% 48%, ${rgba(
          palette.panel,
          0.95,
        )}, ${palette.bg} 54%, ${palette.bg2})`,
        fontFamily,
      }}
    >
      <FrameLabel scene={scene} palette={palette} fontFamily={fontFamily} />
      <div
        style={{
          position: "absolute",
          top: isPortrait ? "35%" : "45%",
          left: "7%",
          right: "7%",
          height: isPortrait ? "22%" : "25%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          transform: `translateX(${Math.sin(localFrame * 2.8) * jitter * 7}px)`,
        }}
      >
        <div
          style={{
            position: "relative",
            maxWidth: "100%",
            color: palette.ink,
            fontSize,
            fontWeight: 900,
            lineHeight: 1.06,
            textAlign: "center",
            letterSpacing: 0,
            transform: `scale(${slam}) skewX(${jitter * -2.4}deg)`,
            textShadow: `0 0 ${18 + jitter * 22}px ${rgba(
              palette.accent,
              0.2,
            )}`,
          }}
        >
          <span
            style={{
              position: "absolute",
              inset: 0,
              color: palette.accent,
              opacity: split ? 0.86 : 0,
              transform: `translate(${-split}px, ${split * 0.35}px)`,
              mixBlendMode: "screen",
            }}
          >
            {scene.headline}
          </span>
          <span
            style={{
              position: "absolute",
              inset: 0,
              color: palette.accent2,
              opacity: split ? 0.72 : 0,
              transform: `translate(${split}px, ${-split * 0.25}px)`,
              mixBlendMode: "screen",
            }}
          >
            {scene.headline}
          </span>
          <span style={{ position: "relative" }}>{scene.headline}</span>
        </div>
        <div
          style={{
            width: `${Math.min(100, settle * 100)}%`,
            height: Math.max(3, height * 0.006),
            marginTop: height * 0.03,
            background: palette.accent,
          }}
        />
        <div
          style={{
            maxWidth: "84%",
            marginTop: height * 0.026,
            color: palette.muted,
            fontSize: Math.min(height * 0.022, width * 0.032),
            lineHeight: 1.55,
            textAlign: "center",
            opacity: settle,
          }}
        >
          {scene.body}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          right: "7%",
          bottom: "7%",
          color: rgba(palette.ink, 0.4),
          fontFamily,
          fontSize: height * 0.017,
          fontWeight: 650,
        }}
      >
        MISREGISTRATION HIT
      </div>
    </AbsoluteFill>
  );
}

function GrainDissolve({ scene, palette, fontFamily }: BuiltinMotionProps) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const duration = Math.max(1, Math.round((scene.durationMs / 1000) * fps));
  const progress = clamp(frame / Math.max(1, duration - 1));
  const burst = smoothstep(0.08, 0.36, progress);
  const condense = smoothstep(0.54, 0.8, progress);
  const lock = smoothstep(0.72, 0.94, progress);
  const glow = Math.max(0, burst * 0.26 + condense * 0.62 - lock * 0.4);
  const filterId = `grain-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const frameSeed = Math.floor(frame / 2);
  const fontSize = Math.min(
    height * 0.12,
    (width * 0.76) / Math.max(6, Array.from(scene.headline).length * 0.62),
  );

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: `radial-gradient(circle at 50% 48%, ${rgba(
          palette.panel,
          0.76,
        )}, ${palette.bg2} 44%, ${palette.bg})`,
        fontFamily,
      }}
    >
      <svg width={0} height={0} style={{ position: "absolute" }}>
        <defs>
          <filter
            id={filterId}
            x="-30%"
            y="-120%"
            width="160%"
            height="340%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency={0.72 + burst * 0.35}
              numOctaves={2}
              seed={frameSeed}
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale={burst * 42 * (1 - lock)}
              xChannelSelector="R"
              yChannelSelector="G"
              result="displaced"
            />
            <feGaussianBlur
              in="displaced"
              stdDeviation={burst * 2.4 * (1 - lock)}
              result="core"
            />
            <feGaussianBlur
              in="core"
              stdDeviation={2 + glow * 10}
              result="bloom"
            />
            <feMerge>
              <feMergeNode in="bloom" />
              <feMergeNode in="core" />
            </feMerge>
          </filter>
        </defs>
      </svg>
      <FrameLabel
        scene={scene}
        palette={palette}
        fontFamily={fontFamily}
      />
      <div
        style={{
          position: "absolute",
          top: "31%",
          left: "16%",
          right: "16%",
          height: "39%",
          border: `${Math.max(1, height * 0.0015)}px solid ${rgba(
            palette.muted,
            0.48,
          )}`,
          opacity: burst * (1 - smoothstep(0.48, 0.66, progress)),
          transform: `scaleX(${0.28 + burst * 0.72})`,
          transformOrigin: "center",
          backgroundImage: `repeating-linear-gradient(135deg, ${rgba(
            palette.muted,
            0.08,
          )} 0 2px, transparent 2px 12px)`,
        }}
      >
        {[
          ["left", "top"],
          ["right", "top"],
          ["left", "bottom"],
          ["right", "bottom"],
        ].map(([horizontal, vertical]) => (
          <span
            key={`${horizontal}-${vertical}`}
            style={{
              position: "absolute",
              [horizontal]: -4,
              [vertical]: -4,
              width: 9,
              height: 9,
              background: palette.ink,
              boxShadow: `5px 5px 0 ${rgba(palette.ink, 0.6)}`,
            }}
          />
        ))}
      </div>
      {Array.from({ length: 88 }, (_, index) => {
        const seed = seeded(index + 1);
        const seed2 = seeded(index + 91);
        const startX = width * (0.24 + seed * 0.52);
        const startY = height * (0.44 + seed2 * 0.12);
        const burstX =
          startX + Math.cos(seed2 * Math.PI * 2) * (30 + seed * 130) * burst;
        const burstY =
          startY + Math.sin(seed * Math.PI * 2) * (18 + seed2 * 64) * burst;
        const targetX = width * (0.22 + seeded(index + 211) * 0.56);
        const targetY = height * (0.45 + seeded(index + 307) * 0.14);
        const x = burstX + (targetX - burstX) * condense;
        const y = burstY + (targetY - burstY) * condense;
        const opacity =
          burst *
          (1 - smoothstep(0.78, 0.98, progress)) *
          (0.18 + seeded(index + 407) * 0.7);
        const size = 1.5 + seeded(index + 509) * 5;
        return (
          <span
            key={index}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: size,
              height: size,
              borderRadius: "50%",
              background: index % 5 === 0 ? palette.accent2 : palette.ink,
              opacity,
              boxShadow: `0 0 ${3 + seed * 10}px ${rgba(
                palette.ink,
                0.35,
              )}`,
            }}
          />
        );
      })}
      <div
        style={{
          position: "absolute",
          top: "42%",
          left: "9%",
          right: "9%",
          color: palette.ink,
          filter: `url(#${filterId}) drop-shadow(0 0 ${
            10 + glow * 34
          }px ${rgba(palette.accent2, 0.45)})`,
          fontFamily,
          fontSize,
          fontWeight: 820,
          letterSpacing: 0,
          lineHeight: 1.15,
          textAlign: "center",
          transform: `scale(${1 + 0.06 * (1 - lock)})`,
        }}
      >
        {scene.headline}
      </div>
      <div
        style={{
          position: "absolute",
          top: "65%",
          left: "18%",
          right: "18%",
          color: palette.muted,
          fontSize: Math.min(height * 0.022, width * 0.032),
          lineHeight: 1.55,
          textAlign: "center",
          opacity: smoothstep(0.58, 0.84, progress),
        }}
      >
        {scene.body}
      </div>
      <div
        style={{
          position: "absolute",
          right: "7%",
          bottom: "7%",
          color: rgba(palette.ink, 0.4),
          fontFamily,
          fontSize: height * 0.017,
          fontWeight: 650,
        }}
      >
        GRAIN DISSOLVE
      </div>
    </AbsoluteFill>
  );
}

function KineticStatement({
  scene,
  palette,
  fontFamily,
}: BuiltinMotionProps) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const duration = Math.max(1, (scene.durationMs / 1000) * fps);
  const parts = (scene.headline || scene.body || "核心观点")
    .split(/[，,；;。\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 4);
  const lines = parts.length > 1 ? parts : [scene.headline, scene.body].filter(Boolean);
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: `linear-gradient(145deg, ${palette.bg2}, ${palette.bg})`,
        color: palette.ink,
        fontFamily,
      }}
    >
      <FrameLabel scene={scene} palette={palette} fontFamily={fontFamily} />
      <div
        style={{
          position: "absolute",
          left: "8%",
          right: "8%",
          top: "18%",
          bottom: "13%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: height * 0.026,
        }}
      >
        {lines.map((line, index) => {
          const start = index * Math.min(10, duration * 0.12);
          const enter = smoothstep(start, start + 16, frame);
          const fontSize =
            index === lines.length - 1
              ? height * 0.135
              : height * 0.105;
          return (
            <div
              key={`${line}-${index}`}
              style={{
                maxWidth: "100%",
                color:
                  index === lines.length - 1
                    ? palette.accent2
                    : palette.ink,
                fontSize: Math.min(fontSize, (width * 0.84) / Math.max(5, line.length * 0.72)),
                fontWeight: 900,
                lineHeight: 1.08,
                opacity: enter,
                transform: `translateY(${(1 - enter) * height * 0.12}px) scale(${
                  0.78 + enter * 0.22
                })`,
                transformOrigin: "left center",
              }}
            >
              {line}
            </div>
          );
        })}
        <div
          style={{
            height: Math.max(4, height * 0.009),
            width: `${smoothstep(duration * 0.35, duration * 0.82, frame) * 100}%`,
            marginTop: height * 0.035,
            background: palette.accent,
          }}
        />
      </div>
    </AbsoluteFill>
  );
}

function DataCounter({ scene, palette, fontFamily }: BuiltinMotionProps) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const duration = Math.max(1, (scene.durationMs / 1000) * fps);
  const source = `${scene.headline} ${scene.body}`;
  const match = source.match(/([-+]?\d[\d,.]*)(\D*)/);
  const target = match ? Number(match[1].replace(/,/g, "")) : 0;
  const animated = Math.round(
    target * smoothstep(2, duration * 0.72, frame),
  );
  const hasNumber = Number.isFinite(target) && target > 0;
  const bars = [0.32, 0.53, 0.71, 0.96, 0.62];
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: `linear-gradient(145deg, ${palette.bg}, ${palette.bg2})`,
        color: palette.ink,
        fontFamily,
      }}
    >
      <FrameLabel scene={scene} palette={palette} fontFamily={fontFamily} />
      <div
        style={{
          position: "absolute",
          left: "8%",
          right: "8%",
          top: "24%",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: width * 0.06,
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              color: palette.accent,
              fontSize: height * 0.022,
              fontWeight: 720,
            }}
          >
            {scene.eyebrow || "DATA"}
          </div>
          <div
            style={{
              marginTop: height * 0.025,
              fontSize: hasNumber
                ? height * 0.19
                : height * 0.095,
              fontWeight: 900,
              lineHeight: 0.95,
            }}
          >
            {hasNumber
              ? `${animated.toLocaleString()}${match?.[2] || ""}`
              : scene.headline}
          </div>
          <div
            style={{
              maxWidth: width * 0.55,
              marginTop: height * 0.035,
              color: palette.muted,
              fontSize: height * 0.026,
              lineHeight: 1.55,
            }}
          >
            {scene.body}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            width: width * 0.3,
            height: height * 0.34,
            alignItems: "flex-end",
            gap: width * 0.013,
          }}
        >
          {bars.map((bar, index) => {
            const grow = smoothstep(
              duration * (0.12 + index * 0.035),
              duration * (0.48 + index * 0.035),
              frame,
            );
            return (
              <div
                key={`${bar}-${index}`}
                style={{
                  width: "18%",
                  height: `${bar * grow * 100}%`,
                  borderRadius: `${height * 0.008}px ${height * 0.008}px 0 0`,
                  background:
                    index === bars.length - 2
                      ? palette.accent
                      : rgba(palette.accent2, 0.58),
                }}
              />
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
}

function SplitComparison({ scene, palette, fontFamily }: BuiltinMotionProps) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const duration = Math.max(1, (scene.durationMs / 1000) * fps);
  const split = 1 - smoothstep(0, Math.min(duration * 0.35, fps), frame);
  const bodyParts = scene.body
    .split(/[；;｜|]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const lower = bodyParts[1] || scene.body;
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: palette.bg2,
        color: palette.ink,
        fontFamily,
      }}
    >
      <FrameLabel scene={scene} palette={palette} fontFamily={fontFamily} />
      <div
        style={{
          position: "absolute",
          left: "7%",
          right: "7%",
          top: "17%",
          bottom: "12%",
          display: "grid",
          gridTemplateRows: "1fr 1fr",
          gap: height * 0.025,
        }}
      >
        {[
          {
            label: "BEFORE",
            text: scene.headline,
            background: rgba(palette.panel, 0.9),
            color: palette.ink,
            offset: -split * width * 0.2,
          },
          {
            label: "AFTER",
            text: lower,
            background: palette.accent2,
            color: palette.bg,
            offset: split * width * 0.2,
          },
        ].map((panel, index) => (
          <div
            key={panel.label}
            style={{
              display: "flex",
              minHeight: 0,
              position: "relative",
              flexDirection: "column",
              justifyContent: "center",
              padding: `${height * 0.05}px ${width * 0.055}px`,
              overflow: "hidden",
              borderRadius: height * 0.026,
              background: panel.background,
              color: panel.color,
              transform: `translateX(${panel.offset}px)`,
            }}
          >
            <div
              style={{
                opacity: 0.64,
                fontSize: height * 0.02,
                fontWeight: 720,
              }}
            >
              {panel.label}
            </div>
            <div
              style={{
                marginTop: height * 0.022,
                fontSize: Math.min(
                  height * 0.095,
                  (width * 0.78) / Math.max(5, panel.text.length * 0.72),
                ),
                fontWeight: 880,
                lineHeight: 1.15,
              }}
            >
              {panel.text}
            </div>
            {index === 0 ? (
              <div
                style={{
                  position: "absolute",
                  left: "10%",
                  right: "10%",
                  top: "49%",
                  height: 2,
                  background: palette.accent,
                  transform: `scaleX(${1 - split})`,
                }}
              />
            ) : null}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
}

function OfficialCaptionFocus({
  scene,
  palette,
  fontFamily,
}: BuiltinMotionProps) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const duration = Math.max(1, (scene.durationMs / 1000) * fps);
  const chunks = (scene.headline.match(/[^，,；;。\s]{1,5}/g) || [
    scene.headline,
  ]).slice(0, 8);
  const active = Math.min(
    chunks.length - 1,
    Math.floor((frame / Math.max(1, duration * 0.72)) * chunks.length),
  );
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: `radial-gradient(circle at 50% 45%, ${palette.panel}, ${palette.bg2} 62%, ${palette.bg})`,
        color: palette.ink,
        fontFamily,
      }}
    >
      <FrameLabel scene={scene} palette={palette} fontFamily={fontFamily} />
      <div
        style={{
          position: "absolute",
          left: "8%",
          right: "8%",
          top: "30%",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: height * 0.022,
        }}
      >
        {chunks.map((chunk, index) => {
          const reached = index <= active;
          const enter = smoothstep(
            duration * 0.06 + index * duration * 0.07,
            duration * 0.16 + index * duration * 0.07,
            frame,
          );
          return (
            <span
              key={`${chunk}-${index}`}
              style={{
                padding: `${height * 0.015}px ${height * 0.028}px`,
                borderRadius: height * 0.016,
                background:
                  index === active
                    ? palette.accent
                    : reached
                    ? rgba(palette.panel, 0.82)
                    : "transparent",
                color:
                  index === active
                    ? palette.bg
                    : reached
                    ? palette.ink
                    : rgba(palette.ink, 0.34),
                fontSize: Math.min(
                  height * 0.105,
                  (width * 0.75) / Math.max(5, chunk.length * 1.2),
                ),
                fontWeight: 880,
                lineHeight: 1.12,
                opacity: 0.28 + enter * 0.72,
                transform: `translateY(${(1 - enter) * height * 0.045}px) scale(${
                  0.92 + enter * 0.08
                })`,
              }}
            >
              {chunk}
            </span>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          left: "15%",
          right: "15%",
          top: "67%",
          color: palette.muted,
          fontSize: height * 0.027,
          lineHeight: 1.6,
          textAlign: "center",
          opacity: smoothstep(duration * 0.28, duration * 0.58, frame),
        }}
      >
        {scene.body}
      </div>
    </AbsoluteFill>
  );
}

const builtinMotions: Record<string, BuiltinMotionComponent> = {
  "shotcraft:letter-drop-physics": LetterDropPhysics,
  "shotcraft:grain-dissolve": GrainDissolve,
  "shotcraft:misregistration-hit": MisregistrationHit,
  "remocn:impact-shake": ImpactShake,
  "shots:kinetic-statement": KineticStatement,
  "shots:data-counter": DataCounter,
  "shots:split-comparison": SplitComparison,
  "shots:official-caption-focus": OfficialCaptionFocus,
};

export function getBuiltinMotionComponent(
  motionId?: string | null,
): BuiltinMotionComponent | null {
  return motionId ? builtinMotions[motionId] ?? null : null;
}

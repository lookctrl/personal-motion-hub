import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Download, LoaderCircle, Pause, Play, RotateCcw, X } from "lucide-react";
import { prefersReducedMotion } from "../motion";
import type { StudioPlan, StudioProject, StudioScene } from "../types";
import { formatDuration } from "../utils";

export type StudioCanvasHandle = {
  seek: (timeMs: number) => void;
  play: () => void;
  pause: () => void;
};

type StudioCanvasProps = {
  project: StudioProject;
  rendering?: boolean;
  renderProgress?: number;
  renderStage?: string;
  onRender: () => void;
  onCancelRender?: () => void;
};

function clamp(value: number, minimum = 0, maximum = 1): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function even(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

function easeOutCubic(value: number): number {
  return 1 - Math.pow(1 - clamp(value), 3);
}

function easeOutExpo(value: number): number {
  const clamped = clamp(value);
  return clamped === 1 ? 1 : 1 - Math.pow(2, -10 * clamped);
}

function hexToRgba(value: string, alpha: number): string {
  const hex = value.replace("#", "");
  const normalised =
    hex.length === 3
      ? hex
          .split("")
          .map((part) => `${part}${part}`)
          .join("")
      : hex.slice(0, 6);
  const parsed = Number.parseInt(normalised, 16);
  if (!Number.isFinite(parsed) || normalised.length !== 6) {
    return `rgba(255, 255, 255, ${alpha})`;
  }
  const red = (parsed >> 16) & 255;
  const green = (parsed >> 8) & 255;
  const blue = parsed & 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function sceneAt(plan: StudioPlan, timeMs: number): StudioScene {
  return (
    plan.scenes.find(
      (scene) => timeMs >= scene.startMs && timeMs < scene.startMs + scene.durationMs,
    ) ??
    plan.scenes[plan.scenes.length - 1] ?? {
      id: "empty",
      kind: "statement",
      startMs: 0,
      durationMs: 1000,
      eyebrow: "",
      headline: plan.title,
      body: "",
    }
  );
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const source = text.replace(/\s+/g, " ").trim();
  if (!source) return [];
  const lines: string[] = [];
  let cursor = "";
  for (const character of Array.from(source)) {
    const candidate = cursor + character;
    if (cursor && ctx.measureText(candidate).width > maxWidth) {
      lines.push(cursor.trim());
      cursor = character;
      if (lines.length === maxLines) break;
    } else {
      cursor = candidate;
    }
  }
  if (lines.length < maxLines && cursor.trim()) lines.push(cursor.trim());
  if (lines.length === maxLines) {
    const consumed = lines.join("").length;
    if (consumed < source.length) {
      let last = `${lines[maxLines - 1]}…`;
      while (last.length > 1 && ctx.measureText(last).width > maxWidth) {
        last = `${last.slice(0, -2)}…`;
      }
      lines[maxLines - 1] = last;
    }
  }
  return lines;
}

function drawBackdrop(ctx: CanvasRenderingContext2D, plan: StudioPlan, timeMs: number): void {
  const { width, height, palette } = plan;
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, palette.bg);
  gradient.addColorStop(1, palette.bg2);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = hexToRgba(palette.muted, 0.11);
  ctx.lineWidth = Math.max(1, width / 1400);
  const grid = Math.max(48, Math.round(width / 16));
  const drift = (timeMs / 70) % grid;
  for (let x = -grid + drift; x < width + grid; x += grid) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height + grid; y += grid) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOpenGraphic(
  ctx: CanvasRenderingContext2D,
  plan: StudioPlan,
  enter: number,
): void {
  const { width, height, palette } = plan;
  const cx = width * (width < height ? 0.62 : 0.76);
  const cy = height * (width < height ? 0.77 : 0.42);
  const base = Math.min(width, height);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.18 + enter * 0.1);
  for (let index = 0; index < 3; index += 1) {
    ctx.beginPath();
    ctx.strokeStyle = index === 1 ? hexToRgba(palette.accent2, 0.72) : hexToRgba(palette.accent, 0.55);
    ctx.lineWidth = Math.max(2, base * 0.004);
    ctx.arc(0, 0, base * (0.12 + index * 0.075) * (0.72 + enter * 0.28), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(0, 0, base * 0.035 * enter, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBars(
  ctx: CanvasRenderingContext2D,
  plan: StudioPlan,
  enter: number,
): void {
  const { width, height, palette } = plan;
  const base = Math.min(width, height);
  const graphWidth = width < height ? width * 0.56 : width * 0.3;
  const graphHeight = height * 0.26;
  const x = width < height ? width * 0.22 : width * 0.62;
  const y = height * (width < height ? 0.69 : 0.5);
  const values = [0.42, 0.68, 0.5, 0.92];
  const gap = graphWidth * 0.055;
  const barWidth = (graphWidth - gap * (values.length - 1)) / values.length;
  ctx.save();
  values.forEach((value, index) => {
    const progress = easeOutExpo(clamp(enter * 1.5 - index * 0.08));
    const barHeight = graphHeight * value * progress;
    ctx.fillStyle = index === values.length - 1 ? palette.accent : hexToRgba(palette.accent2, 0.44);
    roundedRect(
      ctx,
      x + index * (barWidth + gap),
      y - barHeight,
      barWidth,
      barHeight,
      base * 0.009,
    );
    ctx.fill();
  });
  ctx.strokeStyle = hexToRgba(palette.ink, 0.2);
  ctx.lineWidth = Math.max(1, base * 0.0016);
  ctx.beginPath();
  ctx.moveTo(x - gap, y + base * 0.014);
  ctx.lineTo(x + graphWidth + gap, y + base * 0.014);
  ctx.stroke();
  ctx.restore();
}

function drawProcessGraphic(
  ctx: CanvasRenderingContext2D,
  plan: StudioPlan,
  enter: number,
): void {
  const { width, height, palette } = plan;
  const base = Math.min(width, height);
  const isPortrait = width < height;
  const startX = isPortrait ? width * 0.2 : width * 0.62;
  const startY = isPortrait ? height * 0.73 : height * 0.38;
  const spacing = isPortrait ? width * 0.2 : width * 0.105;
  ctx.save();
  for (let index = 0; index < 3; index += 1) {
    const local = easeOutCubic(clamp(enter * 1.35 - index * 0.12));
    const x = startX + spacing * index;
    const y = startY + (index % 2 === 0 ? 0 : base * 0.045);
    if (index < 2) {
      ctx.strokeStyle = hexToRgba(palette.muted, 0.34 * local);
      ctx.lineWidth = Math.max(1.5, base * 0.0025);
      ctx.beginPath();
      ctx.moveTo(x + base * 0.025, y);
      ctx.lineTo(x + spacing - base * 0.025, y + (index % 2 === 0 ? base * 0.045 : -base * 0.045));
      ctx.stroke();
    }
    ctx.fillStyle = index === 1 ? palette.accent2 : palette.accent;
    ctx.globalAlpha = local;
    ctx.beginPath();
    ctx.arc(x, y, base * 0.026, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.bg;
    ctx.font = `700 ${Math.round(base * 0.018)}px ${plan.font?.family || "PingFang SC"}, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(index + 1), x, y + 1);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawFeatureGraphic(
  ctx: CanvasRenderingContext2D,
  plan: StudioPlan,
  enter: number,
): void {
  const { width, height, palette } = plan;
  const base = Math.min(width, height);
  const isPortrait = width < height;
  const cardWidth = isPortrait ? width * 0.5 : width * 0.24;
  const cardHeight = base * 0.12;
  const startX = isPortrait ? width * 0.25 : width * 0.62;
  const startY = isPortrait ? height * 0.65 : height * 0.33;
  ctx.save();
  for (let index = 0; index < 3; index += 1) {
    const local = easeOutCubic(clamp(enter * 1.4 - index * 0.1));
    const x = startX + index * base * 0.035;
    const y = startY + index * base * 0.09;
    ctx.globalAlpha = local;
    ctx.fillStyle = index === 1 ? palette.panel : hexToRgba(palette.panel, 0.86);
    ctx.strokeStyle = index === 2 ? palette.accent : hexToRgba(palette.ink, 0.16);
    ctx.lineWidth = Math.max(1.2, base * 0.002);
    roundedRect(ctx, x, y, cardWidth, cardHeight, base * 0.018);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = index === 1 ? palette.accent2 : palette.accent;
    roundedRect(ctx, x + base * 0.02, y + base * 0.022, base * 0.015, cardHeight - base * 0.044, base * 0.006);
    ctx.fill();
    ctx.fillStyle = hexToRgba(palette.ink, 0.72);
    roundedRect(
      ctx,
      x + base * 0.05,
      y + cardHeight * 0.32,
      cardWidth * (0.42 + index * 0.08),
      base * 0.009,
      base * 0.004,
    );
    ctx.fill();
  }
  ctx.restore();
}

function drawSceneGraphic(
  ctx: CanvasRenderingContext2D,
  plan: StudioPlan,
  scene: StudioScene,
  enter: number,
): void {
  if (scene.kind === "data") drawBars(ctx, plan, enter);
  else if (scene.kind === "process") drawProcessGraphic(ctx, plan, enter);
  else if (scene.kind === "feature") drawFeatureGraphic(ctx, plan, enter);
  else if (scene.kind === "open" || scene.kind === "outro") drawOpenGraphic(ctx, plan, enter);
  else {
    const { width, height, palette } = plan;
    const base = Math.min(width, height);
    ctx.save();
    ctx.globalAlpha = 0.45 * enter;
    ctx.fillStyle = palette.accent;
    roundedRect(
      ctx,
      width * 0.69,
      height * 0.34,
      width * 0.12,
      height * 0.24,
      base * 0.024,
    );
    ctx.fill();
    ctx.fillStyle = palette.accent2;
    roundedRect(
      ctx,
      width * 0.74,
      height * 0.48,
      width * 0.12,
      height * 0.18,
      base * 0.024,
    );
    ctx.fill();
    ctx.restore();
  }
}

export function drawComposition(
  ctx: CanvasRenderingContext2D,
  plan: StudioPlan,
  timeMs: number,
): void {
  const { width, height, palette } = plan;
  const scene = sceneAt(plan, timeMs);
  const localMs = Math.max(0, timeMs - scene.startMs);
  const enter = clamp(localMs / Math.min(760, scene.durationMs * 0.36));
  const base = Math.min(width, height);
  const isPortrait = width < height;
  const paddingX = width * (isPortrait ? 0.085 : 0.072);
  const contentWidth = width < height ? width * 0.84 : width * 0.5;
  const headlineSize = base * (scene.kind === "open" || scene.kind === "outro" ? 0.074 : 0.058);
  const bodySize = base * 0.024;
  const family = `"${plan.font?.family || "PingFang SC"}", "PingFang SC", "Hiragino Sans GB", sans-serif`;

  ctx.clearRect(0, 0, width, height);
  drawBackdrop(ctx, plan, timeMs);
  drawSceneGraphic(ctx, plan, scene, enter);

  const textY = height * (isPortrait ? 0.16 : 0.2);
  ctx.save();
  ctx.globalAlpha = easeOutCubic(clamp(localMs / 420));
  ctx.translate((1 - enter) * base * 0.025, 0);

  ctx.fillStyle = palette.accent;
  ctx.fillRect(paddingX, textY - base * 0.052, base * 0.026, base * 0.004);
  ctx.font = `650 ${Math.round(base * 0.016)}px ${family}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = palette.accent;
  ctx.fillText(scene.eyebrow.toUpperCase(), paddingX + base * 0.04, textY - base * 0.061);

  ctx.fillStyle = palette.ink;
  ctx.font = `760 ${Math.round(headlineSize)}px ${family}`;
  const headlineLines = wrapLines(ctx, scene.headline, contentWidth, isPortrait ? 4 : 3);
  const headlineLineHeight = headlineSize * 1.08;
  headlineLines.forEach((line, index) => {
    ctx.fillText(line, paddingX, textY + index * headlineLineHeight);
  });

  const bodyTop = textY + headlineLines.length * headlineLineHeight + base * 0.04;
  ctx.fillStyle = palette.muted;
  ctx.font = `450 ${Math.round(bodySize)}px ${family}`;
  const bodyLines = wrapLines(ctx, scene.body, contentWidth * 0.92, isPortrait ? 5 : 4);
  bodyLines.forEach((line, index) => {
    ctx.fillText(line, paddingX, bodyTop + index * bodySize * 1.6);
  });
  ctx.restore();

  const index = Math.max(1, plan.scenes.findIndex((entry) => entry.id === scene.id) + 1);
  ctx.save();
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.font = `600 ${Math.round(base * 0.014)}px ${family}`;
  ctx.fillStyle = hexToRgba(palette.ink, 0.46);
  ctx.fillText(`${String(index).padStart(2, "0")} / ${String(plan.scenes.length).padStart(2, "0")}`, width - paddingX, height * 0.07);
  ctx.restore();

  const progress = clamp(timeMs / Math.max(1, plan.durationSeconds * 1000));
  ctx.save();
  ctx.fillStyle = hexToRgba(palette.ink, 0.14);
  ctx.fillRect(paddingX, height * 0.92, width - paddingX * 2, Math.max(2, base * 0.0025));
  ctx.fillStyle = palette.accent;
  ctx.fillRect(
    paddingX,
    height * 0.92,
    (width - paddingX * 2) * progress,
    Math.max(2, base * 0.0025),
  );
  ctx.restore();

  const transition = clamp(localMs / 260);
  if (transition < 1) {
    ctx.save();
    ctx.globalAlpha = (1 - transition) * 0.48;
    ctx.fillStyle = palette.accent;
    ctx.fillRect(0, 0, width, height * (1 - easeOutExpo(transition)));
    ctx.restore();
  }
}

export const StudioCanvas = forwardRef<StudioCanvasHandle, StudioCanvasProps>(
  function StudioCanvas(
    {
      project,
      rendering = false,
      renderProgress = 0,
      renderStage = "",
      onRender,
      onCancelRender,
    },
    forwardedRef,
  ) {
    const plan = project.plan;
    const previewPlan = useMemo(() => {
      const scale = Math.min(1, 1280 / Math.max(plan.width, plan.height));
      return {
        ...plan,
        width: even(plan.width * scale),
        height: even(plan.height * scale),
      };
    }, [plan.briefHash, plan.height, plan.width]);
    const durationMs = plan.durationSeconds * 1000;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rafRef = useRef<number | null>(null);
    const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
    const sfxAudioRef = useRef<HTMLAudioElement | null>(null);
    const playingRef = useRef(false);
    const currentRef = useRef(0);
    const startRef = useRef(0);
    const lastUiRef = useRef(0);
    const [playing, setPlaying] = useState(false);
    const [currentMs, setCurrentMs] = useState(0);
    const [fontReady, setFontReady] = useState(false);

    const drawAt = useCallback(
      (timeMs: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        drawComposition(ctx, previewPlan, clamp(timeMs, 0, durationMs));
      },
      [durationMs, previewPlan],
    );

    const ensureAudios = useCallback(() => {
      if (!bgmAudioRef.current && plan.bgm?.fileUrl) {
        const audio = new Audio(plan.bgm.fileUrl);
        audio.loop = true;
        audio.preload = "auto";
        audio.volume = plan.bgm.volume;
        bgmAudioRef.current = audio;
      }
      if (!sfxAudioRef.current && plan.sound?.fileUrl) {
        const audio = new Audio(plan.sound.fileUrl);
        audio.preload = "auto";
        audio.volume = 0.3;
        sfxAudioRef.current = audio;
      }
      return {
        bgm: bgmAudioRef.current,
        sfx: sfxAudioRef.current,
      };
    }, [plan.bgm?.fileUrl, plan.bgm?.volume, plan.sound?.fileUrl]);

    const syncAudioPosition = useCallback(
      (timeMs: number) => {
        const { bgm } = ensureAudios();
        if (!bgm) return;
        try {
          const duration = bgm.duration;
          if (Number.isFinite(duration) && duration > 0) {
            bgm.currentTime = (timeMs / 1000) % duration;
          } else {
            bgm.currentTime = timeMs / 1000;
          }
        } catch {
          // Metadata can still be loading; the next play/seek will resync.
        }
      },
      [ensureAudios],
    );

    const pauseAudio = useCallback(() => {
      bgmAudioRef.current?.pause();
      sfxAudioRef.current?.pause();
    }, []);

    const stopLoop = useCallback(() => {
      playingRef.current = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      pauseAudio();
      setPlaying(false);
    }, [pauseAudio]);

    const tick = useCallback(
      (now: number) => {
        if (!playingRef.current) return;
        if (!startRef.current) startRef.current = now;
        const next = startRef.current === now ? currentRef.current : currentRef.current + (now - startRef.current);
        const previous = currentRef.current;
        startRef.current = now;
        if (next >= durationMs) {
          currentRef.current = durationMs;
          drawAt(durationMs);
          setCurrentMs(durationMs);
          stopLoop();
          return;
        }
        currentRef.current = next;
        for (const [index, scene] of plan.scenes.entries()) {
          if (index % 2 !== 0 || scene.startMs <= previous || scene.startMs >= next) {
            continue;
          }
          const { sfx } = ensureAudios();
          if (sfx) {
            sfx.currentTime = 0;
            void sfx.play().catch(() => undefined);
          }
        }
        drawAt(next);
        if (now - lastUiRef.current > 45) {
          lastUiRef.current = now;
          setCurrentMs(next);
        }
        rafRef.current = requestAnimationFrame(tick);
      },
      [drawAt, durationMs, ensureAudios, plan.scenes, stopLoop],
    );

    const play = useCallback(() => {
      if (playingRef.current || rendering) return;
      if (currentRef.current >= durationMs) {
        currentRef.current = 0;
        setCurrentMs(0);
      }
      playingRef.current = true;
      startRef.current = 0;
      syncAudioPosition(currentRef.current);
      const { bgm, sfx } = ensureAudios();
      if (bgm) void bgm.play().catch(() => undefined);
      if (
        sfx &&
        plan.scenes.some(
          (scene, index) =>
            index % 2 === 0 &&
            Math.abs(scene.startMs - currentRef.current) < 80,
        )
      ) {
        sfx.currentTime = 0;
        void sfx.play().catch(() => undefined);
      }
      setPlaying(true);
      rafRef.current = requestAnimationFrame(tick);
    }, [durationMs, ensureAudios, rendering, syncAudioPosition, tick]);

    const pause = useCallback(() => stopLoop(), [stopLoop]);

    const seek = useCallback(
      (timeMs: number) => {
        const next = clamp(timeMs, 0, durationMs);
        currentRef.current = next;
        startRef.current = 0;
        setCurrentMs(next);
        syncAudioPosition(next);
        if (sfxAudioRef.current) {
          sfxAudioRef.current.pause();
          sfxAudioRef.current.currentTime = 0;
        }
        drawAt(next);
      },
      [drawAt, durationMs, syncAudioPosition],
    );

    useImperativeHandle(forwardedRef, () => ({ seek, play, pause }), [pause, play, seek]);

    useEffect(() => {
      bgmAudioRef.current?.pause();
      sfxAudioRef.current?.pause();
      bgmAudioRef.current = null;
      sfxAudioRef.current = null;
      ensureAudios();
    }, [ensureAudios, plan.briefHash]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = previewPlan.width;
      canvas.height = previewPlan.height;
      currentRef.current = 0;
      setCurrentMs(0);
      setFontReady(!plan.font?.mediaUrl);
    }, [previewPlan.width, previewPlan.height, plan.briefHash, plan.font?.mediaUrl]);

    useEffect(() => {
      let alive = true;
      const mediaUrl = plan.font?.mediaUrl;
      const family = plan.font?.family;
      if (!mediaUrl || !family) {
        setFontReady(true);
        return;
      }
      const fontFace = new FontFace(family, `url("${mediaUrl}")`);
      fontFace
        .load()
        .then((loaded) => {
          if (!alive) return;
          document.fonts.add(loaded);
          setFontReady(true);
        })
        .catch(() => {
          if (alive) setFontReady(true);
        });
      return () => {
        alive = false;
      };
    }, [plan.font?.family, plan.font?.mediaUrl]);

    useEffect(() => {
      if (!fontReady) return;
      drawAt(0);
      if (!prefersReducedMotion()) {
        const timer = window.setTimeout(play, 80);
        return () => {
          window.clearTimeout(timer);
          stopLoop();
        };
      }
      return () => stopLoop();
    }, [drawAt, fontReady, play, project.id, stopLoop]);

    useEffect(() => () => stopLoop(), [stopLoop]);

    useEffect(
      () => () => {
        bgmAudioRef.current?.pause();
        sfxAudioRef.current?.pause();
        bgmAudioRef.current = null;
        sfxAudioRef.current = null;
      },
      [],
    );

    const currentScene = useMemo(() => sceneAt(previewPlan, currentMs), [currentMs, previewPlan]);
    const ratioStyle = useMemo(
      () => ({
        aspectRatio: `${plan.width} / ${plan.height}`,
        maxWidth: `calc(68vh * ${plan.width} / ${plan.height})`,
      }),
      [plan.height, plan.width],
    );

    return (
      <div className="studio-canvas-shell">
        <button
          type="button"
          className="studio-canvas-frame"
          style={ratioStyle}
          onClick={() => {
            if (playing) pause();
            else play();
          }}
          aria-label={playing ? "暂停预览" : "播放预览"}
        >
          <canvas ref={canvasRef} width={previewPlan.width} height={previewPlan.height} />
          {!playing && currentMs === 0 ? (
            <span className="studio-canvas-play"><Play size={22} fill="currentColor" /></span>
          ) : null}
          {rendering ? (
            <span className="studio-export-overlay" aria-live="polite">
              <LoaderCircle className="spin" size={20} />
              <span>{Math.round(renderProgress * 100)}%</span>
              {renderStage ? <small>{renderStage}</small> : null}
            </span>
          ) : null}
        </button>

        <div className="studio-playback">
          <button
            type="button"
            className="icon-button"
            onClick={() => {
              if (playing) pause();
              else play();
            }}
            aria-label={playing ? "暂停" : "播放"}
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => {
              seek(0);
              if (!prefersReducedMotion()) play();
            }}
            aria-label="从头播放"
          >
            <RotateCcw size={15} />
          </button>
          <input
            className="studio-scrubber"
            type="range"
            min={0}
            max={durationMs}
            step={50}
            value={Math.min(currentMs, durationMs)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="预览进度"
          />
          <span className="studio-timecode">
            {(currentMs / 1000).toFixed(1)} / {formatDuration(plan.durationSeconds)}
          </span>
          <button
            type="button"
            className="btn primary studio-export-button"
            onClick={onRender}
            disabled={rendering}
          >
            {rendering ? <LoaderCircle className="spin" size={15} /> : <Download size={15} />}
            {rendering ? "渲染中" : "渲染 MP4"}
          </button>
          {rendering && onCancelRender ? (
            <button
              type="button"
              className="btn secondary studio-cancel-button"
              onClick={onCancelRender}
            >
              <X size={15} /> 取消
            </button>
          ) : null}
        </div>
        <div className="studio-scene-status">
          <span>{currentScene.eyebrow || currentScene.kind}</span>
          <strong>{currentScene.headline}</strong>
        </div>
      </div>
    );
  },
);

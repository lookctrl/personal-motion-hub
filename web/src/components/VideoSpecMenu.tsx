import { useState } from "react";
import type { CreationCategory, VideoSpec } from "../types";
import { AnimatedSelect } from "./AnimatedSelect";

export const defaultVideoSpec: VideoSpec = {
  width: 1920,
  height: 1080,
  fps: 30,
  durationMode: "fixed",
  durationSeconds: 10,
};

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

function ratioOf({ width, height }: VideoSpec) {
  const unit = gcd(width, height);
  return width / unit + ":" + height / unit;
}

const resolutionLabel = (size: number) => (size === 2160 ? "4K" : size + "p");
const shortEdge = (spec: VideoSpec) => Math.min(spec.width, spec.height);

type AutoDuration = CreationCategory["autoDuration"];

export function specLabel(spec: VideoSpec, autoDuration?: AutoDuration) {
  const autoLabel = autoDuration && autoDuration.min > 2 ? "智能时长 ≥" + autoDuration.min + "s" : "智能时长";
  const duration = spec.durationMode === "auto" ? autoLabel : spec.durationSeconds + "s";
  return [ratioOf(spec), resolutionLabel(shortEdge(spec)), spec.fps + " fps", duration].join(" · ");
}

function dimensions(ratio: string, edge: number) {
  const [x, y] = ratio.split(":").map(Number);
  const scale = edge / Math.min(x, y);
  return { width: Math.round((x * scale) / 2) * 2, height: Math.round((y * scale) / 2) * 2 };
}

type Props = {
  value: VideoSpec;
  autoDuration?: AutoDuration;
  actualDuration?: number | null;
  editing: boolean;
  disabled: boolean;
  onSave: (next: VideoSpec) => void;
};

export function VideoSpecMenu({ value, autoDuration, actualDuration, editing, disabled, onSave }: Props) {
  const [ratio, setRatio] = useState(ratioOf(value));
  const [edge, setEdge] = useState(shortEdge(value));
  const [fps, setFps] = useState(value.fps);
  const [auto, setAuto] = useState(value.durationMode === "auto");
  const [seconds, setSeconds] = useState(String(value.durationSeconds ?? actualDuration ?? 10));
  const duration = Number(seconds);
  const invalid = !auto && !(duration >= 2 && duration <= 300);
  const size =
    ratio === ratioOf(value) && edge === shortEdge(value)
      ? { width: value.width, height: value.height }
      : dimensions(ratio, edge);
  const tooLarge = Math.max(size.width, size.height) > 4096;
  const choices = [...new Set(["16:9", "9:16", "1:1", "4:5", ratioOf(value)])];
  const resolutions = [...new Set([720, 1080, 1440, 2160, shortEdge(value)])].sort((a, b) => a - b);

  return (
    <>
      <div className="deep-label">视频规格</div>
      <div className="composer-specs">
        <div>
          画幅
          <AnimatedSelect
            label="画幅"
            value={ratio}
            options={choices.map((v) => ({ value: v, label: v }))}
            onChange={setRatio}
            disabled={disabled}
          />
        </div>
        <div>
          分辨率
          <AnimatedSelect
            label="分辨率"
            value={String(edge)}
            options={resolutions.map((v) => ({ value: String(v), label: resolutionLabel(v) }))}
            onChange={(v) => setEdge(Number(v))}
            align="right"
            disabled={disabled}
          />
        </div>
        <div>
          帧率
          <AnimatedSelect
            label="帧率"
            value={String(fps)}
            options={[24, 25, 30, 50, 60].map((v) => ({ value: String(v), label: v + " fps" }))}
            onChange={(v) => setFps(Number(v))}
            disabled={disabled}
          />
        </div>
        <div className="spec-duration">
          <div className="spec-duration-head">
            时长
            <button
              type="button"
              className="spec-auto-toggle"
              role="switch"
              aria-checked={auto}
              aria-label="智能时长"
              title="由 Agent 根据创作目标和内容节奏决定时长"
              disabled={disabled}
              onClick={() => setAuto(!auto)}
            >
              智能时长 <i aria-hidden="true" />
            </button>
          </div>
          <div className="spec-duration-field" data-auto={auto}>
            {auto ? (
              <span key="auto" role="status">
                {autoDuration ? `${autoDuration.min}–${autoDuration.max} 秒` : "由 Agent 决定"}
              </span>
            ) : (
              <label key="fixed">
                <input
                  aria-label="时长（秒）"
                  aria-invalid={invalid}
                  type="number"
                  min={2}
                  max={300}
                  step="any"
                  inputMode="decimal"
                  value={seconds}
                  disabled={disabled}
                  onChange={(e) => setSeconds(e.target.value)}
                />
                <span>秒</span>
              </label>
            )}
          </div>
        </div>
      </div>
      {(tooLarge || invalid) && (
        <small className="ws-alert" role="alert">
          {tooLarge ? "宽度和高度不能超过 4096 像素" : "时长需在 2 到 300 秒之间"}
        </small>
      )}
      <button
        type="button"
        className="deep-done"
        disabled={disabled || invalid || tooLarge}
        onClick={() =>
          onSave({
            ...size,
            fps,
            durationMode: auto ? "auto" : "fixed",
            durationSeconds: auto ? null : duration,
          })
        }
      >
        {editing ? "保存规格" : "完成"}
      </button>
    </>
  );
}

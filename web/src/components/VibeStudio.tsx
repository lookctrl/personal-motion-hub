import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, RefreshCw } from "lucide-react";
import { api } from "../api";
import type { VibeBoard, VibeFeedback, VibeShot, WorkspaceProject } from "../types";
import { MotionNavPill } from "./MotionNavPill";
import { AnimatedSelect } from "./AnimatedSelect";
import { useToast } from "./Toast";
import "./VibeStudio.css";

const service = api.workspaces;
const views = ["时间线", "试做", "检查", "复盘"] as const;
type View = (typeof views)[number];
const viewItems = views.map((value) => ({ value, label: value, content: value }));
const states = {
  planning: "规划中",
  sample: "样片待确认",
  building: "整片制作中",
  checking: "检查中",
  unchecked: "未检查",
  review: "可审片",
};
const printVersion = (id: string) => id.split("-")[0].toUpperCase();
const message = (err: unknown) => (err instanceof Error ? err.message : "操作失败");
const sec = (time: number) => Number(time.toFixed(3)) + "s";
const timestamp = (time: number) => {
  const ticks = Math.round(time * 100);
  return Math.floor(ticks / 6000) + ":" + ((ticks % 6000) / 100).toFixed(2).padStart(5, "0");
};
const link = (b: VibeBoard, path: string) =>
  new URL(path.split("/").map(encodeURIComponent).join("/"), b.url).href;
const shotAt = (b: VibeBoard, t: number) => b.shots.find((s) => s.start <= t * b.fps && t * b.fps < s.end);
type Props = { project: WorkspaceProject; disabled: boolean; append: (value: string) => void };

function Media({ file, board }: { file: string; board: VibeBoard }) {
  return /\.(mp4|webm)$/i.test(file) ? (
    <video src={link(board, file)} controls muted playsInline preload="metadata" />
  ) : (
    <img alt="试做画面" src={link(board, file)} />
  );
}

type Command = { time: number; start?: number; end?: number; play?: boolean; loop?: boolean };
function Player({
  board,
  project,
  command,
  mute,
  noText,
  mobile,
  onTime,
  onEnd,
  onReady,
}: {
  board: VibeBoard;
  project: WorkspaceProject;
  command: Command;
  mute: boolean;
  noText: boolean;
  mobile: boolean;
  onTime?: (s: number) => void;
  onEnd?: () => void;
  onReady?: (value:boolean) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [attempt, retry] = useState(0);
  const origin = new URL(board.url).origin;
  useEffect(()=>{
    if(ready) {
      onReady?.(true);
      return ()=>onReady?.(false);
    }
    const timer=window.setTimeout(()=>setSlow(true),12000);
    return ()=>window.clearTimeout(timer);
  },[ready,onReady,attempt]);
  useEffect(() => {
    const receive = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== origin) return;
      if (e.data?.type === "pmh:ready") setReady(true);
      if (e.data?.type === "pmh:ended") onEnd?.();
      if (ready && e.data?.type === "pmh:time" && Number.isFinite(e.data.time)) onTime?.(e.data.time);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [origin, onTime, onEnd, ready]);
  useEffect(() => {
    if (ready)
      frame.current?.contentWindow?.postMessage(
        {
          type: "pmh:review",
          projectId: project.id,
          revision: board.revision,
          ...command,
          mute,
          noText,
        },
        origin,
      );
  }, [
    board.revision,
    project.id,
    command.time,
    command.start,
    command.end,
    command.loop,
    command.play,
    mute,
    noText,
    ready,
    origin,
  ]);
  return (
    <div className={"v8-player" + (mobile ? " phone" : "")} style={{ aspectRatio: board.width / board.height }}>
      <iframe
        key={attempt}
        ref={frame}
        src={board.url}
        title={"分镜预览 " + printVersion(board.revision)}
        sandbox="allow-scripts allow-same-origin"
        allowFullScreen
      />
      {!ready&&<div className="v8-buffer" role="status">
        {printVersion(board.revision)} · 画面加载中
        {slow && <button type="button" className="btn tiny secondary"
          onClick={()=>{setSlow(false);retry(n=>n+1)}}>重新加载</button>}
      </div>}
    </div>
  );
}

const examples = [
  { id: "compare", title: "同条件对照", note: "只改变一个变量，固定起点、终点与时钟。" },
  { id: "zoom", title: "局部与整体", note: "让同一部件离开阵列，展示结构后归位。" },
  { id: "units", title: "数量与单位", note: "从同一份数据驱动物件和读数。" },
  { id: "orbit", title: "遮挡与揭晓", note: "通过前后遮挡展示距离，沿路径揭晓结果。" },
];
declare global {
  interface Window {
    VibeMotion?: { draw: (canvas: HTMLCanvasElement, id: string, t: number, options?: object) => void };
  }
}
let loadMotion: Promise<void> | undefined;
function Study({
  scene,
  opening,
  variant = 0,
}: {
  scene: string;
  opening?: VibeBoard["openings"][number];
  variant?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [play, setPlay] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [error, setError] = useState(false);
  const progress = useRef(0.12);
  useEffect(() => {
    const script = (loadMotion ??= new Promise<void>((ok, fail) => {
      const s = document.createElement("script");
      s.src = "/vibe/motion.js";
      s.onload = () => ok();
      s.onerror = () => fail();
      document.head.appendChild(s);
    }));
    let timer = 0,
      active = true;
    script
      .then(() => {
        const length = opening ? 12000 : 6000;
        const zero = performance.now() - progress.current * length;
        function draw(now: number) {
          if (!canvas.current || !active) return;
          if (play) progress.current = ((now - zero) / length) % 1;
          window.VibeMotion!.draw(
            canvas.current,
            scene,
            progress.current,
            opening ? { ...opening, variant } : undefined,
          );
          if (play) timer = requestAnimationFrame(draw);
        }
        draw(performance.now());
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      cancelAnimationFrame(timer);
    };
  }, [scene, play, opening, variant]);
  return (
    <button
      type="button"
      className="v8-study"
      aria-label={(play ? "暂停" : "播放") + (opening ? "开场草图" : "示例")}
      onClick={() => setPlay(!play)}
    >
      <canvas width={960} height={540} ref={canvas} />
      <span>{error ? "加载失败" : play ? "暂停" : "播放"}</span>
    </button>
  );
}

function Studies({ board, disabled, append }: Pick<Props, "append" | "disabled"> & { board: VibeBoard }) {
  const [selected, select] = useState(
    Math.max(
      0,
      board.openings.findIndex((o) => o.selected),
    ),
  );
  const [scene, setScene] = useState("compare");
  const example = examples.find((e) => e.id === scene)!;
  const choice = board.openings[selected];
  const difficult = board.shots.filter((s) => s.difficult || s.study);
  return (
    <div className="v8-stack">
      <div className="ws-line">
        <h3>开场方案</h3>
        {!disabled && (
          <button
            className="btn tiny secondary"
            onClick={() =>
              append(
                "请在 notes/storyboard.json 中比较三种开场的首帧动作、提问与首次证据。为候选提供可回看的低成本动态草图，选最佳方向。保留已确认内容和当前制作阶段。",
              )
            }
          >
            起草开场对比
          </button>
        )}
      </div>
      {choice ? (
        <>
          <MotionNavPill
            ariaLabel="开场方案"
            items={board.openings.map((o, i) => ({
              value: String(i),
              label: o.name || "方案 " + (i + 1),
              content: String.fromCharCode(65 + i) + (o.selected ? " · 已选" : ""),
            }))}
            className="category-pills"
            value={String(selected)}
            onChange={(v) => select(+v)}
          />
          <div className="v8-info">
            {choice.media ? (
              <Media board={board} file={choice.media} />
            ) : (
              <Study key={selected} scene="opening" variant={selected} opening={choice} />
            )}
            <strong>
              {choice.name} {choice.question}
            </strong>
            <p>{choice.action}</p>
            {choice.proof && <small>首次证据　{choice.proof}</small>}
            {!choice.media && <small>节奏草图 · 方块代表示意物件</small>}
            {!disabled && !choice.selected && (
              <button
                className="btn secondary tiny"
                onClick={() =>
                  append(
                    "采用开场方案 " +
                      String.fromCharCode(65 + selected) +
                      "「" +
                      choice.name +
                      "」，请在时间表中同步选择并只修改相关镜头。",
                  )
                }
              >
                加入修改要求
              </button>
            )}
          </div>
        </>
      ) : (
        <small>尚未记录开场方案</small>
      )}
      <div className="ws-line">
        <h3>难点试做</h3>
        {!disabled && (
          <button
            className="btn secondary tiny"
            onClick={() =>
              append(
                "请先用简模验证最难解释的镜头，输出题材专属的短片或关键帧到 notes/studies/，在 notes/storyboard.json 中填写 difficult、study 和可观察的 check.expect。保持主片范围和已确认的开场。",
              )
            }
          >
            起草难点试做
          </button>
        )}
      </div>
      {!difficult.length && <small>尚未标注难点镜头</small>}
      {difficult.map((s, i) => (
        <div key={i} className="v8-info">
          <strong>{s.name}</strong>
          {s.study ? <Media board={board} file={s.study} /> : <small>等待试做</small>}
          <p>{s.expect || s.action}</p>
        </div>
      ))}
      <div className="ws-line">
        <h3>三维动作示例</h3>
        <a href="/vibe/motion.js" download>
          下载组件
        </a>
      </div>
      <div className="category-scroll">
        <MotionNavPill
          ariaLabel="动作示例"
          className="category-pills"
          items={examples.map((e) => ({ value: e.id, label: e.title, content: e.title }))}
          value={scene}
          onChange={setScene}
        />
      </div>
      <Study scene={scene} />
      <div className="ws-line">
        <small>{example.note}</small>
        {!disabled && (
          <button
            className="btn tiny secondary"
            onClick={() =>
              append(
                "用「" +
                  example.title +
                  "」的运动方式试做本期难点。参考 ../materials/vibe/motion.js 的 " +
                  scene +
                  "，换成本片主体、材质和布光，检查动作是否直接解释结论。",
              )
            }
          >
            用于本期
          </button>
        )}
      </div>
      <div className="ws-bar">
        <a href="/vibe/storyboard.example.json" download>
          分镜示例
        </a>
        <a href="/vibe/guide.md" download>
          制作说明
        </a>
      </div>
    </div>
  );
}

function ReviewNotes({
  project,
  board,
  disabled,
  seek,
  onSave,
  append,
}: Props & {
  board: VibeBoard;
  seek: (s: number) => void;
  onSave: (items: VibeFeedback[]) => void;
}) {
  const blank = (): VibeFeedback => ({
    platform: "抖音",
    period: "",
    revision: board.revision,
    views: null,
    favorites: null,
    shares: null,
    completion: null,
    averageSeconds: null,
    drops: [],
    lesson: "",
  });
  const [draft, set] = useState(blank);
  const [saving, save] = useState(false);
  const { toast } = useToast();
  const input = (key: "views" | "shares" | "favorites" | "completion" | "averageSeconds", label: string) => (
    <label>
      {label}
      <input
        type="number"
        min={0}
        max={key === "completion" ? 100 : undefined}
        step={key === "completion" || key === "averageSeconds" ? "any" : 1}
        value={draft[key] ?? ""}
        onChange={(e) => set({ ...draft, [key]: e.target.value === "" ? null : e.target.valueAsNumber })}
      />
    </label>
  );
  const matched = board.feedback.find(
    (f) => f.platform === draft.platform.trim() && f.period === draft.period.trim(),
  );
  return (
    <div className="v8-stack">
      <h3>{printVersion(board.revision)} · 发布反馈</h3>
      {board.feedback.map((f, i) => (
        <div key={i} className="v8-info">
          <div className="ws-line">
            <strong>
              {f.platform} · {f.period}
            </strong>
            {!disabled && (
              <button className="chat-icon" onClick={() => set(f)}>
                编辑
              </button>
            )}
          </div>
          <p>
            播放 {f.views ?? "—"}　完播 {f.completion == null ? "—" : f.completion + "%"}　平均观看{" "}
            {f.averageSeconds == null ? "—" : sec(f.averageSeconds)}
          </p>
          <small>
            {(["shares", "favorites"] as const)
              .map(
                (k) =>
                  (k === "shares" ? "转发 " : "收藏 ") +
                  (f[k] ?? "—") +
                  (f.views && f[k] != null ? " (" + ((100 * f[k]!) / f.views).toFixed(2) + "%)" : ""),
              )
              .join("　")}
          </small>
          {f.drops.map((d, j) => (
            <button key={j} className="v8-link" onClick={() => seek(d.second)}>
              {sec(d.second)} · {shotAt(board, d.second)?.name || "未标注"}　{d.note}
            </button>
          ))}
          {f.lesson && <p>{f.lesson}</p>}
        </div>
      ))}
      {!board.feedback.length && <small>此版本暂无反馈</small>}
      {!disabled &&
        !board.sample &&
        !!board.duration &&
        board.status.state !== "planning" &&
        !board.status.reason && (
          <form
            className="v8-stack"
            key={board.revision}
            onSubmit={async (e) => {
              e.preventDefault();
              save(true);
              try {
                const next = await service.feedback(project.id, draft);
                onSave(next.items);
                set(blank());
                toast("复盘已保存", "success");
              } catch (err) {
                toast(message(err), "error");
              } finally {
                save(false);
              }
            }}
          >
            <div className="v8-pairs">
              <label>
                平台
                <input
                  required
                  maxLength={48}
                  value={draft.platform}
                  onChange={(e) => set({ ...draft, platform: e.target.value })}
                />
              </label>
              <label>
                统计窗口
                <input
                  required
                  placeholder="如 发布后 24 小时"
                  maxLength={80}
                  value={draft.period}
                  onChange={(e) => set({ ...draft, period: e.target.value })}
                />
              </label>
              {input("views", "播放量")}
              {input("completion", "完播率 (%)")}
              {input("averageSeconds", "平均观看（秒）")}
              {input("shares", "转发数")}
              {input("favorites", "收藏数")}
            </div>
            {draft.drops.map((d, i) => (
              <div key={i} className="v8-drop">
                <input
                  aria-label="流失时间（秒）"
                  type="number"
                  step="any"
                  min={0}
                  required
                  value={Number.isFinite(d.second) ? d.second : ""}
                  onChange={(e) =>
                    set({
                      ...draft,
                      drops: draft.drops.map((item, j) =>
                        j === i ? { ...d, second: e.target.valueAsNumber } : item,
                      ),
                    })
                  }
                />
                <input
                  aria-label="流失点观察"
                  maxLength={200}
                  value={d.note}
                  placeholder={shotAt(board, d.second)?.name || "观察到的现象"}
                  onChange={(e) =>
                    set({
                      ...draft,
                      drops: draft.drops.map((item, j) => (j === i ? { ...d, note: e.target.value } : item)),
                    })
                  }
                />
                <button
                  type="button"
                  className="chat-icon"
                  onClick={() => set({ ...draft, drops: draft.drops.filter((_, j) => j !== i) })}
                >
                  移除
                </button>
              </div>
            ))}
            <div>
              <button
                type="button"
                className="btn tiny secondary"
                disabled={draft.drops.length >= 80}
                onClick={() => set({ ...draft, drops: [...draft.drops, { second: 0, note: "" }] })}
              >
                添加流失时间（秒）
              </button>
            </div>
            <label>
              供后续创作参考的经验
              <textarea
                rows={2}
                maxLength={400}
                value={draft.lesson}
                placeholder="写下已观察到的现象和下次要验证的一件事"
                onChange={(e) => set({ ...draft, lesson: e.target.value })}
              />
            </label>
            <div className="ws-line">
              <small>仅本机保存，未知指标留空</small>
              <button
                disabled={saving || !draft.period.trim() || !draft.platform.trim()}
                className="btn primary tiny"
              >
                {matched ? "更新此窗口" : "保存复盘"}
              </button>
            </div>
          </form>
        )}
      {board.lessons.length > 0 && (
        <>
          <h3>其他作品的经验</h3>
          {board.lessons.map((item, i) => (
            <div key={i} className="v8-info">
              <small>
                {item.title} · {printVersion(item.revision)} · {item.platform}
              </small>
              <p>{item.lesson}</p>
              {!disabled && (
                <button
                  className="btn secondary tiny"
                  onClick={() => append("这条历史复盘仅供参考，请按本期内容判断是否适用。\n> " + item.lesson)}
                >
                  引用到草稿
                </button>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function Track({ board, at, seek }: { board: VibeBoard; at: number; seek: (t: number) => void }) {
  const { duration: d, music, shots, fps } = board;
  if (!d) return null;
  const pos = (a: number, b: number) => ({ left: (100 * a) / d + "%", width: (100 * (b - a)) / d + "%" });
  const current = shotAt(board, at);
  const nearest = music?.beats.reduce<number | undefined>(
    (prev, b) => (prev == null || Math.abs(b - at) < Math.abs(prev - at) ? b : prev),
    undefined,
  );
  return (
    <>
      <div className="v8-track">
        <div>
          {shots.map((s, i) => (
            <i key={i} data-active={s === current} style={pos(s.start / fps, s.end / fps)} />
          ))}
        </div>
        <div>{shots.map((s, i) => s.caption && <i key={i} style={pos(s.start / fps, s.end / fps)} />)}</div>
        <div>
          {music?.sections.map((s, i) => (
            <i key={i} style={pos(s.start, s.end)} />
          ))}
          {music?.beats.map((x, i) => (
            <b key={i} style={{ left: (100 * x) / d + "%" }} />
          ))}
          {music?.accents.map((x, i) => (
            <b key={"a" + i} className="accent" style={{ left: (100 * x) / d + "%" }} />
          ))}
        </div>
        <div>
          {shots.map(
            (s, i) =>
              s.audioFrame != null && <b key={i} style={{ left: (100 * s.audioFrame) / (d * fps) + "%" }} />,
          )}
        </div>
        <em style={{ left: (100 * at) / d + "%" }} />
        <input
          type="range"
          aria-label="分镜时间"
          min={0}
          max={Math.max(0, Math.round(d * fps) - 1)}
          value={Math.round(at * fps)}
          onChange={(e) => seek(e.target.valueAsNumber / fps)}
        />
      </div>
      <div className="v8-legend">
        <span>分镜</span>
        <span>字幕</span>
        <span>配乐</span>
        <span>声音提示</span>
      </div>
      {music?.sections.length ? (
        <div className="v8-music">
          {music.sections.map((s, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={at >= s.start && at < s.end}
              disabled={s.start >= board.limit}
              onClick={() => seek(s.start)}
            >
              {s.label || "段落 " + (i + 1)} · {sec(s.start)}
            </button>
          ))}
        </div>
      ) : null}
      {music && (
        <small>
          {music.title} ·{" "}
          {music.ready ? (
            <>
              {music.bpm ? music.bpm + " BPM" : "无 BPM"}
              {music.explicit ? " · 起点 " + sec(music.offset) : " · 原曲参考"}
              {nearest != null && at >= music.at && at < music.end && (
                <> · 距最近拍 {Math.round((at - nearest) * 1000)} ms</>
              )}
              {music.confidence === "low" && " · 强拍待核"}
            </>
          ) : (
            "无可用分析"
          )}
        </small>
      )}
    </>
  );
}

function ShotDetail({
  shot,
  board,
  disabled,
  append,
}: Pick<Props, "append" | "disabled"> & { shot: VibeShot; board: VibeBoard }) {
  const claim = board.claims.find((c) => c.id === shot.claimId);
  return (
    <div className="v8-info">
      <div className="ws-line">
        <strong>{shot.name}</strong>
        <small>
          {shot.planned ? "计划中" : shot.difficult ? "难点" : "复查帧"} · {shot.frame}
        </small>
      </div>
      {shot.caption && shot.caption !== shot.name && <p>字幕　{shot.caption}</p>}
      {shot.point && <p>知识点　{shot.point}</p>}
      {shot.action && <p>画面　{shot.action}</p>}
      {shot.audio && (
        <p>
          声音　{shot.audio}
          {shot.audioFrame != null ? " · " + sec(shot.audioFrame / board.fps) : ""}
        </p>
      )}
      {shot.expect && <p>复查　{shot.expect}</p>}
      {shot.intentionalHold && <small>留白　{shot.intentionalHold}</small>}
      {claim && (
        <div className="v8-claim">
          <strong>{claim.statement}</strong>
          {claim.scope && <small>范围　{claim.scope}</small>}
          {claim.test && (
            <p className={claim.test.matches ? "ws-ok" : "ws-alert"}>
              {claim.test.expression} ={" "}
              {claim.test.value == null ? "无法计算" : Number(claim.test.value.toPrecision(10))}
              {claim.test.matches ? " · 计算相符" : " · 预期 " + claim.test.expected}
            </p>
          )}
          <small>依据　{claim.source || "未标注"}</small>
          {claim.counterexample && <small>反例或边界　{claim.counterexample}</small>}
        </div>
      )}
      {!disabled && (
        <button
          className="btn tiny secondary"
          onClick={() =>
            append(
              "请检查 " +
                printVersion(board.revision) +
                " 的「" +
                shot.name +
                "」（" +
                sec(shot.start / board.fps) +
                "–" +
                sec(shot.end / board.fps) +
                "）。" +
                (shot.expect ? "复查目标为「" + shot.expect + "」。" : "") +
                "仅调整相关镜头，保持其他已确认内容。",
            )
          }
        >
          引用此镜到草稿
        </button>
      )}
    </div>
  );
}

const runLabels: Record<string, string> = {
  lint: "工程",
  runtime: "运行",
  layout: "布局",
  contrast: "对比度",
  motion: "运动",
  craft: "画面节奏",
  audio: "音频",
};
function Checks({
  board,
  project,
  disabled,
  append,
  repeat,
  seek,
}: Props & {
  board: VibeBoard;
  repeat: () => void;
  seek: (t: number) => void;
}) {
  const runs = Object.entries(board.runs);
  const frames = project.artifacts
    .filter((a) => a.revisionId === board.revision && a.kind === "keyframe")
    .slice(0, 12)
    .reverse();
  return (
    <div className="v8-stack">
      <div className="ws-line">
        <h3>{board.sample ? "样片" : "工程"}检查</h3>
        <button
          className="btn tiny secondary"
          disabled={board.checking || disabled || !board.limit}
          onClick={repeat}
        >
          <RefreshCw size={13} className={board.checking ? "spin" : ""} />
          {board.checking ? "检查中" : "重新检查"}
        </button>
      </div>
      {!runs.length && <small>这个版本尚无完整检查记录</small>}
      {runs.length > 0 && (
        <div className="v8-pairs">
          {runs.map(([key, value]) => (
            <div className="ws-line" key={key}>
              <span>{runLabels[key]}</span>
              <small>{!value.checked ? "未检查" : value.samples ? value.samples + " 次采样" : "已检查"}</small>
            </div>
          ))}
        </div>
      )}
      {board.status.reason && !board.checks.some((i) => i.blocking) && (
        <p className="ws-alert">{board.status.reason}</p>
      )}
      {board.status.approvedSample && (
        <details>
          <summary>
            已确认样片 {printVersion(board.status.approvedSample)} · 原文件变更 {board.changed.length} 项
          </summary>
          {board.changed.map((path) => (
            <small key={path}>{path}</small>
          ))}
        </details>
      )}
      <div className="ws-line">
        <h3>复查事项 · {board.checks.length}</h3>
        {!disabled && (board.checks.length > 0 || board.status.reason) && (
          <button
            className="btn secondary tiny"
            onClick={() =>
              append(
                "请基于当前工程复查以下时段，先核对实际内容，保留有意留白和已确认的镜头。\n" +
                  [board.status.reason, ...board.checks.slice(0, 8).map((i) => sec(i.at) + " · " + i.message)]
                    .filter(Boolean)
                    .join("\n"),
              )
            }
          >
            加入草稿
          </button>
        )}
      </div>
      {board.checks.map((item, i) => (
        <button
          className={"v8-finding" + (item.blocking ? " stop" : "")}
          key={i}
          disabled={item.at >= board.limit}
          onClick={() => seek(item.at)}
        >
          <time>
            {sec(item.at)}
            {item.until != null ? "–" + sec(item.until) : ""}
          </time>
          <span>{item.message}</span>
        </button>
      ))}
      {frames.length > 0 && (
        <>
          <h3>关键帧</h3>
          <div className="v8-frames">
            {frames.map((f) => (
              <a key={f.id} href={f.url} target="_blank" rel="noreferrer">
                <img src={f.url} loading="lazy" alt={String(f.meta.name)} />
                {typeof f.meta.time === "number" && <small>{sec(f.meta.time)}</small>}
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function VibeStudio(props: Props) {
  const { project: p, disabled, append } = props;
  const { toast } = useToast();
  const [rev, choose] = useState(p.currentRevision);
  const [view, show] = useState<View>("时间线");
  const [board, load] = useState<VibeBoard>();
  const [before, compare] = useState<VibeBoard>();
  const [mainReady, setMainReady] = useState(false);
  const [comparison, setComparison] = useState("");
  const [mute, setMute] = useState(false);
  const [mobile, narrow] = useState(false);
  const [noText, hide] = useState(false);
  const [at, updateTime] = useState(0);
  const [error, fail] = useState("");
  const [command, setCommand] = useState<Command>({ time: 0 });
  const [nonce, bump] = useState(0);
  const [selected, select] = useState("");
  const [focus, setFocus] = useState<"all" | "hard">("all");
  const scroll = useRef<HTMLDivElement>(null);
  const sequence = useRef(0);
  const syncTime = useCallback((t: number) => updateTime(t), []);
  const finish = useCallback(
    () =>
      setCommand((prev) =>
        prev.play ? { time: Math.max(0, (board?.limit || 0) - 1 / (board?.fps || 30)) } : prev,
      ),
    [board?.limit, board?.fps],
  );
  const checking = rev === p.currentRevision && p.checking;
  const checkId = p.artifacts.find((a) => a.kind === "vibe_check" && a.revisionId === rev)?.id;
  useEffect(() => {
    const stamp = ++sequence.current;
    let timer = 0;
    async function fetchBoard() {
      try {
        const info = await service.storyboard(p.id, rev);
        if (stamp !== sequence.current) return;
        load(info);
        fail("");
        if (info.checking) timer = window.setTimeout(fetchBoard, 1700);
      } catch (err) {
        if (stamp === sequence.current) fail(message(err));
      }
    }
    void fetchBoard();
    return () => {
      sequence.current++;
      clearTimeout(timer);
    };
  }, [p.id, rev, checking, nonce, checkId]);
  useEffect(() => {
    let active = true;
    compare(undefined);
    if (comparison)
      service
        .storyboard(p.id, comparison)
        .then((b) => {
          if (active) compare(b);
        })
        .catch((err) => {
          if (active) toast(message(err), "error");
        });
    return () => {
      active = false;
    };
  }, [comparison, p.id, toast]);
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
  }, [view, rev]);
  const versions = p.revisions.map((r) => ({
    value: r.id,
    label: printVersion(r.id),
    description: r.createdAt.slice(0, 10),
  }));
  function pickVersion(value: string) {
    if (rev === value) return;
    choose(value);
    select("");
    setComparison("");
    updateTime(0);
    setCommand({ time: 0 });
    fail("");
  }
  function jump(t: number, shot?: VibeShot, loop = false) {
    if (!board) return;
    const found = shot || shotAt(board, t);
    select(found?.id || "");
    show("时间线");
    const end = Math.max(0, board.limit - 1 / board.fps);
    const time = Math.max(0, Math.min(t, end));
    updateTime(time);
    if (loop && found && found.start < board.limit * board.fps) {
      setCommand({
        time: found.start / board.fps,
        start: found.start / board.fps,
        end: Math.min(board.limit, found.end / board.fps),
        loop: true,
        play: true,
      });
    } else setCommand({ time });
    if (!shot) scroll.current?.scrollTo({ top: 0 });
  }
  async function repeat() {
    try {
      await service.recheck(p.id, rev);
      bump((v) => v + 1);
    } catch (err) {
      toast(message(err), "error");
    }
  }
  const current =
    (!command.play && board?.shots.find((s) => s.id === selected)) || (board && shotAt(board, at));
  const past =
    current &&
    before?.shots.find((s) => s.id === current.id && (!s.id.startsWith("shot-") || s.name === current.name));
  const otherTime =
    past && before && current && board
      ? (past.start +
          Math.max(0, Math.min(1, (at * board.fps - current.start) / (current.end - current.start))) *
            (past.end - past.start)) /
        before.fps
      : at;
  const showTime = !!board?.limit && (!current || current.start / board.fps < board.limit);
  const object = board?.design.object;
  const subUrl =
    "/api/workspaces/" + p.id + "/storyboard?revision=" + encodeURIComponent(rev) + "&subtitles=true";
  return (
    <div className="v8-shell">
      <div className="v8-top">
        <div className="category-scroll">
          <MotionNavPill
            items={viewItems}
            className="category-pills"
            value={view}
            onChange={(next) => {
              if (command.play) setCommand({ time: at });
              show(next);
            }}
            ariaLabel="分镜工具"
          />
        </div>
        <AnimatedSelect label="分镜版本" value={rev} options={versions} onChange={pickVersion} align="right" />
      </div>
      <div className="ws-scroll v8-scroll" ref={scroll}>
        {error ? (
          <p className="ws-alert">{error}</p>
        ) : !board || board.revision !== rev ? (
          <small>正在读取分镜…</small>
        ) : view === "试做" ? (
          <Studies board={board} {...props} />
        ) : view === "复盘" ? (
          <ReviewNotes
            key={rev}
            board={board}
            seek={jump}
            {...props}
            onSave={(feedback) => load({ ...board, feedback })}
          />
        ) : view === "检查" ? (
          <Checks board={board} {...props} repeat={repeat} seek={jump} />
        ) : (
          <div className="v8-stack">
            <div className="ws-line">
              <strong>
                {board.shots.length} 镜 · {states[board.checking ? "checking" : board.status.state]}
              </strong>
              <div className="ws-bar">
                <small>{board.duration ? sec(board.duration) : "时长待定"}</small>
                {board.shots.some((s) => s.caption) && (
                  <a href={subUrl} download title="下载字幕" className="v8-link">
                    <Download size={13} /> SRT
                  </a>
                )}
              </div>
            </div>
            {board.status.reason && (
              <div className="v8-warning">
                <span>{board.status.reason}</span>
                {!disabled && (
                  <button
                    className="btn tiny secondary"
                    onClick={() =>
                      append(
                        "请继续完成整片，保留已确认的开场。优先处理「" +
                          board.status.reason +
                          "」，逐镜补齐实际画面与声音后再复查。",
                      )
                    }
                  >
                    加入草稿
                  </button>
                )}
              </div>
            )}
            {(board.question || object || board.misconception || board.design.style) && (
              <details>
                <summary>{board.question || "本片视觉设计"}</summary>
                {board.misconception && <p>容易混淆　{board.misconception}</p>}
                {object && <p>核心物件　{object}</p>}
                {["style", "palette", "continuity"].map(
                  (k) => board.design[k] && <small key={k}>{board.design[k]}</small>,
                )}
              </details>
            )}
            {!!board.limit && board.status.state !== "planning" && (
              <>
                <div className={"v8-player-row" + (before ? " comparing" : "")}>
                  <Player
                    project={p}
                    board={board}
                    command={command}
                    mute={mute}
                    noText={noText}
                    mobile={mobile}
                    onTime={syncTime}
                    onEnd={finish}
                    onReady={setMainReady}
                    key={rev}
                  />
                  {before && mainReady && (
                    <Player
                      key={before.revision}
                      board={before}
                      project={p}
                      mobile={mobile}
                      command={{ time: Math.max(0, Math.min(otherTime, before.limit - 0.04)) }}
                      mute
                      noText={noText}
                    />
                  )}
                </div>
                {before && mainReady && (
                  <small>
                    {printVersion(rev)} / {printVersion(before.revision)} ·{" "}
                    {otherTime>=before.limit?"对照版本已到片尾":past ? "按镜头编号对照" : "按时间对照"}
                  </small>
                )}
                <div className="ws-line v8-options">
                  <div className="ws-bar">
                    <button
                      className="v8-play"
                      onClick={() => {
                        select("");
                        setCommand(
                          command.play
                            ? { time: at }
                            : { time: at >= board.limit - 1 / board.fps ? 0 : at, play: true },
                        );
                      }}
                    >
                      {command.play ? "暂停" : "播放"}
                    </button>
                    <button aria-pressed={mobile} onClick={() => narrow(!mobile)}>
                      小屏
                    </button>
                    <button
                      aria-pressed={mute}
                      onClick={() => {
                        setCommand({ ...command, time: at });
                        setMute(!mute);
                      }}
                    >
                      静音
                    </button>
                    <button
                      aria-pressed={noText}
                      title="仅隐藏可识别的字幕层，底片内文字保持原样"
                      onClick={() => {
                        setCommand({ ...command, time: at });
                        hide(!noText);
                      }}
                    >
                      隐藏字幕
                    </button>
                  </div>
                  {versions.length > 1 && (
                    <AnimatedSelect
                      label="对照版本"
                      align="right"
                      value={comparison}
                      options={[{ value: "", label: "版本对照" }, ...versions.filter((v) => v.value !== rev)]}
                      onChange={setComparison}
                    />
                  )}
                </div>
                <div className="ws-line">
                  <div className="ws-bar">
                    <button
                      aria-label="上一帧"
                      className="chat-icon"
                      onClick={() => jump((Math.round(at * board.fps) - 1) / board.fps)}
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <time>
                      {timestamp(at)} · {Math.round(at * board.fps)} 帧
                    </time>
                    <button
                      aria-label="下一帧"
                      className="chat-icon"
                      onClick={() => jump((Math.round(at * board.fps) + 1) / board.fps)}
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                  {current && showTime && (
                    <button
                      className="btn tiny secondary"
                      onClick={() => (command.loop ? jump(at) : jump(at, current, true))}
                    >
                      {command.loop ? "停止循环" : "循环此镜"}
                    </button>
                  )}
                </div>
                <Track board={board} at={at} seek={jump} />
              </>
            )}
            {current && <ShotDetail shot={current} board={board} disabled={disabled} append={append} />}
            <div className="ws-line v8-source">
              <small>{board.source || "暂无时间表"}</small>
              {board.shots.some((s) => s.difficult) && (
                <button className="v8-link" onClick={() => setFocus(focus === "all" ? "hard" : "all")}>
                  {focus === "all" ? "只看难点" : "全部镜头"}
                </button>
              )}
            </div>
            {!board.declared && !disabled && (
              <div>
                <button
                  className="btn tiny secondary"
                  onClick={() =>
                    append(
                      "请按 ../materials/vibe/guide.md 为本项目整理 notes/storyboard.json，关联论据、复查帧和难点试做。保持已确认的画面和时长。",
                    )
                  }
                >
                  起草分镜要求
                </button>
              </div>
            )}
            <div className="v8-shots">
              {board.shots.map((s, i) => {
                if (focus === "hard" && !s.difficult) return null;
                const future = s.start / board.fps >= board.limit;
                return (
                  <button
                    key={i}
                    aria-pressed={current === s}
                    onClick={() => {
                      jump(s.frame / board.fps, s);
                      scroll.current?.scrollTo({ top: 0 });
                    }}
                  >
                    <time>{timestamp(s.start / board.fps)}</time>
                    <span>
                      {s.name}
                      {s.caption && s.caption !== s.name && <small>{s.caption}</small>}
                    </span>
                    <small>
                      {s.difficult ? "难点" : future || s.planned ? "计划" : sec((s.end - s.start) / board.fps)}
                    </small>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

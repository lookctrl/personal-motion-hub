import { createElement as h, useLayoutEffect, useRef, useState } from "react";
import * as Slider from "@radix-ui/react-slider";
import { gsap } from "gsap";

const defaultLevels = [
  { value: "simple", label: "简单" },
  { value: "medium", label: "中度" },
  { value: "deep", label: "深度" },
];
const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const hueAt = (ratio) => 210 + ratio * ratio * 63;

const styles = [
  ".res-scene{display:grid;place-items:center;width:100%;min-width:0;box-sizing:border-box;direction:ltr}",
  ".res-block{--res-title:#202630;--res-text:#5e646f;--res-bg:#e9eaec;--res-dot:#acafb5;--res-light:39%;box-sizing:border-box;width:264px;max-width:100%;min-width:0;padding:10px 12px 12px;text-align:left;font:400 12px/16px -apple-system,BlinkMacSystemFont,'SF Pro Text','PingFang SC','Microsoft YaHei',system-ui,sans-serif;color:var(--res-title);letter-spacing:normal;-webkit-font-smoothing:antialiased;user-select:none;-webkit-user-select:none}",
  "[data-theme=dark] .res-block{--res-title:#f1f2f6;--res-text:#b8bbc6;--res-bg:#393c44;--res-dot:#7c8290;--res-light:76%}",
  ".res-block *{box-sizing:border-box}",
  ".res-block[data-disabled]{opacity:.52;cursor:not-allowed}",
  ".res-heading{font-size:12px;line-height:16px;font-weight:600;margin:0 0 10px}",
  ".res-fixed{display:flex;align-items:center;justify-content:space-between;gap:12px}",
  ".res-fixed .res-heading{margin:0}",
  ".res-fixed span{font-size:11px;color:var(--res-text);overflow-wrap:anywhere}",
  ".res-root{position:relative;display:flex;align-items:center;width:100%;height:30px;border-radius:999px;touch-action:none;cursor:pointer;outline:0;isolation:isolate;-webkit-tap-highlight-color:transparent}",
  ".res-root[data-disabled]{cursor:not-allowed;pointer-events:none}",
  ".res-track{position:absolute;inset:0;display:block;overflow:hidden;border-radius:999px;background:var(--res-bg);pointer-events:none}",
  ".res-dots{position:absolute;inset:0 14px;display:flex;align-items:center;justify-content:space-between}",
  ".res-dots i{display:block;width:4px;height:4px;background:var(--res-dot);border-radius:50%}",
  ".res-fill{position:absolute;inset:0 auto 0 0;display:block;overflow:hidden;width:min(100%,calc(32px + var(--res-run) * var(--res-pos)));border-radius:999px;background:linear-gradient(98deg,#242834,hsl(var(--res-h) 80% 73%));pointer-events:none}",
  ".res-fill canvas{display:block;height:30px;max-width:none;width:calc(32px + var(--res-run));pointer-events:none}",
  ".res-thumb{position:relative;display:block;width:32px;height:30px;outline:0;cursor:grab;transform:translate3d(calc((var(--res-pos) - var(--res-stop)) * var(--res-run)),0,0);will-change:transform;-webkit-tap-highlight-color:transparent}",
  ".res-thumb:active{cursor:grabbing}",
  ".res-body{position:absolute;left:3px;top:2px;width:26px;height:26px;border:1px solid #e6e7eb;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(25,32,62,.15),0 .5px 1px rgba(21,28,44,.09);transform-origin:center;will-change:transform;pointer-events:none}",
  ".res-root:not([data-pointing]):has(.res-thumb:focus-visible),.res-labels button:focus-visible{outline:2px solid hsl(var(--res-h) 78% var(--res-light));outline-offset:3px}",
  ".res-labels{display:flex;justify-content:space-between;align-items:center;margin-top:6px}",
  ".res-labels button{font:inherit;font-size:11px;line-height:18px;font-weight:400;text-align:center;appearance:none;background:none;border:none;margin:0;padding:0;width:32px;min-width:0;min-height:18px;border-radius:6px;cursor:pointer;color:var(--res-text);white-space:normal;overflow-wrap:anywhere;touch-action:manipulation;-webkit-tap-highlight-color:transparent}",
  ".res-labels button[aria-pressed=true]{font-weight:650;color:hsl(var(--res-h) 69% var(--res-light))}",
  ".res-labels button:hover:enabled{color:hsl(var(--res-h) 80% var(--res-light))}",
  ".res-labels button:disabled{cursor:not-allowed;opacity:1}",
  "@supports (corner-shape:superellipse(1.25)){.res-block,.res-labels button{corner-shape:superellipse(1.25)}}",
  "@media (forced-colors:active){.res-track,.res-body{border:1px solid ButtonText}.res-fill{background:Highlight}.res-labels button[aria-pressed=true]{text-decoration:underline}}",
].join("\n");

// No shared random generator or absolute wall clock. Each field owns its own phase.
export function createEffortField(canvas) {
  const ctx = canvas.getContext("2d");
  let phase = 0,
    width = 240,
    pixelRatio = 1;
  let seed = 722769;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const bands = Array.from({ length: 7 }, (_, i) => ({
    offset: i / 7 + random() * 0.045,
    slope: (i % 2 ? -1 : 1) * (0.16 + random() * 0.31),
    softness: 2.4 + random() * 4.9,
    strength: 0.045 + random() * 0.092,
    shift: random() * Math.PI * 2,
  }));
  const stars = Array.from({ length: 64 }, () => ({
    x: random(),
    y: 1 + random() * 28,
    r: 0.24 + random() * 0.6,
    rate: 0.31 + random() * 0.86,
    angle: random() * Math.PI * 2,
    alpha: 0.15 + random() * 0.56,
  }));

  function resize(w, dpr) {
    width = Math.max(1, w);
    pixelRatio = clamp(dpr || 1, 1, 3);
    const cols = Math.round(width * pixelRatio),
      rows = Math.round(30 * pixelRatio);
    if (canvas.width !== cols || canvas.height !== rows) {
      canvas.width = cols;
      canvas.height = rows;
    }
  }
  function paint(ratio, velocity, dt) {
    if (!ctx) return;
    const speed = Math.min(3.5, Math.abs(velocity));
    phase += dt * (0.17 + ratio * ratio * 0.92 + speed * 0.62);
    const hue = hueAt(ratio);
    const edge = 32 + (width - 32) * ratio;
    const clip = Math.min(width, Math.ceil(edge) + 1);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / 30, 0, 0);
    const base = ctx.createLinearGradient(0, 10, edge, 18);
    base.addColorStop(0, "hsl(" + hue + " 14% 16%)");
    base.addColorStop(0.19, "hsl(" + hue + " 24% 29%)");
    base.addColorStop(0.49, "hsl(" + hue + " 55% 61%)");
    base.addColorStop(0.76, "hsl(" + (hue + 1) + " 82% 76%)");
    base.addColorStop(1, "hsl(" + (hue + 7) + " 78% 69%)");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, clip, 30);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (const b of bands) {
      const y = b.offset * 30 + Math.sin(phase * 0.94 + b.shift) * 3.4;
      const skew = b.slope * (0.4 + 0.6 * ratio);
      const size = b.softness;
      const glow = ctx.createLinearGradient(
        edge * 0.52 + skew * size,
        y - size,
        edge * 0.52 - skew * size,
        y + size,
      );
      const alpha = b.strength * (0.86 + 0.29 * Math.cos(phase + b.shift));
      glow.addColorStop(0, "transparent");
      glow.addColorStop(0.5, "hsla(" + (hue + 13) + ",94%,87%," + alpha + ")");
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, clip, 30);
    }
    const bloom = ctx.createRadialGradient(edge * 0.65, 18, 1, edge * 0.65, 18, edge * 0.49);
    bloom.addColorStop(0, "rgba(229,239,255,.26)");
    bloom.addColorStop(1, "transparent");
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, clip, 30);
    for (const star of stars) {
      const x = ((star.x + phase * 0.093 * star.rate) % 1) * width;
      const y = star.y + Math.sin(phase * star.rate + star.angle) * 1.1;
      const envelope = Math.sin(Math.PI * clamp(x / edge)) * (0.32 + 0.68 * ratio);
      const pulse = 0.62 + 0.38 * Math.sin(phase * (2 + star.rate) + star.angle);
      ctx.fillStyle = "rgba(255,255,255," + star.alpha * envelope * pulse * 1.36 + ")";
      ctx.beginPath();
      ctx.ellipse(x, y, star.r * (1 + speed * 0.55), star.r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  return { resize, paint };
}

const damping = 23,
  stiffness = 400,
  duration = 0.72;
const frequency = Math.sqrt(stiffness - (damping / 2) ** 2);
// Exact unit-mass spring response at rest, evaluated at elapsed time (not frame count).
function spring(t) {
  if (t >= 1) return 1;
  const elapsed = t * duration;
  return (
    1 -
    Math.exp((-damping * elapsed) / 2) *
      (Math.cos(frequency * elapsed) + (damping / (2 * frequency)) * Math.sin(frequency * elapsed))
  );
}

export function createEffortMotion(block, track, body, dots, canvas, initial) {
  const doc = block.ownerDocument,
    win = doc.defaultView;
  const field = createEffortField(canvas);
  const state = { position: initial, pressure: 1, bend: 0 };
  let width = 240,
    lastPos = initial,
    lastTime = 0,
    lastTravel = 0;
  let velocity = 0,
    target = initial,
    resting = true,
    attached = false;
  let reduced = false,
    disabled = false,
    disposed = false,
    pressed = false,
    onScreen = true;
  let renderedPosition = NaN,
    renderedBody = "";
  const tweens = new Map();

  // The local timeline is advanced exclusively by the instance ticker. Paused
  // tweens don't jump ahead when the document is hidden and later restored.
  function cancel(key) {
    const entry = tweens.get(key);
    if (entry) entry.tween.kill();
    tweens.delete(key);
  }
  function animate(key, to, seconds, ease) {
    cancel(key);
    if (reduced || disabled || Math.abs(state[key] - to) < 0.00001) {
      state[key] = to;
      return;
    }
    const tween = gsap.to(state, {
      [key]: to,
      duration: seconds,
      ease,
      paused: true,
      lazy: false,
      overwrite: false,
    });
    tweens.set(key, { tween, elapsed: 0, seconds });
  }
  function advance(key, dt) {
    const entry = tweens.get(key);
    if (!entry) return;
    entry.elapsed = Math.min(entry.seconds, entry.elapsed + dt);
    entry.tween.time(entry.elapsed);
    if (entry.elapsed >= entry.seconds) cancel(key);
  }
  function paint(dt = 0) {
    if (disposed || doc.hidden || !onScreen) return;
    const p = clamp(state.position);
    const warp = clamp(state.bend, -0.46, 0.46);
    const amplitude = Math.abs(warp);
    if (renderedPosition !== p) {
      block.style.setProperty("--res-pos", String(p));
      block.style.setProperty("--res-h", String(hueAt(p)));
      dots.style.opacity = String(clamp((1 - p) * 18));
      renderedPosition = p;
    }
    const edgeRoom = Math.max(0, Math.min(p, 1 - p) * (width - 32));
    const shift = clamp(-warp * 7, -edgeRoom, edgeRoom);
    const stretch = Math.min(amplitude, (edgeRoom + 1.5) / 14);
    const transform =
      "translate3d(" +
      shift +
      "px,0,0) rotate(" +
      -warp * 14 +
      "deg) skewX(" +
      -warp * 10 +
      "deg) scale(" +
      state.pressure * (1 + stretch) +
      "," +
      state.pressure * (1 - stretch * 0.46) +
      ")";
    if (transform !== renderedBody) {
      body.style.transform = transform;
      renderedBody = transform;
    }
    field.paint(p, velocity, dt);
  }
  function tick() {
    if (disposed || doc.hidden || reduced || disabled) return;
    const now = win.performance.now();
    const dt = lastTime ? clamp((now - lastTime) / 1000, 0.001, 0.05) : 1 / 60;
    lastTime = now;
    advance("position", dt);
    advance("pressure", dt);
    advance("bend", dt);
    const delta = (state.position - lastPos) * (width - 32);
    lastPos = state.position;
    const speed = clamp(delta / (dt * 1000), -3.5, 3.5);
    velocity += (speed - velocity) * (1 - Math.exp(-dt / 0.045));
    if (Math.abs(delta) > 0.035) {
      resting = false;
      lastTravel = now;
      const force = 0.46 * Math.tanh(speed / 1.48);
      animate("bend", force, 0.09, "power2.out");
    } else if (!resting && now - lastTravel > 52) {
      resting = true;
      animate("bend", 0, duration, spring);
    }
    paint(dt);
  }
  function listen(enable) {
    if (attached === enable) return;
    attached = enable;
    lastTime = 0;
    if (enable) gsap.ticker.add(tick);
    else gsap.ticker.remove(tick);
  }
  function sync() {
    listen(!disposed && onScreen && !doc.hidden && !disabled && !reduced);
    paint();
  }
  function resize() {
    if (disposed) return;
    width = track.clientWidth || 240;
    block.style.setProperty("--res-run", Math.max(0, width - 32) + "px");
    field.resize(width, win.devicePixelRatio);
    paint();
  }
  function configure(nextDisabled, nextReduced) {
    disabled = nextDisabled;
    reduced = nextReduced;
    if (disabled || reduced) {
      for (const key of [...tweens.keys()]) cancel(key);
      state.position = target;
      state.pressure = 1;
      state.bend = 0;
      velocity = 0;
      resting = true;
      lastPos = target;
    }
    sync();
  }
  function move(ratio, direct = false) {
    target = clamp(ratio);
    if (direct || reduced || disabled) {
      cancel("position");
      state.position = target;
      if (reduced || disabled) {
        lastPos = target;
        paint();
      } else {
        renderedPosition = NaN;
        block.style.setProperty("--res-pos", String(target));
      }
    } else {
      animate("position", target, 0.5, "power3.out");
    }
  }
  function press(flag) {
    if (pressed === flag) return;
    pressed = flag;
    animate("pressure", flag ? 0.96 : 1, flag ? 0.08 : 0.32, "power2.out");
  }
  const observer = win.ResizeObserver ? new win.ResizeObserver(resize) : null;
  observer?.observe(track);
  const viewport = win.IntersectionObserver
    ? new win.IntersectionObserver((entries) => {
        if (disposed || !entries.length) return;
        onScreen = entries[entries.length - 1].isIntersecting;
        sync();
      })
    : null;
  viewport?.observe(track);
  win.addEventListener("resize", resize);
  doc.addEventListener("visibilitychange", sync);
  resize();
  return {
    configure,
    move,
    press,
    position: () => state.position,
    destroy() {
      disposed = true;
      listen(false);
      observer?.disconnect();
      viewport?.disconnect();
      win.removeEventListener("resize", resize);
      doc.removeEventListener("visibilitychange", sync);
      for (const key of [...tweens.keys()]) cancel(key);
    },
  };
}

export function EffortSlider({ levels = defaultLevels, ...options }) {
  if (!levels.length) return null;
  const values = levels.map((item) => item.value);
  const captions = levels.map((item) => item.label);
  // Only replace the gesture state when the actual stops change, never on value updates.
  const minHeight = Number.isFinite(options.height) ? Math.max(0, options.height) : 420;
  return h(
    "div",
    { className: "res-scene", style: { minHeight: minHeight + "px" } },
    h("style", null, styles),
    values.length === 1
      ? h(
          "div",
          { className: "res-block res-fixed", "data-disabled": options.disabled ? "" : undefined },
          h("div", { className: "res-heading" }, "推理强度"),
          h("span", null, captions[0]),
        )
      : h(EffortTrack, { ...options, key: JSON.stringify(values), values, captions }),
  );
}

// The real Radix thumb supplies slider semantics, keyboard handling and pointer
// capture. Its visual offset interpolates between Radix's discrete anchor stops.
function EffortTrack({ values, captions, value, onValueChange, disabled = false, reducedMotion }) {
  const max = values.length - 1;
  const nearest = (ratio) => Math.round(clamp(ratio) * max);
  const middle = values.indexOf("medium");
  const controlled = value !== undefined;
  const index = values.indexOf(value);
  const fallback = middle < 0 ? Math.floor(max / 2) : middle;
  const [uncontrolled, setUncontrolled] = useState(index < 0 ? fallback : index);
  const committed = controlled && index >= 0 ? index : uncontrolled;
  const [preview, setPreview] = useState(committed);
  const initial = useRef(committed / max).current;
  const [revision, refresh] = useState(0);
  const block = useRef(null),
    root = useRef(null),
    thumb = useRef(null);
  const body = useRef(null),
    dots = useRef(null),
    canvas = useRef(null);
  const motor = useRef(null),
    gesture = useRef(null);
  const saved = useRef(committed),
    sequence = useRef(0);
  const previous = useRef(committed);
  const [systemReduced, setSystemReduced] = useState(false);
  const reduced = reducedMotion ?? systemReduced;

  function release(manual = true) {
    const drag = gesture.current;
    gesture.current = null;
    if (manual && drag?.target.hasPointerCapture?.(drag.id)) drag.target.releasePointerCapture(drag.id);
    motor.current?.press(false);
    return drag;
  }
  function cancel() {
    if (!gesture.current) return;
    release();
    setPreview(saved.current);
    motor.current?.move(saved.current / max);
  }
  function notify(name, detail) {
    const node = block.current;
    if (!node) return;
    const Custom = node.ownerDocument.defaultView.CustomEvent;
    node.dispatchEvent(new Custom(name, { detail, bubbles: true, composed: true }));
  }
  function submit(next) {
    if (disabled) return;
    next = clamp(Math.round(next), 0, max);
    const prior = saved.current;
    setPreview(next);
    motor.current?.move(next / max);
    if (prior === next) return;
    const ticket = ++sequence.current;
    saved.current = next;
    if (!controlled) setUncontrolled(next);
    else refresh((n) => n + 1);
    const choice = values[next];
    const fail = (error) => {
      if (!motor.current || ticket !== sequence.current) return;
      if (!controlled) {
        saved.current = prior;
        setUncontrolled(prior);
        setPreview(prior);
        motor.current.move(prior / max);
      }
      notify("thinking-error", { value: choice, error });
    };
    notify("thinking-change", { value: choice });
    try {
      const result = onValueChange?.(choice);
      if (result && typeof result.then === "function") Promise.resolve(result).catch(fail);
    } catch (error) {
      fail(error);
    }
  }

  useLayoutEffect(() => {
    const win = block.current.ownerDocument.defaultView;
    const doc = win.document;
    const media = win.matchMedia?.("(prefers-reduced-motion: reduce)");
    const change = () => setSystemReduced(!!media?.matches);
    change();
    media?.addEventListener("change", change);
    const motion = createEffortMotion(
      block.current,
      root.current,
      body.current,
      dots.current,
      canvas.current,
      saved.current / max,
    );
    motor.current = motion;
    const hidden = () => {
      if (doc.hidden) cancel();
    };
    win.addEventListener("blur", cancel);
    doc.addEventListener("visibilitychange", hidden);
    return () => {
      sequence.current++;
      gesture.current = null;
      win.removeEventListener("blur", cancel);
      doc.removeEventListener("visibilitychange", hidden);
      media?.removeEventListener("change", change);
      motion.destroy();
      motor.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const motion = motor.current;
    if (disabled) cancel();
    motion.configure(disabled, reduced);
  }, [disabled, reduced]);

  useLayoutEffect(() => {
    if (previous.current !== committed || saved.current !== committed) {
      if (saved.current !== committed) sequence.current++;
      previous.current = committed;
      release();
      saved.current = committed;
      setPreview(committed);
      motor.current.move(committed / max);
    }
    if (controlled) setUncontrolled(committed);
  }, [committed, controlled, revision]);

  function start(e) {
    if (disabled || e.button !== 0 || e.isPrimary === false || gesture.current) {
      e.preventDefault();
      return;
    }
    const bounds = root.current.getBoundingClientRect();
    const run = Math.max(1, bounds.width - 32);
    const position = motor.current.position();
    const hit = e.clientX - bounds.left - 16 - position * run;
    const grabbed = Math.abs(hit) <= 16;
    gesture.current = {
      id: e.pointerId,
      target: e.target,
      start: e.clientX,
      moving: false,
      origin: bounds.left + 16 + (grabbed ? hit : 0),
      run,
      grabbed,
    };
    root.current.setAttribute("data-pointing", "");
    thumb.current.focus({ preventScroll: true });
    motor.current.press(true);
    if (grabbed) motor.current.move(position, true);
  }
  function drag(e) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId || disabled) return;
    if (!g.moving && Math.abs(e.clientX - g.start) < 2) return;
    g.moving = true;
    const ratio = clamp((e.clientX - g.origin) / g.run);
    motor.current.move(ratio, true);
    setPreview(nearest(ratio));
  }
  function end(e) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const next =
      g.grabbed && !g.moving && Math.abs(e.clientX - g.start) < 2
        ? saved.current
        : nearest((e.clientX - g.origin) / g.run);
    release(false);
    submit(next);
  }
  function abandon(e) {
    if (gesture.current?.id === e.pointerId) cancel();
  }
  function keyboard(e) {
    root.current.removeAttribute("data-pointing");
    if (gesture.current) {
      if (e.key === "Escape") {
        e.stopPropagation();
        cancel();
      }
      e.preventDefault();
    }
  }
  return h(
    "div",
    {
      ref: block,
      className: "res-block",
      "data-disabled": disabled ? "" : undefined,
      style: {
        "--res-pos": initial,
        "--res-run": "208px",
        "--res-h": hueAt(initial),
        "--res-stop": preview / max,
      },
    },
    h("div", { className: "res-heading" }, "推理强度"),
    h(
      Slider.Root,
      {
        ref: root,
        className: "res-root",
        min: 0,
        max,
        step: 1,
        dir: "ltr",
        orientation: "horizontal",
        disabled,
        value: [preview],
        onValueChange: ([v]) => {
          if (!gesture.current) submit(v);
        },
        onPointerDown: start,
        onPointerMove: drag,
        onPointerUp: end,
        onPointerCancel: abandon,
        onLostPointerCapture: abandon,
        onKeyDown: keyboard,
        onBlur: () => root.current?.removeAttribute("data-pointing"),
      },
      h(
        Slider.Track,
        { className: "res-track", "aria-hidden": true },
        h("span", { className: "res-dots", ref: dots }, ...values.map((v) => h("i", { key: v }))),
        h("span", { className: "res-fill" }, h("canvas", { ref: canvas, width: 240, height: 30 })),
      ),
      h(
        Slider.Thumb,
        {
          ref: thumb,
          className: "res-thumb",
          "aria-label": "推理强度",
          "aria-valuetext": captions[preview],
          "aria-disabled": disabled,
        },
        h("span", { ref: body, className: "res-body", "aria-hidden": true }),
      ),
    ),
    h(
      "div",
      { className: "res-labels" },
      ...captions.map((caption, i) =>
        h(
          "button",
          {
            key: values[i],
            type: "button",
            disabled,
            "aria-pressed": i === preview,
            onClick: () => {
              if (!gesture.current) submit(i);
            },
          },
          caption,
        ),
      ),
    ),
  );
}

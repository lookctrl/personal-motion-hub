// Vibe · deterministic, locally rendered motion studies. No timers or external resources.
// Pass a canvas, the scene name, and normalized progress. Call from your own paused timeline.
(function (host) {
  const tau = Math.PI * 2;
  const { sin, cos, max, min } = Math;
  const fade = (p, a, b) => {
    const t = min(1, max(0, (p - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  function draw(canvas, scene, progress, options = {}) {
    const c = canvas.getContext("2d");
    const p = min(1, max(0, progress)),
      beat = p * tau;
    const ink = options.ink || "#132D40",
      gold = options.gold || "#FFAA3B";
    const blue = options.blue || "#2264DA",
      teal = options.teal || "#109982";
    const paper = options.paper || "#F5F1E6";
    c.save();
    c.setTransform(canvas.width / 960, 0, 0, canvas.height / 540, 0, 0);
    const bg = c.createLinearGradient(0, 0, 960, 540);
    bg.addColorStop(0, paper);
    bg.addColorStop(1, "#DCE8EE");
    c.fillStyle = bg;
    c.fillRect(0, 0, 960, 540);
    const text = (value, x, y, size, color = ink) => {
      c.fillStyle = color;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "700 " + size + "px 'PingFang SC', system-ui, sans-serif";
      c.fillText(value, x, y, 880);
    };
    function line(points, color, w, fill = false) {
      c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.lineWidth = w;
      c.strokeStyle = color;
      c.lineCap = "round";
      c.lineJoin = "round";
      if (fill) {
        c.closePath();
        c.fillStyle = color;
        c.fill();
      } else c.stroke();
    }
    function oval(x, y, rx, ry, fill) {
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, tau);
      c.fillStyle = fill;
      c.fill();
    }
    function ball(x, y, r, tint) {
      const g = c.createRadialGradient(x - r * 0.36, y - r * 0.4, 0.5, x, y, r);
      g.addColorStop(0, "#fff7da");
      g.addColorStop(0.48, tint);
      g.addColorStop(1, "#142955");
      oval(x, y, r, r, g);
    }
    // Perspective camera with a rotating world-space target and an elevated eye.
    function project([x, y, z], angle, lift, zoom = 1) {
      const u = x * cos(angle) + z * sin(angle),
        v = z * cos(angle) - x * sin(angle);
      const depth = v * cos(lift) + y * sin(lift),
        k = (zoom * 1050) / (1200 - depth);
      return [480 + u * k, 269 + (v * sin(lift) - y * cos(lift)) * k, k, depth];
    }
    const arc = (r, tilt, a, from, to, zoom) =>
      Array.from({ length: 97 }, (_, i) => {
        const t = from + ((to - from) * i) / 96;
        return project([r * cos(t), 0, r * sin(t)], a, tilt, zoom);
      });
    function block(origin, size, angle, lift, zoom, tint) {
      const vs = Array.from({ length: 8 }, (_, i) =>
        project(
          origin.map((v, j) => v + (((i >> j) & 1 ? 1 : -1) * size[j]) / 2),
          angle,
          lift,
          zoom,
        ),
      );
      const faces = [
        [[0, 2, 3, 1], 0.65],
        [[1, 3, 7, 5], 0.7],
        [[0, 4, 6, 2], 0.82],
        [[0, 1, 5, 4], 0.5],
        [[2, 6, 7, 3], 1],
        [[4, 5, 7, 6], 0.91],
      ];
      faces
        .map(([ix, light]) => ({
          verts: ix.map((i) => vs[i]),
          light,
          dist: ix.reduce((n, i) => n + vs[i][3], 0),
        }))
        .sort((a, b) => a.dist - b.dist)
        .forEach((f) => {
          line(f.verts, tint, 0, true);
          line(f.verts, "rgba(0,20,46," + (1 - f.light) + ")", 0, true);
          line([...f.verts, f.verts[0]], "#ffffff55", 1.6);
        });
    }
    if (scene === "opening") {
      // A rough timing pass. Keep headings readable at a phone-sized frame.
      const variant = options.variant || 0;
      const move = fade(p, 0.03, 0.68);
      const reveal = fade(p, 0.6, 0.82);
      const a = variant === 1 ? 0.62 * (1 - move) : -0.32 + 0.32 * move;
      const tilt = 0.5 + 0.17 * sin(p * Math.PI);
      const rise = variant === 2 ? 1.48 - 0.57 * fade(p, 0.22, 0.58) : 0.87 + 0.13 * reveal;
      const cubes = Array.from({ length: 7 }, (_, i) => {
        const u = fade(p, 0.09 + 0.05 * i, 0.24 + 0.05 * i);
        const center = [(i - 3) * 98, 15 + (i === 3 ? reveal * 101 : 0), 0];
        const original =
          variant === 0
            ? [(i - 3) * 52, 0, -150 - i * 15]
            : variant === 1
              ? [center[0], 0, -100 + 92 * (i % 3)]
              : [center[0] * 0.53, 0, 96 - 32 * i];
        return { location: center.map((v, j) => v * u + original[j] * (1 - u)), i };
      });
      for (const { location, i } of cubes.sort(
        (x, y) => project(x.location, a, tilt)[3] - project(y.location, a, tilt)[3],
      )) {
        block(location, [80, 86, 82], a, tilt, rise, i === 3 ? gold : i % 2 ? blue : teal);
      }
      text(options.question || "先看这一步", 480, 69, 43);
      const message = p < 0.68 ? options.action : options.proof;
      const lines = Array.from(message || "").slice(0, 46);
      const split = lines.length > 23 ? Math.ceil(lines.length / 2) : lines.length;
      c.globalAlpha = 0.12 + 0.88 * (p < 0.68 ? 1 - fade(p, 0.62, 0.68) : fade(p, 0.68, 0.74));
      text(lines.slice(0, split).join(""), 480, 413, 36);
      if (split < lines.length) text(lines.slice(split).join(""), 480, 465, 36);
    } else if (scene === "compare") {
      const zoom = 1.08,
        angle = 0.07 + 0.13 * cos(beat * 0.45),
        lift = 0.45;
      for (let i = 0; i < 2; i++) {
        const z = i ? 120 : -120,
          speed = i ? 1 : 2,
          color = i ? teal : blue;
        const q = min(1, (max(0, p - 0.08) / 0.78) * speed);
        const at = (u) => project([-325 + 650 * u, 0, z], angle, lift, zoom);
        line([at(0), at(1)], "#aec0cd", 15);
        for (let n = 0; n <= 10; n++) {
          const [x, y, k] = at(n / 10);
          oval(x, y, 3 * k, 3 * k, paper);
        }
        line([at(0), at(q)], color, 8);
        const [x, y, k] = at(q);
        oval(x + 6, y + 3, 24 * k, 8 * k, "#17354936");
        ball(x, y - 23 * k, 23 * k, color);
        const [lx, ly] = at(0.08);
        text(speed + "×", lx, ly + 46, 29, color);
      }
      text(options.title || "同样的路程，谁先到？", 480, 65, 40);
      text("t  =  " + (min(1, max(0, p - 0.08) / 0.78) * 10).toFixed(1) + " s", 480, 467, 34);
    } else if (scene === "zoom") {
      const angle = 0.37 - 0.22 * sin(beat),
        lift = 0.52 + 0.42 * sin(beat / 2);
      const zoom = 0.98 + 1.57 * fade(p, 0.15, 0.43) * (1 - fade(p, 0.62, 0.94));
      const layer = fade(p, 0.3, 0.52) * (1 - fade(p, 0.61, 0.78));
      const centers = [];
      for (let x = -2; x <= 2; x++)
        for (let z = -2; z <= 2; z++) {
          const up = x === 0 && z === 0 ? layer * 50 : 0;
          const origin = [103 * x, up - 22, 103 * z];
          centers.push({ origin, depth: project(origin, angle, lift, zoom)[3], hot: x === 0 && z === 0 });
        }
      centers
        .sort((a, b) => a.depth - b.depth)
        .forEach((o) => {
          block(o.origin, [92, 45, 92], angle, lift, zoom, o.hot ? gold : blue);
        });
      const [x, y] = project([0, 50 * layer, 0], angle, lift, zoom);
      line(
        [
          [x, y],
          [x + 100, y - 77],
          [x + 176, y - 77],
        ],
        ink,
        3,
      );
      text("1 / 25", x + 177, y - 100, 27);
    } else if (scene === "units") {
      const n = min(12, max(1, Math.floor(options.count || 12))),
        speed = max(0.01, options.rate || 3),
        t = (p * n) / speed;
      const done = min(n, Math.floor(t * speed + 0.00001));
      const color = blue;
      text(options.title || "每秒取走 " + speed + " 个", 480, 65, 39);
      for (let i = 0; i < n; i++) {
        const q = fade(p, i / n, (i + 0.9) / n),
          dx = ((i % 6) - 2.5) * 74;
        const x = 480 + dx + (i % 2 === 1 ? 82 : -82) * sin(q * Math.PI);
        const base = 143 + Math.floor(i / 6) * 64,
          y = base + 200 * q - 37 * sin(q * Math.PI);
        oval(480 + dx, base + 12, 25, 12, "#264c7021");
        ball(x, y, 23, color);
      }
      text(done + " / " + n, 148, 266, 39, teal);
      text(t.toFixed(1) + " s", 812, 266, 40, ink);
      text(n + " ÷ " + speed + " = " + (n / speed).toLocaleString("zh-CN") + " 秒", 480, 486, 41);
    } else {
      const a = 0.16 + 0.22 * sin(beat / 2),
        tilt = 0.36 + 0.32 * fade(p, 0.15, 0.82);
      const zoom = 0.99 + 0.1 * cos(beat);
      line(arc(323, tilt, a, 0, tau, zoom), "#142a462a", 4);
      const end = -2.9 + tau * fade(p, 0, 0.92);
      line(arc(323, tilt, a, -2.9, end, zoom), blue, 5);
      const [x, y, k, z] = project([323 * cos(end), 0, 323 * sin(end)], a, tilt, zoom);
      const satellite = () => ball(x, y, k * 26, gold);
      if (z < 0) satellite();
      ball(480, 269, 117 * zoom, teal);
      if (z >= 0) satellite();
      const h = fade(p, 0.72, 0.94);
      c.save();
      c.beginPath();
      c.arc(480, 269, 104 * zoom, 0, tau);
      c.clip();
      text(options.label || "1 圈", 480, 440 - 166 * h, 58, "#fff");
      c.restore();
    }
    c.restore();
  }
  host.VibeMotion = { draw };
})(globalThis);

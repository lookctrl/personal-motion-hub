#!/usr/bin/env node
// Local HyperFrames sidecar for Personal Motion Hub.
// Serves project previews on a separate origin and wraps the HyperFrames CLI.
import http from "node:http";
import { spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const HF_CLI = path.join(ROOT, "hf-worker", "node_modules", ".bin", "hyperframes");
const PLAYER_DIST = path.join(ROOT, "hf-worker", "node_modules", "@hyperframes", "player", "dist");
const PROJECTS_ROOT = path.resolve(process.env.PMH_PROJECTS_ROOT || path.join(ROOT, "..", "projects"));
const LOCATIONS = JSON.parse(process.env.PMH_WORKSPACE_LOCATIONS || "{}");
const SOCKET = process.env.PMH_HF_SOCKET;
if (!SOCKET || !path.isAbsolute(SOCKET)) {
  throw new Error("Start HyperFrames through the Hub backend with a private Unix socket");
}
const parentPid = process.ppid;
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const jobs = new Map();

function nowIso() { return new Date().toISOString(); }

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function safeProjectId(value) {
  return /^[a-zA-Z0-9_-]{6,80}$/.test(value || "");
}

function safeRev(value) {
  return /^[a-zA-Z0-9_-]{1,80}$/.test(value || "");
}

function projectDir(projectId) {
  if (!safeProjectId(projectId)) return null;
  const root = Object.hasOwn(LOCATIONS, projectId) ? LOCATIONS[projectId] : PROJECTS_ROOT;
  const dir = path.resolve(root, projectId);
  if (!dir.startsWith(root + path.sep)) return null;
  return dir;
}

function previewDir(projectId, rev) {
  const root = projectDir(projectId);
  if (!root || !safeRev(rev)) return null;
  const dir = rev === "workspace"
    ? path.join(root, "workspace")
    : path.join(root, "preview", rev);
  const resolved = path.resolve(dir);
  if (!resolved.startsWith(path.resolve(root) + path.sep)) return null;
  return resolved;
}

async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 4 * 1024 * 1024) throw new Error("request body too large");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { return {}; }
}

function cliEnv() {
  const env = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" };
  if (!env.HYPERFRAMES_BROWSER_PATH && fs.existsSync(CHROME)) env.HYPERFRAMES_BROWSER_PATH = CHROME;
  return env;
}

function runCli(args, { cwd, timeoutMs = 180000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(HF_CLI, args, {
      cwd: cwd || ROOT,
      env: cliEnv(),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGTERM"); }, timeoutMs);
    child.stdout.on("data", (chunk) => { stdout += chunk.toString("utf8"); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString("utf8"); });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: stderr + String(error), timedOut });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr, timedOut });
    });
  });
}

function parseJsonMaybe(text) {
  const trimmed = (text || "").trim();
  if (!trimmed) return null;
  try { return JSON.parse(trimmed); } catch { /* fallthrough */ }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(trimmed.slice(start, end + 1)); } catch { /* ignore */ }
  }
  return null;
}

function cliResult(res, result) {
  const parsed = parseJsonMaybe(result.stdout) || parseJsonMaybe(result.stderr);
  sendJson(res, 200, {
    ok: result.code === 0,
    code: result.code,
    timedOut: result.timedOut,
    result: parsed,
    stdout: result.stdout.slice(-12000),
    stderr: result.stderr.slice(-12000),
  });
}

async function handlePreview(req, res, url) {
  const parts = url.pathname.split("/").filter(Boolean);
  // /preview/<projectId>/<rev>/<rest...>
  if (parts[0] !== "preview" || parts.length < 4) return false;
  const projectId = decodeURIComponent(parts[1]);
  const rev = decodeURIComponent(parts[2]);
  const rest = parts.slice(3).map(decodeURIComponent);
  const dir = previewDir(projectId, rev);
  if (!dir) { sendJson(res, 400, { error: "invalid preview path" }); return true; }
  if (rest.length === 1 && rest[0] === "__preview") {
    const html = previewWrapper(projectId, rev);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(html);
    return true;
  }
  const relative = rest.join("/") || "index.html";
  const target = path.resolve(dir, relative);
  if (!target.startsWith(path.resolve(dir) + path.sep) && target !== path.resolve(dir)) {
    sendJson(res, 403, { error: "forbidden" });
    return true;
  }
  try {
    const [stat, resolved, base] = await Promise.all([fsp.lstat(target), fsp.realpath(target), fsp.realpath(dir)]);
    if (!stat.isFile() || !resolved.startsWith(base + path.sep)) {
      sendJson(res, 404, { error: "not found" });
      return true;
    }
    const ext = path.extname(target).toLowerCase();
    const types = {
      ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
      ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
      ".webp": "image/webp", ".gif": "image/gif", ".mp4": "video/mp4", ".webm": "video/webm",
      ".mov": "video/quicktime", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg",
      ".m4a": "audio/mp4", ".flac": "audio/flac", ".woff2": "font/woff2", ".woff": "font/woff",
      ".aac": "audio/aac", ".opus": "audio/ogg", ".avif": "image/avif", ".bmp": "image/bmp",
      ".m4v": "video/mp4", ".md": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8",
      ".ttf": "font/ttf", ".otf": "font/otf",
    };
    const range = req.headers.range;
    const type = types[ext] || "application/octet-stream";
    if (range && /^bytes=\d*-\d*$/.test(range)) {
      const [startRaw, endRaw] = range.replace("bytes=", "").split("-");
      const start = startRaw ? Number(startRaw) : Math.max(0, stat.size - Number(endRaw || 0));
      const end = endRaw ? Math.min(stat.size - 1, Number(endRaw)) : stat.size - 1;
      if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < stat.size) {
        res.writeHead(206, {
          "Content-Type": type, "Accept-Ranges": "bytes",
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Content-Length": end - start + 1, "Cache-Control": "no-store",
        });
        fs.createReadStream(target, { start, end }).pipe(res);
        return true;
      }
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": stat.size, "Cache-Control": "no-store", "Accept-Ranges": "bytes" });
    fs.createReadStream(target).pipe(res);
    return true;
  } catch {
    sendJson(res, 404, { error: "not found" });
    return true;
  }
}

function previewWrapper(projectId, rev) {
  const pid = JSON.stringify(projectId);
  const revJson = JSON.stringify(rev);
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>PMH Preview</title>
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #0b0c10; overflow: hidden; }
  hyperframes-player { width: 100%; height: 100%; display: block; }
  #point-layer { position: fixed; inset: 0; cursor: default; pointer-events: none; }
  #point-marker { position: fixed; width: 22px; height: 22px; margin: -11px 0 0 -11px; border: 2px solid #ff7b52; border-radius: 50%; pointer-events: none; display: none; box-shadow: 0 0 0 2px rgba(255,123,82,.25); }
</style>
<script type="module" src="/vendor/hyperframes-player.js"></script>
</head>
<body>
<hyperframes-player id="player" runtime-src="/vendor/hyperframe.runtime.iife.js" src="./index.html" controls></hyperframes-player>
<div id="point-layer" title="点击画面向 Agent 指出位置"></div>
<div id="point-marker"></div>
<script>
(() => {
  const player = document.getElementById("player");
  const layer = document.getElementById("point-layer");
  const marker = document.getElementById("point-marker");
  const projectId = ${pid};
  const revision = ${revJson};
  // Constrain playback only. Keep the source composition and render duration intact.
  const sample = Number(new URLSearchParams(location.search).get("sample"));
  if (Number.isFinite(sample) && sample > 0) {
    player.setAttribute("range-start", "0");
    player.setAttribute("range-end", String(sample));
  }
  let review = false;
  function reviewMode(data) {
    const stop = Math.min(sample > 0 ? sample : player.duration, player.duration);
    const start = Math.min(Math.max(0, data.start || 0), stop);
    const end = Math.min(data.end || stop, stop);
    if (!player.ready || start >= end || ![start, end, data.time].every(Number.isFinite)) return;
    review = true;
    player.removeAttribute("controls");
    player.disableClickToPlay = true;
    player.pause();
    player.rangeStart = 0;
    player.rangeEnd = end;
    player.rangeStart = start;
    player.loop = !!data.loop;
    player.muted = !!data.mute;
    const doc = player.iframeElement?.contentDocument;
    const css = doc && (doc.getElementById('pmh-review-caption-style') || doc.createElement('style'));
    if (css && css.tagName === 'STYLE') {
      css.id = 'pmh-review-caption-style';
      css.textContent = data.noText ? '.caption,.subtitle,.spoken,.returnCopy,[data-caption]{visibility:hidden!important;opacity:0!important}' : '';
      if (!css.isConnected) doc.head.append(css);
    }
    player.seek(Math.max(start, Math.min(end - 0.001, data.time)));
    if (data.play) player.play();
  }
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || !event.data) return;
    if (event.data.type === "pmh:review" && event.data.projectId === projectId && event.data.revision === revision) {
      reviewMode(event.data);
      return;
    }
    if (event.data.type !== "pmh:point-mode") return;
    marker.style.display = "none";
    layer.style.pointerEvents = event.data.enabled ? "auto" : "none";
    layer.style.cursor = event.data.enabled ? "crosshair" : "default";
  });
  layer.addEventListener("click", (event) => {
    const rect = layer.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const time = Number(player.currentTime || 0);
    marker.style.left = event.clientX + "px";
    marker.style.top = event.clientY + "px";
    marker.style.display = "block";
    player.pause();
    window.parent.postMessage({ type: "pmh:point", projectId, revision, x, y, time }, "*");
  });
  player.addEventListener("timeupdate", () => {
    window.parent.postMessage({ type: "pmh:time", time: Number(player.currentTime || 0), duration: Number(player.duration || 0) }, "*");
  });
  player.addEventListener("ended", () => {
    if (review && !player.loop) window.parent.postMessage({ type: "pmh:ended" }, "*");
  });
  player.addEventListener("ready", () => {
    // Show a readable still during the opening fade. Start playback at zero
    // unless the user has already sought or selected a frame.
    const still = sample > 0 ? 0 : Math.min(0.9, player.duration / 3);
    if (still > 0 && !player.currentTime) {
      player.seek(still);
      const restart = () => {
        if (!review && Math.abs(player.currentTime - still) < 0.08) player.seek(0, { keepPlaying: true });
      };
      player.addEventListener("play", restart, { once: true });
      layer.addEventListener("click", () => player.removeEventListener("play", restart), { once: true });
    }
    window.parent.postMessage({ type: "pmh:ready", time: Number(player.currentTime || 0), duration: Number(player.duration || 0) }, "*");
  });
})();
</script>
</body>
</html>`;
}

function startRenderJob(body) {
  const dir = body.dir;
  const out = body.out;
  if (!dir || !out) throw new Error("dir and out are required");
  const resolvedDir = path.resolve(dir);
  const resolvedOut = path.resolve(out);
  const id = crypto.randomUUID().slice(0, 12);
  const args = ["render", resolvedDir, "--output", resolvedOut];
  if (body.quality) args.push("--quality", String(body.quality));
  if (body.format) args.push("--format", String(body.format));
  if (body.fps) args.push("--fps", String(body.fps));
  if (body.resolution) args.push("--resolution", String(body.resolution));
  if (body.variables && Object.keys(body.variables).length) {
    args.push("--variables", JSON.stringify(body.variables));
  }
  if (body.composition) args.push("--composition", String(body.composition));
  const child = spawn(HF_CLI, args, {
    cwd: resolvedDir,
    env: cliEnv(),
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  const job = {
    id, status: "running", stage: "rendering", progress: 0.05, message: "启动 HyperFrames 渲染",
    output: resolvedOut, error: null, startedAt: nowIso(), finishedAt: null, pid: child.pid,
    tail: [],
  };
  jobs.set(id, job);
  const updateFromLine = (line) => {
    const text = line.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "").trim();
    if (!text) return;
    job.tail.push(text.slice(0, 300));
    if (job.tail.length > 80) job.tail.shift();
    job.message = text.slice(0, 240);
    const fraction = text.match(/(\d+)\s*\/\s*(\d+)/);
    if (fraction) {
      const done = Number(fraction[1]); const total = Math.max(1, Number(fraction[2]));
      job.progress = Math.max(job.progress, Math.min(0.95, done / total));
    }
    if (/bundle|build/i.test(text)) job.stage = "bundling";
    else if (/encod|ffmpeg|mux/i.test(text)) job.stage = "finalizing";
    else if (/render|capture|frame/i.test(text)) job.stage = "rendering";
  };
  let stdoutBuf = ""; let stderrBuf = "";
  const consume = (chunk) => {
    stdoutBuf += chunk.toString("utf8");
    const lines = stdoutBuf.split(/\r?\n/);
    stdoutBuf = lines.pop() || "";
    lines.forEach(updateFromLine);
  };
  child.stdout.on("data", consume);
  child.stderr.on("data", (chunk) => {
    const text = chunk.toString("utf8");
    stderrBuf += text;
    const lines = stderrBuf.split(/\r?\n/);
    stderrBuf = lines.pop() || "";
    lines.forEach(updateFromLine);
  });
  child.on("error", (error) => {
    job.status = "failed"; job.stage = "failed"; job.error = String(error); job.finishedAt = nowIso();
  });
  child.on("close", (code) => {
    if (job.status === "cancelled") { job.finishedAt = job.finishedAt || nowIso(); return; }
    if (code === 0 && fs.existsSync(resolvedOut)) {
      job.status = "succeeded"; job.stage = "done"; job.progress = 1; job.message = "渲染完成"; job.finishedAt = nowIso();
    } else {
      job.status = "failed"; job.stage = "failed"; job.error = (job.tail.slice(-12).join("\n") || `exit ${code}`).slice(-1200);
      job.finishedAt = nowIso();
    }
  });
  return job;
}

function cancelRenderJob(id) {
  const job = jobs.get(id);
  if (!job) return null;
  if (job.status === "running" || job.status === "queued") {
    try { process.kill(-job.pid, "SIGTERM"); } catch { try { process.kill(job.pid, "SIGTERM"); } catch {} }
    setTimeout(() => { try { process.kill(-job.pid, "SIGKILL"); } catch {} }, 5000).unref?.();
    job.status = "cancelled"; job.stage = "cancelled"; job.message = "渲染已取消"; job.error = "用户取消渲染"; job.finishedAt = nowIso();
  }
  return job;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://pmh");
    if (req.method === "GET" && url.pathname === "/health") {
      sendJson(res, 200, { ok: true, service: "pmh-hf-sidecar", protocol: 6, pid: process.pid, transport: "unix", projectsRoot: PROJECTS_ROOT, cli: fs.existsSync(HF_CLI) });
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/vendor/")) {
      const name = url.pathname.replace("/vendor/", "");
      const target = path.resolve(PLAYER_DIST, name);
      if (!target.startsWith(path.resolve(PLAYER_DIST) + path.sep) || !fs.existsSync(target)) {
        sendJson(res, 404, { error: "not found" }); return;
      }
      const ext = path.extname(target);
      const type = ext === ".js" ? "text/javascript; charset=utf-8" : ext === ".css" ? "text/css" : "application/octet-stream";
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "public, max-age=3600" });
      fs.createReadStream(target).pipe(res);
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/preview/")) {
      if (!await handlePreview(req, res, url)) sendJson(res, 404, { error: "not found" });
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/render/")) {
      const id = url.pathname.split("/")[2];
      const job = jobs.get(id);
      if (!job) { sendJson(res, 404, { error: "render job not found" }); return; }
      sendJson(res, 200, job);
      return;
    }
    if (req.method === "POST" && url.pathname.startsWith("/render/") && url.pathname.endsWith("/cancel")) {
      const id = url.pathname.split("/")[2];
      const job = cancelRenderJob(id);
      if (!job) { sendJson(res, 404, { error: "render job not found" }); return; }
      sendJson(res, 200, job);
      return;
    }
    if (req.method === "POST") {
      const body = await readBody(req);
      if (url.pathname === "/lint" && body.dir) {
        const result = await runCli(["lint", "--json", String(body.dir)], { timeoutMs: 120000 });
        cliResult(res, result); return;
      }
      if (url.pathname === "/check" && body.dir) {
        const args = ["check", "--json", "--at-transitions", "--max-transition-samples", "180"];
        if (Number.isFinite(body.end) && body.end > 0) args.push("--range", "0," + body.end);
        if (Array.isArray(body.at) && body.at.length) args.push("--at", body.at.map(Number).join(","));
        args.push(String(body.dir));
        const result = await runCli(args, { timeoutMs: 300000 });
        cliResult(res, result); return;
      }
      if (url.pathname === "/snapshot" && body.dir) {
        const outDir = String(body.out || path.join(String(body.dir), ".hyperframes", "snapshots"));
        const args = ["snapshot", String(body.dir), "--out", outDir, "--json", "--no-end"];
        if (Array.isArray(body.at) && body.at.length) args.push("--at", body.at.map((v) => Number(v)).join(","));
        else if (body.frames) args.push("--frames", String(body.frames));
        const result = await runCli(args, { timeoutMs: 240000 });
        cliResult(res, result); return;
      }
      if (url.pathname === "/render") {
        try {
          const job = startRenderJob(body);
          sendJson(res, 200, job);
        } catch (error) {
          sendJson(res, 400, { error: String(error) });
        }
        return;
      }
    }
    sendJson(res, 404, { error: "not found" });
  } catch (error) {
    sendJson(res, 500, { error: String(error) });
  }
});

server.listen({ path: SOCKET }, () => {
  console.log("[pmh-hf-sidecar] ready on private Unix socket");
});

// Also close if the parent is killed before its normal shutdown hook runs.
function shutdown() {
  for (const id of jobs.keys()) cancelRenderJob(id);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1800).unref();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
setInterval(() => {
  if (process.ppid !== parentPid) shutdown();
}, 2000).unref();

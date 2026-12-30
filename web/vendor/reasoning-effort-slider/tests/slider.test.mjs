import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM, VirtualConsole } from "jsdom";

const wait = (time = 30) => new Promise((resolve) => setTimeout(resolve, time));
async function until(condition, label) {
  for (let i = 0; i < 90; i++) {
    if (condition()) return;
    await wait(10);
  }
  assert.fail(label);
}

function fixture(t) {
  const errors = [];
  const logger = new VirtualConsole();
  logger.on("jsdomError", (err) => errors.push(err.message));
  logger.on("error", (...args) => errors.push(String(args[0])));
  const dom = new JSDOM(
    '<!doctype html><html><body><div id="app"></div><div id="other"></div></body></html>',
    {
      pretendToBeVisual: true,
      runScripts: "outside-only",
      virtualConsole: logger,
    },
  );
  const { window: w } = dom,
    doc = w.document;
  const observers = new Set(),
    captures = new Map();
  let draws = 0,
    stars = 0;
  w.ResizeObserver = class {
    constructor(cb) {
      this.cb = cb;
    }
    observe(el) {
      observers.add(this);
    }
    unobserve() {
      observers.delete(this);
    }
    disconnect() {
      observers.delete(this);
    }
  };
  const mq = new w.EventTarget();
  mq.matches = false;
  w.matchMedia = () => mq;
  w.HTMLElement.prototype.getBoundingClientRect = function () {
    const width = this.classList.contains("res-thumb") ? 32 : 240;
    return { width, height: 30, left: 0, top: 0, right: width, bottom: 30, x: 0, y: 0 };
  };
  w.HTMLElement.prototype.setPointerCapture = function (id) {
    captures.set(id, this);
  };
  w.HTMLElement.prototype.hasPointerCapture = function (id) {
    return captures.get(id) === this;
  };
  w.HTMLElement.prototype.releasePointerCapture = function (id) {
    captures.delete(id);
  };
  const gradient = () => ({ addColorStop() {} });
  w.HTMLCanvasElement.prototype.getContext = () => ({
    save() {},
    restore() {},
    setTransform() {
      draws++;
    },
    fillRect() {},
    ellipse() {
      stars++;
    },
    beginPath() {},
    fill() {},
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  });
  const pick = (selector = ".res-root", host = doc) => host.querySelector(selector);
  const key = (k, host = doc) =>
    pick('[role="slider"]', host).dispatchEvent(
      new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }),
    );
  function point(type, x, what = "mouse", id = 1, primary = true) {
    const event = new w.MouseEvent("pointer" + type, {
      clientX: x,
      clientY: 15,
      button: 0,
      bubbles: true,
      cancelable: true,
    });
    Object.assign(event, { pointerId: id, pointerType: what, isPrimary: primary });
    (captures.get(id) || pick()).dispatchEvent(event);
    if (["cancel", "up"].includes(type)) captures.delete(id);
  }
  const value = (host = doc) => pick('[role="slider"]', host)?.getAttribute("aria-valuenow");
  const pos = () => Number(pick(".res-block").style.getPropertyValue("--res-pos"));
  const click = (index, host = doc) => host.querySelectorAll("button")[index].click();
  const dispose = () => {
    dom.window.close();
    assert.deepEqual(errors, []);
  };
  t.after(dispose);
  return {
    w,
    doc,
    pick,
    key,
    point,
    click,
    value,
    pos,
    observers,
    mq,
    draws: () => draws,
    stars: () => stars,
  };
}
async function app(t, options) {
  const f = fixture(t);
  const { doc, w } = f;
  const events = [],
    calls = [];
  const host = doc.getElementById("app");
  host.addEventListener("thinking-change", (e) => events.push(e.detail.value));
  const api = w.eval((await readFile("dist/slider.js", "utf8")) + "\n;ReasoningSlider;");
  const inst = api.mount(host, { onValueChange: (v) => calls.push(v), ...options });
  await until(() => f.value() === "1", "main thumb did not mount");
  return { ...f, inst, events, calls, api, host };
}

test("clicks, labels, keyboard stops and exact dispatch", async (t) => {
  const f = await app(t, { reducedMotion: true });
  const { key, value, events, calls, pick, point, click, inst } = f;
  const el = pick('[role="slider"]');
  assert.equal(el.getAttribute("aria-valuemin"), "0");
  assert.equal(el.getAttribute("aria-valuemax"), "2");
  assert.equal(el.getAttribute("aria-valuetext"), "中度");
  point("down", 230);
  await wait();
  assert.equal(events.length, 0);
  point("up", 230);
  await wait();
  assert.equal(value(), "2");
  assert.equal(el.getAttribute("aria-valuetext"), "深度");
  assert.equal(pick(".res-dots").style.opacity, "0");
  click(2);
  await wait();
  key("End");
  await wait();
  assert.deepEqual(calls, ["deep"]);
  key("Home");
  await wait();
  assert.equal(value(), "0");
  key("ArrowRight");
  await wait();
  key("ArrowUp");
  await wait();
  key("ArrowLeft");
  await wait();
  key("ArrowDown");
  await wait();
  click(1);
  await wait();
  assert.deepEqual(events, ["deep", "simple", "medium", "deep", "medium", "simple", "medium"]);
  assert.deepEqual(events, calls);
  inst.destroy();
});

const scale = [
  { value: "low", label: "简单" },
  { value: "medium", label: "中度" },
  { value: "high", label: "深度" },
  { value: "xhigh", label: "极高" },
  { value: "max", label: "最高" },
];

test("five real stops stay distinct by click, keyboard, track, and touch", async (t) => {
  const { inst, key, value, pick, click, pos, events, calls, point, doc } = await app(t, {
    levels: scale,
    reducedMotion: true,
  });
  const slider = pick('[role="slider"]');
  assert.equal(slider.getAttribute("aria-valuemax"), "4");
  assert.equal(doc.querySelectorAll(".res-dots i").length, 5);
  assert.equal(pos(), 0.25);
  click(2);
  await wait();
  assert.equal(pos(), 0.5);
  assert.equal(slider.getAttribute("aria-valuetext"), "深度");
  key("ArrowRight");
  await wait();
  assert.equal(pos(), 0.75);
  assert.equal(slider.getAttribute("aria-valuetext"), "极高");
  key("End");
  await wait();
  assert.equal(pos(), 1);
  assert.equal(slider.getAttribute("aria-valuetext"), "最高");
  key("Home");
  await wait();
  point("down", 16, "touch");
  point("move", 169, "touch");
  await wait();
  assert.equal(value(), "3");
  assert.equal(calls.length, 4);
  point("up", 169, "touch");
  await wait();
  assert.equal(pos(), 0.75);
  point("down", 66);
  point("up", 66);
  await wait();
  assert.equal(pos(), 0.25);
  assert.deepEqual(calls, ["high", "xhigh", "max", "low", "xhigh", "medium"]);
  assert.deepEqual(events, calls);
  inst.destroy();
});

test("changing level lists cancels gestures and keeps controlled updates silent", async (t) => {
  const { inst, value, pick, click, pos, events, point, doc, observers } = await app(t, {
    value: "medium",
    levels: scale,
    reducedMotion: true,
  });
  point("down", 68, "touch");
  point("move", 212, "touch");
  inst.update({ levels: [scale[0], scale[1], scale[2], scale[4]], value: "high" });
  await wait();
  point("up", 212, "touch");
  assert.equal(value(), "2");
  assert.equal(pos(), 2 / 3);
  assert.equal(pick('[role="slider"]').getAttribute("aria-valuemax"), "3");
  assert.deepEqual(events, []);
  click(3);
  await wait();
  assert.equal(value(), "2");
  assert.deepEqual(events, ["max"]);
  inst.update({ levels: [scale[0], scale[4]], value: "max" });
  await wait();
  assert.equal(value(), "1");
  assert.equal(pos(), 1);
  inst.update({ levels: [scale[2]], value: "high" });
  await wait();
  assert.equal(value(), undefined);
  assert.equal(pick(".res-fixed span").textContent, "深度");
  assert.equal(doc.querySelectorAll("button").length, 0);
  assert.equal(observers.size, 0);
  inst.update({ levels: [] });
  await wait();
  assert.equal(pick(".res-scene"), null);
  assert.deepEqual(events, ["max"]);
  inst.destroy();
});

test("touch preview, reversal, pointercancel, blur and disabled during drag", async (t) => {
  const { point, value, calls, events, pick, pos, w, inst, key, click } = await app(t, {
    reducedMotion: true,
  });
  point("down", 120, "touch");
  point("move", 166, "touch");
  await wait();
  assert.ok(pos() > 0.7 && pos() < 0.74);
  point("move", 204, "touch");
  await wait();
  assert.equal(value(), "2");
  assert.equal(pick('[role="slider"]').getAttribute("aria-valuetext"), "深度");
  point("move", 48, "touch");
  await wait();
  assert.equal(value(), "0");
  assert.deepEqual(events, []);
  point("cancel", 48, "touch");
  await wait();
  assert.equal(pos(), 0.5);
  point("down", 120);
  point("move", 10);
  w.dispatchEvent(new w.Event("blur"));
  await wait();
  assert.equal(value(), "1");
  assert.equal(events.length, 0);
  point("down", 120, "touch");
  point("move", 25, "touch");
  point("up", 25, "touch");
  await wait();
  assert.deepEqual(calls, ["simple"]);
  point("down", 16);
  point("move", 230);
  inst.update({ disabled: true });
  await wait();
  point("up", 230);
  key("End");
  click(2);
  point("down", 230);
  point("up", 230);
  await wait();
  assert.deepEqual(events, ["simple"]);
  assert.equal(value(), "0");
  inst.update({ disabled: false });
  await wait();
  point("down", 16);
  point("move", 197);
  key("Escape");
  point("up", 197);
  await wait();
  assert.equal(value(), "0");
  assert.equal(calls.length, 1);
  inst.destroy();
});

test("controlled updates and rollback without echo; instances do not share state", async (t) => {
  const { inst, api, click, doc, key, value, pick, calls, events } = await app(t, {
    value: "medium",
    reducedMotion: true,
  });
  const other = doc.getElementById("other");
  const second = api.mount(other, { height: 116 });
  await until(() => value(other) === "1", "second did not mount");
  const el = pick('[role="slider"]');
  click(2);
  await wait();
  assert.deepEqual(events, ["deep"]);
  assert.equal(value(), "1");
  inst.update({ value: "deep", height: 170 });
  await wait();
  assert.equal(value(), "2");
  assert.equal(value(other), "1");
  assert.equal(pick(".res-scene").style.minHeight, "170px");
  inst.update({ value: "simple" });
  await wait();
  assert.equal(value(), "0");
  assert.equal(pick('[role="slider"]'), el);
  assert.deepEqual(calls, ["deep"]);
  key("End", other);
  await wait();
  assert.equal(value(other), "2");
  assert.equal(value(), "0");
  inst.update({
    onValueChange: (next) => {
      calls.push(next);
      inst.update({ value: next });
    },
  });
  await wait();
  click(1);
  await wait();
  assert.equal(value(), "1");
  assert.deepEqual(calls, ["deep", "medium"]);
  inst.destroy();
  second.destroy();
});

test("500ms glide, interruption, static mode, hidden page and teardown", async (t) => {
  const { inst, click, doc, w, mq, draws, value, pos, observers, pick, point } = await app(t);
  click(2);
  await wait(105);
  assert.ok(pos() > 0.5 && pos() < 1, "expected an intermediate animated position");
  click(0);
  const samples = [];
  for (let i = 0; i < 22; i++) {
    await wait(27);
    samples.push(pos());
  }
  assert.equal(samples.at(-1), 0);
  assert.ok(samples.every((p, i) => p >= 0 && (!i || p <= samples[i - 1] + 0.00001)));
  point("down", 16);
  await wait(130);
  assert.match(pick(".res-body").style.transform, /0\.96/);
  point("move", 145);
  await wait(27);
  point("move", 199);
  await wait(22);
  point("up", 210);
  await wait(100);
  inst.update({ reducedMotion: true });
  await wait();
  const stopped = draws();
  await wait(95);
  assert.equal(draws(), stopped);
  click(1);
  await wait();
  assert.equal(pos(), 0.5);
  inst.update({ reducedMotion: undefined });
  await wait(70);
  assert.ok(draws() > stopped);
  mq.matches = true;
  mq.dispatchEvent(new w.Event("change"));
  await wait();
  const staticDraws = draws();
  await wait(70);
  assert.equal(draws(), staticDraws);
  inst.update({ reducedMotion: false });
  await wait(60);
  assert.ok(draws() > staticDraws);
  Object.defineProperty(doc, "hidden", { configurable: true, value: true });
  doc.dispatchEvent(new w.Event("visibilitychange"));
  const paused = draws();
  click(2);
  await wait(80);
  assert.equal(draws(), paused);
  Object.defineProperty(doc, "hidden", { configurable: true, value: false });
  doc.dispatchEvent(new w.Event("visibilitychange"));
  await wait(60);
  assert.ok(draws() > paused);
  inst.destroy();
  inst.destroy();
  inst.update({ value: "medium" });
  const gone = draws();
  mq.dispatchEvent(new w.Event("change"));
  w.dispatchEvent(new w.Event("resize"));
  await wait(80);
  assert.equal(draws(), gone);
  assert.equal(observers.size, 0);
  assert.equal(value(), undefined);
});

test("failed submit rolls back and reports a single error", async (t) => {
  const { inst, click, events, host, value } = await app(t, {
    onValueChange: () => Promise.reject(new Error("save failed")),
  });
  const errors = [];
  host.addEventListener("thinking-error", (e) => errors.push(e.detail.value));
  click(2);
  await wait(80);
  assert.equal(value(), "1");
  assert.deepEqual(events, ["deep"]);
  assert.deepEqual(errors, ["deep"]);
  inst.destroy();
});

for (const name of ["index", "levels", "vue", "solid", "svelte", "preact", "vanilla"]) {
  test(name + " mounts and disposes inside the native framework", async (t) => {
    const { w, doc, key, value, observers, draws } = fixture(t);
    const html = await readFile("dist/" + name + ".html", "utf8");
    assert.doesNotMatch(html, /<(?:iframe|script[^>]+src=|link[^>]+href=|img[^>]+src=)/i);
    const demo = w.eval(
      html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>")) + "\n;EffortDemo;",
    );
    await until(() => value() === "1", "missing slider in " + name);
    const changes = [];
    doc.addEventListener("thinking-change", (e) => changes.push(e.detail.value));
    key("End");
    await wait(60);
    assert.equal(value(), name === "levels" ? "4" : "2");
    assert.deepEqual(changes, [name === "levels" ? "max" : "deep"]);
    await demo.dispose();
    await until(() => !doc.querySelector('[role="slider"]'), "unmount failed");
    const stopped = draws();
    await wait(45);
    assert.equal(draws(), stopped);
    assert.equal(observers.size, 0);
  });
}

test("two rapid updates, unrelated prop rerenders and lost capture", async (t) => {
  const { inst, point, pos, events, value, doc } = await app(t, { reducedMotion: true });
  point("down", 120);
  point("move", 150);
  const here = pos();
  inst.update({ height: 120 });
  await wait();
  assert.equal(pos(), here);
  point("down", 10, "touch", 2, false);
  point("move", 10, "touch", 2, false);
  point("up", 10, "touch", 2, false);
  assert.equal(pos(), here);
  point("move", 225);
  doc
    .querySelector(".res-root")
    .dispatchEvent(
      Object.assign(new doc.defaultView.Event("lostpointercapture", { bubbles: true }), { pointerId: 1 }),
    );
  await wait();
  assert.equal(pos(), 0.5);
  assert.deepEqual(events, []);
  inst.update({ value: "deep" });
  inst.update({ value: "simple" });
  await wait();
  assert.equal(pos(), 0);
  assert.equal(value(), "0");
  inst.destroy();
});

test("SSR imports and React render need no browser globals", async () => {
  const { createElement } = await import("react");
  const { renderToString } = await import("react-dom/server");
  const { EffortSlider } = await import("../ReasoningEffortSliderEngine.js");
  const markup = renderToString(createElement(EffortSlider, { height: 0 }));
  assert.match(markup, /推理强度/);
  assert.match(markup, /aria-valuetext="中度"/);
});

test("copy succeeds, permission failure offers selectable source", async (t) => {
  const { w, doc, pick } = fixture(t);
  const html = await readFile("dist/checks.html", "utf8");
  doc.body.innerHTML = html.split("<body>")[1].split("<script>")[0];
  const demo = w.eval(
    html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>")) + "\n;EffortDemo;",
  );
  await until(() => !!pick(".res-root"), "missing feedback controls");
  let copied;
  Object.defineProperty(w.navigator, "clipboard", {
    value: {
      writeText: async (text) => {
        copied = text;
      },
    },
  });
  pick("#copy").click();
  await wait();
  assert.match(pick("#feedback").textContent, /已复制/);
  assert.match(copied, /ReasoningEffortSlider/);
  w.navigator.clipboard.writeText = async () => {
    throw Error("denied");
  };
  pick("#copy").click();
  await wait();
  assert.match(pick("#feedback").textContent, /复制失败/);
  assert.equal(pick("#code").hidden, false);
  assert.equal(pick("#code").value, copied);
  demo.dispose();
});

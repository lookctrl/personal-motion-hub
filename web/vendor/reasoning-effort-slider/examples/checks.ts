import { mount, type ThinkingDepth } from "../motion-runtime";

const slot = document.getElementById("sample")!;
const mirror = document.getElementById("mirror")!;
const status = document.getElementById("feedback")!;
const plain = document.getElementById("plain") as HTMLInputElement;
const disabled = document.getElementById("disable") as HTMLInputElement;
const bad = document.getElementById("fail") as HTMLInputElement;
let level: ThinkingDepth = "medium";
let count = 0;
const feedback = (text: string) => {
  status.textContent = text;
};
const instance = mount(slot, { height: 142 });
const second = mount(mirror, { height: 142, reducedMotion: true });
const labels = { simple: "简单", medium: "中度", deep: "深度" };

let last = 0;
const controller = new AbortController();
const signal = controller.signal;
let alive = true;
slot.addEventListener(
  "thinking-change",
  (e) => {
    const now = performance.now();
    const next = (e as CustomEvent<{ value: ThinkingDepth }>).detail.value;
    feedback(
      (last && now - last < 500 ? "已中断上次滑行，" : "") + "已提交 " + labels[next] + " · " + ++count,
    );
    last = now;
  },
  { signal },
);
mirror.addEventListener(
  "thinking-change",
  (e) => {
    const next = (e as CustomEvent<{ value: ThinkingDepth }>).detail.value;
    feedback("第二个实例已切换为" + labels[next]);
  },
  { signal },
);
instance.update({
  value: level,
  onValueChange(next) {
    if (bad.checked) throw new Error("模拟保存失败");
    level = next;
    instance.update({ value: next });
  },
});
slot.addEventListener("thinking-error", () => feedback("保存失败，已恢复" + labels[level]), { signal });
slot.addEventListener("pointercancel", () => feedback("拖动已取消"), { capture: true, signal });
disabled.onchange = () => {
  instance.update({ disabled: disabled.checked });
  feedback(disabled.checked ? "已禁用主滑块" : "已启用主滑块");
};
plain.onchange = () => {
  instance.update({ reducedMotion: plain.checked });
  feedback(plain.checked ? "已停止动画" : "已恢复动画");
};
const reset = document.getElementById("reset")!;
reset.onclick = () => {
  level = "medium";
  instance.update({ value: level });
  feedback("已回到中度，没有发送变更事件");
};
const snippet =
  'import { ReasoningEffortSlider } from "./ReasoningEffortSlider";\n\nexport default function App() {\n  return <ReasoningEffortSlider />;\n}';
const copy = document.getElementById("copy")!;
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(snippet);
    if (alive) feedback("已复制 React 示例");
  } catch {
    if (!alive) return;
    const code = document.getElementById("code") as HTMLTextAreaElement;
    code.hidden = false;
    code.value = snippet;
    code.focus();
    code.select();
    feedback("复制失败，已选中示例，请手动复制");
  }
};
export function dispose() {
  alive = false;
  controller.abort();
  copy.onclick = reset.onclick = disabled.onchange = plain.onchange = null;
  instance.destroy();
  second.destroy();
}

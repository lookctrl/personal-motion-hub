# ReasoningEffortSlider

一个可独立嵌入的 React 推理强度区块。默认提供简单、中度和深度三个档位，初始值为中度。传入 `levels` 可按模型调整档位数量、名称和返回值。组件本身没有网络请求、外部字体、远程图片或 iframe。

## 直接打开

解压后用浏览器打开 `dist/levels.html` 体验五档滑块，或打开 `dist/index.html` 体验默认三档。两个文件均可直接离线使用。

`dist/checks.html` 是独立验收页。可测试两个实例、连续切换、禁用、静态模式、错误回滚以及复制反馈。若浏览器拒绝写入剪贴板，会显示并选中示例代码。

## 安装和构建

使用 Node.js 22 或更高版本。在解压目录执行以下命令。首次安装依赖需要 npm 仓库或已填充的本地缓存。已打包的 HTML 和浏览器脚本完全离线运行。

```sh
npm ci
npm run typecheck
npm run build
npm test
```

`npm run build` 通过 esbuild 生成六个框架示例、验收页、浏览器包和第三方声明。构建和测试都不启动 HTTP 服务。若只嵌入现有 React 工程，复制下面的四个文件到同一目录，使用这条最小依赖命令。

```sh
npm install react react-dom gsap@3.12.7 @radix-ui/react-slider@1.4.7
```

TypeScript 工程还需 React 与 React DOM 的类型。若需要题述 Deep Agent 菜单的完整依赖集合，可以使用以下命令。滑块运行时只导入前述四个包。

```sh
npm install react react-dom gsap@3.12.7 deep-agent-base-ui@npm:@base-ui/react@1.8.0 deep-agent-lucide@npm:lucide-react@1.43.0 @fortawesome/fontawesome-svg-core@6.7.2 @fortawesome/free-solid-svg-icons@6.7.2 @fortawesome/react-fontawesome@0.2.6 @radix-ui/react-slider@1.4.7 react-circular-progressbar@2.2.0 clsx tailwind-merge
```

## 四个核心文件

| 文件 | 用途 |
| --- | --- |
| ReasoningEffortSlider.tsx | React 入口，支持普通属性和 options |
| ReasoningEffortSliderEngine.js | React EffortSlider、Radix 交互、GSAP 动画、Canvas 绘制和组件样式 |
| ReasoningEffortSliderEngine.d.ts | 类型、事件与动效接口 |
| motion-runtime.ts | 非 React 宿主共享的 React DOM 挂载、更新和销毁逻辑 |

## React

将 App.tsx 放在四个文件旁边。

```tsx
import { ReasoningEffortSlider } from "./ReasoningEffortSlider";

export default function App() {
  return <ReasoningEffortSlider />;
}
```

受控模式示例。菜单内推荐传入 `height={0}`。如需异步保存，先将受控值更新为选择的档位，再按业务结果回滚。程序化更新不会回发用户事件。

```tsx
import { useState } from "react";
import { ReasoningEffortSlider, type ThinkingDepth } from "./ReasoningEffortSlider";

export default function App() {
  const [value, setValue] = useState<ThinkingDepth>("medium");
  return <ReasoningEffortSlider options={{
    value,
    height: 0,
    onValueChange: setValue,
  }} />;
}
```

| options | 类型和默认值 | 说明 |
| --- | --- | --- |
| levels | 可选，按顺序排列的 `{ value, label }` 数组 | 每个 value 应唯一。空数组隐藏区块，一档只显示固定值，两档及以上显示滑块 |
| value | 默认 simple / medium / deep，也可使用自定义 levels 中的值 | 不传时内部维护，优先选中 medium，没有 medium 时选中间档。传入后以调用方的值为准 |
| onValueChange | (value) => void 或 Promise<void> | 仅提交新档位时调用一次。拖动预览、取消和外部更新不调用 |
| disabled | boolean，默认 false | 锁定手势与键盘，禁用过程中可由宿主更新值 |
| height | number，默认 420 | 以 CSS 像素为单位的场景最小高度。0 用于紧凑布局 |
| reducedMotion | boolean，可省略 | 省略时跟随系统。true 静态绘制，false 启用动画，可运行时切换 |

在父元素使用 `data-theme="dark"` 可以启用暗色菜单配色。固定区块宽 264px，包含两侧各 12px 内边距。较窄的容器会自适应。

### 按模型传入档位

完整的五档受控示例见 `examples/levels.tsx`。六个入口共享 `levels`。调用方按模型实际顺序构造选项，切换模型时一并更新 `levels` 和 `value`。组件只回传选项原值，协议和参数由调用方决定。例如模型只提供 low、high 和 max 时，直接传入这三项，选择第二项时回调与事件返回 high。

## 六框架入口

所有入口共享同一个 React 核心。构建图由 `build.mjs` 定义。Vue、Svelte、Solid 和 Preact 传入名为 `options` 的属性，宿主挂载时创建 React 根，更新时复用同一实例，卸载时清理。

| 宿主 | 入口 | 最小示例 | 离线页面 |
| --- | --- | --- | --- |
| React | ReasoningEffortSlider.tsx | examples/react.tsx 和 examples/App.tsx | dist/index.html |
| Vue 3 | adapters/Vue.ts | examples/vue.ts | dist/vue.html |
| Svelte 5 | adapters/Svelte.svelte | examples/svelte.ts | dist/svelte.html |
| Solid | adapters/Solid.ts | examples/solid.ts | dist/solid.html |
| Preact | adapters/Preact.ts | examples/preact.ts | dist/preact.html |
| 原生 JS | adapters/Vanilla.ts | examples/vanilla.ts | dist/vanilla.html |

在 Preact 或 Solid 工程中，请为共享引擎保留真实的 React 和 React DOM 依赖。如果宿主统一重写了 React 的模块别名，可以直接加载已经打包的 `dist/slider.js`。

## 原生 HTML

将文件与 `dist` 文件夹放在一起，以下示例展示完整的挂载与清理流程。

```html
<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<div id="slot"></div>
<script src="./dist/slider.js"></script>
<script>
  const host = document.getElementById("slot");
  const controller = new AbortController();
  host.addEventListener("thinking-change", event => {
    console.log(event.detail.value);
  }, { signal: controller.signal });
  const slider = ReasoningSlider.mount(host, { height: 0 });
  function dispose() {
    controller.abort();
    slider.destroy();
  }
  window.addEventListener("pagehide", event => {
    if (!event.persisted) dispose();
  });
</script>
</html>
```

`update(partial)` 仅合并所传属性。`replace(options)` 替换整个配置。`destroy()` 可以重复调用。对同一元素再次调用 `mount` 会更新已存在的实例。

## 输入与动效

- 轨道、文字、方向键与 Home / End 均可切换。拖动时预览最近档，松手吸附，Esc、失焦或指针取消会恢复。焦点环供键盘导航使用。
- 用户提交会触发一次冒泡的 `thinking-change`，`detail.value` 为 UI 档位。回调失败触发 `thinking-error`，非受控实例自动回滚。不要同时将事件监听和回调绑定到同一次写入。
- GSAP 驱动位置与形变。位置使用 500ms 非超调曲线，按压与释放分别为 80ms 和 320ms。形变使用带方向的速度，限制为 3.5px/ms 和 0.46，90ms 跟随。停止后以刚度 400、阻尼 23 的单位质量弹簧在 720ms 内复位。
- Canvas 每帧绘制七条柔光带和 64 个星点，色相为 210 + 63 × ratio²。相位通过时间增量累加。后台、离屏、禁用与静态模式会移除实例的绘制 ticker。
- 接入工作台时，调用方依据已知档位配置决定参数。示例组件不依赖工作台或某个模型。

## 测试和来源

`tests/slider.test.mjs` 使用 Node 测试运行器和 jsdom 验证输入及生命周期，Canvas 绘制调用由测试替身统计。实际绘制请打开离线示例。组件按需求说明独立编写，外观参考 [LeiBox 推理强度滑块](https://leibox.pantoria.cn/docs/animations/reasoning-effort-slider)。只使用 React、React DOM、Radix 和 GSAP 公开接口。依赖版本见 package-lock.json，打包依赖声明见 dist/THIRD_PARTY_LICENSES.txt。

---
name: personal-motion-hub
description: 在 Personal Motion Hub 动效工作台的项目工作区里创作 HyperFrames 视频：读取平台素材库（正式/候选动效、风格、字体、音效、背景音乐、参考视频分析），自由编写 HTML/CSS/JS 工程，记录 credits、variables、notes 与 submissions。不要自行发布作品或转正动效。
---

# Personal Motion Hub 动效工作台

你正在一个本地 HyperFrames 项目工作区里工作（cwd 是 `workspace/`）。平台提供素材、参考分析、预览和渲染；你负责创作和修改工程文件。使用你自己的 skills、MCP 和工具自由发挥，平台不限制你的能力。

## 1. 目录约定

```text
<项目根>/
  workspace/              # 唯一可写目录，你的 cwd
    index.html            # HyperFrames 入口
    AGENTS.md             # 项目约定，先读
    hyperframes.json
    vendor/gsap.min.js    # 已提供本地 GSAP
    assets/               # 放你新增的图片、音视频、字体等
    credits.json          # 实际使用的素材 ID，动效、字体和音效保留许可信息
    variables.json        # 用户可调参数的覆盖值
    notes/                # 脚本、分镜、过程说明
    submissions/          # 新创作/改编的可复用动效
  materials/              # 平台只读素材，不要修改
    catalog.json          # 完整索引
    README.md
    motions/formal/<id>/  # 正式动效（可直接使用）
    motions/candidate/<id>/# 候选动效（仅参考，不能直接进成片）
    fonts/ fonts.json
    sounds/ sounds.json
    bgm/ bgm.json          # 曲目、音频与可能的 *.analysis.json 信号分析
    styles.json
    references/           # 优秀视频集元数据与分析
  reference/              # 当前项目的参考视频分析（若有）
    analysis.json / analysis.md / meta.json / frames/
```

## 2. 创作流程

1. 先读 `workspace/AGENTS.md`、`../materials/README.md` 和 `../reference/analysis.md`（若存在）。
2. 用 `../materials/catalog.json` 或平台 CLI 检索素材。工作台启动的 Agent 可通过 `PMH_ROOT` 定位仓库，在独立终端运行时将它设为仓库的绝对路径。
   ```bash
   PMH="$PMH_ROOT/cli/pmh.py"
   python3 "$PMH" motion-search "大字冲击入场" --status adopted --limit 8 --compact
   python3 "$PMH" motion-search "故障转场" --status candidate --limit 8 --compact
   python3 "$PMH" style-search "暗场 橙红 高对比" --limit 8 --compact
   python3 "$PMH" font-search "粗窄体 标题" --limit 8 --compact
   python3 "$PMH" sound-search "冲击 爆点" --scope local --limit 8 --compact
   python3 "$PMH" reference-search "产品发布" --limit 5
   ```
   也可以直接读取 `../materials/motions/formal/<id>/motion.json`、`../materials/fonts.json` 等文件。
3. 在 `workspace/index.html` 写 HyperFrames 合成；需要拆文件时放 `compositions/` 并在 `index.html` 通过 `data-composition-src` 挂载。
4. 用本地 HyperFrames CLI 自检。项目中的 `AGENTS.md` 也列出了可执行文件的路径。
   ```bash
   HF="$PMH_ROOT/hf-worker/node_modules/.bin/hyperframes"
   "$HF" lint
   "$HF" check
   "$HF" snapshot --at 0,2,5 --out /tmp/pmh-snap
   ```
   改动完成后直接回复用户你做了什么、关键帧/预览里看什么；平台会自动快照并触发关键帧抽取。
5. 成片渲染由平台界面/API 触发，你不需要自行导出最终 MP4。

## 3. HyperFrames 硬性契约

- 根节点必须有 `data-composition-id`、`data-start`、`data-duration`、`data-width`、`data-height`、`data-fps`。
- 遵循本轮工作台视频规格和只读 `../project.json` 的 `videoSpec`，保持画布尺寸、帧率和固定时长。智能时长（`durationMode: auto`）由你根据目标、旁白和节奏决定，初始模板时长仅供预览。把实际秒数写在根节点，同步调整分镜、动画时间线和音轨。
- 每个可见片段带 `class="clip"` 以及 `id`、`data-start`、`data-duration`、`data-track-index`。
- 动画时间线必须 `paused: true`，并注册到 `window.__timelines["<composition-id>"]`。
- 不使用 `Date.now()`、`requestAnimationFrame`、未设种子的随机数；渲染期间不联网取资源。本地资源放 `assets/` 或 `vendor/`。
- 中文字体优先从 `../materials/fonts/` 复制需要的本地 woff2 到 assets/，用 `@font-face` 引入；系统字体做回退。

## 4. 素材使用规则

- **正式动效**（`../materials/motions/formal/`）可直接使用：可参考其源码、参数和预览，或把预渲染片段放到 `assets/` 中作为视频层。
- **候选动效**（`../materials/motions/candidate/`）只读参考：可以看预览、元数据、说明，学习后自己重写；**不能把候选预览片段直接放进成片**。改编时在 `submissions/<motion_id>/motion.json` 中写 `derivedFrom` 指向候选 id，验收后转正的是你的新动效。
- **背景音乐** 工作台背景音乐库中的所有曲目均可直接用于项目，包括待入库的生成音乐。优先使用用户指定的曲目，否则结合内容、标签与曲库已有分析从库中选曲。按 `../materials/bgm.json` 中该曲目的 `analysisStatus` 与 `analysisFile` 使用分析：状态为 `ready` 时直接读取并复用其中的 BPM、拍点、强拍、分段、重音、停顿与响度，不重复分析整首音乐，只对本次实际截取的片段补做必要核验；缺失或不是 `ready` 时，可在工作区内临时分析并记录到 `notes/`，同时提示用户可到背景音乐详情点击“分析音乐”保存。再按 `file` 在 `../materials/bgm/` 找到音源，复制所需文件到 `assets/` 再编辑。只需在 `credits.json` 的 `bgm` 中登记素材 ID，无需补填 license 或再次确认。不要因缺少许可字段改为自行作曲。此规则仅适用于平台背景音乐库。
- **素材登记** 使用后把素材 ID 写进 `workspace/credits.json`。
  ```json
  {"motions": ["effects:stat-slam"], "fonts": ["remocn-font-anton"], "sounds": ["local:..."], "bgm": ["bgm:..."]}
  ```
  引用不存在的 id、把候选 id 直接写进成片 credits 都会导致验收失败。
- **参考视频**：只提炼构图、配色、字体层级、节奏和转场意图；不要复制参考帧/原片文件到 `assets/`，不要照搬文案、音轨或逐镜头复刻。平台会在验收时校验文件哈希。

## 5. 变量、过程产物与提交

- **变量**：在 `index.html` 根节点用 `data-composition-variables='[{"id":"title","type":"string","label":"主标题","default":"..."}]'` 声明；脚本里用 `window.__hyperframes.getVariables()` 读取。用户改过的值会写进 `variables.json`，渲染时作为覆盖值传入。
- **过程说明**：脚本、分镜、设计理由写到 `notes/`（markdown），方便用户和下一轮对话回看。
- **新动效提交**：`workspace/submissions/<motion_id>/` 放 `motion.json`（`id`、`title`、`category`、`summary`、`durationSeconds`、`license`、`derivedFrom`、`tags`）和可运行的 `index.html`（及所需资源）。在 credits.json 的 motions 中登记本次使用的提交 ID。平台只检查登记的动效，入口文件必须存在且 lint 通过才能转正。

## 6. 禁止事项

- 不要调用 `work-publish`、不要调用平台审批/发布接口、不要把候选动效转正；这些只能由用户在平台界面确认。
- 不要修改 `../materials/`、`../reference/`、`../snapshots/`、`../renders/`。
- 不要删除或改写 `workspace/AGENTS.md`、`credits.json`、`variables.json` 的既有约定。

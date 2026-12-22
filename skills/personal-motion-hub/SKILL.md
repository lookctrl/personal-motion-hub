---
name: personal-motion-hub
description: 使用本地 Personal Motion Hub 工作台为 VibeMotion 视频检索动效素材、视觉风格与配色、字体、音效，查找并抽帧查看参考视频，或在用户明确确认满意后把成片发布到“已上作品集”。
---

# Personal Motion Hub

本技能连接本机 `http://127.0.0.1:4780` 的个人动效库。它只服务本地单人工作流，所有查询、文件和调用记录都留在本机。

CLI 路径：

```bash
PMH="python3 /Users/look/PycharmProjects/vibemotion/personal-motion-hub/cli/pmh.py"
```

先检查服务：

```bash
$PMH health
```

若无法连接，先启动本机服务（`./scripts/start.sh`），不要绕过本地库直接调用外部素材网站。

## 1. 做视频前检索素材

### 动效素材

```bash
$PMH motion-search "开头用大字逐字砸入画面，随后卡片快速翻面" --status adopted --limit 8 --compact
```

- 默认只查 `adopted` 正式库。返回的 `id`、`summary`、`useFor`、`avoidFor`、时长、预览和本地源码状态都可直接用于选型。
- 正式库为空或没有合适候选时，用 `--status all` 查候选池，向用户说明推荐哪个候选以及为什么，并请用户明确同意后再执行 `$PMH motion-adopt "<id>"`。不要自行把候选批量转正。
- 使用前可运行 `$PMH motion-show "<id>"` 查看完整字段。新来源 `effects:*`（视频特效）与 `shots:*`（讲解镜头）会返回 `prompt`（设计与复用要点）、`instructions`、`params`、`files`、`width`/`height`；`effects` 为图表、图解、文字特效、转场、画面风格、3D、社媒等 Remotion 组件，`shots` 为中文讲解镜头（口播、B-roll、字幕、数据展示等）。
- 引用动效时记录来源和许可：Remocn 为 MIT；video-shotcraft 为 Apache-2.0；`effects` 为 MIT（Vivek Agarwal）；`shots` 为 MIT（Vibe Motion contributors），均经 `Jiangdaolai/jxd-vibemotion-library` 转存。实际渲染还需遵守 Remotion 的许可条款。

### 视觉风格与配色

```bash
$PMH style-search "录像带 扫描线 故障" --limit 8 --compact
$PMH style-search "橙色 绿色 饮料海报" --group palette --limit 8 --compact
$PMH style-show atlas-film-grain
```

- `style-search` 同时检索两类：`group=atlas` 是 Atlas of Visual Effects 参考图谱（影像史 1840s–2020s 与计算图像，共 504 条），每条带本机缓存的 `posterUrl`、`summary`、`prompt`（画面风格提示词）；`group=palette` 是 22 条配色与主题（三色配色、界面配色、主题令牌），带 `tokens`、`palette` 与可复制的 `sourceText`。
- 选风格时先读 `summary`、`prompt`、`titleZh`，配色可直接取色号或令牌注入自己的设计；不要原样搬运图谱图片。图谱说明、图片与提示词来自公开只读接口，版权归各条目署名方（`style-show` 返回 `attribution` 与 `detail.sources`）；配色/主题中 `origin=effects` 为 MIT，其余为江小道库非商业许可。
- 中文描述可直接检索（如“胶片颗粒”“半调网点 印刷”“赛博 霓虹”），底层为本机向量加关键词混合排序；分数只用于排序，仍需看说明与预览判断。

### 字体

```bash
$PMH font-search "窄体标题" --limit 8 --compact
$PMH font-show remocn-font-anton
```

- 77 条字体：74 款随附 woff2 字形（`kind=bundled`，来自 Google Fonts，经 `@remotion/google-fonts` 分发，`call.module` 与 `call.fontFamily` 可直接用于 Remotion 调用），3 款系统字体（`kind=system`，需本机已安装）。用 `--kind bundled` 只看可预览字形。
- 许可按开放字体许可记录，原文见 `$PMH font-show` 返回的 `licenseUrl`；系统字体未随库分发，用于商业成片前确认本机授权。

### 音效

```bash
$PMH sound-search "快门" --scope local --limit 10 --compact
$PMH sound-search "level up" --scope all --limit 10 --compact
$PMH sound-show "local:ede8929f4e1d67d4803a"
```

- `scope=local` 有 160 条本地可试听音效，返回的 `fileUrl` 是本机 mp3/ogg 地址，可直接用于配音或剪辑；`--category transition|ui|data|impact|text|camera|light|paper|film|mech|fluid|scifi|counter|glass|crowd|riser` 按材质/动作筛选；中文、英文都可以搜（如“快门”“转场”“打字机”“界面提示”“倒带”）。
- `scope=online` 有 850 条外站索引（Freesound、Mixkit、Kenney、Pixabay），只保存来源页、许可与部分试听链接，音频不随本库分发；`--origin freesound|mixkit|kenney|pixabay` 筛选。
- 许可必须带到成片记录：Mixkit 条目按 Mixkit 条款；`CC0` 免署名；`CC BY` 需按条目署名；Pixabay 按原站内容许可；标记「待核验」的 5 条本地音效出处不明，商用前先确认。**这个库只有音效与提示音，没有成体系的背景音乐（BGM）**，不要把音效当配乐使用。

## 2. 使用与查看参考视频

“优秀视频集”是供你在制作时参考的素材库，不是可直接搬运进成片的素材。

```bash
$PMH reference-search "电影感 大字 开场" --limit 10
$PMH reference-show 12
$PMH reference-frames 12 --count 6
$PMH reference-frames 12 --timestamps 0.5,1.5,3.0,5.0
```

- `reference-frames` 返回真实本地图片路径 `frames[].path` 与访问 URL，请直接查看这些参考帧，学习构图、字体层级、运镜、节奏和转场意图。
- 不要声称看过未抽取或未查看的帧。需要理解整段节奏时，可多次抽取关键时间点或读取用户已写的标签与笔记。
- 参考视频有独立版权。不要整段复刻、去水印搬运或直接把它作为生成模型输入或成片素材；应提炼抽象手法并重新设计。
- 如用户给了新链接，可调用 `$PMH reference-download --text "分享文本或链接"`，再用 `$PMH jobs` 查看进度。

## 3. 发布满意作品到“已上作品集”

这是需要用户明确同意的操作。只有在用户已经看过成片、明确表示满意并同意收录后，才能调用。AI 自检通过不等于用户满意；绝不能在用户未确认时自行添加 `--confirmed-by-user`。

用户确认后执行：

```bash
$PMH work-publish \
  --file "/abs/path/to/final.mp4" \
  --title "作品标题" \
  --description "作品说明" \
  --tags "发布片,产品演示" \
  --project "项目名" \
  --tools "Remotion,Codex" \
  --models "使用的模型" \
  --project-path "/abs/path/to/project" \
  --motion-id "effects:glitch-text" \
  --confirmed-by-user
```

- `--motion-id` 可重复，记录本次实际使用过的动效素材 ID，便于以后统计哪些素材产出过满意作品。
- 必须传最终成片路径，而不是草稿、样片或未验收版本。Skill 会把原片复制进受管存储并生成封面与代理预览，所以原工程移动后也不影响。
- 描述、标签、工具、模型、脚本或提示词没有信息时可以省略，不要编造。
- 发布后返回 `id`、`title`、`originalUrl`、`publishedBy` 等信息。把入库结果告诉用户，可用 `$PMH work-list` 核对。

## 输出原则

- CLI 标准输出是 JSON。向用户汇报时提炼候选名称、适用原因、时长、来源和下一步，不要把整段 JSON 原样倾倒给用户。
- 把检索到的素材、参考视频、参考帧和最终作品当作工作材料；不确定时先看预览或参考帧，再决定是否采用。
- 组合建议：先用 `motion-search` 定动作，再用 `style-search` 定画面风格/配色，`font-search` 定标题与字幕字体，`sound-search` 为转场、UI、数据与文字动效配本地音效。

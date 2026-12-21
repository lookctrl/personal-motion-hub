---
name: personal-motion-hub
description: 使用本地 Personal Motion Hub 工作台为 VibeMotion 视频检索动效素材、查找并抽帧查看参考视频，或在用户明确确认满意后把成片发布到“已上作品集”。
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

若无法连接，先启动本机服务，不要绕过本地库直接调用外部素材网站。

## 1. 做视频前检索动效

当你要为分镜、字幕、图表、UI 演示、转场、背景或片头片尾选择动效时：

```bash
$PMH motion-search "开头用大字逐字砸入画面，随后卡片快速翻面" --status adopted --limit 8 --compact
```

- 默认只查 `adopted` 正式库。返回的 `id`、`summary`、`useFor`、`avoidFor`、时长、预览和本地源码状态都可直接用于选型。
- 正式库为空或没有合适候选时，用 `--status all` 查候选池，向用户说明推荐哪个候选以及为什么，并请用户明确同意后再执行 `$PMH motion-adopt "<id>"`。不要自行把候选批量转正。
- 使用前可运行 `$PMH motion-show "<id>"` 查看完整字段。已收录素材的 `adoption.localDir` 是本地固定目录，`adoption.files` 是固定到本地的源码文件。
- 引用动效时记录来源和许可：Remocn 为 MIT；video-shotcraft 为 Apache-2.0；实际渲染还需遵守 Remotion 的许可条款。
- 中文描述可以直接检索；底层会结合本机向量召回、关键词与结构化过滤。分数只用于排序，仍需读 `useFor`、`avoidFor` 和预览判断是否真的合适。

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
  --motion-id "remocn:soft-blur-in" \
  --confirmed-by-user
```

- `--motion-id` 可重复，记录本次实际使用过的动效素材 ID，便于以后统计哪些素材产出过满意作品。
- 必须传最终成片路径，而不是草稿、样片或未验收版本。Skill 会把原片复制进受管存储并生成封面与代理预览，所以原工程移动后也不影响。
- 描述、标签、工具、模型、脚本或提示词没有信息时可以省略，不要编造。
- 发布后返回 `id`、`title`、`originalUrl`、`publishedBy` 等信息。把入库结果告诉用户，可用 `$PMH work-list` 核对。

## 输出原则

- CLI 标准输出是 JSON。向用户汇报时提炼候选名称、适用原因、时长、来源和下一步，不要把整段 JSON 原样倾倒给用户。
- 把检索到的素材、参考视频、参考帧和最终作品当作工作材料；不确定时先看预览或参考帧，再决定是否采用。

# VibeMotion Personal Hub

本地单人的动效素材与作品工作台，为 AI 制作 VibeMotion 视频提供可检索、可预览、可复用的私有素材库：动效、视觉风格与配色、字体、音效、参考视频和已确认作品。

## 已实现

- **工作台总览**：素材索引、正式库、视觉风格、字体、音效、优秀视频集、已上作品集统计，近 7 天动态、来源分布、最近活动与 Agent 接口状态。
- **动效素材库**：已索引 1,319 条素材：Remocn 925、video-shotcraft 150、视频特效 `effects` 181、讲解镜头 `shots` 63。支持按来源/分类/气质筛选、关键词与中文自然语言语义检索、悬停/封面预览、查看详情与设计要点提示词、按需收录到本地正式库（固定源码/说明/许可）。每条素材带 `runnable / reference_only / incompatible` 运行审计状态；候选素材默认只作参考，可在详情页运行 2 秒 Remotion 冒烟渲染。素材如果具有自包含的 Remotion 组件入口，冒烟成功后使用 `native` 模式直接渲染原 TSX 组件；高价值但源码依赖不完整的动作由内置原生适配器承接并读取当前脚本动态渲染，其余情况回退到 `recipe` 模式。候选的 native/recipe 适配冒烟通过且用户最终确认成片后，最终验收事务会尝试把候选素材自动转正并关联到作品。
- **视觉风格**：526 条。504 条 Atlas of Visual Effects 参考图谱（影像史 1840s–2020s + 计算图像 8 组）带本机缓存的海报、说明、术语、署名与画面提示词；22 条配色与主题（三色配色、界面配色、主题令牌、模板风格）带色号、`tokens` 与可复制源码，卡片直接渲染色板。
- **字体**：77 款。74 款随附 woff2 字形（Google Fonts，经 `@remotion/google-fonts`）在页面内即时预览字形，3 款本机字体给出调用配置；详情提供 Remotion 模块名与许可。
- **音效**：1,010 条。160 条本地可试听音效（转场、界面、数据、冲击、文字、镜头、光效、纸张、胶片、机械、流体、科幻等 16 类）保存在本机并可播放；850 条外站索引（Freesound、Mixkit、Kenney、Pixabay）保留来源、作者与许可。该来源只有音效与提示音，没有成体系的背景音乐。
- **背景音乐** 支持上传、链接导入、试听、编辑和删除。点击曲目可查看及复制本地路径。库内曲目均可直接用于项目。在 `credits.json` 的 `bgm` 中登记实际使用的素材 ID 即可。AI 生成的待收录音乐在成片验收后自动入库。
- **优秀视频集** 支持分享链接下载、Cookie、抽帧与本地风格分析。新作品可以选用链接、收藏视频或上传的参考视频。已保存的分析保留供查阅。
- **已上作品集**：初始为空。仅通过手动上传或发布 Skill 加入经用户确认满意的作品；原片复制进受管存储，生成封面、代理预览、SHA-256，并关联使用的动效素材 ID。
- **Agent 接入**：`cli/pmh.py` + `skills/personal-motion-hub/SKILL.md`。Agent 可以检索动效、视觉风格与配色、字体、音效，检索参考视频、抽帧查看参考图；发布作品必须先得到用户明确确认。
- **动效工作台** 在 [工作台](http://127.0.0.1:4780/studio) 输入需求并添加文件，或先建空项目。左上角的「新建创作」和「历史」用于开启或切换会话。独立项目可以同时运行。中间为本机 Codex 对话，右侧预览面板可以拖动调整宽度、收起或全屏。面板可以切换预览、产物、署名、变量和版本。
- **项目与版本** 每个项目以 `workspace/index.html` 为入口，变量保存在 `variables.json`。快照按内容去重，恢复时追加新版本。预览和成片都使用该版本的工程副本。旧项目在 `/studio-legacy` 只读归档，转换会生成可继续修改的起始工程，保留原项目。
- **本地 Agent** 工作台使用 Codex app-server，继承本机环境、技能和 MCP。每项目使用独立会话，进程重启后尝试恢复。自动模式使用工作区沙箱，按需审批模式支持逐次或会话授权，完全访问需要显式开启。
- **设置中心** 工作区可修改项目根目录、检查预览服务、安装或更新技能。Agent 接入支持新增、编辑和启用本机 Codex App Server 连接，音乐生成和下载设置独立保留。
- **验收** 查看当前版本的正式成片并明确勾选后才能收录。系统核验版本、文件哈希、参考素材和署名。实际署名的提交动效通过 lint 后转正，署名的待收录生成音乐一并入库。再次验收会更新同一个作品，保留历史版本。
- **界面**：左侧固定导航（工作台总览、动效工作台、动效素材库、视觉风格、字体、音效、背景音乐、已上作品集、优秀视频集），沿用胶囊搜索、弹性标签、加载骨架与抽屉详情；设置入口固定在左下角个人中心；浅色 / 深色 / 跟随系统三态切换位于左下角；桌面与移动端响应式。

## 启动

环境：macOS，Python 3.11+，Node.js 20+，pnpm，FFmpeg / ffprobe。

```bash
cd personal-motion-hub
./scripts/start.sh
```

浏览器打开 <http://127.0.0.1:4780>。服务只监听本机回环地址，不做鉴权，不要暴露到公网。

如果 `.venv` 或 `web/dist` 缺失，启动脚本会安装依赖并构建前端。
启动脚本会安装 `hf-worker/` 的 HyperFrames CLI 和播放器依赖，保留 `renderer/` 供原有动效预渲染。后台常驻可使用：

```bash
./scripts/service.sh start
./scripts/service.sh status
./scripts/service.sh restart
./scripts/service.sh stop
```

开发时保持工作台运行，用以下命令监听前端文件并自动构建。刷新原页面即可查看修改。

```bash
cd web && pnpm dev
```

## Agent Skill

可在设置中心安装工作区技能。安装位置沿用本机客户端的技能目录和共享技能目录。使用标准 Codex 时，两个路径如下。

```text
~/.codex/skills/personal-motion-hub/SKILL.md
~/.agents/skills/personal-motion-hub/SKILL.md
```

项目内源文件位于 `skills/personal-motion-hub/SKILL.md`。常用命令：

```bash
python3 cli/pmh.py health
python3 cli/pmh.py motion-search "文字从模糊变清晰并向上飘入" --status all --limit 8 --compact
python3 cli/pmh.py motion-show "remocn:soft-blur-in"
python3 cli/pmh.py studio-create --prompt "做一条 15 秒品牌发布动效，突出本地、可复现和可检查" --width 1920 --height 1080 --duration 15
python3 cli/pmh.py studio-list
python3 cli/pmh.py studio-render "<project-id>" --wait
python3 cli/pmh.py style-search "录像带 扫描线 故障" --limit 8 --compact
python3 cli/pmh.py style-show atlas-film-grain
python3 cli/pmh.py font-search "窄体标题" --limit 8 --compact
python3 cli/pmh.py sound-search "快门" --scope local --limit 8 --compact
python3 cli/pmh.py reference-search "开场 大字 电影感"
python3 cli/pmh.py reference-frames 1 --count 6
python3 cli/pmh.py work-list
```

### 对话与精修

- Enter 发送，Shift + Enter 换行。运行中 Enter 排队，⌘ / Ctrl + Enter 立即补充到本轮。排队消息可以编辑和删除。当前回合成功后按顺序继续，停止或失败时保留队列。
- 工作台不限制单轮运行时长。等待模型或工具输出期间也可点「停止本轮」。任务结束并保存进度后才开始计算空闲时间。旧版因一小时上限中断的最后一轮可点击「继续任务」，沿用原项目和已保存的进度。
- 发送后立即显示消息。建项、准备素材、上传附件和等待模型回复时，对话区显示当前进度。预览标有「初始模板」时，创作内容还没有替换默认标题页。
- 消息下方显示本地发送时间和复制按钮。排队消息保留入队时间，等待排队的时间不计入执行耗时。任务结束后，点击最终回复上方的「用时」可展开进度说明、命令、工具调用和文件改动。耗时精确到秒，优先采用 Codex 报告的执行时长。悬停在消息时间上可查看完整日期和秒数。
- 模型断流时，工作台在同一行显示重连次数。重试耗尽后，点击「重新连接并继续」会在原项目内重建 Codex 会话，带上最近的对话摘要和上一轮附件。也可以直接发送新要求。工作台不会自动重发失败的任务，未改动文件的断流不会新增版本。
- 在对话框用左下角加号添加文件，或拖入、粘贴素材。输入 `@` 引用项目文件。Codex 按当前工作区和可用技能自主选择工具。点击容量环可查看用量和发起上下文压缩。
- 「产物」展示当前版本的渲染结果、工作区文件和关键帧。可按类型筛选或搜索文件名和路径，点击文件预览，点击加号引用到对话中。工作区列表在创作时每 3 秒更新，即使本轮中断，已写入的文件仍会显示。
- 图片、文件可粘贴或拖入草稿。点选预览会附带标记截帧、时间和坐标。产物面板可引用关键帧。版本面板可比较文本差异和同一秒的画面。
- Codex 中的新消息保留用户原文。工作台通过 `developerInstructions` 设置固定工程规则，通过 `additionalContext` 分别传递创作分类、制作阶段、视频规格和当前版本。设置未变化时沿用已有上下文。恢复、分支或重建会话时同步当前设置，旧聊天记录保持原样。
- 立即补充沿用本轮已确定的分类和规格，排队消息在开始执行时读取最新设置。附件路径、批注和恢复摘要单独作为参考资料传递，图片仍作为图片输入。
- 对话支持 Markdown、执行进度、命令输出、变更、用量、提问和 MCP 请求。WebSocket 复用工作台端口，断线按事件编号补读。
- 点击已完成回复下的分支按钮，复制对应版本的工程。首次发送时请求 `thread/fork`。恢复版本只更改工程并追加版本，不删除对话。

### 创作环境

工作台使用「设置 → Agent 接入」中启用的本机 Codex 程序和配置目录。改动在下一轮启动时生效，已开始的回合使用原连接。切换配置目录时，原会话如无法恢复，会基于现有工作区开始新会话。

程序和配置目录可以分别指定。留空时，工作台沿用本机的 Codex 客户端和配置目录。程序可通过 `PMH_CODEX_APP_SERVER_BIN` 或 `PMH_CODEX_BIN` 指定，配置目录可通过 `PMH_CODEX_HOME` 或 `CODEX_HOME` 指定。设置页显示实际使用的路径。

项目默认保存在仓库同级的 `projects/` 目录，可用设置中心或 `PMH_PROJECTS_ROOT` 配置。主站与预览共用 `4780`。主站使用 `127.0.0.1`，预览 iframe 使用 `localhost` 保持浏览器来源隔离。HyperFrames 进程通过私有 Unix 套接字通信。

CLI 的 `studio-create` 创建起始工程，后续在工作台对话或修改变量后渲染。旧版的 `studio-replan` 和结构化配方参数已停用。用 `studio-legacy` 列出旧项目，用 `studio-convert <id>` 生成新项目。

「历史」分为「最近」和「已归档」，都支持搜索标题、需求和回复。点击对话右侧的「归档」即可收起空闲对话，保留消息、文件、版本和原有时间。归档后可只读查看，在列表或对话内点「恢复」即可继续。运行中、渲染中、等待回复或有排队消息时，需先处理完再归档。旧版 Studio 对话仍只读展示。

不同工作区分别启动 Codex App Server 并保存独立 thread，切换会话不打断正在进行的工作。新会话从工作区沙箱的自动模式开始，旧会话沿用项目权限。点击输入框中的模型名称调节推理强度，点击视频规格可选择画幅、分辨率、帧率和时长。通用创作默认固定 10 秒，开启智能时长后可在 2–300 秒内决定。工作台为每个版本保存规格，渲染前检查工程，渲染后核对 MP4。

「Vibe 知识大赏」V8 默认使用智能时长，完整成片为 **120–300 秒**。需要制作更短的视频时，可在「视频规格」选择固定时长（2–300 秒）。样片只预览前 12 秒，短于 12 秒的固定项目预览全长。根节点 `data-duration` 始终填写预计完整片长。旧成片和历史提示词保留原样，按当前分类重新渲染时执行当前时长规则。

新片从六种开场方式中构思三个方案，选一个制作。用核心物件或模型串联镜头，逐句安排字幕和演示动作，先查证真实结构，再设计景别、动作与转场。默认只在样片完成后等待一次确认，也可明确要求直接成片。文案、分镜、来源与视听自检记录放在项目的 `notes/`。

新渲染的「Vibe 知识大赏」正式 MP4 会在后台做视听检查。「产物」面板显示音频峰值和可复查的时间段。近黑画面达到 0.5 秒、画面静止达到 5 秒或静音达到 1.5 秒时，点击时间段可定位回看。这些提示供审片参考，不拦截下载或收录。

### V8 分镜与审片

进入 Vibe 项目，在右侧「分镜」面板查看本版或切换历史版本。点击引用、试做等操作只会生成草稿。发送前仍可编辑。工作台不会自动对外发布或读取社交平台账号。

- **时间线** 从 `notes/storyboard.json` 读取镜头、依据、声音、视觉连续性和复查位置，也识别 `notes/镜头时间表.json`、`notes/分镜.json`。旧工程会尝试使用帧号数组、HTML 字幕、SRT 或片段标记。选择镜头可定位到复查帧、逐帧查看、循环、静音或按手机宽度查看。隐藏字幕仅作用于独立标记的字幕层。版本对照优先按同一镜头 ID 对齐。可下载时间表对应的 SRT。
- **试做** 查看开场候选和难点镜头。没有媒体的开场采用抽象节奏草图。可预览和下载同条件对照、局部与整体、数量换算、遮挡揭晓四种动作示例。[制作说明](web/public/vibe/guide.md)、[时间表示例](web/public/vibe/storyboard.example.json) 与 [组件](web/public/vibe/motion.js) 在新建或开始下一轮时放入 `../materials/vibe/`。
- **检查** 在样片范围或整片运行 HyperFrames 检查，列出未运行项与具体问题。结合首尾、难点及结果抽样，分别至多取 8 或 12 帧。确认样片后，未完成的镜头、明显缺少画面的尾段、未注明原因的大段尾部冻结和工程运行错误会阻止正式渲染。可在分镜中重新检查。后续工作在同一工程继续，无需重复确认。数值校验只检查声明的运算，仍需核实资料、实际呈现和听感。
- **复盘** 手动填写发布指标和流失秒数，按项目、版本、平台和统计窗口去重，缺失值留空。可定位回看本版对应的镜头。只有主动填写的经验会显示在其他项目复盘面板中，可选择引用到草稿。原始评论和第三方账号信息无需录入。

AI 背景音乐在 `/settings → AI 音乐` 中配置通用生成 Endpoint。请求体包含 `model`、`prompt`、`duration`、`duration_seconds` 和 `response_format`；接口可直接返回音频流，也可返回 `audio_url` / `url`、`audio_base64` / `b64_json`，适配常见音乐生成服务。环境变量：

```bash
export PMH_MUSIC_ENDPOINT="https://your-endpoint/v1/music/generations"
export PMH_MUSIC_MODEL="your-music-model"
export PMH_MUSIC_API_KEY="..."
```

常用接口

```text
GET/POST /api/workspaces
GET/PUT  /api/workspaces/settings
GET/PATCH /api/workspaces/{id}
POST     /api/workspaces/{id}/turns
GET      /api/workspaces/{id}/events?after=0
GET      /api/workspaces/{id}/files
GET      /api/workspaces/{id}/file?path=notes/README.md&text=true
PUT      /api/workspaces/{id}/variables
POST     /api/workspaces/{id}/revisions/{revisionId}/restore
GET/POST /api/workspaces/{id}/render
GET      /api/studio/legacy/projects
POST     /api/workspaces/convert/{id}
GET  /api/settings
GET  /api/workspaces/history?q=&archived=false
GET  /api/workspaces/agent
POST /api/workspaces/agent/connections
PUT  /api/workspaces/agent/connections/{id}
POST /api/workspaces/agent/connections/{id}/activate
POST /api/motions/{motionId}/runtime-audit
POST /api/motions/{motionId}/smoke-render
GET  /api/bgm
POST /api/bgm/upload
POST /api/bgm/url
```

### MCP Server

在仓库根目录运行 `pwd` 获取绝对路径，替换下方的 `<仓库根目录>` 后配置本地 stdio MCP Server。

```text
command: <仓库根目录>/scripts/pmh-mcp.sh
transport: stdio
```

支持搜索动效、风格、字体、音效和 BGM，运行素材审计与冒烟渲染，下载/分析参考视频，创建与渲染动效项目，以及查询项目和作品。MCP Server 只调用 Hub 自身 HTTP 领域 API，不直接读写 SQLite，也不提供删除、发布或其他未列入白名单的工具；“确认满意并收录作品”只能由用户在网页最终验收弹窗中触发。

### 发布满意作品

只有用户已经看过成片并明确表示满意、同意入库后，Agent 才能调用：

```bash
python3 cli/pmh.py work-publish \
  --file "/abs/path/to/final.mp4" \
  --title "作品标题" \
  --description "作品说明" \
  --tags "发布片,产品演示" \
  --tools "Remotion,Codex" \
  --motion-id "remocn:soft-blur-in" \
  --confirmed-by-user
```

不带 `--confirmed-by-user` 时 CLI 会直接拒绝。服务端 `/api/works/publish` 同样要求 `confirmedByUser: true`。网页右上角“添加作品”是另一条手动入口。

## 数据来源与许可

- **Remocn**：<https://github.com/Remocn/remocn>，MIT，pin 到 commit `7a7e03f67858f1959d5d404eada792ccca212bd1`。当前索引 825 个公开说明的组件和 100 个动画图标，共 925 条。候选缩略图为 Remocn 文档 OG 图的本地压缩 WebP；正式收录时从 `https://remocn.dev/r/<name>.json` 拉取源码 artifact 并解析缓存直接 registry 依赖。
- **video-shotcraft**：<https://github.com/Vincentwei1021/video-shotcraft>，Apache-2.0，pin 到 commit `71d8bb7baa8c06a1bf74e2b6b6ce25169f314dc1`。124 张镜头卡展开为 150 个风格变体；本地保存 150 个 MP4 预览、150 张封面以及卡片元数据；收录时固定中文配方 Markdown 和对应 Remotion TSX 源码。
- **江小道动效素材库（jxd-vibemotion-library）**：<https://github.com/Jiangdaolai/jxd-vibemotion-library>，版本 1.2.0，pin 到 commit `70f48f9f8450033a62f0a51d725248e14d52a85f`。项目自身原创内容采用[非商业使用许可](https://github.com/Jiangdaolai/jxd-vibemotion-library/blob/70f48f9f8450033a62f0a51d725248e14d52a85f/LICENSE)，第三方内容沿用各自许可（见[THIRD_PARTY.md](https://github.com/Jiangdaolai/jxd-vibemotion-library/blob/70f48f9f8450033a62f0a51d725248e14d52a85f/THIRD_PARTY.md)）。本平台只导入以下四类：
  - **视频特效 `effects`**：181 个 Remotion 特效组件（MIT，Vivek Agarwal），保留封面、分类、标签、`prompt` 设计要点、`params`/`files` 与许可证；收录时把 TSX 与 `meta.ts` 固定到正式库。
  - **讲解镜头 `shots`**：63 个讲解镜头（MIT，Bingo and Vibe Motion contributors），来自 `remotion-code-motion-explainer` 的 shot library；收录时固定对应 TSX 与许可证。
  - **视觉风格**：504 条 Atlas of Visual Effects 图谱条目 + 22 条配色主题。图谱的海报、说明与提示词通过 <https://atlas.letz.ai> 公开只读接口首次拉取并缓存在 `data/upstream/jxd/atlas/`；每条保留 `attribution`（图片/资料署名）与原文链接，版权归原署名方，仅作个人参考，不要再分发或直接当素材搬运。22 条配色主题中 `effects` 主题为 MIT，`user`/`studio` 条目为江小道库非商业许可。
  - **字体**：74 款随附 woff2（Google Fonts，开放字体许可，原文见 `licenses/fonts.txt`）+ 3 款系统字体条目（微软雅黑、宋体、JetBrains Mono，未随库分发，需本机已安装）。
  - **音效**：160 条本地音频（Mixkit、CC0、CC BY 等，逐条记录 `license`/`licenseUrl`/`author`；其中 5 条标记「待核验」，商用前需确认）+ 850 条外站索引（Freesound、Mixkit、Kenney、Pixabay），后者只保存元数据、来源页与部分试听链接，不保存音频文件。**该来源没有背景音乐库。**
- **Remotion**：<https://github.com/remotion-dev/remotion>，采用自定义许可。个人、非营利组织、不超过 3 名员工的营利组织可免费使用；大型营利组织商业使用需 Company License。实际把组件用于商业成片时请核对 Remotion 及上游素材条款。
- 本仓库只把上述开源项目作为上游候选目录，不包含本地旧视频工程 `vibe-motion-cases` 的任何内容。

## 导入江小道素材库

`data/upstream/jxd/` 与数据库默认不入库。重建或换机时拉取上游快照后导入：

```bash
git clone --depth 1 https://github.com/Jiangdaolai/jxd-vibemotion-library.git /tmp/jxd-vibemotion-library
.venv/bin/python -m backend.import_jxd --source /tmp/jxd-vibemotion-library
```

- 首次运行会为 504 条 Atlas 图谱拉取说明、提示词与海报（公开只读接口，约 46MB），随后重建新增动效与视觉风格的本机语义向量；中断后重跑会复用已缓存文件。
- `--offline` 只用已缓存的 Atlas 资料；`--refresh-atlas` 强制刷新；`--no-vectors` 跳过语义向量；`--workers 6` 调整并发。
- 导入写入：`motions` 新增 `effects:*`/`shots:*`（候选池，不自动转正）；`styles` 526；`fonts` 77；`sounds` 1,010；`style_embeddings` 526。再次导入不会覆盖已收录动效的 `adopted` 状态。
- 固定到本机的文件：`data/upstream/jxd/posters/`（新动效与主题封面）、`fonts/`（woff2）、`sounds/`（本地音频）、`sources/`（可收录源码）、`atlas/`（图谱缓存）、`licenses/`（上游许可与署名原文）。

## 下载说明

- 下载器优先解析抖音官方分享页的 `_ROUTER_DATA` 并直接下载视频流；支持分享文本、短链、完整作品链接，以及个人记录页的 `?modal_id=<作品ID>` 链接，自动规范化为标准作品地址。`yt-dlp` 2026.12.12 作为 Cookie 增强和其他平台的通用兜底，一次可粘贴多条。
- 遇到分享页不可用或受保护内容时，可在“优秀视频集 → Cookie 设置”选择粘贴 Cookie 或读取本机浏览器 Cookie。Cookie 文件保存于 `data/config/cookies.txt`，权限 600，不写入代码或数据库。
- 默认保存最高可用画质；下载后保留原片，另生成 720p/1280 宽 H.264+AAC 浏览器代理和封面图。不可解析的链接会在任务列表显示原因并可重试。
- 只用于下载你有权观看和研究的公开内容，不绕过私密、付费或访问限制；收集的参考视频用于学习构图、节奏和手法，不直接作为成片素材或整段复刻。

## 技术结构

```text
backend/
  app.py                    FastAPI 路由、静态文件与 SPA 托管
  config.py                本地数据目录、上游 pin 版本与路径
  db.py                    SQLite schema（motions、embeddings、styles、fonts、sounds、collected、works、jobs、activity）
  import_jxd.py            导入江小道素材库的 CLI
  services/
    workspace.py           项目、快照、预览、变量、渲染、收录与旧项目转换
    workspace_agent.py     app-server 会话、审批和取消
    workspace_chat.py      消息队列、附件、会话分支、事件推送与文件差异
    workspace_files.py     工作区产物列表、预览与下载的路径检查
    materials.py           项目只读素材目录
    hyperframes_worker.py  HyperFrames 侧车管理
    agent_studio.py        旧版会话与计划兼容代码
    agent_tools.py         站内 Agent 白名单素材检索工具与 Tool Loop 协议
    catalog_sync.py        Remocn / shotcraft 元数据、预览、源码同步
    embeddings.py          multilingual-e5-small ONNX 本机中文语义向量
    motions.py             混合检索、正式库收录、依赖缓存
    motion_selection.py    正式库优先选型、80 分质量评分、候选参考与运行审计
    motion_smoke.py        候选素材 2 秒 Remotion SceneGraph 冒烟渲染
    native_motion_runtime.py 原生 Remotion 组件静态审计、依赖闭包复制与按任务入口生成
    jxd_library.py         jxd 素材映射、Atlas 缓存、字体/音效/配色导入与风格向量
    library_assets.py      视觉风格、字体、音效检索与详情
    downloader.py          链接抽取、yt-dlp 下载队列、ffprobe/ffmpeg 入库
    collected.py           参考视频、标签笔记、参考帧抽取
    reference_analysis.py  参考链接下载、抽帧、本机抽象风格分析与标签
    works.py               满意作品发布、元数据、关联动效、受管存储
    background_music.py    背景音乐上传、链接下载、试听元数据、本地路径与删除
    music_generation.py     用户确认后的 AI 音乐生成与待验收入库
    platform_settings.py   工作区、Codex App Server 状态与音乐设置
    studio.py              动效项目、结构化计划、版本、配方选材和 MP4 导出
    media.py               ffprobe、cover、proxy、frame 处理
  providers/               本机模型发现、音乐配置及归档 Studio 实现
  mcp_server.py            本地 stdio MCP 领域工具服务器
web/                       React 19 + Vite + TypeScript + Lucide
hf-worker/                 HyperFrames 运行依赖
scripts/hf-sidecar.mjs     播放器、预览、关键帧和渲染进程
renderer/                  旧素材 Remotion 预渲染
cli/pmh.py                 Agent 用 CLI（标准库实现）
skills/personal-motion-hub/SKILL.md
data/                      本机数据库、模型、上游预览、正式库、创作项目与作品（默认 gitignore）
```

本机语义模型为 `Xenova/multilingual-e5-small` 的量化 ONNX（约 118MB），配合 `tokenizers==0.23.3` 与 `onnxruntime` CPU 推理。动效检索对中文查询做动作词扩展后按来源校准语义分数，再融合关键词与来源内 z-score，避免英文 Remocn 与中文 shotcraft 等文档分布互相压制；视觉风格使用同一模型对标题、中文名、分类、说明与提示词建立独立向量，并与关键词命中混排；字体与音效使用面向本机数据的中英文词表与分类检索。

## 界面动效

确认和输入统一用 `useActionDialog` 的 `confirmAction` 和 `requestText`。一般消息使用 `useToast`，不使用浏览器原生提示框。删除和权限变更要明确说明影响，默认聚焦取消。

新增页面和设置子页沿用 `MotionStagger` 或工作台的入场动画。新增下拉选择使用 `AnimatedSelect`、`PlatformSelect` 或 `MotionFilterDropdown`，自定义菜单使用 `revealMenu`。避免在滚动容器内通过向下平移选项制造额外溢出。系统开启减少动态效果时保留操作功能并跳过动画。

## 测试

```bash
.venv/bin/pytest -q
```

核心覆盖：链接抽取、Remocn 表格解析、中文检索质量、80 分质量门槛、原生适配与冒烟渲染、Provider Tool Loop、发布确认保护、中断事务恢复、作品与参考视频 API 流程，以及 jxd 四类素材映射、时长解析、风格/字体/音效 API 与语义检索契约。

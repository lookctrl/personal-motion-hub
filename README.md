# VibeMotion Personal Hub

本地单人的动效素材与作品工作台，为 AI 制作 VibeMotion 视频提供可检索、可预览、可复用的私有动效库。

## 已实现

- **工作台总览**：素材索引、正式库、优秀视频集、已上作品集统计，近 7 天动态、来源分布、最近活动与 Agent 接口状态。
- **动效素材库**：已索引 Remocn 与 video-shotcraft 共 1,075 条候选。支持结构化筛选、关键词与中文自然语言语义检索、视频悬停预览、查看详情、按需收录到本地正式库、移除正式库。
- **优秀视频集**：粘贴一条或多条抖音分享文本/链接，后台排队下载；支持本机 Cookie 设置、失败重试、标题/作者/时长/分辨率元数据、封面与浏览器代理预览、标签与借鉴点笔记、按需抽帧。
- **已上作品集**：初始为空。仅通过手动上传或发布 Skill 加入经用户确认满意的作品；原片复制进受管存储，生成封面、代理预览、SHA-256，并关联使用的动效素材 ID。
- **Agent 接入**：`cli/pmh.py` + `skills/personal-motion-hub/SKILL.md`。Agent 可以检索动效、检索参考视频、抽帧查看参考图；发布作品必须先得到用户明确确认。
- **界面**：左侧固定导航，浅色 / 深色 / 跟随系统三态切换位于左下角；桌面与移动端响应式。

## 启动

环境：macOS，Python 3.11+，Node.js 20+，pnpm，FFmpeg / ffprobe。

```bash
cd /Users/look/PycharmProjects/vibemotion/personal-motion-hub
./scripts/start.sh
```

浏览器打开 <http://127.0.0.1:4780>。服务只监听本机回环地址，不做鉴权，不要暴露到公网。

如果 `.venv` 或 `web/dist` 缺失，启动脚本会安装依赖并构建前端。

开发模式可分别运行：

```bash
.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 4780 --reload
cd web && pnpm dev
```

## Agent Skill

技能已链接到：

```text
~/.tcodex/skills/personal-motion-hub/SKILL.md
```

项目内源文件位于 `skills/personal-motion-hub/SKILL.md`。常用命令：

```bash
python3 cli/pmh.py health
python3 cli/pmh.py motion-search "文字从模糊变清晰并向上飘入" --status all --limit 8 --compact
python3 cli/pmh.py motion-show "remocn:soft-blur-in"
python3 cli/pmh.py reference-search "开场 大字 电影感"
python3 cli/pmh.py reference-frames 1 --count 6
python3 cli/pmh.py work-list
```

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
- **Remotion**：<https://github.com/remotion-dev/remotion>，采用自定义许可。个人、非营利组织、不超过 3 名员工的营利组织可免费使用；大型营利组织商业使用需 Company License。实际把组件用于商业成片时请核对 Remotion 及上游素材条款。
- 本仓库只把上述开源项目作为上游候选目录，不包含本地旧视频工程 `vibe-motion-cases` 的任何内容。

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
  db.py                    SQLite schema（motions、embeddings、collected、works、jobs、activity）
  services/
    catalog_sync.py        Remocn / shotcraft 元数据、预览、源码同步
    embeddings.py          multilingual-e5-small ONNX 本机中文语义向量
    motions.py             混合检索、正式库收录、依赖缓存
    downloader.py          链接抽取、yt-dlp 下载队列、ffprobe/ffmpeg 入库
    collected.py           参考视频、标签笔记、参考帧抽取
    works.py               满意作品发布、元数据、关联动效、受管存储
    media.py               ffprobe、cover、proxy、frame 处理
web/                       React 19 + Vite + TypeScript + Lucide
cli/pmh.py                 Agent 用 CLI（标准库实现）
skills/personal-motion-hub/SKILL.md
data/                      本机数据库、模型、上游预览、正式库与作品（默认 gitignore）
```

本机语义模型为 `Xenova/multilingual-e5-small` 的量化 ONNX（约 118MB），配合 `tokenizers==0.23.3` 与 `onnxruntime` CPU 推理。检索是对中文查询做动作词扩展后，对两个上游分别校准语义分数，再融合关键词与来源内 z-score，避免英文 Remocn 与中文 shotcraft 两种文档分布互相压制。

## 测试

```bash
.venv/bin/pytest -q
```

核心覆盖：链接抽取、Remocn 表格解析、中文检索质量、发布确认保护、作品与参考视频 API 流程。

# Vibe 知识大赏 · 分镜制作

先按本轮制作阶段和视频规格工作。仅讨论、选题或改文案时无需建工程。新片用 notes/storyboard.json 保存可执行分镜，参见同目录 storyboard.example.json。示例只有 12 秒，用于说明格式，切勿将示例当作成片或事实来源。保持一个主时间表，用相同帧号驱动画面、字幕与音效。可用脚本从时间表编译入口和 SRT，或直接在 HTML 内嵌编译后的数据，不依赖网络。旧工程可增量适配。

## 开始制作

- question 写观众看完要能回答的问题，misconception 写容易混淆的解释。design 记录本片的 object 核心物件、style 材质与光线、palette 颜色含义、continuity 转场方向和动作规则。讲解类选题先设计同一现象、单一条件改变的对照。
- 在 openings 记录候选开头的 name、question、action、proof，所选项 selected 为 true。一般内部比较三种方案，不重复请求确认。可用 media 引用本项目 notes/ 或 assets/ 的轻量动态草图、图片。为难点分镜设置 difficult 为 true，在 study 填入自制简模小样路径。媒体使用相对路径，支持 MP4、WebM、PNG、JPG 和 WebP。勿引用外部链接或把参考片原素材塞进工程。
- claims 用 id 链接每条结论，写 statement、scope、source、counterexample。来源应包括可追溯的原始文献、URL、计算或明确标出的假设。对于能量化的主张附 test。op 可为 add、subtract、multiply、divide、power、seconds，a 和 b 为两项输入数字，expected 填未四舍五入的计算值。seconds 计算 (b-a)/fps，a 和 b 使用全片事件帧号。工作台只核算表达式。事实真实性、取值、真实图像和单位必须另查。
- settings.fps 与 settings.frames 使用实际帧率和预计整片帧数。shots[].id 跨版本稳定。startInclusive 包含第一帧，endExclusive 不含终止帧。也可按秒填 start、end。字幕元素标 .caption 或 data-caption 并保留稳定 id，clipId 可关联覆盖该镜头的元素。caption 放最终上屏原文，action 描述因果和运动，point 是一个知识点，audio 是声音落点，claimId 关联论据。check.frame 填关键结果稳定可读的全片帧号，check.expect 写看见什么才算通过。长静帧需写 holdReason，注明时段和原因。样片只制作开头，后续镜头 status 填 planned。整片逐镜做好时改为 ready。不要把计划文字、未完成底片或空时长算成已制作。
- 使用曲库已分析音乐时，credits.json 登记曲目 ID，music.id 填同一 ID。sourceStart、timelineStart、timelineEnd 分别为源曲截取起点、成片落点和成片结束点，单位为秒。仅支持一个连续原速片段的拍点映射，拼接或变速部分另在 notes/ 记录并以实测为准。不要伪造节拍。对齐运动结果和声音，不强求字字卡拍。
- 中断后先读已有表和工程。仅修改需要变化的镜头，保留样片已确认方向。整片检查时重点查看开头接入后半段的接缝、后段长静止、结尾帧和单位。不能用无意义微动避开检查。精确控制帧率，最后一个画面片段与成片结尾一致。画面、音乐和字幕独立分轨。

## 可复用三维动作

主音效用 audioFrame 单独标记全片帧号，配合 audio 写出声音意图。复查帧和声音落点可以不同。没有对应音效时留空，工作台不推测落点。

按需将本目录 motion.js 复制到 workspace/vendor，并在本地入口加载。使用固定像素画布和工作台已暂停的 GSAP 主时间线。canvas 元素也要声明实际的 data-start、data-duration、data-track-index 和 class="clip"。用独立相机、空间位置、材质和对象替换示例，不要让每部片都长得像预演。

```js
const layer = document.getElementById("study")
const draw = p => VibeMotion.draw(layer, "compare", p, {title:"同样的路程，谁先到？"})
const state = {set progress(p){draw(p)}, get progress(){return 0}}
draw(0)
tl.to(state, {progress:1, duration:6, ease:"none"}, 0)
```

compare 让两个对象只改变一个参数。zoom 用透视阵列拆出中心单元再归位。units 将数量、速度和时间联动。orbit 用前后遮挡把结果留在物体内部。组件使用 16:9 示例画布，可作为子画面。按本期构图改写。示例动画只用于验证运动语法。

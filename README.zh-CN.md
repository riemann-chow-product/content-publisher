# content-publisher

> 写一份 Markdown，发布到多个中文内容平台。

[项目主页](https://riemann-chow-product.github.io/content-publisher/) · [快速接入](https://riemann-chow-product.github.io/content-publisher/#start) · [Codex 插件](#codex-插件) · [下载 Skill](https://riemann-chow-product.github.io/content-publisher/#skill) · [平台配置](https://riemann-chow-product.github.io/content-publisher/#platforms)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org/)

**中文** · [English (default)](./README.md)

`content-publisher` 是一个命令行工具：把同一篇 Markdown 文章转换、配图并发布到微信公众号、知乎、微博、CSDN、掘金等平台，省去逐个后台复制粘贴、手动上传图片、反复调格式的重复劳动。

## 特性

- **一次编写，多端发布**：支持微信公众号、知乎、微博、CSDN、掘金、简书、今日头条、语雀、51CTO、SegmentFault、开源中国、X.com、腾讯云开发者社区。
- **图片自动处理**：自动提取文内图片、上传并替换为平台可访问的 URL；支持封面 / 插图生成。
- **凭证本地保存**：配置存放在 `~/.content-publisher/config.json`，部分敏感字段会以明文显示，请勿分享完整的配置输出。
- **多账号隔离**：Profile 机制可在多个公众号 / 账号之间切换。
- **模板系统**：内置多种写作模板，可按文章类型选择。
- **本地运行**：无需部署后端。发布时连接目标平台，LaTeX 公式会发送到 CodeCogs 渲染。

## 安装

需要 Git、Node.js 18+ 和 npm。在终端中运行以下命令。

```bash
git clone https://github.com/riemann-chow-product/content-publisher.git
cd content-publisher
npm ci
npm link
```

部分平台的发布流程依赖 Playwright，首次使用需安装浏览器：

```bash
npx playwright install chromium
```

## Codex 插件

在运行 Codex 的环境里[安装 CLI](#安装)，确认 `content-publisher --version` 可用。插件通过本机 CLI 操作文章和账号，已包含 Skill、配置指南和示例，无需另装 ZIP。

在支持 `codex plugin` 的 Codex CLI 中添加本项目的插件市场，安装插件并检查状态。

```bash
codex plugin marketplace add riemann-chow-product/content-publisher --ref main
codex plugin add content-publisher@riemann-chow-product
codex plugin list --marketplace riemann-chow-product
```

确认列表中的 `content-publisher@riemann-chow-product` 已启用。新开 Codex 对话，输入 `$` 选择 `$content-publisher:content-publisher`，让它“把插件自带的示例文章保存为 X 本地草稿，返回 JSON 路径”。这一步无需登录，也不会发帖。远程草稿会把内容传给指定平台，只有明确要求正式发布时才用 `--send`。

已有本地仓库时，也可以在仓库根目录用 `codex plugin marketplace add .` 替代第一条命令。选择一个市场来源即可。卸载插件时运行以下命令，本机 CLI 和账号配置仍会保留。

```bash
codex plugin remove content-publisher@riemann-chow-product
```

## 快速开始

在仓库根目录试跑[示例文章](./docs/article.md)，无需登录。X 草稿保存在本机，不会发到 X。

```bash
content-publisher publish ./docs/article.md --platform x
```

要发到公众号，先准备好 AppID、AppSecret 和封面图片（当前目录的 `cover.png`）。

```bash
content-publisher account setup --platform wechat
content-publisher publish ./docs/article.md --platform wechat --cover ./cover.png
```

> 微信公众号通过官方 API 写入**草稿箱**，「原创」标记、合集归类、最终群发仍需在公众号后台完成。

## 命令

| 命令 | 说明 |
| --- | --- |
| `publish` | 发布 Markdown 文章到指定平台 |
| `config` | 查看 / 设置 / 删除配置项，管理 Profile |
| `account` | 交互式配置平台账号凭证 |
| `template` | 列出 / 查看内置写作模板 |
| `upload` | 单独上传图片素材 |
| `generate` | 生成封面图 / 插图 / 文章配图 |

每个子命令都支持 `--help`，例如 `content-publisher publish --help`。

## 支持的平台

| 平台 | 认证方式 | 备注 |
| --- | --- | --- |
| 微信公众号 | AppID + AppSecret（官方 API） | 写入草稿箱 |
| 知乎 | 浏览器登录或 Cookie | [编辑器接入](#browser-editors) · `zhihu` |
| 微博 | UID + access_token | 默认保存本地草稿，详见[微博分享](#weibo) |
| 稀土掘金 | 浏览器登录或 Cookie | [编辑器接入](#browser-editors) · `juejin` |
| 简书 | 浏览器登录或 Cookie | [编辑器接入](#browser-editors) · `jianshu` |
| 今日头条 | 浏览器登录或 Cookie | [编辑器接入](#browser-editors) · `toutiao` |
| 51CTO | 浏览器登录或 Cookie | [编辑器接入](#browser-editors) · `51cto` |
| SegmentFault | 浏览器登录或 Cookie | [编辑器接入](#browser-editors) · `segmentfault` / `sifou` |
| 开源中国 | 浏览器登录或 Cookie | [编辑器接入](#browser-editors) · `oschina` |
| CSDN | Cookie | Chromium 编辑器 |
| 腾讯云开发者社区 | Cookie | 浏览器驱动官方 Markdown 编辑器，写入草稿箱 |
| 语雀 | 个人令牌和知识库路径 | `account setup --platform yuque`，默认创建私密文档，`--send` 申请公开。请使用网络图片。 |
| X.com | OAuth 2.0 用户访问令牌 | 自动拆分 thread；草稿保存在本地 |

各平台适配器位于 `src/platforms/`，新增平台只需继承 `base.js` 并实现对应方法。

<a id="browser-editors"></a>
### 浏览器编辑器

将下例的 `zhihu` 换成表中的平台标识。在独立 Chromium 窗口登录，在这个浏览器中进入写作页面。通过复验后，登录状态才会保存在本机。也可省略 `--browser`，在隐藏输入的提示中填入 Cookie。

```bash
npx playwright install chromium
content-publisher account setup --platform zhihu --browser
content-publisher config verify zhihu
content-publisher publish ./docs/article.md --platform zhihu
```

- 默认只存草稿。保存状态不明确时先检查平台草稿箱，避免重复投稿。
- `--send` 请求公开提交。需要选分类、标签、封面或额外验证时，用 `--send --interactive` 在浏览器中检查并完成最后提交。
- 优先用网络图片。本地图片请放在文章目录下，单独占一行。编辑器不接受图片粘贴或上传未确认时会报错。
- 保护好本机配置文件。多账号配置和验证使用 `--profile work`，发布时使用 `--account work`。

开源中国请从社区首页登录后进入「写博客」。使用个人空间编辑器时，先将 `oschina.space` 设置为空间名或 `u/12345`。简书可用 `jianshu.notebook` 指定已存在的文集名。

### 腾讯云开发者社区

腾讯云开发者社区没有开放的发文 API，适配器用 Playwright 驱动官方 Markdown 编辑器
（Monaco 内核）完成发布：图片经编辑器直传到腾讯云 COS，正文用 Monaco 的 model 灌入，
最后点击「保存草稿」。发布时 `--platform tencentcloud` 默认写草稿箱。

```bash
content-publisher config set tencentcloud.cookie '<COOKIE>'
content-publisher publish ./article.md --platform tencentcloud --draft
```

Cookie 获取：浏览器登录 `cloud.tencent.com` 后，F12 → Network → 刷新任一页面 →
在请求 headers 里复制整段 `Cookie` 值。注意该 Cookie 与 Chrome 应用绑定，无法从浏览器
配置目录直接解密，需手动复制一次。

编辑器有几个硬性要求，写作时留意：代码块必须标语言（纯文本用 `txt` 而非 `text`）、
表头别用 `#` 开头、正文不要 H1（标题走独立输入框）、正文字数不少于 140 字。
草稿箱最多保存 10 篇；正式发布还需在页面设置专栏、标签、封面，这些在草稿阶段可跳过。

<a id="weibo"></a>
### 微博分享

默认写入 `~/.content-publisher/weibo-drafts/`。正式发送需配置 OAuth 令牌与对应 UID。[微博分享接口](https://open.weibo.com/wiki/2/statuses/share)要求链接属于应用安全域名。标题、摘要和链接共限 140 字，不能带话题。可用 `--cover` 同时附上一张图片。

```bash
content-publisher publish ./article.md --platform weibo
content-publisher account setup --platform weibo
content-publisher publish ./article.md --platform weibo --digest "Short summary" --source-url "https://example.com/post" --send
```

### X.com

X 没有服务端草稿接口，所以 `--platform x` 在不带 `--send` 时只会把草稿写到
`~/.content-publisher/x-drafts/`，不会调用 X API。真正发布要显式加 `--send`：

```bash
content-publisher config set x.bearer-token <USER_ACCESS_TOKEN>
content-publisher config set x.username riemann   # 可选，用于生成帖子链接
content-publisher publish ./article.md --platform x --send
```

令牌必须是 **OAuth 2.0 用户访问令牌**（不能用 app-only token），并具备
`tweet.read`、`tweet.write`、`users.read`、`media.write` 四个 scope。长文会自动拆成带编号的
thread，每条遵守 280 加权字符限制（中日韩字符算 2）。可用 `x.premium true` 切到 25000 字符，
或用 `x.post-limit <n>` 自定义；首条帖子最多附 4 张图（含封面）。

## 配置

配置保存在 `~/.content-publisher/config.json`，常用键：

| 键 | 说明 |
| --- | --- |
| `wechat.appid` / `wechat.appsecret` | 微信公众号凭证 |
| `wechat.default-author` | 默认作者（留空则取文章 front-matter） |
| `wechat.default-collection` | 默认合集名 |
| `zhihu.cookie` | 可选，替代浏览器登录 |
| `weibo.uid` / `weibo.access_token` | 微博凭证 |
| `x.bearer-token` | X OAuth 2.0 用户访问令牌 |
| `x.username` | X 用户名（可选，用于生成帖子链接） |
| `x.premium` | 为 `true` 时使用 25000 字符上限 |
| `x.post-limit` / `x.max-tweets` | 覆盖字符上限 / thread 最大条数 |
| `x.thread-numbering` | thread 是否加 `1/n` 编号（默认 `true`） |
| `x.draft-dir` | X 本地草稿目录 |
| `global.default-platform` | 默认目标平台 |
| `global.default-cover` | 默认封面图路径 |

```bash
content-publisher config set <key> <value>
content-publisher config list
content-publisher account remove <platform>
```

**安全提示**：`config.json` 位于用户 home 目录、不在仓库内，内含真实 AppSecret / Cookie。请勿提交、截图或粘贴它的内容；分享日志前先抹掉凭证。

## 文章格式

标准 Markdown，支持 YAML front-matter 覆盖默认值：

```markdown
---
title: 文章标题
author: 作者名
cover: ./cover.png
platform: wechat
---

## 正文

这里是正文，图片会随发布自动上传。
```

内置模板：`default`、`cover`、`rich`、`tech-deep`、`tutorial`、`news`、`opinion`、`case-study`、`tech-essay`。用 `content-publisher template list` 查看。

> 模板中的关注横幅、二维码等属于**可选的品牌素材**，由使用者自行提供并配置；本仓库不附带任何个人或第三方品牌图片。

## 可选：配合 Agent Skill 使用

先在助手运行的环境中[安装 CLI](#安装)。一个 Skill 就能处理全部 13 个平台。

1. [下载完整 ZIP](https://riemann-chow-product.github.io/content-publisher/downloads/content-publisher.zip)，把解压后的 `content-publisher` 文件夹整体放进助手的技能目录。若客户端只接收 Markdown 文件，可[下载 SKILL.md](https://riemann-chow-product.github.io/content-publisher/downloads/SKILL.md)，配套资料在线查阅。
2. 打开[官网安装指南](https://riemann-chow-product.github.io/content-publisher/#skill)，选择 Codex、Claude Code 或 OpenClaw 查看目录和安装命令。需要 `.skill` 文件的客户端也可以在这里下载。
3. 把[示例文章](./docs/article.md)放到工作目录，新建对话，发送「请用 content-publisher 把 article.md 保存为 X 本地草稿，返回文件路径，不要公开发布」。

如果需要社交卡片 / 封面视觉生成能力，可另行安装第三方技能（与本项目相互独立、许可证各自适用）：

```bash
npx skills add https://github.com/op7418/social-card --skill social-card
```

> 该项目采用 GNU AGPL-3.0，本仓库未捆绑、也未修改其代码；请遵循其自身许可证。

## 开发

```bash
npm test          # node --test test/
npm run lint      # eslint src/
npm pack --dry-run  # 核对将要发布的 tarball 内容
```

## 许可证

[MIT](./LICENSE) © 2026 riemann-chow-product

贡献请见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

---

## 文章内图表（Archify 风格静态图）

微信公众号 / CSDN 只能放静态图片，所以项目内置了一套借鉴
[Archify](https://github.com/tt-a1i/archify) 视觉语言的**静态图渲染器**：
分层泳道（信任边界）、类型化节点卡片、贝塞尔连线、**主路径高亮**、图例、
标题 / 脚注、明暗主题。输出为 **2x 高清 PNG**（默认 2400×1350），手机端缩放后依然锐利。

### 在文章里写图表

````markdown
```diagram fig1.png
{
  "title": "GroveMQ 双层负载均衡",
  "subtitle": "接入层只分发连接，转发层才决定消息投递语义",
  "badge": "ARCHITECTURE",
  "theme": "dark",
  "groups": [
    { "id": "access", "label": "接入层 / L4", "tone": "cyan" },
    { "id": "forward", "label": "转发层", "tone": "violet" }
  ],
  "nodes": [
    { "id": "lb", "label": "L4 Service", "sub": "ClientIP 亲和", "kind": "network", "group": "access" },
    { "id": "n1", "label": "Broker N1", "kind": "service", "group": "forward" },
    { "id": "db", "label": "订阅表", "kind": "db", "group": "forward" }
  ],
  "edges": [
    { "from": "lb", "to": "n1", "label": "CONNECT", "primary": true },
    { "from": "n1", "to": "db", "dashed": true }
  ],
  "footnote": "负载数据 stale 时自动降级为 fan-out"
}
```
````

然后执行：

```bash
content-publisher generate article-images article.md --out-dir ./imgs
```

`diagram` 代码块会被渲染成 `fig1.png` 并**替换成图片引用**（加 `--keep-block` 保留代码块）。
文章里已有的 `![alt](x.png)` 若文件缺失，也会自动生成 Archify 风格概念图或代码截图 ——
不会再出现「一张只写着 alt 文字的卡片」。

### 独立生成

```bash
# spec 可以是 .json 文件、JSON 字符串，或用 - 从 stdin 读
content-publisher generate diagram spec.json --out fig.png
content-publisher generate diagram '{"nodes":[{"id":"a","label":"A"}]}' --out a.png
cat spec.json | content-publisher generate diagram - --style light --out fig-light.png
```

### Spec 字段

| 字段 | 说明 |
| --- | --- |
| `title` / `subtitle` / `badge` / `footnote` | 标题、副标题、右上角类型角标、右下脚注 |
| `theme` | `dark`（默认）/ `light` |
| `layout` | `lanes`（有 groups 时默认，分组泳道）/ `row` / `column` |
| `groups[]` | `{ id, label, tone }`；`tone`: blue/cyan/violet/green/amber/pink/gray |
| `nodes[]` | `{ id, label, sub, kind, group }`；`kind`: client/network/service/db/cache/queue/external |
| `edges[]` | `{ from, to, label, primary, dashed }`；`primary` 走渐变高亮主路径 |
| `legend` | 默认 `true`，按出现的 kind 生成图例 |

### 视觉规范

- 节点左侧 3px 类型色条 + 类型图标，语义色固定（蓝=客户端、青=网络、紫=服务、绿=存储…）
- 分组用虚线泳道框 + 带光晕的组标题，表达信任边界 / 层次
- 主路径连线为 `#58a6ff → #a371f7` 渐变 + 发光 + 箭头；普通连线为高对比实色、可虚线
- 连线在浏览器内测量节点位置后绘制 SVG，布局由 CSS 决定，无需图布局库
- 所有文案走 `escapeHTML`，spec 里的 `</script>` 会被转义，避免注入

模块：`src/lib/diagram.js`（spec → HTML）、`src/lib/generator.js`（`generateDiagram`）、
`src/commands/generate.js`（CLI）。回归测试：`test/diagram.test.js`。

### 渲染校验与自动修复

每张图在截图前会在浏览器内跑一遍 **11 项校验**，任一不通过就自动修复（最多 8 轮），
仍不过则 `generateDiagram` **抛错，不产出坏图**：

| 规则 | 检查内容 | 自动修复 |
| --- | --- | --- |
| `canvasOverflow` | 节点 / 标题 / 图例不越出画布 | 收紧间距、整体缩放 |
| `nodeOverlap` | 节点两两不重叠 | 收紧间距、整体缩放 |
| `textClipped` | 节点文字不被 `ellipsis` 截断 | 逐级降字号、放宽节点宽度 |
| `edgeLength` | 连线长度 ≥ 8px（箭头可见） | 停止压扁间距，改用整体缩放 |
| `canvasRatio` | 内容占 stage ≤ 90% 宽 / 88% 高 | 收紧间距、整体缩放 |
| `labelOverlap` | 连线标签互不重叠 | 网格搜索重定位、降字号 |
| `labelNodeClearance` | 标签不压住节点卡片 | 网格搜索重定位、引线连接 |
| `labelTextClearance` | **标签与所有文字（含泳道标题）距离 ≥ 8px** | 网格搜索重定位 |
| `labelArrowClearance` | **标签与箭头距离 ≥ 12px** | 重定位、必要时外移箭头 |
| `arrowClearance` | **箭头与所有文字距离 ≥ 12px** | 自动加大 `arrowGap` 外移箭头 |
| `arrowRendered` | **每条边都有真实渲染的箭头** | 发光效果走独立底线，绝不给带 marker 的路径挂 filter |

避让集合包含**全部可见文字**：泳道标题（`.lane-label` / `.lane-head`）、主/副标题、角标、
脚注、图例、节点标题与副标题。曾出现「转发层 / Cluster」被垂直边标签 `PublishForward`
压住 848px² 的重叠，就是因为早期只把 `.node` 卡片当障碍。

箭头统一为**标准实心三角**：`markerUnits="userSpaceOnUse"`（固定 12×10px，不随线宽变形）、
`orient="auto"`（沿末端切线指向目标）、`refX=11`（尖端精确落在目标节点边缘）。
垂直边按「两节点 x 中心同列」判定，不再把同泳道上下相邻的边误画成倒拐曲线。

曾出现「一条消息在转发层的决策路径」里 **primary 边箭头集体缺失**：主路径同时挂了
`filter="url(#glow)"` 和 `marker-end`，而水平路径的 `getBBox()` 高度为 0，
`objectBoundingBox` 单位的滤镜区域塌成 0 高，Chromium 连 `marker-end` 一起裁掉
（恰好 2 条 primary 边中招）。现在发光效果由一条**独立底线**承担（挂 filter、无 marker），
带箭头的路径本身不挂任何 filter；`arrowRendered` 规则会拦截任何回退。
滤镜也改成 `filterUnits="userSpaceOnUse"` 固定区域。

又发现**横线几乎看不见、只剩箭头**：主路径 `stroke="url(#primary)"` 的渐变同样用了
`objectBoundingBox`，在高度为 0 的水平线 bbox 上整条不渲染（像素差分 ink=0）；
普通边 1.5px + 半透明也过淡；而 `dx=Math.max(12, …)` 在 15.8px 的短边上造成控制点
交叉回环。现已改为：渐变 `gradientUnits="userSpaceOnUse"` 覆盖 stage 宽度、
普通边用 `edgeStrong` 实色并把线宽提到 2.2 / 3px、控制点随线长收敛、节点间距下限
从 30 提到 38px（线长 15.8 → 22.7px）。箭头配色也改用主题高对比实色，与线衔接自然。

横向流程图内容矮时，还会**自动收紧画布高度**（默认 1200×675 → 可到 1200×360），
避免图缩在画布中间、上下大片留白；收紧后会重新校验，不通过则退回原尺寸。

查看完整报告：

```bash
content-publisher generate diagram spec.json --out fig.png --audit-json
```

报告示例（`window.__DIAGRAM_AUDIT__`，也随 `generateDiagram()` 返回）：

```json
{
  "passed": true,
  "rounds": 5,
  "scale": 0.86,
  "arrowGap": 8,
  "ratios": { "w": 0.84, "h": 0.34 },
  "repairs": ["label-size->14", "flat-gap->38", "scale->0.93", "scale->0.86"],
  "checks": {
    "arrowClearance": { "ok": true, "detail": "0 arrow/text conflicts, min distance=26.4px" },
    "labelTextClearance": { "ok": true, "detail": "0 labels too close to text, min distance=14.2px" },
    "labelArrowClearance": { "ok": true, "detail": "0 labels too close to arrows, min distance=27.5px" }
  }
}
```

`--no-auto-fit` 可关闭画布高度自适应。回归测试见 `test/diagram.test.js`（含压力布局、
箭头距离、像素级箭头 / 横线渲染、坏图拒绝产出等用例）。

## 配图画幅与箭头方向

默认不再把所有图塞进 4:3：`generate illustration` / `generate diagram-v2` 会先量内容占比，
再按信息密度选紧凑横图（信息少 → 更扁，信息多 → 更高），避免右侧或下方大片留白。
需要固定比例时用 `--aspect 16:9 | 3:2 | 4:3`；`--aspect tight` 让画布完全贴合内容。
封面图仍固定 16:9，代码截图按内容高度。尺寸逻辑在 `src/lib/size.js`。

箭头统一只在**终点（目标节点侧）**：两套渲染器都只用 `marker-end` + `orient="auto"`，
绝不使用 `marker-start`。反向 / 返回消息会从源节点边缘画到目标节点边缘，
箭头落在目标上。`diagram-v2` 通过 `audit.arrowDirection` 暴露该校验，
旧渲染器在 `arrowAtTarget` 不通过时直接拒绝出图。

## 手绘草图风格（Sketch）

手绘草图适合讲解技术流程和故障复盘。原有 `diagram` 数据可以直接使用。单图和文章配图共用同一个渲染器。
普通流程图顶对齐。讲解图按内容安排各栏高度，突出主栏，短栏居中，反馈线绕开正文。

### 单独生成

```bash
# 在仓库根目录复现三阶段闭环图，输出 2048 × 1152 PNG 和 SVG
node bin/cli.js generate sketch examples/sketch.json --out output/sketch.png

# 逐行解释与侧栏、四阶段反馈、带组内核对项的读出报告
node bin/cli.js generate sketch examples/sketch-explainer.json --out output/sketch-explainer.png
node bin/cli.js generate sketch examples/sketch-feedback.json --out output/sketch-feedback.png
node bin/cli.js generate sketch examples/sketch-report.json --out output/sketch-report.png

# spec 可以是 .json 文件、JSON 字符串，或用 - 从 stdin 读
content-publisher generate sketch spec.json --out sketch.png
content-publisher generate sketch '{"title":"草图","nodes":[{"id":"a","label":"A"}]}' --out a.png
cat spec.json | content-publisher generate sketch - --out s.png
```

同时输出 `sketch.png` 与 `sketch.svg`（矢量源文件）。

### 文章里批量出图

```bash
# 把文章里的 ```diagram 块渲成手绘草图
content-publisher generate article-images article.md --out-dir ./imgs --style sketch
```

### 讲解图

四组及以上、最长组至少四行且比最短组多两行以上、或带 `type: "return"` 的图默认使用讲解布局。
普通数据也可以指定顶层 `"sketchLayout": "explainer"` 或 `"sketchLayout": "flow"` 来选择讲解或等高布局。
逐行解释、旁注、组内核对项或底栏有专用排版，提供这些内容会自动使用讲解布局。

| 表达意图 | 写法 | 示例 |
| --- | --- | --- |
| 解释一个术语 | 节点 `"sub": "output", "detail": "跑出了什么结果"`，同一组的解释共用一列 | [反复评测](examples/sketch-explainer.json) |
| 补充一组并列信息 | 分组加 `"role": "aside"`，节点照常用 `group` 归属到该组，标题嵌入虚线框 | [存储策略](examples/sketch-explainer.json) |
| 列出一步中的工作 | 分组加 `"checks": ["数据整合", "要点提炼"]`，核对项在该组节点下方 | [读出报告](examples/sketch-report.json) |
| 说明如何反馈 | 跨组边加 `"type": "return"`，默认虚线，可用 `"dashed": false` 或 `"tone": "blue"` 调整 | [四项能力](examples/sketch-feedback.json) |
| 总结整张图的原则 | 顶层加 `"checklist": {"label": "执行准则", "items": ["重复验证", "完整记录"]}`，项目多时自动分行 | [执行准则](examples/sketch-explainer.json) |

回路仍用节点 ID 写 `from` 和 `to`。相邻短栏下方空间足够时，箭头就近折返。其他回路走下方独立通道。
同一起点、同方向、文案与样式相同的回路共用一条横线，每个目标都有箭头。渲染器只呈现输入中提供的信息。

### 风格细节

- **纸面**：纯白，不抢正文注意力；标题用行楷（`Xingkai SC` / `STXingkai` / `Kaiti SC`），
  下方配一条手绘蓝色下划线。
- **分组**按 `tone` 取色，彩框保留轻微弧度。流程图的 `groups[].icon` 默认为 `layers`，
  讲解图默认隐藏组图标。可选 `shield`、`lock`、`bell` 或节点类型。
- **节点**按 `kind` 选择图标，也可用 `nodes[].icon` 覆盖，支持 `cube`、`repeat`、`document`、
  `folder`、`search`、`chart`、`monitor`、`terminal` 和 `glasses`。
  流程图并列条目间自动画虚线，讲解图用留白分隔。有先后关系时在 `edges` 中写出方向。
- **主连线**只在目标端画箭头。相邻组水平连，双向边上下分层，跨多组走底部通道。
  `dashed: true` 可切换为虚线。相邻组之间的间距随标签和清单宽度调整。
- **辅助层连线**：`auxEdges` 走**正交直角路由**（垂直 / 水平 + 圆角拐弯），不再有斜线穿框。
  `from/to` 可写分组 id（从整组边框出发，`fromPort`/`toPort` 指定出入边 top/bottom/left/right），
  `viaY`/`viaX` 指定汇聚拐弯所在的水平 / 垂直线——"运行 / 修订"这类汇聚回路因此整洁。
- **标签**在相邻组箭头上方显示 `label` 和可选的 `note`。箭头下方的 `checks` 按起点分组配色，
  每项自带手绘勾号。例如 `"label": "输出清单", "checks": ["变更范围", "影响明细"]`。
- **辅助层**：`auxNodes` / `auxEdges` 可在主框之外挂虚线小框和连线，适合画 ACK₁-₄、
  运行 / 修订、失败补偿这类层次结构。`anchor` 用 `{ node | group, dx, dy }` 相对定位，
  省略 `anchor` 时自动排在分组下方。用分组 ID 连接底部说明框时，连线会自动从卡片底边进出，
  回程箭头和文字跟随目标分组颜色。参见 [完整示例](examples/sketch.json)。
- **底部**仍忽略 `legend` 和 `footnote`，仅在提供 `checklist.items` 时绘制准则栏。

模块：`src/lib/sketch.js`（spec → SVG）、`src/lib/generator.js`（`generateSketch`）、
`src/commands/generate.js`（CLI）。依赖：`roughjs`。回归测试：`test/sketch.test.js`。

### 校验（不产出坏图）

`generateSketch` 与 `buildSketchSVG` 内置的 `audit` 会检查 6 项，任何**阻断项**不通过就抛错、不写 PNG：

| 校验项 | 说明 |
| --- | --- |
| `bottomGap` | 内容尾到画布底部的空白 ≤ 48px（画布高度按内容自动收紧，杜绝中下部大片留白） |
| `canvasOverflow` | 分组 / 节点 / 辅助节点 / 标签不越出画布 |
| `nodeOverlap` | 节点两两不重叠 |
| `textClipped` | 节点标题 / 说明按字宽估算不超框 |
| `arrowAtTarget` | 每条箭头都落在目标节点边缘，不是起点侧 |
| `edgeLabels` | 标签不压住节点 / 组标题（压住算硬错误；放不下只记 warning，不阻断出图） |

画布根据分组、回路、辅助节点和准则栏的实际范围计算，底部保留少量白边。
`audit.bottomGap` 和 `audit.height` 可在调用返回值里读取。

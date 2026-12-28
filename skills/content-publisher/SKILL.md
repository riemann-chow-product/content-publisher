---
name: content-publisher
description: "Content Publisher — 多平台内容发布技能。将 Markdown 文章一键发布到微信公众号、知乎、微博、X.com 等多个内容平台，自动处理图片上传、模板选择和多账号管理。触发关键词：'发文章'、'发布到'、'多平台'、'content publisher'、'publish to zhihu'、'publish to weibo'、'publish to x'。当用户想要将文章发布到微信公众号之外的平台（知乎、微博、X.com 等），或需要多平台同时发布时，必须使用此技能。"
---

# Content Publisher — 多平台内容发布技能

统一的内容发布工具，支持将 Markdown 文章发布到多个平台。

## 版本检查

**每次会话首次使用时**，检查 CLI 是否安装：

```bash
content-publisher --version
```

如果提示命令不存在，引导安装：

```bash
git clone https://github.com/riemann-chow-product/content-publisher.git
cd content-publisher
npm ci
npm link
```

## 环境检查

**每次操作前**，先检查配置：

```bash
content-publisher config list
```

如果未配置，跳转到 `references/setup.md` 引导用户完成设置。

## 核心工作流

### 生成新文章 + 发布

用户要求**写一篇新文章**并发布时，先拉取平台模板规范，再写作：

1. **获取模板写作规范**（决定文章结构、风格）：
   ```bash
   content-publisher template prompt <template-id>
   ```
   如果用户未指定模板，默认为 `wechat`。

2. **按照模板规范写作**，文章写完后执行发布命令。

3. **发布文章**：
   ```bash
   content-publisher publish article.md \
     --platform wechat \
     --title "文章标题" \
     --cover cover.jpg \
     --template default
   ```

### 发布已有文章

用户有现成的 Markdown 文件，直接发布：
```bash
content-publisher publish <file> --platform <platform> --title "标题" --cover <image>
```

## 子命令参考

### `content-publisher publish <file>`

| 参数 | 必填 | 默认 | 说明 |
|---|---|---|---|
| `<file>` | 是 | — | Markdown 文件路径 |
| `--platform` | 是 | — | 平台：`wechat`、`zhihu`、`weibo`、`juejin`、`jianshu`、`toutiao`、`yuque`、`51cto`、`segmentfault`、`oschina`、`csdn`、`tencentcloud`、`x`、`all` |
| `--title` | 否 | 文件名 | 文章标题 |
| `--cover` | 推荐 | — | 封面图路径（本地或 URL） |
| `--template` | 否 | default | 模板 ID |
| `--tags` | 否 | — | 标签，逗号分隔 |
| `--draft` | 否 | true | 默认保存草稿，微博和 X 写本地文件，语雀创建私密文档 |
| `--interactive` | 否 | false | 打开浏览器编辑器，配合 `--send` 由用户检查并提交 |
| `--send` | 否 | — | **直接发布**（不可撤回！） |
| `--account` | 否 | — | 指定 profile 账号 |

> ⚠️ **默认发布草稿**。只有用户明确说"立即发布"、"直接发"，才加 `--send`。

### `content-publisher upload <file>`

上传图片到平台素材库，返回 CDN URL：

```bash
content-publisher upload image.jpg --platform wechat
```

选项：
- `--cache`：使用缓存（默认）
- `--no-cache`：强制重新上传
- `--clean-cache`：清理过期缓存

### `content-publisher template`

```bash
content-publisher template list               # 列出可用模板
content-publisher template prompt <id>         # 获取模板写作规范
content-publisher template preview <id>        # 浏览器预览模板样式
```

### `content-publisher config`

```bash
content-publisher config list                   # 查看所有配置
content-publisher config get <key>              # 读取单项配置
content-publisher config set <key> <value>      # 设置配置项
content-publisher config verify [platform]      # 验证凭证有效性
```

### `content-publisher account`

```bash
content-publisher account list                  # 列出所有平台账号
content-publisher account setup --platform wechat  # 交互式引导配置
content-publisher account remove <platform>     # 移除账号
```

### `content-publisher profile`

Profile = 多环境多账号管理（类似 git config --local）：

```bash
content-publisher config profile list            # 列出 profile
content-publisher config profile add dev         # 新建 profile
content-publisher config profile use dev        # 切换到 dev
```

## 多平台发布

同时发布到多个平台：

```bash
content-publisher publish article.md \
  --platform all \
  --title "全平台文章标题" \
  --cover cover.jpg
```

按顺序处理各平台，失败不影响其他平台。请核对每个平台的返回结果。浏览器平台使用 `account setup --platform <id> --browser` 登录。微博正式分享必须提供应用安全域名下的 `--source-url`，可用 `--digest` 缩短正文。

> X.com 没有服务端草稿接口：不带 `--send` 时会在 `~/.content-publisher/x-drafts/` 生成本地 JSON 草稿；只有显式 `--send` 才会真正发推。

## 错误处理

遇到错误时，先读取 `references/troubleshooting.md` 查找常见问题和解决方案。

常见错误：
- `command not found`：未安装 CLI → 按上方源码安装步骤操作
- `微信公众号凭证未配置`：运行 `content-publisher account setup --platform wechat`
- `图片上传失败`：检查图片格式（JPG/PNG/GIF/WebP）和大小（微信 ≤ 2MB）
- `access_token 过期`：重新运行 `account setup` 刷新凭证

## 配图 / 图表生成规范（生图必读）

调用 `content-publisher generate illustration|diagram|diagram-v2|sketch` 或手工编写 diagram spec 时：

1. **箭头只在终点**：每条连线用 `from → to` 表达方向，箭头必须落在 `to`（目标节点）一侧；
   禁止在起点画箭头，也不要把反向消息画成从目标指回源的箭头。
   反向 / 返回消息写 `{ "from": "db", "to": "b", "type": "return" }` 即可，渲染器会自动把
   箭头放在 `b` 的边缘。`diagram-v2` 的 `audit.arrowDirection` 必须为真。
2. **画幅按信息密度自适应**：支持画幅选项的命令默认用 `--aspect auto`。`sketch` 自动排版，无需传入画幅。
   信息少（节点 ≤ 4）用扁画幅，信息多再用高画幅；只有用户明确要求时才固定
   `--aspect 16:9|3:2|4:3`。封面固定 16:9，代码截图按内容高度。
3. **不产出坏图**：任何校验不通过（节点重叠、文字截断、箭头不在目标端）都要重新排布 spec，
   不要直接交付截图。

### 手绘流程图

做手绘配图时用 `content-publisher generate sketch spec.json --out fig.png`。
文章里的 `diagram` 块用 `generate article-images article.md --style sketch --out-dir ./imgs`。
从文章中提取读者需要理解的动作、每项产物的意义和反馈关系。标题写核心判断，副标题交代原因或适用条件。原文有具体解释、清单或回路时，把这些信息写进 spec。原文没有依据的内容留空。

- 讲解评测方法、数据流和技术复盘时，优先使用顶层 `"sketchLayout": "explainer"`。主线按步骤分组，同组并列事项用 `nodes` 描述，只有明确的先后关系才画组内箭头。普通等高流程图用 `"sketchLayout": "flow"`。
- 用 `tone` 区分阶段。节点用 `label` 写名称，`sub` 放字段名或短注。按语义选 `icon`，如 `cube`、`repeat`、`document`、`folder`、`search`、`chart`、`monitor`、`terminal`。
- 多项产物需要逐条解释时，在节点的 `detail` 中用一句短语写清它回答的问题。存储、归档等补充信息用 `role: "aside"` 的分组承载。全文共同遵循的准则写入顶层 `checklist`，例如 `{"label":"执行准则","items":["重复验证","完整记录"]}`。参见 `examples/sketch-explainer.json`。
- 属于某一步的核对事项写入 `groups[].checks`，放在该组节点下方。参见 `examples/sketch-report.json`。
- 回读、重跑、迭代用跨组边 `type: "return"`，从提供反馈的节点指向要改进的节点。相同反馈要发往多个阶段时，为每个目标写一条边，保持起点、方向、标签和样式一致，渲染器会合并横线。参见 `examples/sketch-feedback.json`。
- 用 `edges[].label` 写清阶段间的动作或交付物。若原文列出了核对项，用 `checks` 数组放在箭头下，建议每条边一到两项。
- 需要单独展示失败条件时，用 `auxNodes` 写明条件，用 `auxEdges` 从失败阶段连到条件框，再连向需要修正的阶段。优先引用分组 ID，自动从底边进出。参见 `examples/sketch.json`。

## 配置参考

详见 `references/config.md`。

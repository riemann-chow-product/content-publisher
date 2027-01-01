# content-publisher

> Write Markdown once, publish to multiple Chinese content platforms.

[Project website](https://riemann-chow-product.github.io/content-publisher/en/) · [Quick start](https://riemann-chow-product.github.io/content-publisher/en/#start) · [Codex plugin](#codex-plugin) · [Download the Skill](https://riemann-chow-product.github.io/content-publisher/en/#skill) · [Platform guides](https://riemann-chow-product.github.io/content-publisher/en/#platforms)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org/)

[中文文档](./README.zh-CN.md) · **English (default)**

`content-publisher` is a CLI tool that converts, illustrates, and publishes a single
Markdown article to WeChat Official Accounts, Zhihu, Weibo, CSDN, Juejin, and more —
removing the repetitive work of copying content into each backend, uploading images by
hand, and reformatting over and over.

## Features

- **Write once, publish everywhere**: WeChat Official Accounts, Zhihu, Weibo, CSDN,
  Juejin, Jianshu, Toutiao, Yuque, 51CTO, SegmentFault, OSChina, Tencent Cloud Developer Community, and X.com.
- **Automatic image handling**: extracts inline images, uploads them, and replaces the
  references with platform-accessible URLs; can also generate covers and illustrations.
- **Local credentials**: config lives in `~/.content-publisher/config.json` (user home,
  outside the repo). Keep configuration output private. Some secrets appear in plain text.
- **Multi-account isolation**: profiles let you switch between multiple accounts.
- **Template system**: built-in writing templates selected by article type.
- **Local CLI**: no backend to deploy. The CLI connects to the target platforms
  and sends LaTeX expressions to CodeCogs for rendering.

## Install

Install Git, Node.js 18+ and npm, then run the following commands.

```bash
git clone https://github.com/riemann-chow-product/content-publisher.git
cd content-publisher
npm ci
npm link
```

Some publishing flows rely on Playwright. Install the browser once:

```bash
npx playwright install chromium
```

## Codex plugin

[Install the CLI](#install) where Codex runs and check that `content-publisher --version` works. The plugin uses that CLI and your local account configuration. It includes the Skill, guides and examples, so you can skip the separate ZIP.

Use a Codex CLI with `codex plugin` support. Add this repository as a marketplace, install the plugin and check its status.

```bash
codex plugin marketplace add riemann-chow-product/content-publisher --ref main
codex plugin add content-publisher@riemann-chow-product
codex plugin list --marketplace riemann-chow-product
```

Check that `content-publisher@riemann-chow-product` is enabled. In a new Codex chat, type `$`, choose `$content-publisher:content-publisher` and ask it to “save the bundled example article as a local draft for X and return the JSON path.” This works without signing in or posting. Remote drafts send content to the selected platform. Use `--send` only for an explicit request to publish.

For a local checkout, run `codex plugin marketplace add .` from the repository root in place of the first command. Choose one marketplace source. To uninstall the plugin while keeping the CLI and account settings, run the following command.

```bash
codex plugin remove content-publisher@riemann-chow-product
```

## Quick start

From the repository root, try the [sample article](./docs/en/article.md). This saves a local X draft without signing in or posting to X.

```bash
content-publisher publish ./docs/en/article.md --platform x
```

For WeChat, have your AppID, AppSecret and a cover image (`cover.png` in the current directory) ready.

```bash
content-publisher account setup --platform wechat
content-publisher publish ./docs/en/article.md --platform wechat --cover ./cover.png
```

> WeChat's official API writes to the **draft box**. The "original" flag, collection
> assignment, and the final broadcast still have to be done in the WeChat backend.

## Commands

| Command | Description |
| --- | --- |
| `publish` | Publish a Markdown article to a given platform |
| `config` | View / set / delete config values, manage profiles |
| `account` | Interactively configure platform credentials |
| `template` | List / show built-in writing templates |
| `upload` | Upload image assets on their own |
| `generate` | Generate covers, illustrations, and article images |

Every subcommand supports `--help`, e.g. `content-publisher publish --help`.

## Supported platforms

| Platform | Auth | Notes |
| --- | --- | --- |
| WeChat Official Account | AppID + AppSecret (official API) | Writes to draft box |
| Zhihu | Browser sign-in or Cookie | [Editor guide](#browser-editors) · `zhihu` |
| Weibo | UID + access_token | Local draft by default. See [link sharing](#weibo). |
| Juejin | Browser sign-in or Cookie | [Editor guide](#browser-editors) · `juejin` |
| Jianshu | Browser sign-in or Cookie | [Editor guide](#browser-editors) · `jianshu` |
| Toutiao | Browser sign-in or Cookie | [Editor guide](#browser-editors) · `toutiao` |
| 51CTO | Browser sign-in or Cookie | [Editor guide](#browser-editors) · `51cto` |
| SegmentFault | Browser sign-in or Cookie | [Editor guide](#browser-editors) · `segmentfault` / `sifou` |
| OSChina | Browser sign-in or Cookie | [Editor guide](#browser-editors) · `oschina` |
| CSDN | Cookie | Chromium editor |
| Tencent Cloud Developer Community | Cookie | Chromium automation, defaults to a draft |
| Yuque | Personal token and book namespace | Private document by default. Use `--send` for public visibility. |
| X.com | OAuth 2.0 user access token | Auto-splits into threads; drafts are stored locally |

Platform adapters live in `src/platforms/`. Adding a platform means subclassing
`base.js` and implementing the corresponding methods.

### Browser editors

Use the platform ID from the table. Sign in yourself in the isolated Chromium window and open the writing page in that browser. Only a verified session for the selected platform is saved. Omit `--browser` to enter a Cookie header at a masked prompt. Re-run setup when a session expires.

```bash
npx playwright install chromium
content-publisher account setup --platform zhihu --browser
content-publisher config verify zhihu
content-publisher publish ./docs/en/article.md --platform zhihu
```

- Draft mode never clicks a publish button. If the editor cannot confirm a save, check the draft box before retrying.
- For public submission, add `--send`. Use `--send --interactive` to review the article, select required tags, categories and cover, and submit yourself in the browser. Verification prompts stay with the account owner.
- Use Markdown with hosted image URLs, or put each local raster image on a separate line under the article directory. The editor must support pasting images. Failed uploads stop the run.
- Browser sessions are credentials. Keep `~/.content-publisher/config.json` private. Use `--profile work` for account setup and verification, and `--account work` for publishing.

For OSChina, sign in on the community homepage and open **Write a blog**. To use the personal editor, set `oschina.space` to your profile name or `u/12345` before setup. For Jianshu, set `jianshu.notebook` to a unique existing notebook name if needed.

### Yuque

Create a [personal token](https://www.yuque.com/settings/tokens) with document write access. Run `content-publisher account setup --platform yuque` and enter the token and book namespace (e.g. `team/book`) or numeric book ID. Run `content-publisher publish ./article.md --platform yuque` to create a **private document**. The API creates a document immediately. Only `--send` requests public visibility. Use hosted image URLs. YAML `repoPath` and `slug` override the book and document path.

### Weibo

Drafts stay in `~/.content-publisher/weibo-drafts/`. To share publicly, configure an OAuth token and matching UID. The [standard share API](https://open.weibo.com/wiki/2/statuses/share) requires a link on your app’s registered domain. Keep the title, summary and link within 140 characters and omit hashtags. An optional `--cover` is included in the same request.

```bash
content-publisher publish ./article.md --platform weibo
content-publisher account setup --platform weibo
content-publisher publish ./article.md --platform weibo --digest "Short summary" --source-url "https://example.com/post" --send
```

### X.com

X has no server-side draft API, so `--platform x` without `--send` writes a local JSON
draft under `~/.content-publisher/x-drafts/` instead of calling X. Use `--send` to post
for real:

```bash
content-publisher config set x.bearer-token <USER_ACCESS_TOKEN>
content-publisher config set x.username riemann   # optional, for post URLs
content-publisher publish ./article.md --platform x --send
```

The token must be an **OAuth 2.0 user access token** (not an app-only token) with the
`tweet.read`, `tweet.write`, `users.read`, and `media.write` scopes. Long articles are
split into a numbered thread; each post respects the 280 weighted-character limit
(CJK characters count as 2). Set `x.premium true` for a 25000-character limit, or
`x.post-limit <n>` to override. Up to 4 inline images (including the cover) are attached
to the first post.

## Configuration

Config is stored in `~/.content-publisher/config.json`. Common keys:

| Key | Description |
| --- | --- |
| `wechat.appid` / `wechat.appsecret` | WeChat Official Account credentials |
| `wechat.default-author` | Default author (falls back to article front-matter) |
| `wechat.default-collection` | Default collection name |
| `zhihu.cookie` | Optional alternative to browser sign-in |
| `weibo.uid` / `weibo.access_token` | Weibo credentials |
| `x.bearer-token` | X OAuth 2.0 user access token |
| `x.username` | X handle (optional, used for post URLs) |
| `x.premium` | Use the 25000-character limit when `true` |
| `x.post-limit` / `x.max-tweets` | Override character limit / max thread length |
| `x.thread-numbering` | Add `1/n` markers to thread posts (default `true`) |
| `x.draft-dir` | Directory for local X drafts |
| `global.default-platform` | Default target platform |
| `global.default-cover` | Default cover image path |

```bash
content-publisher config set <key> <value>
content-publisher config list
content-publisher account remove <platform>
```

**Security note**: `config.json` lives in your home directory, outside the repo, and
contains real AppSecrets / Cookies. Never commit, screenshot, or paste it. Scrub
credentials before sharing logs.

## Article format

Standard Markdown with YAML front-matter overrides:

```markdown
---
title: Article title
author: Author name
cover: ./cover.png
platform: wechat
---

## Body

Images in the body are uploaded automatically during publishing.
```

Built-in templates: `default`, `cover`, `rich`, `tech-deep`, `tutorial`, `news`,
`opinion`, `case-study`, `tech-essay`. Run `content-publisher template list` to see
them.

> Follow banners, QR codes, and similar items in the templates are **optional branding
> assets** supplied and configured by the user. This repo ships no personal or
> third-party brand images.

## Optional: use with an Agent Skill

Install the [CLI](#install) in the environment where your agent runs. One Skill covers all 13 platforms.

1. [Download the ZIP](https://riemann-chow-product.github.io/content-publisher/downloads/content-publisher.zip) and extract the entire `content-publisher` folder into your client's skills directory. If your client specifically requests a Markdown file, use [SKILL.md](https://riemann-chow-product.github.io/content-publisher/downloads/SKILL.md). It links to the supporting resources online.
2. Follow the [Codex, Claude Code or OpenClaw guide](https://riemann-chow-product.github.io/content-publisher/en/#skill) for the destination, copyable commands and a `.skill` download.
3. Place [article.md](./docs/en/article.md) in your working directory. Start a new chat and ask the agent to use `content-publisher` to save a local X draft and return the file path without posting.

For social card / cover visual generation, a third-party skill can be installed
separately (independent of this project, with its own license):

```bash
npx skills add https://github.com/op7418/social-card --skill social-card
```

> That project is GNU AGPL-3.0. This repo neither bundles nor modifies its code;
> please respect its own license.

## Development

```bash
npm test            # node --test test/
npm run lint        # eslint src/
npm pack --dry-run  # inspect the tarball that would be published
```

## License

[MIT](./LICENSE) © 2026 riemann-chow-product

See [CONTRIBUTING.md](./CONTRIBUTING.md) for contributions.

---

## In-article diagrams (Archify-style static images)

WeChat / CSDN only accept static images, so the project ships a **static image
renderer** that borrows the visual language of
[Archify](https://github.com/tt-a1i/archify): grouped lanes (trust boundaries), typed
node cards, bezier edges, **highlighted primary paths**, a legend, title / footnote,
and dark / light themes. Output is a **2x high-resolution PNG** (2400×1350 by
default), so it stays sharp after mobile downscaling.

### Writing a diagram in an article

````markdown
```diagram fig1.png
{
  "title": "GroveMQ two-tier load balancing",
  "subtitle": "The access tier only distributes connections; the forwarding tier owns delivery semantics",
  "badge": "ARCHITECTURE",
  "theme": "dark",
  "groups": [
    { "id": "access", "label": "Access / L4", "tone": "cyan" },
    { "id": "forward", "label": "Forwarding", "tone": "violet" }
  ],
  "nodes": [
    { "id": "lb", "label": "L4 Service", "sub": "ClientIP affinity", "kind": "network", "group": "access" },
    { "id": "n1", "label": "Broker N1", "kind": "service", "group": "forward" },
    { "id": "db", "label": "Subscription table", "kind": "db", "group": "forward" }
  ],
  "edges": [
    { "from": "lb", "to": "n1", "label": "CONNECT", "primary": true },
    { "from": "n1", "to": "db", "dashed": true }
  ],
  "footnote": "Falls back to fan-out when load data is stale"
}
```
````

Then run:

```bash
content-publisher generate article-images article.md --out-dir ./imgs
```

The `diagram` block is rendered to `fig1.png` and **replaced with an image reference**
(use `--keep-block` to keep the code block). Existing `![alt](x.png)` references whose
file is missing are also generated as Archify-style concept diagrams or code screenshots —
no more "a card containing only the alt text".

### Standalone generation

```bash
# spec can be a .json file, a JSON string, or - to read from stdin
content-publisher generate diagram spec.json --out fig.png
content-publisher generate diagram '{"nodes":[{"id":"a","label":"A"}]}' --out a.png
cat spec.json | content-publisher generate diagram - --style light --out fig-light.png
```

### Spec fields

| Field | Description |
| --- | --- |
| `title` / `subtitle` / `badge` / `footnote` | Title, subtitle, top-right type badge, bottom-right footnote |
| `theme` | `dark` (default) / `light` |
| `layout` | `lanes` (default when `groups` exist) / `row` / `column` |
| `groups[]` | `{ id, label, tone }`; `tone`: blue/cyan/violet/green/amber/pink/gray |
| `nodes[]` | `{ id, label, sub, kind, group }`; `kind`: client/network/service/db/cache/queue/external |
| `edges[]` | `{ from, to, label, primary, dashed }`; `primary` uses the highlighted gradient path |
| `legend` | `true` by default; generates a legend from the kinds present |

### Visual specification

- Each node has a 3px type-color bar and a type glyph; the semantic colors are fixed
  (blue = client, cyan = network, violet = service, green = storage, …)
- Groups are dashed lane frames with a glowing group title, expressing trust boundaries
- Primary edges use a `#58a6ff → #a371f7` gradient, glow, and arrowheads; normal edges
  are thin solid-color lines and can be dashed
- Edges are drawn as SVG after measuring node positions in the browser; layout is pure
  CSS, so no graph-layout library is needed
- All copy goes through `escapeHTML`, and `</script>` inside a spec is escaped to
  prevent injection

Modules: `src/lib/diagram.js` (spec → HTML), `src/lib/generator.js`
(`generateDiagram`), `src/commands/generate.js` (CLI). Regression tests:
`test/diagram.test.js`.

### Render validation and auto-repair

Before every screenshot the renderer runs **11 checks** in the browser. Any failure
triggers automatic repair (up to 8 rounds); if it still fails, `generateDiagram`
**throws and refuses to produce a bad image**:

| Rule | Checks | Auto-repair |
| --- | --- | --- |
| `canvasOverflow` | Nodes / title / legend stay inside the canvas | Tighten spacing, scale down |
| `nodeOverlap` | No two nodes overlap | Tighten spacing, scale down |
| `textClipped` | Node text is not truncated by `ellipsis` | Reduce font size stepwise, widen nodes |
| `edgeLength` | Edge length ≥ 8px (arrow visible) | Stop squeezing gaps, scale instead |
| `canvasRatio` | Content occupies ≤ 90% width / 88% height of the stage | Tighten spacing, scale down |
| `labelOverlap` | Edge labels do not overlap each other | Grid-search repositioning, smaller font |
| `labelNodeClearance` | Labels do not cover node cards | Grid-search repositioning, leader lines |
| `labelTextClearance` | **Label ↔ any text distance ≥ 8px** | Grid-search repositioning |
| `labelArrowClearance` | **Label ↔ arrow distance ≥ 12px** | Reposition, push arrow out if needed |
| `arrowClearance` | **Arrow ↔ any text distance ≥ 12px** | Auto-increase `arrowGap` |
| `arrowRendered` | **Every edge has a genuinely rendered arrowhead** | Glow goes on a separate underlay path; never put a filter on a path with a marker |

The avoidance set includes **every visible text element**: lane titles
(`.lane-label` / `.lane-head`), main / sub titles, badge, footnote, legend, node titles
and subtitles. The lane title "Forwarding / Cluster" was once overlapped by a vertical
edge label `PublishForward` by 848px², because only `.node` cards were treated as
obstacles early on.

Arrowheads are uniformly **standard solid triangles**:
`markerUnits="userSpaceOnUse"` (fixed 12×10px, not distorted by stroke width),
`orient="auto"` (points along the end tangent), `refX=11` (tip lands exactly on the
target node edge). Vertical edges are detected by whether the two node x-centers share a
column, so adjacent nodes inside one lane are no longer drawn as backward-bending curves.

Three rendering bugs were fixed along the way:

- **Missing arrowheads on primary edges**: the main path carried both
  `filter="url(#glow)"` and `marker-end`, but a horizontal path has a `getBBox()` height
  of 0. The `objectBoundingBox` filter region collapsed to zero height and Chromium
  clipped the `marker-end` along with it (exactly the 2 primary edges). The glow now
  lives on a **separate underlay path** (filter, no marker), and marker paths carry no
  filter at all. The filter itself uses `filterUnits="userSpaceOnUse"`.
- **Invisible horizontal lines**: `stroke="url(#primary)"` used the default
  `objectBoundingBox` gradient, which does not render at all on a zero-height bbox
  (pixel diff = 0). Normal edges were also too faint at 1.5px, and
  `dx=Math.max(12, …)` on a 15.8px edge made the control points cross into a loop.
  The gradient is now `gradientUnits="userSpaceOnUse"` spanning the stage width, normal
  edges use the high-contrast `edgeStrong` color at 2.2 / 3px, control points converge
  with edge length, and the minimum node gap was raised from 30 to 38px (edge length
  15.8 → 22.7px). Arrowheads use a matching high-contrast theme color.
- **Canvas proportion**: short horizontal flows automatically shrink the canvas height
  (1200×675 → as low as 1200×360) so the diagram is not stranded in a sea of empty
  space. The shrunken layout is re-validated, and falls back to the original size if it
  fails.

Print the full report:

```bash
content-publisher generate diagram spec.json --out fig.png --audit-json
```

Report example (`window.__DIAGRAM_AUDIT__`, also returned by `generateDiagram()`):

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

Use `--no-auto-fit` to disable canvas height fitting. See `test/diagram.test.js` for
regression tests (crowded layouts, arrow distances, pixel-level arrow/line rendering,
and refusal to emit bad images).

---

## Article image sizing policy

Article images are **landscape**, but the canvas is chosen from the **actual information
density** instead of forcing every figure into 4:3. Sparse figures get a flatter canvas
(no empty right/bottom margin); dense figures get a taller one.

| Mode | Logical size | Use for | Commands |
| --- | --- | --- | --- |
| **auto** (default) | measured from content, e.g. 1200×380 … 1200×900 | Illustrations, architecture / flow / sequence / deployment diagrams | `generate illustration`, `generate diagram-v2` |
| **16:9** | 1200×675 | Covers, atmosphere images, explicitly wide layouts | `generate cover`, `--aspect 16:9` |
| **3:2** | 1200×800 | Balanced figures when you want a fixed middle ground | `--aspect 3:2` |
| **4:3** | 1200×900 | Explicit dense figures that need detail | `--aspect 4:3` |
| **tight** | content bounds only | SVG source export with zero letterboxing | `--aspect tight` |

Rules:

- The ratio is the **logical canvas**; actual PNG pixels = logical size × `--scale` (2× by default, 3× for extra sharpness).
- `diagram-v2` and `generate illustration` default to `--aspect auto`: measure first, then snap to a compact landscape canvas. Explicit `16:9` / `3:2` / `4:3` still override it.
- Fitting never shrinks text: extra space is distributed into node / message spacing, and the diagram is re-laid-out at the target size. Headings pin to the top, legend / footnote to the bottom.
- Code screenshots keep their natural height (they are not landscape figures).
- Explicit `--width` / `--height` always override the preset.

**Arrow direction invariant:** an arrowhead belongs to the **target end** of an edge only.
Both renderers use `marker-end` with `orient="auto"`; `marker-start` is never used.
Reverse / return messages draw the path from source edge to target edge so the arrow
lands on the target node. `diagram-v2` exposes this as `audit.arrowDirection`, and the
legacy renderer rejects a figure when `arrowAtTarget` fails.

```bash
node bin/cli.js generate cover "标题" --out cover.png              # 16:9 · 1200×675
node bin/cli.js generate illustration "A → B → C" --out fig.png    # auto · ~912×380
node bin/cli.js generate diagram-v2 examples/flow.json --out f.png          # auto (density)
node bin/cli.js generate diagram-v2 examples/architecture.json --out a.png  # auto (density)
node bin/cli.js generate diagram-v2 examples/flow.json --aspect 4:3 --out f43.png
node bin/cli.js generate diagram-v2 examples/flow.json --aspect tight --out tight.svg
```

Size policy lives in `src/lib/size.js` (`resolveSize`, `fitCanvas`, `fitDenseCanvas`).

---

## Hand-drawn diagrams (`sketch`)

Run this from the repository root to generate the [change management example](examples/sketch.json) as a 2048 × 1152 PNG with an editable SVG alongside it.

```bash
node bin/cli.js generate sketch examples/sketch.json --out output/sketch.png
node bin/cli.js generate article-images article.md --out-dir imgs --style sketch
```

Both commands accept the same `diagram` data. The renderer aligns the cards, reserves space for labels and draws rounded return paths. For handwriting similar to the example, install Xingkai SC or Kaiti SC on the rendering machine.

- Set `groups[].icon` to `shield`, `lock`, `layers` or `false`. Use `nodes[].icon` to override a node's default icon, for example with `bell`.
- Set `edges[].label` and an optional `note` above the arrow between adjacent groups. Supply `checks` as an array of short strings below the arrow.
- For a feedback loop, add a condition to `auxNodes`. Connect the source group to that condition and the condition to each return group with `auxEdges`. Omit the anchor and ports for automatic routing along the bottom.

For a technical explainer, set `"sketchLayout": "explainer"`. Four or more groups, groups with at least four rows in the longest and two fewer in the shortest, or a return edge trigger this layout automatically. Use `"sketchLayout": "flow"` to retain equal heights for ordinary diagrams. These optional fields select the explainer layout directly.

- [Repeated evaluations](examples/sketch-explainer.json) uses `nodes[].detail` for aligned explanations, `groups[].role: "aside"` for a supporting column and a top-level `checklist` with `label` and `items` for takeaways. The checklist wraps to additional rows.
- [Reading a report](examples/sketch-report.json) places `groups[].checks` under the relevant nodes. Use `edges[].checks` for handoff criteria.
- [Evaluation feedback](examples/sketch-feedback.json) uses `"type": "return"` on edges between groups. Return paths default to dashed lines and accept `tone` and `dashed`. Returns with the same source, direction, caption and style share a horizontal segment and retain separate arrowheads.

Each example produces a 2048 × 1152 PNG at the default scale. Replace the example path in the command above to render it. Longer text and additional items can expand the canvas.

## Vector-first diagrams (`diagram-v2`, recommended)

The original Archify-style renderer measures CSS in the browser, then shrinks fonts
and scales the canvas to fit a fixed 1200×675 frame — text ends up small and often
needs a second AI pass to look publishable. `diagram-v2` replaces that for technical
figures with a **vector-first** renderer:

- **Four diagram idioms**: `architecture`, `flow`, `sequence`, `deployment` — each with
  its own visual grammar (swimlanes, decision diamonds, lifelines, trust-zone boundaries).
- **Crisp at any zoom**: pure SVG output; PNG is rendered at 2×/3× from the same source.
- **Editorial typography**: 17px node labels, clear hierarchy, no shrink-to-fit.
- **Content-sized canvas**: height follows content, with collision-aware edge labels
  that avoid nodes, lane titles, the header and each other.
- **One pass**: no `image2`-style re-rendering needed; an SVG source file is emitted
  alongside every PNG for later editing.

```bash
node bin/cli.js generate diagram-v2 examples/architecture.json --out arch.png --theme light
node bin/cli.js generate diagram-v2 examples/flow.json --out flow.png --scale 3
node bin/cli.js generate diagram-v2 - --theme dark --out d.png < spec.json
```

Spec `type` selects the renderer. Reuse the `groups` / `nodes` / `edges` fields from the
old format; `sequence` additionally uses `participants` + `messages`, and `deployment`
uses `zones` + `nodes[].zone`. See `examples/` for all four.

Modules: `src/lib/diagram-v2.js` (spec → SVG, zero deps), `src/lib/generator.js`
(`renderV2`), `src/commands/generate.js` (`diagram-v2`).

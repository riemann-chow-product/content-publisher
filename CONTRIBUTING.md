# 贡献指南

感谢你愿意为 content-publisher 做贡献。

## 开发环境

需要 Node.js 18+。

```bash
git clone https://github.com/riemann-chow-product/content-publisher.git
cd content-publisher
npm install
npm link          # 之后可直接运行 content-publisher
npm test
npm run lint
```

部分平台依赖 Playwright 浏览器自动化，首次使用需安装：

```bash
npx playwright install chromium
```

## 提交 PR 前

- `npm test` 与 `npm run lint` 通过。
- 新增平台适配器请放在 `src/platforms/`，继承 `base.js`，并补充对应测试。
- **不要提交任何真实凭证**：`~/.content-publisher/config.json` 位于用户 home 目录，永远不要把它的内容复制进仓库、示例或测试用例。示例值一律使用 `<YOUR_APPID>` 这类占位符。
- 不要提交本地测试产物、截图、二维码、二进制素材；这些已由 `.gitignore` 排除。
- 提交前可用 `npm pack --dry-run` 核对发布包内容。

## 报告问题

在 [Issues](https://github.com/riemann-chow-product/content-publisher/issues) 中说明平台、Node 版本、复现步骤，并**贴日志前先抹掉 AppSecret / Cookie / Token**。

## 项目主页

GitHub Pages 从 `main` 分支的 `/docs` 发布。站点使用原生 HTML、CSS 和 JavaScript，免构建。可在仓库根目录执行 `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs`，访问 <http://127.0.0.1:8000/> 预览。

- 中文首页为 `docs/index.html`，英文首页为 `docs/en/index.html`。同步更新两页的内容、锚点和示例。英文版的共享资源使用 `../` 路径，示例文章使用本地的 `article.md`。
- 两页共用 `docs/style.css` 和 `docs/site.js`。更新平台适配器时，同步检查两种语言的认证说明、草稿行为和示例命令。
- 站点公开资源放在 `docs/assets/`，授权信息见 `credits.txt`。请只在该目录加入页面必需的资源，勿上传本地发布产物。

### 官网 Skill 下载

`skills/content-publisher/` 是技能源文件。修改技能、`docs/article.md`、手绘样例或 LICENSE 后，在仓库根目录用 Python 3 标准库重新生成下载文件，并将 `docs/downloads/` 一起提交。

```bash
python3 scripts/package-skill.py
python3 scripts/package-skill.py --check
```

打包脚本按 `FILES` 清单收录公开文件。ZIP 内的示例和指南使用相对链接，单文件 `SKILL.md` 链接到 GitHub。网页上的 `.skill` 通过下载文件名复用 ZIP。新增引用时请检查清单和解压后的链接。

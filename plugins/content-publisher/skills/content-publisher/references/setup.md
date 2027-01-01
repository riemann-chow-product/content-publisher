# 首次配置指南

## 安装 CLI

```bash
git clone https://github.com/riemann-chow-product/content-publisher.git
cd content-publisher
npm ci
npm link
content-publisher --version
```

需要 Git、Node.js 18+ 和 npm。保留源码目录供 `npm link` 使用。如果终端可以运行 CLI，但助手找不到命令，请检查助手运行环境的 PATH，然后重启客户端。

## 配置各平台

在本机终端输入凭证。`content-publisher account list` 只显示配置状态。X 和微博的本地草稿无需凭证，正式发布前再配置账号。

### 微信公众号、语雀、微博、X

只运行目标平台对应的命令：

```bash
content-publisher account setup --platform wechat  # AppID 和 AppSecret
content-publisher account setup --platform yuque   # 个人令牌与知识库路径，如 team/book
content-publisher account setup --platform weibo   # UID 和 OAuth 令牌
content-publisher account setup --platform x       # OAuth 2.0 用户访问令牌
```

### 浏览器登录

在源码目录安装 Chromium。以知乎为例，在弹出的窗口中登录并进入写作页：

```bash
npx playwright install chromium
content-publisher account setup --platform zhihu --browser
content-publisher config verify zhihu
```

掘金、简书、今日头条、51CTO、SegmentFault 和开源中国分别将 `zhihu` 换成 `juejin`、`jianshu`、`toutiao`、`51cto`、`segmentfault` 或 `oschina`。CSDN 和腾讯云开发者社区也需要 Chromium，按[官网平台指南](https://riemann-chow-product.github.io/content-publisher/#platforms)配置 Cookie。

## 多环境（可选）

用 `--profile` 为指定账号保存凭证，发布时用 `--account` 选择该账号：

```bash
content-publisher account setup --platform wechat --profile work
content-publisher publish article.md --platform wechat --account work --cover cover.jpg
```

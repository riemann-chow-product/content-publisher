# 配置参考

所有配置存储在 `~/.content-publisher/config.json`。

## 配置命令

```bash
content-publisher config set <key> <value>
content-publisher config get <key>
content-publisher config list
content-publisher config delete <key>
```

## 配置项

### 微信公众号

| 键 | 说明 |
|---|---|
| `wechat.appid` | AppID |
| `wechat.appsecret` | AppSecret |
| `wechat.default-author` | 默认作者名 |
| `wechat.default-template` | 默认模板 ID |

### 知乎

| 键 | 说明 |
|---|---|
| `zhihu.cookie` | 手动配置 Cookie，也可以用 `account setup --platform zhihu --browser` 在本机登录 |

### 语雀

| 键 | 说明 |
|---|---|
| `yuque.token` | 个人访问令牌 |
| `yuque.default-repo` | 知识库路径，如 `team/book` |

### 微博

| 键 | 说明 |
|---|---|
| `weibo.access_token` | OAuth Access Token |
| `weibo.uid` | 用户 UID |

### X.com

| 键 | 说明 |
|---|---|
| `x.bearer-token` | OAuth 2.0 用户访问令牌（需 tweet.read / tweet.write / users.read / media.write） |
| `x.username` | 用户名，用于生成帖子链接 |
| `x.premium` | X Premium 账号，25000 字符上限 |
| `x.post-limit` | 自定义每条帖子的字符上限 |
| `x.max-tweets` | thread 最大条数（默认 25） |
| `x.thread-numbering` | 是否添加 `1/n` 编号（默认 true） |
| `x.draft-dir` | 本地草稿目录 |
| `x.api-base` | 自定义 API 地址 |
| `x.upload-base` | 自定义媒体上传地址（默认 `https://upload.twitter.com/2`） |
| `x.upload-media` | 是否上传图片到 X（默认 false；当前 OAuth2 用户令牌通常无法使用媒体上传端点） |

### 全局

| 键 | 说明 |
|---|---|
| `global.default-platform` | 默认平台 |
| `global.default-cover` | 默认封面图路径 |
| `global.editor` | 打开草稿的编辑器 |

## Profile 多环境

```bash
# 新建
content-publisher config profile add <name>

# 切换
content-publisher config profile use <name>

# 删除
content-publisher config profile del <name>

# 列出
content-publisher config profile list
```

用 `content-publisher account list --profile <name>` 检查该账号配置状态。

临时使用其他 profile（不加 `--profile` 参数的情况下）：

```bash
content-publisher publish article.md --platform wechat --account <profile-name>
```

/**
 * 腾讯云开发者社区平台适配器
 *
 * 腾讯云开发者社区没有开放的发文 API，采用 Playwright 驱动官方编辑器完成发布：
 *   1. 注入 Cookie 登录 cloud.tencent.com
 *   2. 关闭「新版编辑器」引导弹窗，切换到 Markdown 编辑器（Monaco 内核）
 *   3. 通过编辑器工具栏的图片输入入口逐张直传图片到腾讯云 COS，监听响应拿 CDN URL
 *   4. 用 CDN URL 替换正文里的本地图片路径
 *   5. 用 window.monaco.editor 的 model.setValue 灌入正文，填写标题
 *   6. 点「保存草稿」（draft=true）或「发布」
 *
 * 关键 DOM（2026-12 实测）：
 *   标题：textarea.article-title
 *   切换 Markdown：a「切换到Markdown编辑器」
 *   正文：window.monaco.editor.getModels()[0]
 *   图片上传：.qa-r-editor-btn.select-file input[type=file]
 *   CDN 响应：https://<bucket>.cos.<region>.myqcloud.com/column/article/...
 *   保存草稿：button「保存草稿」
 *
 * 注意：腾讯编辑器要求代码块必须标语言（纯文本用 txt 不用 text）、
 *       表头别用 # 开头、正文不要 H1（标题走独立输入框）。
 */
'use strict';

const BasePlatform = require('./base');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

function parseFrontMatter(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { meta: {}, body: md };
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: md.slice(m[0].length) };
}

class TencentCloudPlatform extends BasePlatform {
  get name() { return '腾讯云开发者社区'; }
  get id() { return 'tencentcloud'; }

  constructor({ config, logger }) {
    super({ config, logger });
    this.writeUrl = 'https://cloud.tencent.com/developer/article/write';
  }

  async verify() {
    const cookie = this.config.get('tencentcloud.cookie');
    if (!cookie) return { valid: false, message: '未配置腾讯云开发者社区 Cookie' };
    return { valid: true, message: 'Cookie 已配置（浏览器发布，请在后台确认）' };
  }

  async uploadImage() {
    throw new Error('腾讯云图片走编辑器直传，不使用 uploadImage');
  }

  /** 把字符串 Cookie 转成 Playwright cookie 数组 */
  _cookieArray(cookie) {
    return cookie.split(';').map(s => s.trim()).filter(Boolean).map(pair => {
      const i = pair.indexOf('=');
      return {
        name: pair.slice(0, i),
        value: pair.slice(i + 1),
        domain: '.tencent.com',
        path: '/',
        httpOnly: false,
        secure: true,
      };
    });
  }

  /**
   * 关闭「新版编辑器」引导弹窗（若出现）
   */
  async _dismissGuide(page) {
    const modal = page.locator('.c-modal-visible');
    if (await modal.count()) {
      const skip = modal.getByText('暂不体验', { exact: true });
      if (await skip.count()) {
        try { await skip.click(); } catch (e) { /* 忽略 */ }
        await page.waitForTimeout(1000);
      }
    }
  }

  /**
   * 切换到 Markdown 编辑器（Monaco）
   */
  async _switchToMarkdown(page) {
    const sw = page.getByText('切换到Markdown编辑器', { exact: false });
    if (await sw.count()) {
      await sw.first().click({ force: true });
      await page.waitForTimeout(3500);
      return true;
    }
    return false;
  }

  /**
   * 单张图片上传：逐个用编辑器 file input 上传，监听 COS 响应拿 CDN URL
   */
  async _uploadOne(ctx, state, filePath, sleep) {
    const fileName = path.basename(filePath);
    for (let attempt = 1; attempt <= 3; attempt++) {
      state.pending = { file: fileName, url: null };
      const page = await ctx.newPage();
      try {
        await page.goto(this.writeUrl, { waitUntil: 'domcontentloaded', timeout: 40000 });
        await page.waitForTimeout(6000);
        await this._dismissGuide(page);
        await this._switchToMarkdown(page);
        const input = page.locator('.qa-r-editor-btn.select-file input[type=file]').first();
        if (await input.count() === 0) {
          this.logger.warn(`第${attempt}次未找到图片上传入口(${fileName})`);
          continue;
        }
        await input.setInputFiles(filePath);
        const deadline = Date.now() + 25000;
        while (Date.now() < deadline) {
          if (state.pending && state.pending.url) {
            return state.pending.url;
          }
          await sleep(250);
        }
        this.logger.warn(`第${attempt}次上传超时(${fileName})，重试`);
      } catch (e) {
        this.logger.warn(`第${attempt}次上传失败(${fileName}): ${e.message.split('\n')[0]}`);
      } finally {
        await page.close().catch(() => {});
      }
      await sleep(800);
    }
    throw new Error('图片上传失败(多次重试): ' + fileName);
  }

  /**
   * 完成发布面板：文章来源 / 专栏 / 标签 / 封面 / 关闭自动插链 / 确认发布
   * 面板 DOM（2026-12 实测）：
   *   来源 radio：input.c-radio[value=1|2|3]（1=原创 2=转载 3=翻译外文）
   *   专栏 checkbox：input.c-checkbox，label 含「（我创建的专栏）」
   *   标签：input.com-2-tag-input（第 1 个=文章标签搜索，第 2 个=自定义关键词）
   *   封面：input.col-editor-upload-input（accept 图片）
   *   设置 checkbox：label 含「开启评论」「开启产品关键词自动添加超链接」
   *   提交：button「确认发布」
   */
  async _completePublishPanel(page, { tags, coverPath, column, source, autoLink }, sleep) {
    // 1) 文章来源 radio（用 label 点击，触发 React onChange）
    const sourceLabel = source === '转载' ? '转载' : (source === '翻译外文' ? '翻译外文' : '原创');
    const srcLabel = page.locator('label.com-check-item', { hasText: sourceLabel }).first();
    if (await srcLabel.count()) {
      await srcLabel.click();
      this.logger.info(`文章来源: ${sourceLabel}`);
    }

    // 2) 专栏（checkbox，用 label 点击触发 React 状态）
    if (column) {
      const colLabel = page.locator('label', { hasText: column }).first();
      if (await colLabel.count()) {
        await colLabel.click();
        this.logger.info(`专栏: ${column}`);
      } else {
        this.logger.warn(`未找到专栏「${column}」，将不选择专栏`);
      }
    }

    // 3) 标签：站内标签是必填项（不填则「确认发布」被前端静默拦截）
    //    第 1 个 com-2-tagsinput 是站内标签搜索，候选只应在 `.com-2-tagsinput-dropdown-menu li` 里找；
    //    第 2 个 com-2-tag-input 是自定义关键词，按回车创建。
    const tagInputs = page.locator('input.com-2-tag-input');
    if (await tagInputs.count() >= 2) {
      const siteTagInput = tagInputs.first();
      const siteTagComponent = page.locator('.com-2-tagsinput').first();
      let siteTagFilled = false;

      const selectSiteTag = async (keyword) => {
        await siteTagInput.click();
        await siteTagInput.fill(keyword);
        await sleep(1500);
        const menu = page.locator('.com-2-tagsinput-dropdown.show .com-2-tagsinput-dropdown-menu').first();
        const candidates = menu.locator('li');
        const n = await candidates.count();
        if (n > 0) {
          let chosen = candidates.first();
          const lower = keyword.toLowerCase();
          for (let i = 0; i < n; i++) {
            const txt = ((await candidates.nth(i).innerText()) || '').trim();
            if (txt.toLowerCase() === lower || txt.toLowerCase().includes(lower)) {
              chosen = candidates.nth(i);
              break;
            }
          }
          await chosen.click();
        } else {
          // 兜底：候选还没渲染时走键盘选择
          await siteTagInput.press('ArrowDown');
          await siteTagInput.press('Enter');
        }
        await sleep(600);
        const chip = siteTagComponent.locator('.com-2-tag-txt').first();
        if (await chip.count()) {
          siteTagFilled = true;
          this.logger.info(`站内标签: ${((await chip.innerText()) || '').trim()}`);
          return true;
        }
        return false;
      };

      for (const t of (tags || [])) {
        try {
          if (await selectSiteTag(t)) break;
        } catch (e) { /* 试下一个 */ }
      }
      if (!siteTagFilled) {
        try {
          if (await selectSiteTag('AI')) {
            this.logger.info('站内标签: 已选第一个候选（兜底）');
          }
        } catch (e) { /* 忽略 */ }
      }
      if (!siteTagFilled) {
        throw new Error('腾讯云发布面板未选中站内标签，终止发布（避免只生成草稿）');
      }

      // 自定义关键词
      const custom = tagInputs.nth(1);
      for (const t of (tags || []).slice(0, 5)) {
        try {
          await custom.fill(t);
          await page.keyboard.press('Enter');
          await sleep(200);
        } catch (e) { this.logger.warn(`关键词「${t}」填写跳过`); }
      }
      this.logger.info(`关键词: ${(tags || []).slice(0, 5).join(', ')}`);
    }

    // 4) 关闭「产品关键词自动添加超链接」（踩坑经验：默认勾选会像插广告）
    if (!autoLink) {
      const cbs = page.locator('input.c-checkbox');
      const n = await cbs.count();
      for (let i = 0; i < n; i++) {
        const cb = cbs.nth(i);
        const labelText = await cb.evaluate(el => (el.closest('label') || el.parentElement || {}).innerText || '');
        if (labelText.includes('自动添加超链接') && await cb.isChecked()) {
          await cb.uncheck({ force: true });
          this.logger.info('已关闭「关键词自动添加超链接」');
        }
      }
    }

    // 5) 封面上传
    if (coverPath && require('fs').existsSync(coverPath)) {
      const coverInput = page.locator('input.col-editor-upload-input').first();
      if (await coverInput.count()) {
        await coverInput.setInputFiles(coverPath);
        this.logger.info(`封面上传: ${require('path').basename(coverPath)}`);
        await sleep(6000);
      }
    }

    // 6) 确认发布，并核验是否真的触发发布请求（否则会静默变成草稿）
    const publishCalls = [];
    const onResponse = resp => {
      const u = resp.url();
      if (u.includes('/developer/api/') &&
          !u.includes('/tag/search') &&
          !u.includes('getDraftDetail') &&
          !u.includes('/creator/articleList')) {
        publishCalls.push(`${resp.request().method()} ${u}`);
      }
    };
    page.on('response', onResponse);

    const confirm = page.getByText('确认发布', { exact: true }).first();
    if (await confirm.count()) {
      await confirm.click();
      this.logger.info('已点击「确认发布」');
      await sleep(6000);
      page.off('response', onResponse);
      const stillOpen = await page.getByText('确认发布', { exact: true }).count();
      if (stillOpen && publishCalls.length === 0) {
        throw new Error('腾讯云未受理发布请求：确认发布后面板仍打开，未观察到发布接口调用');
      }
      if (publishCalls.length) this.logger.info(`发布接口调用: ${publishCalls.length}`);
      return true;
    }
    page.off('response', onResponse);
    this.logger.warn('未找到「确认发布」按钮');
    return false;
  }

  /**
   * 发布文章到腾讯云开发者社区
   */
  async publish(article) {
    const { sourceFile, baseDir, draft = true, cover } = article;
    if (!sourceFile || !fs.existsSync(sourceFile)) {
      throw new Error('腾讯云开发者社区发布需要源 Markdown 文件路径（sourceFile）');
    }
    const cookie = this.config.get('tencentcloud.cookie');
    if (!cookie) throw new Error('腾讯云 Cookie 未配置，请运行: content-publisher config set tencentcloud.cookie <COOKIE>');

    const raw = fs.readFileSync(sourceFile, 'utf8');
    const { meta, body: rawBody } = parseFrontMatter(raw);
    const title = article.title || meta.title || path.basename(sourceFile, '.md');
    const tags = (article.tags && article.tags.length) ? article.tags : (meta.tags || '').split(',').map(s => s.trim()).filter(Boolean);

    // 腾讯云社区审核会把公众号二维码/引导图判为广告引流，发布时剔除该图。
    const body = rawBody
      .replace(/!\[[^\]]*公众号[^\]]*\]\([^)]*wechat-follow[^)]*\)/gi, '')
      .replace(/!\[[^\]]*\]\([^)]*wechat-follow[^)]*\)/gi, '');
    if (body !== rawBody) this.logger.info('已移除公众号引导图（腾讯云审核视为引流信息）');

    // 收集正文里的本地图片引用
    const imgRefs = [...body.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)]
      .map(m => m[1])
      .filter(p => !/^https?:/.test(p))
      .map(p => path.resolve(baseDir || path.dirname(sourceFile), p));
    const uniqueImgs = [...new Set(imgRefs)];

    const cookies = this._cookieArray(cookie);
    const state = { pending: null };
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    const browser = await chromium.launch();
    try {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      await ctx.addCookies(cookies);

      // 监听 COS 图片上传响应，拿到 CDN URL（无 query 签名）
      ctx.on('response', resp => {
        const u = resp.url();
        // 形如 https://<bucket>.cos.<region>.myqcloud.com/column/article/...
        if (u.includes('.cos.') && u.includes('myqcloud.com') && /column\/article\//.test(u)) {
          const clean = u.split('?')[0];
          if (state.pending && !state.pending.url) {
            state.pending.url = clean;
            this.logger.info(`图片上传成功: ${state.pending.file} -> ${clean}`);
          }
        }
      });

      // 逐张上传图片
      const urlMap = {};
      for (const img of uniqueImgs) {
        try {
          urlMap[path.basename(img)] = await this._uploadOne(ctx, state, img, sleep);
        } catch (e) {
          this.logger.warn(e.message);
        }
      }

      // 用 CDN URL 替换正文本地图片路径
      let finalBody = body;
      for (const [name, url] of Object.entries(urlMap)) {
        finalBody = finalBody.split(name).join(url);
      }
      finalBody = finalBody.replace(/!\[([^\]]*)\]\((?!https?:)[^)]+\)/g, (mm, alt) => `![${alt}](图片上传失败)`);

      // 打开主页面，切 Markdown 编辑器
      const page = await ctx.newPage();
      await page.goto(this.writeUrl, { waitUntil: 'domcontentloaded', timeout: 40000 });
      await page.waitForTimeout(6000);
      await this._dismissGuide(page);
      await this._switchToMarkdown(page);

      // 填写标题（textarea.article-title）
      const titleInput = page.locator('textarea.article-title').first();
      if (await titleInput.count()) {
        await titleInput.fill(title);
      } else {
        this.logger.warn('未找到标题输入框，标题可能未被填充');
      }

      // 用 Monaco model.setValue 灌入正文
      const injected = await page.evaluate((md) => {
        if (window.monaco && window.monaco.editor) {
          const models = window.monaco.editor.getModels();
          if (models.length) {
            models[0].setValue(md);
            return true;
          }
        }
        return false;
      }, finalBody);
      if (!injected) {
        // 退化方案：点编辑区全选后粘贴
        const editor = page.locator('.monaco-editor').first();
        if (await editor.count()) {
          await editor.click();
          await page.keyboard.press('ControlOrMeta+A');
          await page.keyboard.insertText(finalBody);
        }
      }
      await page.waitForTimeout(1500);

      // 标签：腾讯在发布面板里设置，草稿阶段可选；这里尝试在页面寻找标签输入
      if (tags.length) {
        try {
          const tagInput = page.locator('input[placeholder*="标签"], .tag-input input').first();
          if (await tagInput.count()) {
            for (const t of tags) { await tagInput.fill(t); await page.keyboard.press('Enter'); }
          }
        } catch (e) { this.logger.warn('标签填写跳过: ' + e.message.split('\n')[0]); }
      }

      // 保存草稿 or 正式发布
      let saved = false;
      if (draft) {
        const saveBtn = page.getByText('保存草稿', { exact: true }).first();
        if (await saveBtn.count()) {
          await saveBtn.click();
          saved = true;
          this.logger.info('点击「保存草稿」');
        }
      } else {
        const pubBtn = page.getByText('发布', { exact: true }).first();
        if (await pubBtn.count()) {
          await pubBtn.click();
          this.logger.info('点击「发布」，打开发布属性面板');
          await page.waitForTimeout(3500);
          const coverPath = cover ? path.resolve(baseDir || path.dirname(sourceFile), cover) : null;
          saved = await this._completePublishPanel(page, {
            tags,
            coverPath,
            column: this.config.get('tencentcloud.column') || '',
            source: this.config.get('tencentcloud.source') || '原创',
            autoLink: String(this.config.get('tencentcloud.auto-link')) === 'true',
          }, sleep);
        }
      }

      await page.waitForTimeout(4000);
      const resultText = (await page.locator('body').innerText()).slice(0, 400);
      const hint = /成功|已保存|草稿|审核|发布/.test(resultText) ? resultText.replace(/\n/g, ' ').slice(0, 160) : '';

      return {
        url: '',
        draft: !!draft,
        message: saved
          ? `已${draft ? '保存草稿' : '正式发布'}，请在腾讯云开发者社区「创作者中心」确认${hint ? '（' + hint + '）' : ''}`
          : '已尝试保存，请到腾讯云开发者社区后台确认',
      };
    } finally {
      await browser.close();
    }
  }

  async listTemplates() {
    return [
      { id: 'default', name: '默认', description: '标准技术博客' },
      { id: 'deep', name: '深度技术', description: '源码/架构/原理类' },
    ];
  }

  async getTemplatePrompt() {
    return '# 腾讯云开发者社区写作规范\n\n- 标题走独立输入框，正文不要 H1\n- 代码块必须标语言，纯文本用 txt 不用 text\n- 表头用纯文字，不用 # 开头\n- 正文字数不少于 140 字';
  }
}

module.exports = TencentCloudPlatform;

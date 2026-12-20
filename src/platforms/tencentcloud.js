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
   * 发布文章到腾讯云开发者社区
   */
  async publish(article) {
    const { sourceFile, baseDir, draft = true } = article;
    if (!sourceFile || !fs.existsSync(sourceFile)) {
      throw new Error('腾讯云开发者社区发布需要源 Markdown 文件路径（sourceFile）');
    }
    const cookie = this.config.get('tencentcloud.cookie');
    if (!cookie) throw new Error('腾讯云 Cookie 未配置，请运行: content-publisher config set tencentcloud.cookie <COOKIE>');

    const raw = fs.readFileSync(sourceFile, 'utf8');
    const { meta, body } = parseFrontMatter(raw);
    const title = article.title || meta.title || path.basename(sourceFile, '.md');
    const tags = (article.tags && article.tags.length) ? article.tags : (meta.tags || '').split(',').map(s => s.trim()).filter(Boolean);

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

      // 保存草稿 or 发布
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
          saved = true;
          this.logger.info('点击「发布」（后续专栏/标签/封面需在页面确认）');
        }
      }

      await page.waitForTimeout(4000);
      const resultText = (await page.locator('body').innerText()).slice(0, 300);
      const hint = /成功|已保存|草稿/.test(resultText) ? resultText.replace(/\n/g, ' ').slice(0, 120) : '';

      return {
        url: '',
        draft: !!draft,
        message: saved
          ? `已${draft ? '保存草稿' : '点击发布'}，请在腾讯云开发者社区「创作者中心-草稿箱」确认${hint ? '（' + hint + '）' : ''}`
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

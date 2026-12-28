'use strict';

const { EditorPlatform, waitFor } = require('./editor');

class JianshuPlatform extends EditorPlatform {
  get name() { return '简书'; }
  get id() { return 'jianshu'; }

  static editor = {
    url: 'https://www.jianshu.com/writer',
    domain: 'jianshu.com',
    title: 'input[placeholder*="标题"], input._24i7u, input[name="title"], input.title, input[type="text"][maxlength="100"]',
    body: '#kalamu-area[contenteditable="true"], .kalamu-area[contenteditable="true"], .simditor-body[contenteditable="true"], .CodeMirror, textarea#editor, textarea.markdown, .ProseMirror[contenteditable="true"]',
    newNote: true,
    draftPath: /\/writer#\/notebooks\/\d+\/notes\/\d+/,
    save: /^(保存|保存草稿|存草稿)$/,
    publish: /^发布$/,
    confirm: /^(确认发布|发布文章|发布到简书)$/,
    articlePath: /^\/p\/[a-z0-9]+\/?$/i,
  };

  async isReady(page) {
    if (await page.getByText(/继续操作前请注册或者登录|请先登录/).first().isVisible()) return false;
    const create = page.getByText('新建文章', { exact: true }).first();
    return await create.isVisible() && (await this.titleField(page).isVisible() ||
      await page.locator('a[href*="notebooks/"], [data-notebook-id]').first().isVisible());
  }

  async prepare(page) {
    const notebook = this.config.get('jianshu.notebook');
    if (notebook) {
      const item = page.getByText(notebook, { exact: true }).filter({ visible: true });
      if (await item.count() !== 1) throw new Error('Choose a unique, existing jianshu.notebook.');
      await item.click();
    }
    const previous = page.url();
    const previousTitle = await this.titleField(page).elementHandle({ timeout: 1000 }).catch(() => null);
    await page.getByText('新建文章', { exact: true }).first().click();
    await waitFor(async () => {
      const changed = page.url() !== previous || !previousTitle ||
        !await previousTitle.evaluate(el => el.isConnected).catch(() => false);
      return changed && await super.isReady(page);
    }, 'No new Jianshu article was opened. Check the selected notebook.');
  }

  async listTemplates() {
    return [
      { id: 'default', name: '默认文章', description: '标准文章格式' },
      { id: 'story', name: '故事体', description: '叙事风格，适合经验分享' },
    ];
  }

  async getTemplatePrompt(templateId) {
    return `# 简书 — 默认模板写作规范

## 标题
- 建议 10~30 字
- 简洁有力

## 正文结构
1. 开篇引入
2. 核心内容（小标题分段）
3. 总结 + 引导互动

## 格式
- Markdown 原生语法
- 简书对 HTML 支持有限，建议纯 Markdown

## 字数建议 1000-3000 字`;
  }
}

module.exports = JianshuPlatform;

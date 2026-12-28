'use strict';

const { EditorPlatform } = require('./editor');

class Cto51Platform extends EditorPlatform {
  get name() { return '51CTO'; }
  get id() { return '51cto'; }

  static editor = {
    url: 'https://blog.51cto.com/blogger/publish',
    domain: '51cto.com',
    title: '#title, #blog-title, input[placeholder*="标题"], textarea[placeholder*="标题"]',
    body: '.CodeMirror, .cm-content[contenteditable="true"], textarea#content, .w-e-text[contenteditable="true"], .w-e-text-container [contenteditable="true"], .ProseMirror[contenteditable="true"], .vditor-wysiwyg [contenteditable="true"]',
    save: /^(保存草稿|存草稿|存为草稿|保存到草稿箱|保存至草稿箱)$/,
    publish: /^(发布|发布文章|发布博文)$/,
    confirm: /^(确认发布|确定发布|立即发布|提交审核)$/,
    articlePath: /^\/(?:[A-Za-z0-9_-]+)\/\d+\/?$/,
  };

  bodyField(page) {
    // The legacy rich editor hosts its editable body in a same-page iframe.
    return this.frameBody || super.bodyField(page);
  }

  async isReady(page) {
    if (await super.isReady(page)) return true;
    const frame = page.locator('iframe#ueditor_0, iframe#content_ifr, iframe.ke-edit-iframe').first();
    if (!await frame.isVisible() || !await this.titleField(page).isVisible()) return false;
    this.frameBody = frame.contentFrame().locator('body[contenteditable="true"]');
    return this.frameBody.isVisible();
  }

  async listTemplates() {
    return [
      { id: 'default', name: '默认文章', description: '标准技术博客格式' },
      { id: 'tutorial', name: '教程实战', description: '步骤演示类' },
    ];
  }

  async getTemplatePrompt(templateId) {
    const prompts = {
      default: `# 51CTO — 默认模板写作规范

## 标题
- 建议 15~30 字，技术关键词前置

## 正文结构
1. 开篇（痛点引入）
2. 核心内容（小标题分段）
3. 总结 + 引导互动

## 格式
- 支持富文本 HTML
- 代码块标注语言类型

## 字数建议 1500-4000 字`,
      tutorial: `# 51CTO — 教程实战模板

## 适用场景
步骤演示 / 环境搭建 / 入门指南

## 结构
目标说明 → 环境准备 → 步骤详解 → FAQ → 验证总结

## 字数建议 1500-3500 字`,
    };
    return prompts[templateId] || prompts.default;
  }
}

module.exports = Cto51Platform;

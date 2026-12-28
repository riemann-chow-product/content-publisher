'use strict';

const { EditorPlatform } = require('./editor');

class OschinaPlatform extends EditorPlatform {
  get name() { return '开源中国'; }
  get id() { return 'oschina'; }

  static editor = {
    domain: 'oschina.net',
    url: 'https://my.oschina.net/blog/ai-write',
    loginUrl: 'https://www.oschina.net/',
    title: '#blog-title, input[name="title"], input[placeholder*="标题"], textarea[placeholder*="标题"], .title [contenteditable="true"]',
    body: '.CodeMirror, .cm-content[contenteditable="true"], textarea[name="content"], textarea#content, .ProseMirror[contenteditable="true"], .vditor-ir [contenteditable="true"], .vditor-wysiwyg [contenteditable="true"], .w-e-text[contenteditable="true"]',
    save: /^(存草稿|保存草稿|存为草稿|保存为草稿|保存至草稿箱|保存到草稿箱)$/,
    publish: /^(发布|发布博客|发布文章)$/,
    confirm: /^(确认发布|确定发布|立即发布)$/,
    articlePath: /^\/(?:u\/\d+|[\w-]+)\/blog\/\d+\/?$/,
  };

  get editorUrl() {
    const space = this.config.get('oschina.space');
    if (!space) return this.settings.url;
    if (!/^(?:u\/\d+|[\w-]+)$/.test(space)) throw new Error('Set oschina.space to your space name or u/ID.');
    return `https://my.oschina.net/${space}/blog/write`;
  }

  async listTemplates() {
    return [
      { id: 'default', name: '默认文章', description: '标准博客格式' },
      { id: 'open-source', name: '开源项目', description: '项目介绍/源码分析类' },
    ];
  }

  async getTemplatePrompt(templateId) {
    const prompts = {
      default: `# 开源中国 — 默认模板写作规范

## 标题
- 建议 15~30 字

## 正文结构
1. 开篇引入
2. 核心内容（小标题分段）
3. 总结

## 格式
- 支持富文本 HTML 和 Markdown

## 字数建议 1000-4000 字`,
      'open-source': `# 开源中国 — 开源项目模板

## 适用场景
项目介绍 / 源码分析 / 技术选型

## 结构
项目概述 → 核心特性 → 架构分析 → 使用指南`,
    };
    return prompts[templateId] || prompts.default;
  }
}

module.exports = OschinaPlatform;

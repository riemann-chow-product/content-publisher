'use strict';

const { EditorPlatform } = require('./editor');

class SifouPlatform extends EditorPlatform {
  get name() { return '思否'; }
  get id() { return 'sifou'; }

  static editor = {
    url: 'https://segmentfault.com/write',
    domain: 'segmentfault.com',
    title: 'input#title, input[name="title"], input[placeholder*="标题"], textarea[placeholder*="标题"]',
    body: '.CodeMirror, .cm-content[contenteditable="true"], textarea[name="text"], textarea#editor, textarea#content, .ProseMirror[contenteditable="true"]',
    draftPath: /\/write\?(?:[^#]*&)?(?:draftId|draft_id|id)=\d+/,
    save: /^(存草稿|保存草稿|保存为草稿|存为草稿)$/,
    publish: /^(发布|发布文章|提交发布)$/,
    confirm: /^(确认发布|确定发布|确认并发布)$/,
    articlePath: /^\/a\/\d+\/?$/,
  };

  async listTemplates() {
    return [
      { id: 'default', name: '默认文章', description: '标准问答/文章格式' },
      { id: 'qa', name: '问答格式', description: '问题解答类内容' },
    ];
  }

  async getTemplatePrompt(templateId) {
    const prompts = {
      default: `# 思否 — 默认模板写作规范

## 标题
- 建议 15~30 字，技术关键词前置

## 正文结构
1. 开篇引入
2. 核心内容（小标题分段）
3. 总结 + 引导互动

## 格式
- 支持 Markdown 和 HTML 混合
- 代码块标注语言类型

## 字数建议 1000-4000 字`,
      qa: `# 思否 — 问答格式模板

## 适用场景
技术问题解答 / 排查记录

## 结构
问题描述 → 分析过程 → 解决方案 → 总结`,
    };
    return prompts[templateId] || prompts.default;
  }
}

module.exports = SifouPlatform;

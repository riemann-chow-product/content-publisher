'use strict';

const { EditorPlatform } = require('./editor');

class ToutiaoPlatform extends EditorPlatform {
  get name() { return '头条'; }
  get id() { return 'toutiao'; }

  static editor = {
    url: 'https://mp.toutiao.com/profile_v4/graphic/publish',
    domain: 'toutiao.com',
    title: 'textarea[placeholder*="标题"], input[placeholder*="标题"], .article-title textarea, .title-input [contenteditable="true"]',
    body: '.ProseMirror[contenteditable="true"]:not(.title-input *), .syl-editor [contenteditable="true"]',
    save: /^(存草稿|保存草稿|保存至草稿箱|存入草稿箱)$/,
    saved: /^(?:(?:草稿|内容)?已(?:自动)?保存(?:至草稿箱|到草稿箱)?|保存成功|草稿保存成功|已存入草稿箱)[！!。\s\d:：]*$/,
    publish: /^(预览并发布|预览并提交|发布)$/,
    confirm: /^(确认发布|确认提交|提交审核|确定发布)$/,
    articlePath: /^\/article\/\d+\/?$/,
  };

  async listTemplates() {
    return [
      { id: 'default', name: '默认文章', description: '标准文章格式' },
      { id: 'news', name: '资讯快讯', description: '适合热点/新闻类内容' },
    ];
  }

  async getTemplatePrompt(templateId) {
    return `# 头条 — 默认模板写作规范

## 标题
- 建议 15~30 字，信息密度高
- 可用数字、疑问句增加吸引力

## 正文结构
1. 开篇（痛点/数据引入）
2. 核心内容（小标题分段）
3. 总结

## 格式
- 支持富文本 HTML
- 图片自动上传到头条 CDN

## 字数建议 800-3000 字`;
  }
}

module.exports = ToutiaoPlatform;

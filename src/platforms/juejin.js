'use strict';

const { EditorPlatform } = require('./editor');

class JuejinPlatform extends EditorPlatform {
  get name() { return '掘金'; }
  get id() { return 'juejin'; }

  static editor = {
    url: 'https://juejin.cn/editor/drafts/new?v=2',
    domain: 'juejin.cn',
    title: 'input.title-input, input[placeholder*="标题"], textarea[placeholder*="标题"]',
    body: '.CodeMirror, .cm-content[contenteditable="true"], textarea.markdown-editor, .bytemd-editor textarea, .ProseMirror[contenteditable="true"]',
    draftPath: /\/editor\/drafts\/\d+/,
    saved: /^(?:已保存|保存成功|已保存至草稿箱|草稿已保存|已自动保存至草稿箱|自动保存成功)[！!。\s\d:：]*$/,
    publish: /^发布$/,
    confirm: /^(确认并发布|确认发布)$/,
    articlePath: /^\/post\/\d+\/?$/,
  };

  async listTemplates() {
    return [
      { id: 'default', name: '默认文章', description: '标准技术文章格式' },
      { id: 'deep', name: '深度解析', description: '源码/架构/原理类深度内容' },
      { id: 'tutorial', name: '教程实战', description: '步骤演示/环境搭建类' },
    ];
  }

  async getTemplatePrompt(templateId) {
    const prompts = {
      default: `# 掘金 — 默认模板写作规范

## 标题
- 建议 15~30 字，技术关键词前置
- 推荐格式：\`XXX 原理详解 | 从入门到精通\`
- 可用 emoji 增加吸引力

## 正文结构
1. **开篇**：痛点或数据引入（100-200字）
2. **核心**：小标题分段，每段 200-500 字
3. **结尾**：总结 + 引导互动

## 格式
- Markdown 原生语法
- 代码块标注语言类型 (\`\`\`javascript)
- 表格用 Markdown 表格语法

## 配图
- 每 300-500 字配一张图
- 图片自动上传到掘金 CDN

## 字数
- 建议 1500-4000 字`,
      deep: `# 掘金 — 深度解析模板

## 适用场景
源码分析 / 架构设计 / 系统原理 / 技术选型

## 结构
1. 背景（为什么需要了解这个）
2. 核心原理（主体，分多个 ## 小节）
3. 关键代码/架构图
4. 对比分析（优缺点、适用场景）
5. 总结与延伸

## 字数建议 2500-6000 字`,
      tutorial: `# 掘金 — 教程实战模板

## 适用场景
步骤演示 / 环境搭建 / 入门指南

## 结构
1. 目标说明
2. 环境准备
3. 步骤详解（每步含命令和预期结果）
4. 常见问题 FAQ
5. 验证与总结

## 字数建议 1500-3500 字`,
    };
    return prompts[templateId] || prompts.default;
  }
}

module.exports = JuejinPlatform;

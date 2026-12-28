'use strict';

const { EditorPlatform } = require('./editor');

class ZhihuPlatform extends EditorPlatform {
  get name() { return '知乎'; }
  get id() { return 'zhihu'; }

  static editor = {
    domain: 'zhihu.com',
    url: 'https://zhuanlan.zhihu.com/write',
    title: 'textarea.Input[placeholder*="标题"], .WriteIndex-titleInput textarea, textarea[placeholder*="标题"], input[placeholder*="标题"]',
    body: '.DraftEditor-root [contenteditable="true"], .public-DraftEditor-content[contenteditable="true"], .ProseMirror[contenteditable="true"]',
    draftPath: /\/p\/\d+\/edit(?:[?#]|$)/,
    publish: /^发布$/,
    confirm: /^(确认发布|发布文章|确定发布)$/,
    articlePath: /^\/p\/\d+\/?$/,
  };

  async listTemplates() {
    return [
      { id: 'default', name: '默认专栏', description: '标准文章格式，适合干货、观点类' },
      { id: 'qa', name: '问答格式', description: '先说结论，再分析原因，适合回答类' },
      { id: 'list', name: '清单体', description: '分点列举，适合教程、推荐类' },
    ];
  }

  /** 获取模板写作规范 */
  async getTemplatePrompt(templateId) {
    const prompts = {
      default: `# 知乎专栏 — 默认模板写作规范

## 开头
知乎用户习惯先看结论。建议结构：
> **太长不看**：先给结论，一句话总结

## 正文
- 用小标题（##）分段
- 每个观点给证据（数据、案例、引用）
- 善用「引用」格式强调重点

## 结尾
- 总结核心观点
- 引导评论互动（"你遇到过类似情况吗？"）

## 格式
- 加粗：**加粗**
- 引用：> 引用文字
- 代码：\`code\`

## 标签
建议添加 3~5 个相关话题标签`,

      qa: `# 知乎 — 问答格式写作规范

## 结论先行
知乎高赞回答的特点：结论 + 原因 + 案例

## 结构
1. **结论**（一句话说清楚）
2. **原因**（为什么是这个结论）
3. **案例**（自己的经历或他人案例）
4. **参考**（延伸阅读/数据来源）`,

      list: `# 知乎 — 清单体写作规范

## 结构
开篇引入 → 逐条展开（每条 100-300 字）→ 总结

## 每条规范
- 编号或 emoji 开头
- 一句话标题（吸引眼球）
- 解释说明
- 示例（可选）

## 数量
建议 5~15 条为宜`,

    };
    return prompts[templateId] || prompts.default;
  }
}

module.exports = ZhihuPlatform;

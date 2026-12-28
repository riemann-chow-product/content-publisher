'use strict';

const BasePlatform = require('./base');
const { requestJson } = require('../lib/publishing-api');
const { imageSources } = require('../lib/article-body');

function bookPath(value) {
  const path = String(value || '').trim();
  if (!/^(?:\d+|[\w-]+\/[\w-]+)$/.test(path)) {
    throw new Error('Set yuque.default-repo to an owner/book namespace or numeric book ID.');
  }
  return path;
}

class YuquePlatform extends BasePlatform {
  get name() { return '语雀'; }
  get id() { return 'yuque'; }

  async call(path, payload) {
    const token = this.config.get('yuque.token');
    if (!token) throw new Error('Run content-publisher account setup --platform yuque');
    const result = await requestJson('Yuque', 'https://www.yuque.com/api/v2' + path, {
      method: payload ? 'POST' : 'GET',
      headers: {
        'X-Auth-Token': token,
        'Content-Type': 'application/json',
        'User-Agent': 'content-publisher/1.0',
      },
      body: payload && JSON.stringify(payload),
    });
    if (!result.data?.id) throw new Error('Yuque returned no resource ID. Check the book before retrying.');
    return result.data;
  }

  async verify() {
    try {
      const repo = bookPath(this.config.get('yuque.default-repo'));
      await this.call('/user');
      await this.call('/repos/' + repo);
      return { valid: true };
    } catch (error) {
      return { valid: false, message: error.message };
    }
  }

  async uploadImage() {
    throw new Error('Yuque requires hosted image URLs. Replace local images with HTTPS URLs.');
  }

  async publish({ title, markdown, content, draft = true, meta = {} }) {
    const repo = bookPath(meta.repoPath || this.config.get('yuque.default-repo'));
    const body = markdown ?? content;
    if (!body?.trim()) throw new Error('Missing Yuque document body.');
    if (markdown != null && imageSources(markdown).some(src => !/^https?:\/\//i.test(src))) {
      throw new Error('Yuque requires hosted image URLs. Replace local images with HTTPS URLs.');
    }
    const isPrivate = draft !== false;
    const payload = { title, body, public: isPrivate ? 0 : 1, format: markdown == null ? 'html' : 'markdown' };
    if (meta.slug) payload.slug = String(meta.slug);
    const doc = await this.call('/repos/' + repo + '/docs', payload);
    if (doc.public != null && Number(doc.public) !== payload.public) {
      throw new Error(`Yuque created document ${doc.id} with unexpected visibility. Check its permissions.`);
    }
    const namespace = doc.book?.namespace || repo;
    const url = doc.url || (doc.slug && namespace.includes('/') ? `https://www.yuque.com/${namespace}/${doc.slug}` : undefined);
    return {
      draft: isPrivate, url, docId: doc.id, slug: doc.slug,
      message: `Created ${isPrivate ? 'private' : 'public'} Yuque document ${doc.id}.`,
    };
  }

  async listTemplates() {
    return [
      { id: 'default', name: '默认文档', description: '标准文档格式' },
      { id: 'tech', name: '技术文档', description: 'API 文档/技术方案类' },
      { id: 'knowledge', name: '知识库', description: '知识沉淀/团队 Wiki 类' },
    ];
  }

  async getTemplatePrompt(templateId) {
    const prompts = {
      default: `# 语雀 — 默认模板写作规范

## 标题
- 建议 10~30 字

## 正文结构
1. 开篇引入
2. 核心内容（小标题分段）
3. 总结

## 格式
- Markdown 原生语法
- 语雀对 Markdown 支持完善

## 字数建议 1000-5000 字`,
      tech: `# 语雀 — 技术文档模板

## 适用场景
API 文档 / 技术方案 / 架构设计

## 结构
背景 → 方案 → 实现细节 → 注意事项`,
      knowledge: `# 语雀 — 知识库模板

## 适用场景
知识沉淀 / 团队 Wiki / 最佳实践

## 结构
概述 → 详细内容 → 参考资料`,
    };
    return prompts[templateId] || prompts.default;
  }
}

module.exports = YuquePlatform;

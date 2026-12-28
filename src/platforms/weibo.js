'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const BasePlatform = require('./base');
const { requestJson } = require('../lib/publishing-api');

const api = 'https://api.weibo.com/2';

class WeiboPlatform extends BasePlatform {
  get name() { return '微博'; }
  get id() { return 'weibo'; }

  async getAccessToken() {
    const token = this.config.get('weibo.access_token');
    if (!token) throw new Error('Run content-publisher account setup --platform weibo');
    return token;
  }

  async identity() {
    const token = await this.getAccessToken();
    const uid = this.config.get('weibo.uid');
    if (!uid) throw new Error('Missing weibo.uid');
    const data = await requestJson('Weibo', api + '/account/get_uid.json', {
      headers: { Authorization: 'OAuth2 ' + token },
    });
    if (String(data.uid) !== String(uid)) throw new Error('Weibo UID does not match the token.');
    return token;
  }

  async verify() {
    try {
      await this.identity();
      return { valid: true };
    } catch (error) {
      return { valid: false, message: error.message };
    }
  }

  async uploadImage() {
    throw new Error('Use --cover with --send. Weibo status uploads create a public post.');
  }

  async publish({ title, content, digest, sourceUrl, cover, draft = true }) {
    const plain = (digest || content || '').replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    const text = [title, plain].filter(Boolean).join('\n');
    if (!text) throw new Error('Empty Weibo status.');
    if (draft !== false) {
      const dir = path.join(os.homedir(), '.content-publisher', 'weibo-drafts');
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const file = path.join(dir, randomUUID() + '.json');
      fs.writeFileSync(file, JSON.stringify({ text, sourceUrl, cover }, null, 2), { flag: 'wx', mode: 0o600 });
      return { draft: true, draftUrl: file, message: 'Weibo draft saved locally.' };
    }

    // The standard share API requires a URL on the application's registered domain.
    if (!sourceUrl || !/^https?:\/\/\S+$/i.test(sourceUrl) || !new URL(sourceUrl).hostname) {
      throw new Error('Weibo requires --source-url on the registered app domain.');
    }
    const status = text + '\n' + sourceUrl;
    if (/#.+?#/.test(status) || Array.from(status).length > 140) {
      throw new Error('Use --digest for a shorter share. Limit the entire status to 140 characters without #topics#.');
    }
    const token = await this.identity();
    const body = cover ? new FormData() : new URLSearchParams();
    body.set('access_token', token);
    body.set('status', status);
    if (cover) {
      const img = await this.imageHandler.load(cover, process.cwd());
      if (!['image/jpeg', 'image/gif', 'image/png'].includes(img.mimeType) || img.buffer.length >= 5 * 1024 * 1024) {
        throw new Error('Use a JPEG, GIF or PNG cover under 5 MiB.');
      }
      body.set('pic', new Blob([img.buffer], { type: img.mimeType }), path.basename(cover));
    }
    const result = await requestJson('Weibo', api + '/statuses/share.json', { method: 'POST', body });
    const id = result.idstr || result.id;
    if (!id || !/^\d+$/.test(id)) throw new Error('Weibo returned no status ID. Check Weibo before retrying.');
    return { draft: false, weiboId: String(id), url: `https://m.weibo.cn/detail/${id}` };
  }

  async listTemplates() {
    return [{ id: 'default', name: 'Weibo link share', description: 'Short summary, link and optional cover' }];
  }

  async getTemplatePrompt() {
    return 'Use a short title and summary. Leave space for the source URL within 140 characters. Omit hashtags.';
  }
}

module.exports = WeiboPlatform;

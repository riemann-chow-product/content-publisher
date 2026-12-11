/**
 * X.com (Twitter) platform adapter
 *
 * Uses the X API v2 with an OAuth 2.0 user access token.
 * Required scopes: tweet.read, tweet.write, users.read, media.write.
 *
 * X has no server-side draft endpoint, so the default `draft: true` mode
 * writes a local JSON draft instead of calling the API. Only an explicit
 * `--send` posts to X.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const BasePlatform = require('./base');

const DEFAULT_API_BASE = 'https://api.x.com/2';
const DEFAULT_UPLOAD_BASE = 'https://upload.twitter.com/2';
const DEFAULT_MAX_TWEETS = 25;
const MAX_MEDIA_PER_POST = 4;
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const BASE_TWEET_LIMIT = 280;
const PREMIUM_TWEET_LIMIT = 25000;

class XPlatform extends BasePlatform {
  get name() { return 'X.com'; }
  get id() { return 'x'; }

  constructor({ config, logger } = {}) {
    super({ config, logger });
    this.apiBase = this.config?.get('x.api-base') || DEFAULT_API_BASE;
    this.uploadBase = this.config?.get('x.upload-base') || DEFAULT_UPLOAD_BASE;
  }

  // ------------------------------------------------------------------
  // Credentials
  // ------------------------------------------------------------------

  getAccessToken() {
    const token = this.config?.get('x.bearer-token') || this.config?.get('x.access-token');
    if (!token) {
      throw new Error('X bearer token is not configured. Run: content-publisher config set x.bearer-token <USER_ACCESS_TOKEN>');
    }
    return token;
  }

  get headers() {
    return {
      Authorization: `Bearer ${this.getAccessToken()}`,
      'User-Agent': 'content-publisher/1.0',
    };
  }

  async verify() {
    if (!this.config?.get('x.bearer-token') && !this.config?.get('x.access-token')) {
      return { valid: false, message: 'X bearer token is not configured' };
    }
    try {
      const res = await fetch(`${this.apiBase}/users/me`, { headers: this.headers });
      const data = await this._parseResponse(res);
      const username = data?.data?.username;
      return {
        valid: true,
        message: username ? `Authenticated as @${username}` : 'Token accepted',
      };
    } catch (err) {
      return { valid: false, message: err.message };
    }
  }

  // ------------------------------------------------------------------
  // Posting
  // ------------------------------------------------------------------

  /**
   * Publish an article to X.
   *
   * @param {Object} article
   * @param {string} article.title
   * @param {string} article.content - HTML body
   * @param {string} [article.cover]
   * @param {boolean} [article.draft=true] - write local draft instead of posting
   * @param {string[]} [article.tags]
   * @param {string} [article.baseDir] - base dir for relative image paths
   * @param {string} [article.sourceFile]
   */
  async publish(article) {
    const {
      title = '',
      content = '',
      cover,
      draft = true,
      tags = [],
      baseDir = process.cwd(),
      sourceFile,
    } = article;

    const tagList = Array.isArray(tags)
      ? tags
      : String(tags || '').split(',').map(t => t.trim()).filter(Boolean);
    const chunks = this.buildThread(title, content, tagList, this._postLimit());
    const images = this._mediaUploadEnabled() ? this._collectImages(content, cover) : [];

    if (draft) {
      return this._saveDraft({ title, chunks, images, sourceFile });
    }

    // Verify credentials early so we never partially post with a bad token.
    this.getAccessToken();

    const mediaIds = [];
    for (const image of images.slice(0, MAX_MEDIA_PER_POST)) {
      const { mediaId } = await this.uploadImage(image, baseDir);
      mediaIds.push(mediaId);
    }

    const ids = [];
    let previousId;
    for (let i = 0; i < chunks.length; i += 1) {
      const body = {
        text: this._withNumbering(chunks[i], i + 1, chunks.length, this._postLimit()),
      };
      if (previousId) body.reply = { in_reply_to_tweet_id: previousId };
      if (i === 0 && mediaIds.length) body.media = { media_ids: mediaIds };

      const data = await this._request('POST', '/tweets', body);
      const id = data?.data?.id;
      if (!id) throw new Error(`X did not return a post id for thread item ${i + 1}`);
      ids.push(id);
      previousId = id;
      this.logger?.info?.(`   Posted ${i + 1}/${chunks.length}: ${id}`);
    }

    const username = this.config?.get('x.username');
    const rootUrl = username
      ? `https://x.com/${String(username).replace(/^@/, '')}/status/${ids[0]}`
      : `https://x.com/i/web/status/${ids[0]}`;

    return {
      url: rootUrl,
      tweetId: ids[0],
      threadIds: ids,
      postedCount: ids.length,
    };
  }

  /**
   * Upload a single image via the v2 simple upload endpoint.
   * Returns { mediaId, mediaKey }. Media ids expire after 24h and are not cached.
   */
  async uploadImage(file, baseDir = process.cwd()) {
    this.getAccessToken();
    const img = await this.imageHandler.load(file, baseDir);

    if (img.size > IMAGE_MAX_BYTES) {
      throw new Error(`X images must be <= 5 MB: ${img.path}`);
    }

    const category = img.mimeType === 'image/gif' ? 'tweet_gif' : 'tweet_image';
    const form = new FormData();
    form.append(
      'media',
      new Blob([img.buffer], { type: img.mimeType || 'application/octet-stream' }),
      path.basename(img.path),
    );
    form.append('media_category', category);

    const res = await fetch(`${this.uploadBase}/media/upload`, {
      method: 'POST',
      headers: {
        ...this.headers,
      },
      body: form,
    });
    const data = await this._parseResponse(res);

    const mediaId = data?.data?.id;
    if (!mediaId) throw new Error(`X did not return a media id for ${img.path}`);

    return { mediaId, mediaKey: data.data.media_key };
  }

  // ------------------------------------------------------------------
  // Thread building
  // ------------------------------------------------------------------

  /** Media upload is opt-in because X OAuth2 is rejected by the upload endpoint. */
  _mediaUploadEnabled() {
    return Boolean(this.config?.get('x.upload-media'));
  }

  /** Number of weighted characters allowed per post. */
  _postLimit() {
    const configured = Number(this.config?.get('x.post-limit'));
    const premium = Boolean(this.config?.get('x.premium'));
    const base = Number.isFinite(configured) && configured > 0
      ? configured
      : (premium ? PREMIUM_TWEET_LIMIT : BASE_TWEET_LIMIT);
    return Math.max(1, Math.floor(base));
  }

  _maxTweets() {
    const configured = Number(this.config?.get('x.max-tweets'));
    return Number.isFinite(configured) && configured > 0
      ? Math.floor(configured)
      : DEFAULT_MAX_TWEETS;
  }

  _numberingEnabled() {
    const value = this.config?.get('x.thread-numbering');
    return value === undefined ? true : Boolean(value);
  }

  /**
   * Split an article into weighted-character-limited post chunks.
   * Exported behavior is pure so it can be unit tested without network calls.
   */
  buildThread(title, html, tags = [], limit = BASE_TWEET_LIMIT) {
    const tagList = Array.isArray(tags)
      ? tags
      : String(tags || '').split(',').map(t => t.trim()).filter(Boolean);
    const reserve = this._numberingEnabled() ? 12 : 0;
    const budget = Math.max(20, limit - reserve);

    const paragraphs = this.htmlToPlain(html)
      .split(/\n\s*\n/)
      .map(p => p.replace(/[ \t]+/g, ' ').trim())
      .filter(Boolean);

    const pieces = [];
    const heading = this._plainTitle(title);
    if (heading) pieces.push(heading);

    for (const paragraph of paragraphs) {
      for (const segment of this._splitParagraph(paragraph, budget)) {
        pieces.push(segment);
      }
    }

    if (tagList.length) {
      pieces.push(tagList.map(t => `#${String(t).replace(/^#/, '').replace(/\s+/g, '')}`).join(' '));
    }

    // Greedily pack pieces into posts.
    const chunks = [];
    let current = '';
    for (const piece of pieces) {
      const candidate = current ? `${current}\n\n${piece}` : piece;
      if (weightedLength(candidate) <= budget) {
        current = candidate;
        continue;
      }
      if (current) {
        chunks.push(current);
        current = '';
      }
      if (weightedLength(piece) <= budget) {
        current = piece;
      } else {
        // _splitParagraph should already handle this; hard split as a fallback.
        const parts = hardSplit(piece, budget);
        chunks.push(...parts.slice(0, -1));
        current = parts[parts.length - 1] || '';
      }
    }
    if (current) chunks.push(current);

    const max = this._maxTweets();
    if (chunks.length > max) {
      this.logger?.warn?.(`⚠️  Article exceeds ${max} posts; thread was truncated. Set x.max-tweets higher to keep the rest.`);
      chunks.length = max;
      const notice = `\n\n… thread truncated at ${max} posts`;
      chunks[max - 1] = truncateToWeight(chunks[max - 1], budget - weightedLength(notice)) + notice;
    }

    return chunks.length ? chunks : [title || 'Untitled'];
  }

  _splitParagraph(paragraph, budget) {
    if (weightedLength(paragraph) <= budget) return [paragraph];

    // Prefer sentence / clause boundaries, then fall back to hard splitting.
    const sentences = paragraph
      .split(/(?<=[。！？；!?;])\s*|\n+/)
      .map(s => s.trim())
      .filter(Boolean);

    const result = [];
    let current = '';
    for (const sentence of sentences) {
      if (weightedLength(sentence) > budget) {
        if (current) { result.push(current); current = ''; }
        result.push(...hardSplit(sentence, budget));
        continue;
      }
      const candidate = current ? `${current}${/[。！？；!?;]$/.test(current) ? '' : ' '}${sentence}` : sentence;
      if (weightedLength(candidate) <= budget) {
        current = candidate;
      } else {
        result.push(current);
        current = sentence;
      }
    }
    if (current) result.push(current);
    return result;
  }

  _plainTitle(title) {
    return String(title || '')
      .replace(/^#+\s*/, '')
      .trim();
  }

  _withNumbering(text, index, total, limit = this._postLimit()) {
    if (!this._numberingEnabled() || total <= 1) return text;
    const marker = ` ${index}/${total}`;
    return weightedLength(text + marker) <= limit
      ? text + marker
      : text;
  }

  /** Extract image references from the article HTML and optional cover. */
  _collectImages(html, cover) {
    const images = [];
    if (cover) images.push(cover);
    const refs = [...String(html || '').matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)]
      .map(m => m[1])
      .filter(src => !/^data:/i.test(src));
    for (const src of refs) {
      if (!images.includes(src)) images.push(src);
    }
    return images;
  }

  // ------------------------------------------------------------------
  // Local drafts (X has no drafts API)
  // ------------------------------------------------------------------

  _draftDir() {
    return this.config?.get('x.draft-dir') || path.join(os.homedir(), '.content-publisher', 'x-drafts');
  }

  _saveDraft({ title, chunks, images, sourceFile }) {
    const dir = this._draftDir();
    fs.mkdirSync(dir, { recursive: true });

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const slug = String(title || 'x-draft')
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'x-draft';
    const file = path.join(dir, `${stamp}-${slug}.json`);

    fs.writeFileSync(file, JSON.stringify({
      platform: 'x',
      title,
      createdAt: new Date().toISOString(),
      sourceFile,
      images,
      posts: chunks,
      note: 'X has no drafts API. Use --send to publish this draft.',
    }, null, 2), 'utf8');

    this.logger?.info?.(`   X draft saved locally: ${file}`);
    return { draftUrl: file, draft: true, postCount: chunks.length };
  }

  // ------------------------------------------------------------------
  // HTTP helpers
  // ------------------------------------------------------------------

  async _request(method, endpoint, body) {
    const url = `${this.apiBase}${endpoint}`;
    const res = await fetch(url, {
      method,
      headers: {
        ...this.headers,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return this._parseResponse(res);
  }

  async _parseResponse(res) {
    const text = await res.text();
    let data;
    try { data = text ? JSON.parse(text) : {}; }
    catch { data = { raw: text }; }

    if (!res.ok || data?.errors?.length || data?.title) {
      const detail = data?.errors?.map(e => e.detail || e.title).filter(Boolean).join('; ')
        || data?.detail
        || data?.title
        || data?.raw
        || `HTTP ${res.status}`;
      throw new Error(`X API error (${res.status}): ${detail}`);
    }
    return data;
  }

  // ------------------------------------------------------------------
  // Conversion helpers
  // ------------------------------------------------------------------

  /** Convert HTML to readable plain text, preserving paragraph breaks. */
  htmlToPlain(html) {
    return String(html || '')
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|blockquote|tr)>/gi, '\n\n')
      .replace(/<\/li>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '• ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  // ------------------------------------------------------------------
  // Template metadata
  // ------------------------------------------------------------------

  async listTemplates() {
    return [
      { id: 'default', name: 'Thread', description: 'Auto-split long articles into a numbered thread' },
      { id: 'single', name: 'Single post', description: 'One post only, truncated to the character limit' },
    ];
  }

  async getTemplatePrompt() {
    return `# X.com writing guide

## Limits
- 280 weighted characters per post (25000 with X Premium)
- Up to 4 images on the first post
- Long articles are split into a numbered thread

## Tips
- Lead with a hook in the first post
- CJK characters count as 2 weighted characters
- Hashtags go on the final post`;
  }
}

/**
 * X counts most Latin characters as 1 and CJK / emoji as 2.
 * URLs count as 23 regardless of length.
 */
function weightedLength(text) {
  const str = String(text || '');
  const urlPattern = /https?:\/\/[^\s]+/g;
  let length = 0;
  let lastIndex = 0;
  let match;

  const countCodePoint = (cp) => {
    const n = cp.codePointAt(0);
    if (
      (n >= 0x1100 && n <= 0x115F) ||
      (n >= 0x2E80 && n <= 0xA4CF) ||
      (n >= 0xAC00 && n <= 0xD7A3) ||
      (n >= 0xF900 && n <= 0xFAFF) ||
      (n >= 0xFE10 && n <= 0xFE19) ||
      (n >= 0xFE30 && n <= 0xFE6F) ||
      (n >= 0xFF00 && n <= 0xFF60) ||
      (n >= 0xFFE0 && n <= 0xFFE6) ||
      (n >= 0x1F300 && n <= 0x1FAFF) ||
      (n >= 0x20000 && n <= 0x3FFFD)
    ) return 2;
    return 1;
  };

  const countPlain = (s) => {
    let total = 0;
    for (const cp of s) total += countCodePoint(cp);
    return total;
  };

  while ((match = urlPattern.exec(str)) !== null) {
    length += countPlain(str.slice(lastIndex, match.index));
    length += 23;
    lastIndex = match.index + match[0].length;
  }
  length += countPlain(str.slice(lastIndex));
  return length;
}

function hardSplit(text, budget) {
  const out = [];
  let current = '';
  let weight = 0;
  for (const cp of String(text)) {
    const w = weightedLength(cp);
    if (weight + w > budget && current) {
      out.push(current);
      current = '';
      weight = 0;
    }
    current += cp;
    weight += w;
  }
  if (current) out.push(current);
  return out;
}

function truncateToWeight(text, budget) {
  if (budget <= 0) return '';
  let out = '';
  let weight = 0;
  for (const cp of String(text)) {
    const w = weightedLength(cp);
    if (weight + w > budget) break;
    out += cp;
    weight += w;
  }
  return out;
}

module.exports = XPlatform;
module.exports.weightedLength = weightedLength;
module.exports.hardSplit = hardSplit;

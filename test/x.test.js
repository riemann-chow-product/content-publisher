/**
 * X.com adapter tests
 */
'use strict';

const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const XPlatform = require('../src/platforms/x');
const { weightedLength, hardSplit } = XPlatform;

function makeConfig(values = {}) {
  const store = { ...values };
  return {
    get(key, fallback) { return store[key] ?? fallback; },
    set(key, value) { store[key] = value; },
    delete(key) { delete store[key]; },
  };
}

function makePlatform(values = {}) {
  const logs = [];
  const platform = new XPlatform({
    config: makeConfig(values),
    logger: { info: m => logs.push(m), warn: m => logs.push(m), error: m => logs.push(m) },
  });
  return { platform, logs };
}

describe('X weighted character counting', () => {
  test('Latin characters count as 1', () => {
    assert.strictEqual(weightedLength('hello world'), 11);
  });

  test('CJK characters count as 2', () => {
    assert.strictEqual(weightedLength('中文'), 4);
    assert.strictEqual(weightedLength('你好世界'), 8);
  });

  test('emoji count as 2', () => {
    assert.strictEqual(weightedLength('🚀'), 2);
  });

  test('URLs count as 23 regardless of length', () => {
    const shortUrl = 'https://x.com/a';
    const longUrl = `https://example.com/${'a'.repeat(200)}`;
    assert.strictEqual(weightedLength(shortUrl), 23);
    assert.strictEqual(weightedLength(longUrl), 23);
  });

  test('hardSplit respects the weighted budget', () => {
    const parts = hardSplit('一二三四五六七八九十', 8);
    assert.ok(parts.length > 1);
    for (const part of parts) assert.ok(weightedLength(part) <= 8);
  });
});

describe('X thread building', () => {
  test('short article stays a single post', () => {
    const { platform } = makePlatform();
    const chunks = platform.buildThread('标题', '<p>短内容</p>', [], 280);
    assert.strictEqual(chunks.length, 1);
    assert.ok(chunks[0].includes('标题'));
    assert.ok(chunks[0].includes('短内容'));
  });

  test('long article is split within the weighted limit', () => {
    const { platform } = makePlatform({ 'x.thread-numbering': false });
    const html = Array.from({ length: 20 }, (_, i) => `<p>${'段落内容'.repeat(30)} ${i}</p>`).join('');
    const chunks = platform.buildThread('长文', html, [], 280);
    assert.ok(chunks.length > 1);
    for (const chunk of chunks) {
      assert.ok(weightedLength(chunk) <= 280, `chunk too long: ${weightedLength(chunk)}`);
    }
  });

  test('hashtags are appended to the last post', () => {
    const { platform } = makePlatform();
    const chunks = platform.buildThread('T', '<p>body</p>', ['AI', '社区'], 280);
    assert.ok(chunks[chunks.length - 1].includes('#AI #社区'));
  });

  test('numbering markers are added when there are multiple posts', () => {
    const { platform } = makePlatform();
    const numbered = platform._withNumbering('正文', 1, 5);
    assert.strictEqual(numbered, '正文 1/5');
    const unnumbered = makePlatform({ 'x.thread-numbering': false }).platform._withNumbering('正文', 1, 5);
    assert.strictEqual(unnumbered, '正文');
  });

  test('max-tweets truncates the thread', () => {
    const { platform } = makePlatform({ 'x.max-tweets': 2, 'x.thread-numbering': false });
    const html = Array.from({ length: 20 }, (_, i) => `<p>${'内容'.repeat(80)} ${i}</p>`).join('');
    const chunks = platform.buildThread('T', html, [], 280);
    assert.strictEqual(chunks.length, 2);
    assert.ok(chunks[1].includes('truncated at 2 posts'));
  });

  test('premium and post-limit overrides', () => {
    const { platform: premium } = makePlatform({ 'x.premium': true });
    assert.strictEqual(premium._postLimit(), 25000);
    const { platform: custom } = makePlatform({ 'x.post-limit': 500 });
    assert.strictEqual(custom._postLimit(), 500);
  });

  test('accepts tags as a comma-separated string from the CLI', () => {
    const { platform } = makePlatform({ 'x.thread-numbering': false });
    const chunks = platform.buildThread('T', '<p>body</p>', 'AI, 社区', 280);
    assert.ok(chunks[chunks.length - 1].includes('#AI #社区'));
  });
});

describe('X html conversion and image extraction', () => {
  test('htmlToPlain keeps paragraph breaks and unescapes entities', () => {
    const { platform } = makePlatform();
    const text = platform.htmlToPlain('<p>第一段 &amp; more</p><p>第二段<br>换行</p>');
    assert.ok(text.includes('第一段 & more'));
    assert.ok(text.includes('\n\n'));
    assert.ok(text.includes('第二段\n换行'));
  });

  test('collects cover and inline images, de-duplicated', () => {
    const { platform } = makePlatform();
    const images = platform._collectImages(
      '<img src="a.png"><img src="https://example.com/b.jpg"><img src="a.png">',
      'cover.jpg',
    );
    assert.deepStrictEqual(images, ['cover.jpg', 'a.png', 'https://example.com/b.jpg']);
  });
});

describe('X draft mode', () => {
  let draftDir;
  beforeEach(() => { draftDir = fs.mkdtempSync(path.join(os.tmpdir(), 'x-drafts-')); });
  afterEach(() => { fs.rmSync(draftDir, { recursive: true, force: true }); });

  test('writes a local JSON draft without any network call', async () => {
    const { platform } = makePlatform({ 'x.draft-dir': draftDir });
    const oldFetch = global.fetch;
    global.fetch = () => { throw new Error('network should not be called in draft mode'); };
    try {
      const result = await platform.publish({
        title: '测试草稿',
        content: '<p>正文</p>',
        baseDir: process.cwd(),
        draft: true,
      });
      assert.strictEqual(result.draft, true);
      assert.ok(fs.existsSync(result.draftUrl));
      const draft = JSON.parse(fs.readFileSync(result.draftUrl, 'utf8'));
      assert.strictEqual(draft.platform, 'x');
      assert.strictEqual(draft.title, '测试草稿');
      assert.ok(draft.posts.length >= 1);
    } finally {
      global.fetch = oldFetch;
    }
  });
});

describe('X posting', () => {
  let calls;
  let responses;

  beforeEach(() => {
    calls = [];
    responses = [];
    global.fetch = async (url, options) => {
      calls.push({ url, options });
      const body = responses.shift() || { data: { id: String(1000 + calls.length) } };
      return {
        ok: true,
        status: 201,
        text: async () => JSON.stringify(body),
      };
    };
  });

  afterEach(() => { delete global.fetch; });

  test('posts a thread with reply chains and media on the first post', async () => {
    const { platform } = makePlatform({ 'x.bearer-token': 'token', 'x.username': 'riemann', 'x.upload-media': true });
    platform.imageHandler.load = async () => ({
      buffer: Buffer.from('img'),
      mimeType: 'image/png',
      path: 'cover.png',
      size: 3,
    });

    const html = `<p>${'内容'.repeat(300)}</p>`.repeat(2);

    // Intercept fetch so media uploads and tweets return distinct ids.
    let seq = 0;
    global.fetch = async (url, options) => {
      calls.push({ url, options });
      const id = url.endsWith('/media/upload')
        ? `media-${++seq}`
        : `tweet-${++seq}`;
      return {
        ok: true,
        status: 201,
        text: async () => JSON.stringify({ data: { id } }),
      };
    };

    const result = await platform.publish({
      title: 'Thread',
      content: html,
      cover: 'cover.png',
      draft: false,
      baseDir: process.cwd(),
    });

    const tweets = calls.filter(c => c.url.endsWith('/tweets'));
    assert.ok(tweets.length >= 2);
    assert.ok(result.url.includes(`x.com/riemann/status/${result.tweetId}`));
    assert.strictEqual(result.postedCount, tweets.length);
    assert.ok(tweets[0].options.body.includes('media_ids'));
    assert.ok(!tweets[1].options.body.includes('media_ids'));
    assert.ok(tweets[1].options.body.includes('in_reply_to_tweet_id'));
  });

  test('skips media upload unless x.upload-media is enabled', async () => {
    const { platform } = makePlatform({ 'x.bearer-token': 'token' });
    platform.imageHandler.load = async () => {
      throw new Error('image handler should not be called');
    };

    const result = await platform.publish({
      title: 'Text only',
      content: '<p>hello</p>',
      cover: 'cover.png',
      draft: false,
    });

    assert.ok(calls.every(c => c.url.endsWith('/tweets')));
    assert.ok(!calls[0].options.body.includes('media_ids'));
    assert.ok(result.postedCount >= 1);
  });

  test('uploadImage uses the v2 simple upload endpoint', async () => {
    const { platform } = makePlatform({ 'x.bearer-token': 'token' });
    platform.imageHandler.load = async () => ({
      buffer: Buffer.from('img'),
      mimeType: 'image/gif',
      path: 'a.gif',
      size: 3,
    });
    responses = [{ data: { id: 'm1', media_key: 'k1' } }];

    const result = await platform.uploadImage('a.gif');
    assert.strictEqual(result.mediaId, 'm1');
    assert.ok(calls[0].url.startsWith('https://upload.twitter.com/2/media/upload'));
    assert.ok(calls[0].options.headers.Authorization.includes('Bearer token'));
    assert.ok(calls[0].options.body instanceof FormData);
  });

  test('missing token fails before any HTTP call', async () => {
    const { platform } = makePlatform();
    await assert.rejects(
      platform.publish({ title: 'T', content: '<p>x</p>', draft: false }),
      /bearer token is not configured/,
    );
    assert.strictEqual(calls.length, 0);
  });

  test('API errors are surfaced with status and detail', async () => {
    const { platform } = makePlatform({ 'x.bearer-token': 'token' });
    global.fetch = async () => ({
      ok: false,
      status: 403,
      text: async () => JSON.stringify({ title: 'Forbidden', detail: 'no scope' }),
    });
    await assert.rejects(
      platform.publish({ title: 'T', content: '<p>x</p>', draft: false }),
      /X API error \(403\)/,
    );
    const verified = await platform.verify();
    assert.strictEqual(verified.valid, false);
    assert.match(verified.message, /X API error \(403\)/);
  });
});

describe('X registration', () => {
  test('adapter is registered as platform x', () => {
    const { PLATFORMS } = require('../src/index');
    assert.strictEqual(PLATFORMS.x, XPlatform);
  });
});

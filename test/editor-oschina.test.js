'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { exercise, fixture } = require('./helpers/editor');
const OSChina = require('../src/platforms/oschina');

test('OSChina AI writer distinguishes drafts and explicit blog publication', async t => {
  await exercise(t, 'oschina', '<input name="title"><div class="ProseMirror" contenteditable="true"></div>', {
    save: '存为草稿', send: '发布博客', confirm: '立即发布',
  });
});

test('OSChina supports the personal Markdown writer without accepting arbitrary URLs', async t => {
  const markup = '<input id="blog-title"><textarea id="content"></textarea>';
  const values = { 'oschina.space': 'u/12345' };
  const { platform } = await fixture(t, 'oschina', markup, values);
  assert.equal(platform.editorUrl, 'https://my.oschina.net/u/12345/blog/write');
  values['oschina.space'] = 'my-blog';
  assert.equal(platform.editorUrl, 'https://my.oschina.net/my-blog/blog/write');
  values['oschina.space'] = '../../other';
  assert.throws(() => platform.editorUrl, /space name/);
  await exercise(t, 'oschina', markup, { markdown: true, values: { 'oschina.space': 'work' } });
});

test('OSChina login retains only first-party state after identifying the editor', async () => {
  const platform = new OSChina({ config: { get: () => undefined } });
  const state = {
    cookies: [{ domain: '.oschina.net' }, { domain: 'other.example.com' }],
    origins: [{ origin: 'https://my.oschina.net' }, { origin: 'https://notoschina.net' }],
  };
  platform.withEditor = fn => fn(null, { storageState: async () => state });
  const session = await platform.signIn();
  assert.deepEqual(session.cookies, state.cookies.slice(0, 1));
  assert.deepEqual(session.origins, state.origins.slice(0, 1));
});

test('OSChina can sign in, reopen a scoped session, verify and save in separate contexts', async t => {
  const { chromium } = require('playwright');
  const { controls, article } = require('./helpers/editor');
  const launch = chromium.launch.bind(chromium);
  const visits = [];
  t.mock.method(chromium, 'launch', async () => {
    const browser = await launch({ headless: true });
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async options => {
      const context = await newContext(options);
      await context.route('**/*', async route => {
        const request = route.request();
        if (request.resourceType() !== 'document') return route.abort();
        const { hostname, pathname } = new URL(request.url());
        visits.push(pathname);
        let body;
        if (hostname === 'www.oschina.net') {
          body = '<script>document.cookie="fixture=yes; Domain=oschina.net; Secure; Path=/"; window.open("https://my.oschina.net/blog/ai-write")</script>';
        } else if ((await request.headerValue('cookie'))?.includes('fixture=yes')) {
          body = '<input name="title"><textarea name="content"></textarea>' + controls();
        } else {
          return route.fulfill({ status: 401 });
        }
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body });
      });
      return context;
    };
    return browser;
  });
  const fields = {};
  const adapter = new OSChina({ config: { get: key => fields[key] }, logger: { info() {} } });
  fields['oschina.session'] = await adapter.signIn();
  assert.equal((await adapter.verify()).valid, true);
  const result = await adapter.publish(article);
  assert.equal(result.draft, true);
  assert.deepEqual(visits, ['/', '/blog/ai-write', '/blog/ai-write', '/blog/ai-write']);
});

test('A headless send cannot silently drop requested cover or tags', async () => {
  const platform = new OSChina({ config: { get: () => undefined } });
  await assert.rejects(platform.publish({ draft: false, tags: ['news'] }), /interactive/);
  await assert.rejects(platform.publish({ draft: false, cover: 'cover.png' }), /interactive/);
});

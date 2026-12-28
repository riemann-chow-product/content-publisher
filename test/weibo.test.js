'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const Weibo = require('../src/platforms/weibo');

function setup(t, responses = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'weibo-'));
  const oldHome = process.env.HOME;
  const oldFetch = global.fetch;
  process.env.HOME = dir;
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, ...options });
    return new Response(JSON.stringify(responses.shift() || {}));
  };
  t.after(() => {
    global.fetch = oldFetch;
    process.env.HOME = oldHome;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const values = { 'weibo.uid': '42', 'weibo.access_token': 'token' };
  return { dir, calls, platform: new Weibo({ config: { get: key => values[key] } }) };
}

const send = { title: 'Post', content: '<p>Body</p>', draft: false, sourceUrl: 'https://example.com/post' };

test('Weibo drafts and standalone uploads never submit a status', async t => {
  const { calls, platform } = setup(t);
  const { draftUrl } = await platform.publish({ content: 'Draft', cover: 'absent.png' });
  assert.equal(JSON.parse(fs.readFileSync(draftUrl)).text, 'Draft');
  assert.equal(fs.statSync(draftUrl).mode & 0o077, 0);
  await assert.rejects(platform.uploadImage('a.png'), /public/);
  assert.equal(calls.length, 0);
});

test('Weibo verifies identity and sends a single multipart share with its cover', async t => {
  const { dir, calls, platform } = setup(t, [{ uid: 42 }, { idstr: '1234567890987654321' }]);
  const cover = path.join(dir, 'cover.png');
  fs.writeFileSync(cover, 'image');
  const result = await platform.publish({ ...send, cover, digest: 'Brief' });
  assert.equal(result.weiboId, '1234567890987654321');
  assert.equal(calls.length, 2);
  assert.match(calls[1].url, /statuses\/share\.json$/);
  assert.equal(calls[1].body.get('status'), 'Post\nBrief\n' + send.sourceUrl);
  assert.equal(await calls[1].body.get('pic').text(), 'image');
});

test('Weibo rejects bad shares, wrong identities, API errors and missing IDs', async t => {
  const { platform, calls } = setup(t, [{ uid: 3 }, { uid: 42 }, { error_code: 10006 }, { uid: 42 }, {}]);
  await assert.rejects(platform.publish({ ...send, sourceUrl: '' }), /source-url/);
  await assert.rejects(platform.publish({ ...send, digest: '#topic#' }), /topics/);
  assert.equal(calls.length, 0);
  await assert.rejects(platform.publish(send), /UID/);
  await assert.rejects(platform.publish(send), /10006/);
  await assert.rejects(platform.publish(send), /no status ID/);
  assert.ok(calls[2].body instanceof URLSearchParams);
});

test('CLI masks profile credentials and rejects unknown targets and conflicting modes', t => {
  setup(t);
  const cli = (...args) => spawnSync(process.execPath, ['bin/cli.js', ...args], { encoding: 'utf8' });
  assert.equal(cli('config','set','weibo.access_token','sentinel','--profile','work').status, 0);
  assert.doesNotMatch(cli('config','list').stdout, /sentinel/);
  assert.doesNotMatch(cli('config','get','profiles.work.weibo.access_token').stdout, /sentinel/);
  assert.equal(cli('publish','docs/article.md','-p','weibo','--draft','--send').status, 1);
  assert.equal(cli('publish','docs/article.md','-p','missing').status, 1);
  assert.equal(cli('publish','docs/article.md','-p','weibo').status, 0);
});

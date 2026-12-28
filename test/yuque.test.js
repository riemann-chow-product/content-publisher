'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Yuque = require('../src/platforms/yuque');
const { parse } = require('../src/lib/markdown');

function fixture(t, responses) {
  const previous = global.fetch;
  const requests = [];
  global.fetch = async (url, opts) => {
    requests.push({ url, ...opts });
    const [status, data] = responses.shift();
    return new Response(JSON.stringify({ data }), { status });
  };
  t.after(() => { global.fetch = previous; });
  const fields = { 'yuque.token': 'fixture', 'yuque.default-repo': 'team/book' };
  const platform = new Yuque({ config: { get: key => fields[key] } });
  return { requests, platform };
}

test('Yuque verifies the token and book before setup succeeds', async t => {
  const { platform, requests } = fixture(t, [[200,{ id: 1 }],[403,null]]);
  assert.equal((await platform.verify()).valid, false);
  assert.match(requests[0].url, /\/user$/);
  assert.match(requests[1].url, /\/repos\/team\/book$/);
  assert.equal(requests[0].headers['X-Auth-Token'], 'fixture');
  assert.equal(requests[0].redirect, 'error');
});

test('Yuque keeps native Markdown without front matter and requests private visibility', async t => {
  const { platform, requests } = fixture(t, [[201,{ id: 23, slug: 'results', public: 0 }]]);
  const source = '## 结果\n\n```js\nconst a = 2;\n```\n\n![demo](https://example.com/a.png)\n';
  const { meta, text } = parse('---\ntitle: 你好\n---\n' + source);
  const doc = await platform.publish({ title: meta.title, markdown: text });
  assert.deepEqual(JSON.parse(requests[0].body), { title: '你好', body: source, public: 0, format: 'markdown' });
  assert.equal(doc.url, 'https://www.yuque.com/team/book/results');
  assert.equal(doc.draft, true);
});

test('Yuque honors explicit public mode and numeric book IDs, and rejects ambiguous writes', async t => {
  const { platform, requests } = fixture(t, [[200,{ id: 5, public: 1 }],[200,{}],[200,{ id: 1, public: 1 }]]);
  const article = { title: 'Title', content: '<p>Body</p>', meta: { repoPath: '123', slug: 'slug' } };
  await platform.publish({ ...article, draft: false });
  assert.match(requests[0].url, /\/repos\/123\/docs$/);
  assert.deepEqual(JSON.parse(requests[0].body), { title: 'Title', body: article.content, format: 'html', public: 1, slug: 'slug' });
  await assert.rejects(platform.publish(article), /no resource ID/);
  await assert.rejects(platform.publish(article), /unexpected visibility/);
});

test('Yuque preflights local images and unsafe repository paths before writing', async t => {
  const { platform, requests } = fixture(t, []);
  await assert.rejects(platform.publish({ markdown: '![file](pic.png)' }), /hosted/);
  await assert.rejects(platform.publish({ markdown: 'Text', meta: { repoPath: '../escape' } }), /namespace/);
  assert.equal(requests.length, 0);
});

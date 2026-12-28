'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { exercise } = require('./helpers/editor');
const Config = require('../src/lib/config');
const publisher = require('../src');

test('SegmentFault preserves raw Markdown in the editor and separates publication', async t => {
  await exercise(t, 'sifou', '<input name="title"><textarea name="text"></textarea>', {
    markdown: true, save: '保存为草稿', send: '发布文章', confirm: '确定发布',
  });
});

test('SegmentFault aliases share profile credentials and never duplicate the all target', async () => {
  const config = new Config({ profile: 'test' });
  config.store = new Map();
  config.set('segmentfault.cookie', 'fixture');
  assert.equal(config.get('sifou.cookie'), 'fixture');
  config.delete('sifou.cookie');
  assert.equal(config.get('segmentfault.cookie'), undefined);
  assert.equal(Object.hasOwn(publisher.PLATFORMS, 'segmentfault'), false);
  assert.deepEqual(await publisher.listTemplates('segmentfault'), await publisher.listTemplates('sifou'));
});

test('The public Node API resolves segmentfault to exactly one adapter', async t => {
  const Adapter = publisher.PLATFORMS.sifou;
  const original = Adapter.prototype.publish;
  t.after(() => { Adapter.prototype.publish = original; });
  Adapter.prototype.publish = async ({ markdown, draft }) => ({ markdown, draft });
  const results = await publisher.publish('docs/article.md', { platform: 'segmentfault' });
  assert.equal(results.length, 1);
  assert.equal(results[0].platform, 'sifou');
  assert.equal(results[0].data.draft, true);
  assert.match(results[0].data.markdown, /^\s*## /);
});

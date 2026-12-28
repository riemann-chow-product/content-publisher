'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { exercise, fixture, article, controls } = require('./helpers/editor');

const markup = '<textarea placeholder="请输入文章标题"></textarea><div class="ProseMirror" contenteditable="true"></div>';

test('Toutiao separates stored drafts from preview and review submission', async t => {
  await exercise(t, 'toutiao', markup, { save: '存入草稿箱', send: '预览并发布', confirm: '提交审核', success: '已提交审核' });
});

test('Toutiao stops before the body or submit step if the title was truncated', async t => {
  const { platform, page } = await fixture(t, 'toutiao', markup.replace('<textarea', '<textarea maxlength="3"') + controls());
  await assert.rejects(platform.publish({ ...article, draft: false }), /truncated/);
  assert.equal(await page.locator('.ProseMirror').innerText(), '');
  assert.equal(await page.locator('body').getAttribute('data-submit'), null);
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { exercise, fixture, article } = require('./helpers/editor');

const markup = `<button data-notebook-id="1" onclick="document.body.dataset.book='chosen'">Notes</button>
  <button onclick="if(document.body.dataset.book==='chosen') document.querySelector('main').innerHTML=document.querySelector('template').innerHTML">新建文章</button>
  <main><input name="title" value="Existing"><textarea id="editor">Do not replace</textarea></main>
  <template><input name="title" value="New note"><textarea id="editor"></textarea></template>`;

test('Jianshu selects the requested notebook and creates a fresh note before editing', async t => {
  await exercise(t, 'jianshu', markup, { markdown: true, save: '保存', values: { 'jianshu.notebook': 'Notes' } });
});

test('Jianshu fails without modifying existing content if a notebook is missing', async t => {
  const { platform, page } = await fixture(t, 'jianshu', markup, { 'jianshu.notebook': 'Missing' });
  await assert.rejects(platform.publish(article), /unique/);
  assert.equal(await page.locator('textarea').inputValue(), 'Do not replace');
});

test('Jianshu rejects the logged-out writer shell even if it renders a new note button', async t => {
  const { platform, page } = await fixture(t, 'jianshu', markup + '<p>继续操作前请注册或者登录.</p>');
  await page.goto(platform.editorUrl);
  assert.equal(await platform.isReady(page), false);
});

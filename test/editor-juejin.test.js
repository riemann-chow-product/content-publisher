'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { exercise, fixture, controls } = require('./helpers/editor');

test('Juejin preserves Markdown and uses a separate publication dialog', async t => {
  await exercise(t, 'juejin', '<input class="title-input"><textarea class="markdown-editor"></textarea>', {
    markdown: true, confirm: '确认并发布',
  });
});

test('Juejin accepts editor autosave without opening the publish dialog', async t => {
  const markup = `<input placeholder="请输入文章标题"><div class="bytemd-editor">
    <textarea oninput="document.querySelector('output').textContent='已保存至草稿箱'"></textarea></div>`;
  const { platform, page } = await fixture(t, 'juejin', markup + controls({ save: '无手动保存' }));
  const markdown = '## 中文标题\n\n```js\nconst x = 1 < 3;\n```\n';
  await platform.publish({ title: 'Test', markdown });
  assert.equal(await page.locator('textarea').inputValue(), markdown);
  assert.equal(await page.locator('body').getAttribute('data-submit'), null);
});

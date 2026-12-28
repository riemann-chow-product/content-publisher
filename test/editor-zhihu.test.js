'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { article, exercise, fixture, controls } = require('./helpers/editor');
const { parseCookies } = require('../src/platforms/editor');
const { prepareBody } = require('../src/lib/editor-body');

const markup = '<textarea placeholder="请输入标题"></textarea><div class="DraftEditor-root"><div contenteditable="true"></div></div>';

test('Zhihu rich text, draft-only controls and two-step submission', async t => {
  await exercise(t, 'zhihu', markup);
});

test('Zhihu refuses to replace an existing body and rejects missing credentials', async t => {
  const { platform } = await fixture(t, 'zhihu', markup.replace('true">', 'true">Existing text'));
  await assert.rejects(platform.publish(article), /overwrite/);
  assert.throws(() => parseCookies('', 'zhihu.com'), /credentials/);
  assert.equal(parseCookies('session=a=b; id=3', 'zhihu.com')[0].value, 'a=b');
  assert.throws(() => prepareBody({ markdown: '![secret](/private/image.jpg)' }), /relative/);
});

test('Zhihu waits for a hosted URL before saving a pasted image', async t => {
  const { platform, page } = await fixture(t, 'zhihu', markup + controls() + `<script>
    document.addEventListener('paste', event => {
      const file = event.clipboardData.files[0];
      if (!file) return;
      event.preventDefault();
      document.body.dataset.image = file.name;
      const img = document.createElement('img');
      img.src = 'https://assets.example.test/pic.png';
      event.target.append(img);
    });
    </script>`);
  await platform.publish({ ...article, markdown: 'Image\n\n![Cover](assets/features.webp)', baseDir: 'docs' });
  assert.equal(await page.locator('body').getAttribute('data-image'), 'features.webp');
});

test('Zhihu reads the persisted draft back after a new editor ID is assigned', async t => {
  const { platform } = await fixture(t, 'zhihu', markup + `<script>
    const body = document.querySelector('[contenteditable]');
    const title = document.querySelector('textarea');
    body.innerHTML = localStorage.body || '';
    title.value = localStorage.title || '';
    body.addEventListener('input', () => {
      localStorage.body = body.innerHTML;
      localStorage.title = title.value;
      history.replaceState(null, '', '/p/123/edit');
    });
    </script>`);
  assert.match((await platform.publish(article)).draftUrl, /\/p\/123\/edit$/);
});

test('A named account does not borrow the default browser session', () => {
  const Config = require('../src/lib/config');
  const config = new Config({ profile: 'work' });
  config.store = { get: key => key === 'zhihu.session' ? { cookies: [] } : undefined };
  assert.equal(config.get('zhihu.session'), undefined);
});

test('An edited document cannot impersonate a publish control', async t => {
  const { platform, page } = await fixture(t, 'zhihu', markup + controls());
  const result = await platform.publish({ ...article, markdown: '发布\n\n发布成功', draft: false });
  assert.equal(result.draft, false);
  assert.equal(await page.locator('body').getAttribute('data-submit'), 'yes');
});

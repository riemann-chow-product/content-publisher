'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { PLATFORMS } = require('../../src');

async function fixture(t, id, markup, values = {}) {
  const platform = new PLATFORMS[id]({ config: { get: key => values[key] } });
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Nothing in this fixture can reach a platform, including a simulated public send.
  await page.route('**/*', route => route.request().resourceType() === 'document'
    ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: markup })
    : route.abort());
  platform.withEditor = async action => {
    await page.goto(platform.editorUrl);
    assert.equal(await platform.isReady(page), true, 'Expected a writable editor');
    const result = await action(page, page.context());
    assert.deepEqual(errors, []);
    return result;
  };
  return { page, platform };
}

function controls({ save = '存草稿', send = '发布', confirm = '确认发布', success = '发布成功' } = {}) {
  return `<output id="notice"></output>
    <button onclick="notice.textContent='草稿已保存'">${save}</button>
    <button onclick="document.body.dataset.submit='yes'; document.querySelector('#final').hidden=false">${send}</button>
    <button id="final" hidden onclick="notice.textContent='${success}'">${confirm}</button>`;
}

const article = { title: 'First post', markdown: '## Intro\n\nOne **two** three.' };

async function exercise(t, id, markup, options = {}) {
  const { page, platform } = await fixture(t, id, markup + controls(options), options.values);
  const draft = await platform.publish(article);
  assert.equal(draft.draft, true);
  assert.equal(await page.locator('body').getAttribute('data-submit'), null);
  assert.equal(await platform.titleField(page).inputValue(), article.title);
  const body = platform.bodyField(page);
  if (options.markdown) assert.equal(await body.inputValue(), article.markdown);
  else assert.equal(await body.locator('strong').innerText(), 'two');
  const sent = await platform.publish({ ...article, draft: false });
  assert.equal(sent.draft, false);
  assert.equal(await page.locator('body').getAttribute('data-submit'), 'yes');
}

module.exports = { fixture, article, exercise, controls };

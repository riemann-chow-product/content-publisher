'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { PLATFORMS } = require('../src');

const site = 'https://pages.test/content-publisher/';

test('GitHub Pages keeps guides and downloads working across languages', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Exercise the deployed subdirectory layout entirely from the checkout.
  await page.route('**/*', route => {
    const url = route.request().url();
    if (!url.startsWith(site)) return route.abort();
    const file = url.slice(site.length).split('?')[0];
    const name = file.endsWith('/') || !file ? file + 'index.html' : file;
    return route.fulfill({ path: path.join(__dirname, '../docs', name) });
  });

  await page.goto(site + '#codex-plugin');
  const plugin = page.locator('#codex-plugin');
  const commands = await plugin.locator('code').filter({ hasText: 'marketplace add' }).textContent();
  assert.match(commands, /^codex plugin marketplace add riemann-chow-product\/content-publisher --ref main\n/);
  assert.ok(commands.includes('codex plugin add content-publisher@riemann-chow-product'));
  assert.equal(await plugin.locator('button.copy').count(), 1);
  await page.click('header .language');
  await page.waitForURL(site + 'en/#codex-plugin');
  assert.equal(await plugin.locator('pre code').textContent(), commands);
  assert.doesNotMatch(await plugin.innerText(), /[\u4e00-\u9fff]/);
  await page.goto(site + '#skill');
  const ids = () => page.locator('main [id]').evaluateAll(nodes => nodes.map(node => node.id));
  const anchors = await ids();
  await page.click('.clients [value="claude"]');
  await page.click('header .language');
  await page.waitForURL(site + 'en/?client=claude#skill');
  assert.equal(await page.getAttribute('html', 'lang'), 'en');
  assert.deepEqual(await ids(), anchors);
  assert.match(await page.textContent('#skill-prompt'), /^\/content-publisher .*Do not publish/);
  assert.match(await page.textContent('#skill-path'), /\/\.claude\/skills\//);
  assert.equal(await page.locator('.hero a[download]').evaluate(a => a.href), site + 'downloads/content-publisher.zip');
  assert.equal(await page.locator('#start a[download]').evaluate(a => a.href), site + 'en/article.md');

  await page.setViewportSize({ width: 375, height: 812 });
  for (const id of Object.keys(PLATFORMS)) {
    await page.click(`.platform-list [value="${id}"]`);
    assert.doesNotMatch(await page.innerText('#guide'), /[\u4e00-\u9fff]/);
    assert.match(await page.locator('#guide code').last().textContent(), new RegExp('--platform ' + id));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
  }
  await page.click('.platform-list [value="zhihu"]');
  await page.click('footer .language');
  await page.waitForURL(site + '?platform=zhihu&client=claude#platforms');
  assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN');
  assert.equal(await page.textContent('#guide h3'), '知乎');
  assert.match(await page.textContent('#skill-prompt'), /^\/content-publisher .*不要公开发布/);

  await page.goto(site + 'en/?platform=constructor&client=unknown#generate');
  assert.equal(await page.textContent('#guide h3'), 'WeChat');
  assert.equal(await page.textContent('#client-name'), 'Codex');
  assert.ok(await page.locator('#generate').evaluate(el => el.open));
  await page.click('header .language');
  await page.waitForURL(site + '#generate');
  assert.ok(await page.locator('#generate').evaluate(el => el.open));
  await page.click('#publish summary');
  await page.click('footer .language');
  await page.waitForURL(site + 'en/#publish');
  assert.ok(await page.locator('#publish').evaluate(el => el.open));
  assert.deepEqual(errors, []);
});

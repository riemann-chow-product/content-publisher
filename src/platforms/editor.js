'use strict';

const { chromium } = require('playwright');
const BasePlatform = require('./base');
const { prepareBody, insertBody, snapshot, normalize } = require('../lib/editor-body');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const savedText = /^(?:草稿保存成功|已保存至草稿箱|已保存到草稿箱|保存草稿成功|保存成功|已自动保存|已保存|文章已保存|存草稿成功|草稿已保存|自动保存成功)[！!。\s\d:：]*$/;
const sentText = /^(?:文章)?(?:发布成功|已发布成功|已提交审核|提交审核成功|已提交，等待审核)[！!。]*$/;
const visible = (page, selectors) => page.locator(selectors).filter({ visible: true }).first();

// Never treat article text or a Markdown preview as UI controls or a receipt.
function control(page, text) {
  const chrome = page.locator(':not([contenteditable], [contenteditable] *, .CodeMirror *, .markdown-body *, .preview *)');
  return page.getByText(text).and(chrome).filter({ visible: true }).first();
}

function domainMatches(host, domain) {
  return host === domain || host.endsWith('.' + domain);
}

function parseCookies(raw, domain) {
  const cookies = String(raw || '').split(';').map(pair => pair.trim()).filter(Boolean).map(pair => {
    const i = pair.indexOf('=');
    if (i <= 0 || /[\r\n]/.test(pair)) throw new Error('Expected a Cookie header value.');
    return { name: pair.slice(0, i), value: pair.slice(i + 1), domain: '.' + domain, path: '/', secure: true };
  });
  if (!cookies.length) throw new Error('Missing browser credentials. Run account setup first.');
  return cookies;
}

async function waitFor(probe, message, timeout = 20000) {
  const deadline = Date.now() + timeout;
  do {
    const value = await probe();
    if (value) return value;
    await pause(250);
  } while (Date.now() < deadline);
  throw new Error(message);
}

async function fieldValue(field) {
  return field.evaluate(el => (el.value ?? el.innerText).trim());
}

class EditorPlatform extends BasePlatform {
  get settings() { return this.constructor.editor; }
  get editorUrl() { return this.settings.url; }

  async withEditor(action, { login = false, interactive = false } = {}) {
    const { domain } = this.settings;
    const url = new URL(login && this.settings.loginUrl || this.editorUrl);
    if (url.protocol !== 'https:' || !domainMatches(url.hostname, domain)) throw new Error('Invalid editor URL.');
    const state = !login && this.config.get(this.id + '.session');
    const cookies = login || state ? [] : parseCookies(this.config.get(this.id + '.cookie') ||
      this.config.get(this.id + '.cookies'), domain);
    const browser = await chromium.launch({ headless: !login && !interactive });
    try {
      const context = await browser.newContext({ storageState: state || undefined, viewport: { width: 1440, height: 960 } });
      if (cookies.length) await context.addCookies(cookies);
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
      if (response && response.status() >= 400 && !login) throw new Error(`Editor returned HTTP ${response.status()}`);
      if (login) this.logger.info(`Sign in to ${this.name} and open its writing page in this browser. You have five minutes.`);
      const check = async () => {
        if (!context.pages().length) throw new Error('The browser window was closed.');
        for (const tab of login ? context.pages() : [page]) {
          const current = new URL(tab.url());
          if (current.protocol !== 'https:' || !domainMatches(current.hostname, domain)) continue;
          if (await this.isReady(tab)) return tab;
        }
        return false;
      };
      const editor = await waitFor(check, `${this.name} editor unavailable. Check sign-in, permissions and the editor URL.`, login ? 300000 : 25000);
      return await action(editor, context);
    } finally {
      await browser.close();
    }
  }

  async isReady(page) {
    return await this.titleField(page).isVisible() && await this.bodyField(page).isVisible();
  }

  titleField(page) { return visible(page, this.settings.title); }
  bodyField(page) { return visible(page, this.settings.body); }

  async signIn() {
    return this.withEditor(async (_page, context) => {
      const { domain } = this.settings;
      const state = await context.storageState();
      const session = {
        cookies: state.cookies.filter(c => domainMatches(c.domain.replace(/^\./, ''), domain)),
        origins: state.origins.filter(o => domainMatches(new URL(o.origin).hostname, domain)),
      };
      if (!session.cookies.length && !session.origins.length) throw new Error('Sign-in did not create a session.');
      return session;
    }, { login: true });
  }

  async verify() {
    try {
      await this.withEditor(async () => {});
      return { valid: true };
    } catch (error) {
      return { valid: false, message: error.message };
    }
  }

  async uploadImage() {
    throw new Error('Use a local Markdown image in the article. This editor has no standalone upload.');
  }

  async prepare() {}

  async publish(article) {
    if (article.draft === false && !article.interactive && (article.cover || article.tags?.length)) {
      throw new Error('Use --send --interactive to set the cover and tags in the editor.');
    }
    if (article.cover || article.tags?.length) {
      this.logger.warn('Set the cover and tags in the browser editor before submitting.');
    }
    const parts = prepareBody(article);
    if (!article.title?.trim()) throw new Error('Missing article title.');
    return this.withEditor(page => this.write(page, article, parts), { interactive: article.interactive });
  }

  async write(page, article, parts) {
    await this.prepare(page, article);
    const title = this.titleField(page);
    const body = this.bodyField(page);
    const prior = await snapshot(body);
    if (normalize(prior.text) || prior.images || (!this.settings.newNote && await fieldValue(title))) {
      throw new Error('Refusing to overwrite an existing article.');
    }
    await title.fill(article.title);
    if (await fieldValue(title) !== article.title.trim()) throw new Error('The editor changed or truncated the title.');
    const hint = control(page, this.settings.saved || savedText);
    const previous = await hint.isVisible() ? await hint.innerText() : null;
    const inserted = await insertBody(page, body, parts, waitFor);
    await body.evaluate(el => el.blur());
    if (article.draft !== false) return this.save(page, article, { previous, hint, ...inserted });
    return this.send(page, article);
  }

  async save(page, article, { previous, hint, fragments, expectedImages }) {
    const button = control(page, this.settings.save || /^(?:存草稿|保存草稿|保存至草稿箱|保存到草稿箱)$/);
    if (await button.isVisible()) await button.click();
    let stale = previous !== null;
    const result = await waitFor(async () => {
      const url = new URL(page.url());
      if (url.protocol !== 'https:' || !domainMatches(url.hostname, this.settings.domain)) return false;
      if (this.settings.draftPath?.test(page.url())) return 'reload';
      if (!await hint.isVisible()) stale = false;
      else if (!stale || await hint.innerText() !== previous) return 'confirmed';
      return false;
    }, 'No save confirmation. Check the draft box before retrying.', 20000);
    if (result === 'reload') {
      // A new draft ID alone can represent an empty document. Read it back.
      await pause(2500);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await waitFor(() => this.isReady(page), 'Unable to reopen the draft.');
      await waitFor(async () => {
        const saved = await snapshot(this.bodyField(page));
        const text = normalize(saved.text);
        return await fieldValue(this.titleField(page)) === article.title.trim()
          && saved.images >= expectedImages && fragments.every(chunk =>
            text.includes(chunk.slice(0, 32)) && text.includes(chunk.slice(-32)));
      }, 'Draft content was not persisted. Check the draft box.');
    }
    return { draft: true, draftUrl: page.url(), message: 'Draft saved in the editor.' };
  }

  async send(page, article) {
    const { publish, confirm, articlePath } = this.settings;
    const hint = control(page, sentText);
    const stale = await hint.isVisible();
    if (article.interactive) {
      this.logger.info('Review the article, fill any required fields and submit in the browser. Waiting for confirmation.');
    } else {
      const button = control(page, publish);
      await button.click();
      if (confirm) {
        const final = control(page, confirm);
        if (await final.waitFor({ timeout: 3500 }).then(() => true, () => false)) {
          await final.click();
        }
      }
    }
    const result = await waitFor(async () => {
      const url = new URL(page.url());
      if (url.protocol !== 'https:' || !domainMatches(url.hostname, this.settings.domain)) return false;
      if (articlePath.test(url.pathname)) return { url: url.href };
      if (!stale && await hint.isVisible()) return { message: (await hint.innerText()).trim() };
      return false;
    }, 'Submission not confirmed. Check the platform before retrying. Use --interactive for required fields.', article.interactive ? 300000 : 20000);
    return { draft: false, ...result };
  }
}

module.exports = { EditorPlatform, parseCookies, waitFor, visible };

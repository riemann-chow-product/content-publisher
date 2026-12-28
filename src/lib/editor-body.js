'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { imageSources, renderBody } = require('./article-body');

const normalize = text => text.replace(/\s+/g, '').replace(/\u200b/g, '');
const imageTypes = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

// Only paste local raster assets inside the article directory. Preflight before opening the editor.
function prepareBody({ markdown, content, baseDir = process.cwd() }) {
  const source = markdown ?? content;
  if (!source?.trim()) throw new Error('The article body is empty.');
  const images = imageSources(source);
  const local = images.filter(src => !/^https?:\/\//i.test(src));
  if (!local.length) return [{ text: source, images: images.length }];

  const parts = [];
  let cursor = 0;
  const root = fs.realpathSync(baseDir);
  for (const src of local) {
    const name = decodeURIComponent(src);
    const ext = path.extname(name).toLowerCase();
    if (!Object.hasOwn(imageTypes, ext) || path.isAbsolute(name)) {
      throw new Error('Use PNG, JPEG, GIF or WebP files relative to the article, or hosted image URLs.');
    }
    const file = fs.realpathSync(path.resolve(root, name));
    if (!file.startsWith(root + path.sep)) throw new Error('Image outside the article directory.');
    const stat = fs.statSync(file);
    if (!stat.isFile() || !stat.size || stat.size > 10 * 1024 * 1024) throw new Error('Invalid image size.');
    // Splitting at whole image lines keeps code, links and inline formatting intact.
    const matches = [...source.matchAll(/^[ \t]*!\[[^\]\n]*\]\(([^)\n]+)\)[ \t]*$/gm)]
      .filter(m => m.index >= cursor && [src, name].includes(m[1]));
    if (!matches.length || matches.length > local.filter(value => value === src).length) {
      throw new Error('Put each local image on its own line or use a hosted image URL.');
    }
    const [line] = matches;
    const text = source.slice(cursor, line.index);
    if (text.trim()) parts.push({ text, images: imageSources(text).length });
    parts.push({ file, type: imageTypes[ext] });
    cursor = line.index + line[0].length;
  }
  const tail = source.slice(cursor);
  if (tail.trim()) parts.push({ text: tail, images: imageSources(tail).length });
  return parts;
}

async function snapshot(body) {
  return body.evaluate(el => {
    const cm = el.CodeMirror;
    if (cm || el.matches('textarea,input,.cm-content,.ace_editor')) {
      const text = cm ? cm.getValue() : el.env?.editor?.getValue() ?? el.value ?? el.innerText;
      const images = (text.match(/!\[[^\]]*\]\(https?:\/\/[^)]+\)/gi) || []).length;
      return { markdown: true, text, images };
    }
    const images = [...el.querySelectorAll('img')].filter(img => /^https?:\/\//i.test(img.getAttribute('src'))).length;
    return { markdown: false, text: el.innerText, images };
  });
}

async function paste(body, data) {
  // Use the editor's paste pipeline so its state, undo history and autosave stay in sync.
  return body.evaluate((el, { html, file, type, name }) => {
    const clipboardData = new DataTransfer();
    let plain = '';
    if (file) {
      const bytes = Uint8Array.from(atob(file), c => c.charCodeAt(0));
      clipboardData.items.add(new File([bytes], name, { type }));
    } else {
      const template = document.createElement('template');
      template.innerHTML = html;
      plain = template.content.textContent;
      clipboardData.setData('text/plain', plain);
      clipboardData.setData('text/html', html);
    }
    const target = el.querySelector('textarea') || el;
    const before = el.innerText;
    const unhandled = target.dispatchEvent(new ClipboardEvent('paste', {
      clipboardData, bubbles: true, cancelable: true,
    }));
    if (html && unhandled && before === el.innerText && el.isContentEditable) {
      document.execCommand('insertHTML', false, html);
    }
    return plain;
  }, data);
}

async function insertBody(page, body, parts, waitFor) {
  const original = await snapshot(body);
  if (normalize(original.text) || original.images) throw new Error('Refusing to overwrite an existing article.');
  await body.click();
  let expectedImages = 0;
  const fragments = [];
  for (const part of parts) {
    if (part.file) {
      await paste(body, {
        file: fs.readFileSync(part.file).toString('base64'), name: path.basename(part.file), type: part.type,
      });
      expectedImages++;
    } else if (original.markdown) {
      await page.keyboard.insertText(part.text);
      fragments.push(normalize(part.text));
      expectedImages += part.images;
    } else {
      const text = await paste(body, { html: renderBody(part.text) });
      fragments.push(normalize(text));
      expectedImages += part.images;
    }
    await waitFor(async () => {
      const current = await snapshot(body);
      const actual = normalize(current.text);
      return current.images >= expectedImages && fragments.every(value =>
        actual.includes(value.slice(0, 32)) && actual.includes(value.slice(-32)));
    }, 'The editor did not accept the text or finish uploading images.');
  }
  return { fragments, expectedImages };
}

module.exports = { prepareBody, insertBody, snapshot, normalize };

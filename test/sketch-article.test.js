'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { generateArticleImages, generateSketch } = require('../src/lib/generator');

test('Markdown 批量出图保留 Sketch 扩展字段，与单图 SVG、PNG 一致', async t => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-sketch-'));
  t.after(() => fs.rmSync(outDir, { recursive: true, force: true }));
  const file = path.join(outDir, 'article.md');
  const spec = require('../examples/sketch.json');
  fs.writeFileSync(file, ['```diagram article.png', JSON.stringify(spec), '```'].join('\n'));
  await generateSketch({ spec, out: path.join(outDir, 'single.png') });
  await generateArticleImages({ file, outDir, style: 'sketch' });
  const read = name => fs.readFileSync(path.join(outDir, name));
  assert.equal(read('article.md').toString(), `![${spec.title}](article.png)`);
  assert.equal(read('article.svg').toString(), read('single.svg').toString());
  const png = read('article.png');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2048, 1152]);
  assert.ok(png.equals(read('single.png')), '两种入口的 PNG 应一致');
});

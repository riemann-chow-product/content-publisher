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
  const specs = ['sketch', 'sketch-explainer', 'sketch-feedback', 'sketch-report']
    .map(name => require('../examples/' + name + '.json'));
  const blocks = specs.map((spec, i) => ['```diagram article' + i + '.png', JSON.stringify(spec), '```'].join('\n'));
  fs.writeFileSync(file, blocks.join('\n\n'));
  await generateArticleImages({ file, outDir, style: 'sketch' });
  const read = name => fs.readFileSync(path.join(outDir, name));
  assert.equal(read('article.md').toString(), specs.map((s, i) => `![${s.title}](article${i}.png)`).join('\n\n'));
  for (const [i, spec] of specs.entries()) {
    await generateSketch({ spec, out: path.join(outDir, 'single.png') });
    assert.equal(read(`article${i}.svg`).toString(), read('single.svg').toString());
    const png = read(`article${i}.png`);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2048, 1152]);
    assert.ok(png.equals(read('single.png')), spec.title + ' 两种入口的 PNG 应一致');
  }
});

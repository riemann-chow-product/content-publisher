'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const root = path.resolve(__dirname, '..');

test('Pages downloads match the Skill sources and examples', t => {
  const result = spawnSync('python3', ['scripts/package-skill.py', '--check'], {
    cwd: root, encoding: 'utf8',
  });
  if (result.error?.code === 'ENOENT') return t.skip('Packaging check requires Python 3');
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
});

test('Standalone Skill resolves supporting files without a local checkout', () => {
  const content = fs.readFileSync(path.join(root, 'docs/downloads/SKILL.md'), 'utf8');
  const frontmatter = content.match(/^---\r?\n([\s\S]+?)\r?\n---\r?\n/);
  assert.ok(frontmatter);
  const metadata = yaml.load(frontmatter[1]);
  assert.equal(metadata.name, 'content-publisher');
  assert.ok(metadata.description);
  const base = 'https://github.com/riemann-chow-product/content-publisher/blob/main/';
  for (const [, link] of content.matchAll(/\]\(([^)]+)\)/g)) {
    assert.match(link, /^https:\/\//);
    if (link.startsWith(base)) {
      assert.ok(fs.existsSync(path.join(root, link.slice(base.length))), link);
    }
  }
});

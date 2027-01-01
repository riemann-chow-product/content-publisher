'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const yaml = require('js-yaml');

const root = path.resolve(__dirname, '..');
const market = require('../.agents/plugins/marketplace.json');
const [entry] = market.plugins;
const plugin = path.join(root, entry.source.path);
const manifest = require(path.join(plugin, 'plugin.json'));

test('Codex marketplace offers one opt-in plugin with self-contained Skill resources', () => {
  assert.equal(market.name, 'riemann-chow-product');
  assert.equal(market.plugins.length, 1);
  assert.equal(entry.name, 'content-publisher');
  assert.deepEqual(entry.source, { source: 'local', path: './plugins/content-publisher' });
  assert.equal(entry.policy.installation, 'AVAILABLE');
  assert.equal(manifest.name, entry.name);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);

  const legacy = require(path.join(plugin, '.codex-plugin/plugin.json'));
  assert.equal(legacy.name, manifest.name);
  assert.equal(legacy.version, manifest.version);
  assert.equal(legacy.skills, './skills/');
  assert.deepEqual(legacy.interface, manifest.extensions['com.openai'].interface);
  const skill = path.join(plugin, 'skills', entry.name);
  const text = fs.readFileSync(path.join(skill, 'SKILL.md'), 'utf8');
  const header = yaml.load(text.match(/^---\r?\n([\s\S]*?)\r?\n---/)[1]);
  assert.equal(header.name, entry.name);
  assert.ok(header.description);
  for (const asset of [legacy.interface.logo, legacy.interface.composerIcon]) {
    assert.ok(fs.statSync(path.join(plugin, asset)).isFile());
  }
  for (const [, link] of text.matchAll(/\]\(([^)]+)\)/g)) {
    if (link.startsWith('https://')) continue;
    const resolved = fs.realpathSync(path.resolve(skill, link));
    assert.ok(resolved.startsWith(fs.realpathSync(plugin) + path.sep), link);
    assert.ok(fs.statSync(resolved).isFile(), link);
  }
});

test('Codex installs, enables and removes the plugin in an isolated home', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'content-publisher-plugin-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const codexHome = path.join(home, '.codex');
  fs.mkdirSync(codexHome);
  const opts = {
    cwd: home, encoding: 'utf8', timeout: 30000,
    env: { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: codexHome },
  };
  const probe = spawnSync('codex', ['plugin', 'add', '--help'], opts);
  if (probe.error?.code === 'ENOENT' || (probe.status !== 0 && !probe.error)) {
    return t.skip('Requires a Codex CLI with plugin add support');
  }
  assert.ifError(probe.error);
  function run(command, args) {
    const result = spawnSync(command, args, opts);
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return result.stdout;
  }
  const codex = (...args) => JSON.parse(run('codex', ['plugin', ...args, '--json']));
  const id = entry.name + '@' + market.name;
  assert.equal(codex('marketplace', 'add', root).marketplaceName, market.name);
  const { installedPath } = codex('add', id);
  assert.ok(fs.realpathSync(installedPath).startsWith(fs.realpathSync(codexHome) + path.sep));
  const installed = () => codex('list', '--marketplace', market.name).installed;
  assert.ok(installed().some(p => p.pluginId === id && p.enabled && p.version === manifest.version));

  const skill = path.join(installedPath, 'skills', entry.name);
  assert.ok(fs.existsSync(path.join(skill, 'SKILL.md')));
  const example = path.join(skill, 'examples/article.md');
  run(process.execPath, [path.join(root, 'bin/cli.js'), 'publish', example, '--platform', 'x']);
  const drafts = path.join(home, '.content-publisher/x-drafts');
  const files = fs.readdirSync(drafts);
  assert.equal(files.length, 1);
  const draft = JSON.parse(fs.readFileSync(path.join(drafts, files[0]), 'utf8'));
  assert.equal(draft.platform, 'x');
  assert.ok(draft.posts.length > 0);

  codex('remove', id);
  assert.equal(installed().length, 0);
});

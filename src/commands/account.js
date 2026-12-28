'use strict';

const { Command } = require('commander');
const inquirer = require('inquirer');
const Config = require('../lib/config');
const { PLATFORMS } = require('../index');

const cmd = new Command('account').description('Manage publishing accounts');
const fields = {
  wechat: ['appid', 'appsecret'],
  zhihu: ['token'],
  yuque: ['token', 'default-repo'],
  weibo: ['uid', 'access_token'],
  x: ['bearer-token'],
};

function accountKeys(id) {
  if (!Object.hasOwn(PLATFORMS, id)) throw new Error(`Unknown platform: ${id}`);
  return fields[id] || ['cookie'];
}

cmd.command('list')
  .description('List configured accounts without printing credentials')
  .option('--profile <name>', 'Account profile')
  .action(opts => {
    const config = new Config({ profile: opts.profile });
    for (const id of Object.keys(PLATFORMS)) {
      const ready = accountKeys(id).every(key => config.get(`${id}.${key}`));
      console.log(`${id.padEnd(14)} ${ready ? 'configured' : 'not configured'}`);
    }
  });

cmd.command('setup')
  .description('Configure and verify a publishing account')
  .option('-p, --platform <name>', 'Platform', 'wechat')
  .option('--profile <name>', 'Account profile')
  .action(async opts => {
    const id = opts.platform;
    const config = new Config({ profile: opts.profile });
    const keys = accountKeys(id);
    const answers = await inquirer.prompt(keys.map(key => ({
      name: key,
      message: `${id} ${key}`,
      type: /secret|token|cookie/.test(key) ? 'password' : 'input',
      mask: '*',
      filter: value => value.trim(),
      validate: value => Boolean(value) || 'This field is required.',
    })));
    // Keep working credentials until the replacement passes verification.
    const candidate = Object.create(config);
    candidate.get = (key, fallback) => key.startsWith(id + '.') && Object.hasOwn(answers, key.slice(id.length + 1))
      ? answers[key.slice(id.length + 1)] : config.get(key, fallback);
    const result = await candidate.verify(id);
    if (!result.valid) throw new Error(`${id} verification failed: ${result.message}`);
    for (const key of keys) config.set(`${id}.${key}`, answers[key]);
    console.log(`${id} account verified and saved.`);
  });

cmd.command('remove <platform>')
  .description('Remove credentials from the selected account')
  .option('--profile <name>', 'Account profile')
  .action((id, opts) => {
    const config = new Config({ profile: opts.profile });
    for (const key of accountKeys(id)) config.delete(`${id}.${key}`);
    console.log(`Removed ${id} credentials.`);
  });

module.exports = cmd;

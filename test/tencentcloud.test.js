/**
 * 腾讯云开发者社区适配器测试
 */
'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert');
const TencentCloudPlatform = require('../src/platforms/tencentcloud');

function makeConfig(cookie) {
  return { get: (k) => k === 'tencentcloud.cookie' ? cookie : undefined };
}

describe('腾讯云开发者社区适配器', () => {
  test('平台 id 与名称正确', () => {
    const p = new TencentCloudPlatform({ config: makeConfig('x=1'), logger: console });
    assert.strictEqual(p.id, 'tencentcloud');
    assert.ok(p.name.includes('腾讯云'));
  });

  test('没有 Cookie 时 verify 返回无效', async () => {
    const p = new TencentCloudPlatform({ config: makeConfig(null), logger: console });
    const r = await p.verify();
    assert.strictEqual(r.valid, false);
    assert.ok(r.message.includes('Cookie'));
  });

  test('有 Cookie 时 verify 返回有效', async () => {
    const p = new TencentCloudPlatform({ config: makeConfig('uin=123; qcommunity_session=abc'), logger: console });
    const r = await p.verify();
    assert.strictEqual(r.valid, true);
  });

  test('Cookie 字符串正确解析为 Playwright cookie 数组', () => {
    const p = new TencentCloudPlatform({ config: makeConfig('uin=123; qcommunity_session=abc; skey=xyz'), logger: console });
    const arr = p._cookieArray('uin=123; qcommunity_session=abc; skey=xyz');
    assert.strictEqual(arr.length, 3);
    assert.deepStrictEqual(
      arr.map(c => c.name).sort(),
      ['qcommunity_session', 'skey', 'uin']
    );
    assert.strictEqual(arr.find(c => c.name === 'uin').value, '123');
    assert.strictEqual(arr[0].domain, '.tencent.com');
  });

  test('已注册到 PLATFORMS 且可被索引导出', () => {
    const { PLATFORMS } = require('../src/index');
    assert.ok(PLATFORMS.tencentcloud);
    assert.strictEqual(new PLATFORMS.tencentcloud({ config: makeConfig('x=1'), logger: console }).id, 'tencentcloud');
  });

  test('写作规范包含代码块语言与无 H1 提示', async () => {
    const p = new TencentCloudPlatform({ config: makeConfig('x=1'), logger: console });
    const prompt = await p.getTemplatePrompt();
    assert.ok(prompt.includes('txt'));
    assert.ok(prompt.includes('H1'));
  });
});

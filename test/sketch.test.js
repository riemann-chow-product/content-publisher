'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSketchSVG } = require('../src/lib/sketch');

const SPEC = {
  title: '五组件闭环',
  subtitle: '每次 run 从收件匣的一个事件开始',
  groups: [
    { id: 'in', label: '触发', tone: 'blue' },
    { id: 'core', label: '执行', tone: 'violet' },
    { id: 'out', label: '反馈', tone: 'cyan' },
  ],
  nodes: [
    { id: 'timer', label: '计时器', sub: 'cron / follow-up', kind: 'network', group: 'in' },
    { id: 'inbox', label: '收件匣', sub: '持久化事件表', kind: 'queue', group: 'in' },
    { id: 'worker', label: 'Worker', sub: '一次只领一件', kind: 'service', group: 'core' },
    { id: 'agent', label: 'Agent Run', sub: '读记忆 · 调工具', kind: 'service', group: 'core' },
    { id: 'user', label: '用户', sub: '回复回到收件匣', kind: 'client', group: 'out' },
  ],
  edges: [
    { from: 'timer', to: 'inbox', label: '到期投递', primary: true },
    { from: 'inbox', to: 'worker', label: '领取事件', primary: true },
    { from: 'worker', to: 'agent', label: '启动 run' },
    { from: 'agent', to: 'user', label: '投递结果', primary: true },
    { from: 'user', to: 'inbox', label: '回复成新事件', dashed: true },
  ],
  footnote: '没在跑的时候不消耗 token',
};

test('输出合法 SVG 且尺寸为整数', () => {
  const { svg, width, height } = buildSketchSVG(SPEC);
  assert.ok(svg.startsWith('<svg xmlns='));
  assert.ok(svg.trimEnd().endsWith('</svg>'));
  assert.equal(Number.isInteger(width), true);
  assert.equal(Number.isInteger(height), true);
  assert.ok(width > 0 && height > 0);
});

test('画布高度按内容收紧，中下部不留大片空白', () => {
  const { audit, height } = buildSketchSVG(SPEC);
  assert.equal(audit.checks.bottomGap.ok, true, audit.checks.bottomGap.detail);
  assert.ok(audit.bottomGap <= 48, `底部空白过大: ${audit.bottomGap}px`);
  // 两节点分组的内容高度约 194px + 标题区 138px，画布不应>High 很多
  assert.ok(height < 460, `画布过高: ${height}px`);
});

test('校验覆盖空白/溢出/重叠/截断/箭头/标签六项', () => {
  const { audit } = buildSketchSVG(SPEC);
  for (const key of ['bottomGap', 'canvasOverflow', 'nodeOverlap', 'textClipped', 'arrowAtTarget', 'edgeLabels']) {
    assert.ok(audit.checks[key], `缺少校验项: ${key}`);
  }
  // 阻断项必须全过；标签放不下只作为 warning，不算坏图
  assert.equal(audit.passed, true, JSON.stringify(audit.checks));
  assert.equal(audit.checks.edgeLabels.ok, true, '标签不能压住文字');
});

test('所有 path 显式 fill，避免浏览器默认黑块', () => {
  const { svg } = buildSketchSVG(SPEC);
  const paths = svg.match(/<path\b[^>]*>/g) || [];
  assert.ok(paths.length > 0);
  for (const p of paths) assert.match(p, /fill="(none|#[0-9a-f]+)"/i);
});

test('标题、分组标签、节点文字被转义并输出', () => {
  const { svg } = buildSketchSVG(SPEC);
  for (const s of ['五组件闭环', '触发', 'Worker']) {
    assert.ok(svg.includes(s), `缺少文字: ${s}`);
  }
});

test('底部图例与脚注不再输出，即使 spec 里带 legend/footnote', () => {
  const { svg } = buildSketchSVG({ ...SPEC, legend: true, footnote: '没在跑的时候不消耗 token' });
  assert.ok(!svg.includes('没在跑的时候不消耗 token'), '脚注不应出现在图上');
  // 图例圆点：以 opacity="0.85" 的 circle 为特征
  assert.ok(!svg.includes('opacity="0.85"'), '图例圆点不应出现在图上');
  for (const s of ['客户端 / 网关', '消息 / 队列', '服务 / 计算', '存储 / 数据库']) {
    assert.ok(!svg.includes(s), `图例文字不应出现: ${s}`);
  }
});

test('每条边都产生一个终点箭头路径', () => {
  const { svg } = buildSketchSVG(SPEC);
  // 每个箭头是独立的 3 点折线 path：M p1 L tip L p2
  const arrows = (svg.match(/<path d="M[^"]+ L[^"]+ L[^"]+" fill="none"/g) || []).length;
  assert.equal(arrows, SPEC.edges.length);
});

test('XSS: spec 里的 </script> 不会原样注入', () => {
  const evil = { title: '</script><script>alert(1)</script>', nodes: [{ id: 'a', label: 'A' }] };
  const { svg } = buildSketchSVG(evil);
  assert.ok(!svg.includes('</script>'));
  assert.ok(svg.includes('&lt;script&gt;'));
});

test('无分组 spec 也能渲染（自动建立默认组）', () => {
  const { svg } = buildSketchSVG({ title: 'Simple', nodes: [{ id: 'a', label: 'A' }] });
  assert.ok(svg.includes('其他组件'));
  assert.ok(svg.includes('>A<'));
});

test('虚线边输出 stroke-dasharray，实线边不输出', () => {
  const spec = {
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
    edges: [
      { from: 'a', to: 'b', dashed: true },
      { from: 'b', to: 'a', dashed: false },
    ],
  };
  const { svg } = buildSketchSVG(spec);
  assert.ok(svg.includes('stroke-dasharray="6 4"'), '虚线边必须有 dasharray');
  // 标签文字不带药丸框：不应出现圆角标签框特有的浅蓝色描边
  assert.ok(!svg.includes('#c3d3e6'), '标签不应再套药丸框');
});

test('标签第二行 note 以小字输出', () => {
  const spec = {
    groups: [{ id: 'g1', label: 'A', tone: 'blue' }, { id: 'g2', label: 'B', tone: 'violet' }],
    nodes: [{ id: 'a', label: '消息到达', group: 'g1' }, { id: 'b', label: '接受指令', group: 'g2' }],
    edges: [{ from: 'a', to: 'b', label: '模型注入', note: '(schema/约束/例子)', primary: true }],
  };
  const { svg } = buildSketchSVG(spec);
  assert.ok(svg.includes('模型注入'));
  assert.ok(svg.includes('(schema/约束/例子)'));
});

test('auxNodes / auxEdges 渲染辅助层且不越界', () => {
  const spec = {
    title: 'ACK',
    nodes: [{ id: 'a', label: '消息到达', group: 'g1' }, { id: 'b', label: '接受指令', group: 'g2' }],
    groups: [{ id: 'g1', label: 'received', tone: 'blue' }, { id: 'g2', label: 'accepted', tone: 'violet' }],
    edges: [{ from: 'a', to: 'b', label: '入场接收', primary: true }],
    auxNodes: [
      { id: 'ack1', label: 'ACK₁', sub: '入场确认', dashed: true, anchor: { node: 'a', dy: 112 } },
      { id: 'ack2', label: 'ACK₂', sub: '接受确认', dashed: true, anchor: { node: 'b', dy: 112 } },
    ],
    auxEdges: [{ from: 'ack1', to: 'ack2', dashed: true }, { from: 'ack2', to: 'b', dashed: true }],
  };
  const { svg, audit } = buildSketchSVG(spec);
  assert.ok(svg.includes('ACK₁'));
  assert.ok(svg.includes('ACK₂'));
  assert.ok(svg.includes('入场确认'));
  assert.equal(audit.passed, true, JSON.stringify(audit.checks));
  assert.equal(audit.checks.canvasOverflow.ok, true);
});

const FLOW = require('../examples/sketch.json');

test('闭环图单笔描框，分隔线、勾选项和回路标签就位，重复渲染完全一致', () => {
  const { svg, audit } = buildSketchSVG(FLOW);
  assert.equal(audit.passed, true);
  assert.deepEqual(audit.warnings, []);
  assert.deepEqual([audit.width, audit.height], [1024, 576]);
  assert.equal(svg, buildSketchSVG(JSON.stringify(FLOW)).svg);
  const frames = [...svg.matchAll(/<path d="(M [^"]+ Z)" stroke=/g)];
  assert.equal(frames.length, 4);
  for (const [, d] of frames) assert.equal(d.match(/M/g).length, 1);
  assert.equal((svg.match(/<path d="M [^"]+ H [^"]+" [^>]+stroke-dasharray/g) || []).length, 2);
  for (const line of FLOW.edges.flatMap(e => e.checks)) assert.ok(svg.includes('>' + line + '<'));
  const captions = [...svg.matchAll(/<text [^>]*y="([\d.]+)"[^>]*>(?:回滚 \/ 修正|未通过)<\/text>/g)];
  assert.equal(captions.length, 3);
  assert.equal(new Set(captions.map(m => m[1])).size, 1);
  assert.equal((svg.match(/<rect /g) || []).length, 1, '只保留画布底色，连线标签不遮挡线条');
});

test('底部回路可引用节点，自动从分组下沿正交进出，不穿过卡片', () => {
  const { svg } = buildSketchSVG({
    ...FLOW, auxEdges: [{ from: 'drill', to: 'retry' }, { from: 'retry', to: 'address' }],
  });
  const routes = [...svg.matchAll(/<path d="(M [^"]+ L [^"]+ Q [^"]+)" [^>]*stroke-dasharray/g)];
  assert.equal(routes.length, 2);
  const coords = routes.map(m => m[1].match(/[\d.]+/g).map(Number));
  const [out, back] = coords;
  assert.equal(out[0], out[2], '先从组框垂直向下');
  assert.equal(back[7], back[5] - 8, '回程转角朝上');
  assert.equal(back[6], back[8], '垂直指向目标组框');
  for (const route of coords) {
    for (let i = 1; i < route.length; i += 2) assert.ok(route[i] > 361, '回路不进入卡片内部');
  }
});

test('双向箭头水平分层，长标签、清单和备注按内容扩展并转义', () => {
  const spec = {
    groups: FLOW.groups.slice(0, 2),
    nodes: [FLOW.nodes[0], FLOW.nodes[2]],
    edges: [
      { from: 'address', to: 'gate', label: '核验', note: '核对 DNS 记录', checks: ['<script> & 影响清单', '第二项'] },
      { from: 'gate', to: 'address', label: '补交材料', dashed: true },
    ],
  };
  const { svg, audit, width } = buildSketchSVG(spec);
  assert.ok(audit.passed, JSON.stringify(audit));
  assert.ok(width > buildSketchSVG({ ...spec, edges: [] }).width);
  assert.match(svg, /&lt;script&gt; &amp; 影响清单/);
  assert.match(svg, /核对 DNS 记录/);
  const lines = [...svg.matchAll(/<path d="M ([\d.]+) ([\d.]+) L ([\d.]+) ([\d.]+)" stroke=/g)];
  assert.equal(lines.length, 2);
  for (const line of lines) assert.equal(line[2], line[4]);
  assert.ok(+lines[0][1] < +lines[0][3] && +lines[1][1] > +lines[1][3]);
  assert.ok(+lines[1][2] - +lines[0][2] > 70);
});

test('同组的双向连线各自留出标签空间', () => {
  const { svg, audit } = buildSketchSVG({
    nodes: [{ id: 'a' }, { id: 'b' }],
    edges: [{ from: 'a', to: 'b', label: '请求' }, { from: 'b', to: 'a', label: '响应', note: '含请求编号' }],
  });
  assert.ok(audit.passed, JSON.stringify(audit));
  for (const str of ['请求', '响应', '含请求编号']) assert.ok(svg.includes(str));
});

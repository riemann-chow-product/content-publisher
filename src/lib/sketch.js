/**
 * sketch.js — 手绘草图风格静态图渲染器
 *
 * 视觉语言参考手绘笔记 / 白板架构草图：
 *   - 纯白纸背景，行楷 / 楷体手写字体
 *   - 彩色抖动框（rough.js），分组框只描边、不填充
 *   - 简笔线稿图标（服务器 / 圆柱数据库 / 信封 / 用户…）
 *   - 细手绘箭头（实线 / 虚线），箭头永远落在目标节点边缘
 *   - 连线标签为纯手写文字 + 第二行括号说明，不再套药丸框
 *   - 支持 auxNodes / auxEdges 辅助层：虚线小框（ACK₁-₄、运行、修订…）
 *   - 不渲染底部图例与脚注，画布按内容收紧，只在内容尾留少量白边
 *
 * 输入与 diagram.js 相同（groups / nodes / edges / title / subtitle 等）。
 * 另有 sketch 专用扩展字段（normalizeSpec 会丢弃，故从原始 spec 读取）：
 *   edges[].note           标签第二行括号说明，如 "(schema/约束/例子)"
 *   auxNodes: [{ id, label, sub, tone, dashed, anchor:{ node|group, dx, dy } }]
 *   auxEdges: [{ from, to, label, note, dashed, primary }]
 * from / to 可以是主节点 id，也可以是 auxNode id。
 *
 * 本模块只做 spec -> SVG，截图由 generator.generateSketch 完成。
 */
'use strict';

const rough = require('roughjs/bundled/rough.cjs.js');
const { normalizeSpec, escapeHTML, KIND, TONE } = require('./diagram');

const PEN = {
  blue: '#2563eb', cyan: '#0891b2', violet: '#7c3aed', green: '#16a34a',
  amber: '#d97706', pink: '#db2777', gray: '#64748b',
};
const INK = '#1f2d3d';
const SUBINK = '#5b6b7c';
const EDGE = '#334155';       // 实线：深蓝灰细笔
const EDGE_SOFT = '#64748b';  // 虚线 / 次要：浅一档
const DASH = [6, 4];
const HAND_FONT = "'Xingkai SC','STXingkai','Kaiti SC','STKaiti',cursive";

let seedCounter = 1;
function nextSeed() { return seedCounter++ * 7919; }

/** 把 roughjs drawable 转成 SVG path 字符串（显式保留虚线、fill） */
function rp(drawable) {
  const dash = drawable.options && drawable.options.strokeLineDash
    ? ` stroke-dasharray="${drawable.options.strokeLineDash.join(' ')}"` : '';
  return rough.generator().toPaths(drawable).map(p => {
    const fill = p.fill && p.fill !== 'none' ? ` fill="${p.fill}"` : ' fill="none"';
    const stroke = p.stroke && p.stroke !== 'none' ? ` stroke="${p.stroke}"` : '';
    return `<path d="${p.d}"${stroke} stroke-width="${p.strokeWidth || 1.6}"${dash} stroke-linecap="round" stroke-linejoin="round"${fill}/>`;
  }).join('');
}

function textWidth(text, fontSize) {
  let w = 0;
  for (const ch of String(text || '')) {
    const c = ch.codePointAt(0);
    w += c > 0xff ? fontSize * 1.02 : (c > 0x7f ? fontSize * 0.7 : fontSize * 0.56);
  }
  return w;
}

function roughLine(x1, y1, x2, y2, color, width = 1.8, extra = {}) {
  seedCounter = 1; // 每一行独立种子，保证同 spec 每次一致
  return rp(rough.generator().line(x1, y1, x2, y2, {
    seed: nextSeed(), roughness: 1.1, bowing: 1.4, stroke: color, strokeWidth: width, ...extra,
  }));
}

function roughBox(x, y, w, h, color, opts = {}) {
  const g = rough.generator();
  const seed = nextSeed();
  const common = {
    seed, roughness: opts.roughness || 1.15, bowing: 1.2, stroke: color,
    strokeWidth: opts.width || 2, strokeLineDash: opts.dash || undefined,
  };
  if (opts.radius) {
    const r = opts.radius;
    return rp(g.path(
      `M ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} ` +
      `L ${x + w} ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} ` +
      `L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + h - r} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} Z`,
      common
    ));
  }
  return rp(g.rectangle(x, y, w, h, common));
}

function roughEllipse(cx, cy, w, h, color, width = 1.6) {
  return rp(rough.generator().ellipse(cx, cy, w, h, {
    seed: nextSeed(), roughness: 1.0, stroke: color, strokeWidth: width,
  }));
}

/** 简笔线稿图标（按 kind 区分），返回 SVG 片段 */
function doodle(kind, cx, cy, color) {
  const g = rough.generator();
  const s = { seed: nextSeed(), roughness: 0.9, stroke: color, strokeWidth: 1.6 };
  const out = [];
  switch (kind) {
    case 'client': // 扫地机器人：圆 + 顶部小按钮
      out.push(rp(g.circle(cx, cy + 1, 24, 21, s)));
      out.push(rp(g.circle(cx, cy - 6, 5, 5, s)));
      out.push(rp(g.line(cx - 8, cy + 10, cx + 8, cy + 10, s)));
      break;
    case 'network': // 云 / 路由器
      out.push(rp(g.circle(cx - 7, cy, 14, 12, s)));
      out.push(rp(g.circle(cx + 6, cy - 2, 15, 13, s)));
      out.push(rp(g.rectangle(cx - 14, cy - 2, 29, 14, s)));
      break;
    case 'service': // 服务器机柜
      out.push(rp(g.rectangle(cx - 13, cy - 13, 26, 27, s)));
      [-6, 1, 8].forEach(dy => out.push(rp(g.line(cx - 10, cy + dy, cx + 10, cy + dy, s))));
      out.push(rp(g.circle(cx - 8, cy - 9, 2, 2, s)));
      break;
    case 'db': // 圆柱数据库
      out.push(rp(g.ellipse(cx, cy - 8, 24, 8, s)));
      out.push(rp(g.line(cx - 12, cy - 8, cx - 12, cy + 9, s)));
      out.push(rp(g.line(cx + 12, cy - 8, cx + 12, cy + 9, s)));
      out.push(rp(g.path(`M ${cx - 12} ${cy + 9} C ${cx - 8} ${cy + 17}, ${cx + 8} ${cy + 17}, ${cx + 12} ${cy + 9}`, s)));
      out.push(rp(g.path(`M ${cx - 12} ${cy} C ${cx - 7} ${cy + 8}, ${cx + 7} ${cy + 8}, ${cx + 12} ${cy}`, s)));
      break;
    case 'cache': // 闪电
      out.push(rp(g.polygon([[cx + 2, cy - 14], [cx - 9, cy + 2], [cx - 1, cy + 2], [cx - 4, cy + 14], [cx + 10, cy - 4], [cx + 2, cy - 4]], s)));
      break;
    case 'queue': // 信封 / 消息队列
      out.push(rp(g.rectangle(cx - 14, cy - 10, 28, 20, s)));
      out.push(rp(g.line(cx - 14, cy - 10, cx, cy + 1, s)));
      out.push(rp(g.line(cx + 14, cy - 10, cx, cy + 1, s)));
      break;
    case 'external': // 手机 / 外部用户
      out.push(rp(g.rectangle(cx - 9, cy - 13, 18, 27, { ...s, radius: undefined })));
      out.push(rp(g.line(cx - 4, cy + 10, cx + 4, cy + 10, s)));
      break;
    default: // 通用组件：方块
      out.push(rp(g.rectangle(cx - 11, cy - 11, 22, 22, s)));
      out.push(rp(g.line(cx - 6, cy + 3, cx + 6, cy + 3, s)));
  }
  return out.join('');
}

function bez(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

function arrowHead(x, y, angle, color) {
  const a = 6.5, b = 0.48;
  const p1 = { x: x - a * Math.cos(angle - b), y: y - a * Math.sin(angle - b) };
  const p2 = { x: x - a * Math.cos(angle + b), y: y - a * Math.sin(angle + b) };
  return `<path d="M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${x.toFixed(1)} ${y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** 细直线（无抖动），保证组间连线清晰连续；沿同一水平 / 斜线直达目标边缘 */
function drawLine(parts, p0, p3, color, dashed, width) {
  const d = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} L ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`;
  parts.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${dashed ? ' stroke-dasharray="6 4"' : ''}/>`);
  const angle = Math.atan2(p3.y - p0.y, p3.x - p0.x);
  parts.push(arrowHead(p3.x, p3.y, angle, color));
}

/** 统一锚点：主节点 / 辅助节点 / 分组框都能作为连线端点 */
function anchorOf(id, nodeBox, auxBox, groupLayout) {
  if (nodeBox.has(id)) {
    const b = nodeBox.get(id);
    return { cx: b.cx, cy: b.cy, left: b.x, right: b.x + b.w, top: b.y, bottom: b.y + b.h };
  }
  if (auxBox.has(id)) {
    const a = auxBox.get(id);
    return { cx: a.cx, cy: a.cy, left: a.x, right: a.x + a.w, top: a.y, bottom: a.y + a.h };
  }
  const gl = groupLayout.find(g => g.group.id === id);
  if (gl) {
    return { cx: gl.x + gl.w / 2, cy: gl.y + gl.h / 2, left: gl.x, right: gl.x + gl.w, top: gl.y, bottom: gl.y + gl.h };
  }
  return null;
}

function portPoint(box, port, outward) {
  out: {
    switch (port) {
      case 'top': return { x: box.cx, y: box.top - outward };
      case 'bottom': return { x: box.cx, y: box.bottom + outward };
      case 'left': return { x: box.left - outward, y: box.cy };
      case 'right': return { x: box.right + outward, y: box.cy };
      default: break out;
    }
  }
  return { x: box.cx, y: box.cy };
}

/** 正交折线（垂直 / 水平直角，圆角过渡），线条清晰、结构整洁 */
function drawOrtho(parts, pts, color, dashed, width) {
  const seg = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1], cur = pts[i], next = pts[i + 1];
    const d1 = seg(prev, cur), d2 = seg(cur, next);
    const r = Math.min(9, d1 / 2, d2 / 2);
    const a = { x: cur.x + (prev.x - cur.x) * r / (d1 || 1), y: cur.y + (prev.y - cur.y) * r / (d1 || 1) };
    const b = { x: cur.x + (next.x - cur.x) * r / (d2 || 1), y: cur.y + (next.y - cur.y) * r / (d2 || 1) };
    d += ` L ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cur.x.toFixed(1)} ${cur.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  parts.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dashed ? ' stroke-dasharray="6 4"' : ''}/>`);
  const prev = pts[pts.length - 2];
  const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
  parts.push(arrowHead(last.x, last.y, angle, color));
  return pts;
}

/** 沿正交折线按长度比例取点（用于标签定位） */
function samplePoly(pts, t) {
  const segs = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    segs.push(l); total += l;
  }
  let target = total * t;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const r = segs[i] ? Math.max(0, Math.min(1, target / segs[i])) : 0;
      const a = pts[i], b = pts[i + 1];
      return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r };
    }
    target -= segs[i];
  }
  return pts[pts.length - 1];
}

/** 普通连线（细、手绘感、可虚线） */
function drawEdge(parts, p0, p1, p2, p3, color, opts = {}) {
  const d = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} C ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}, ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`;
  parts.push(rp(rough.generator().path(d, {
    seed: nextSeed(), roughness: 0.5, bowing: 0.5, stroke: color,
    strokeWidth: opts.width || 1.45, strokeLineDash: opts.dashed ? DASH : undefined,
  })));
  const angle = Math.atan2(p3.y - p2.y, p3.x - p2.x);
  parts.push(arrowHead(p3.x, p3.y, angle, color));
  return { p0, p1, p2, p3 };
}

/**
 * 生成完整 SVG。返回 { svg, width, height, audit }。
 */
function buildSketchSVG(spec, opts = {}) {
  const raw = typeof spec === 'string' ? JSON.parse(spec) : spec;
  const s = normalizeSpec(raw);
  // 扩展字段在 normalizeSpec 里会被丢弃，这里从原始 spec 取回
  const rawEdges = Array.isArray(raw.edges) ? raw.edges : [];
  s.edges.forEach((e, i) => { e.note = String((rawEdges[i] && rawEdges[i].note) || ''); });
  const auxSpec = Array.isArray(raw.auxNodes) ? raw.auxNodes : [];
  const auxEdgeSpec = Array.isArray(raw.auxEdges) ? raw.auxEdges : [];
  seedCounter = 1;

  const groups = s.groups.length ? s.groups : [{ id: '__all__', label: '', tone: 'blue' }];
  const byGroup = new Map(groups.map(g => [g.id, []]));
  const loose = [];
  for (const n of s.nodes) {
    if (n.group && byGroup.has(n.group)) byGroup.get(n.group).push(n);
    else loose.push(n);
  }
  if (loose.length) {
    const gid = '__loose__';
    groups.push({ id: gid, label: '其他组件', tone: 'gray' });
    byGroup.set(gid, loose);
  }

  const NODE_H = 54, NODE_GAP = 14, GROUP_PAD_X = 18, GROUP_PAD_TOP = 54, GROUP_PAD_BOTTOM = 18;
  const groupLayout = [];
  const MARGIN_X = 52, GROUP_GAP = 96;
  let cursorX = MARGIN_X;
  let maxGroupH = 0;
  for (const g of groups) {
    const nodes = byGroup.get(g.id) || [];
    const innerW = nodes.reduce((m, n) => Math.max(m, 54 + Math.max(textWidth(n.label, 19), textWidth(n.sub, 13)) + 18), 150);
    const w = Math.max(190, innerW + GROUP_PAD_X * 2);
    const h = GROUP_PAD_TOP + nodes.length * NODE_H + (nodes.length - 1) * NODE_GAP + GROUP_PAD_BOTTOM;
    maxGroupH = Math.max(maxGroupH, h);
    groupLayout.push({ group: g, x: cursorX, w, h, nodes });
    cursorX += w + GROUP_GAP;
  }

  const naturalW = cursorX - GROUP_GAP + MARGIN_X;
  const baseWidth = Math.round(Math.max(960, Math.min(1760, naturalW + 24)));
  const stageTop = 138;

  // 节点坐标表
  const nodeBox = new Map();
  for (const gl of groupLayout) {
    const cy = stageTop + (maxGroupH - gl.h) / 2;
    gl.y = cy;
    gl.nodes.forEach((n, i) => {
      const ny = cy + GROUP_PAD_TOP + i * (NODE_H + NODE_GAP);
      nodeBox.set(n.id, { x: gl.x + GROUP_PAD_X, y: ny, w: gl.w - GROUP_PAD_X * 2, h: NODE_H, cx: gl.x + GROUP_PAD_X + 27, cy: ny + NODE_H / 2, group: gl.group.id });
    });
  }
  const groupBottom = stageTop + maxGroupH;

  // ── 辅助节点：虚线小框，按 anchor 相对主节点 / 分组定位 ──
  const auxBox = new Map();
  auxSpec.forEach((a, i) => {
    if (!a || typeof a !== 'object') return;
    const id = String(a.id || `aux${i + 1}`);
    const label = String(a.label || id);
    const sub = String(a.sub || '');
    const tone = PEN[a.tone] ? a.tone : 'gray';
    let cx, cy;
    const anc = a.anchor || {};
    if (anc.node && nodeBox.has(anc.node)) {
      const ref = nodeBox.get(anc.node);
      cx = ref.cx + (Number(anc.dx) || 0);
      cy = ref.cy + (Number(anc.dy) || 0);
    } else if (anc.group && groupLayout.some(g => g.group.id === anc.group)) {
      const gl = groupLayout.find(g => g.group.id === anc.group);
      cx = gl.x + gl.w / 2 + (Number(anc.dx) || 0);
      cy = gl.y + gl.h / 2 + (Number(anc.dy) || 0);
    } else {
      cx = MARGIN_X + (baseWidth - MARGIN_X * 2) * (i + 1) / (auxSpec.length + 1);
      cy = groupBottom + 96;
    }
    const w = Math.max(84, Math.max(textWidth(label, 15), textWidth(sub, 11)) + 22);
    const h = sub ? 48 : 34;
    auxBox.set(id, { id, label, sub, tone, cx, cy, x: cx - w / 2, y: cy - h / 2, w, h, dashed: a.dashed !== false });
  });
  // 画布宽度容纳右侧辅助节点（如"业务闭环"），避免压住主节点文字或越界
  const auxRight = auxBox.size ? Math.max(...[...auxBox.values()].map(a => a.x + a.w)) : 0;
  const width = Math.round(Math.max(baseWidth, Math.min(2000, auxRight + MARGIN_X)));
  const auxBottom = auxBox.size ? Math.max(...[...auxBox.values()].map(a => a.y + a.h)) : groupBottom;

  // 跨组边（span>1）走底部浅通道
  const crossEdges = s.edges.filter(e => {
    const a = nodeBox.get(e.from), b = nodeBox.get(e.to);
    if (!a || !b) return false;
    return Math.abs(groupLayout.findIndex(g => g.group.id === a.group) - groupLayout.findIndex(g => g.group.id === b.group)) > 1;
  }).length;
  const bottomChannel = crossEdges > 0 ? 18 + (crossEdges - 1) * 20 : 0;
  const contentBottom = Math.max(groupBottom, auxBottom) + bottomChannel;
  const BOTTOM_PAD = 22;
  const MIN_HEIGHT = stageTop + GROUP_PAD_TOP + NODE_H + GROUP_PAD_BOTTOM + BOTTOM_PAD;
  const height = Math.round(Math.max(MIN_HEIGHT, Math.min(1200, contentBottom + BOTTOM_PAD)));

  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`);
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);

  // 标题：手写 + 手绘下划线
  if (s.title) {
    const tw = textWidth(s.title, 32);
    parts.push(`<text x="46" y="62" font-family="${HAND_FONT}" font-size="32" font-weight="700" fill="${INK}">${escapeHTML(s.title)}</text>`);
    parts.push(roughLine(42, 74, Math.min(width - 42, 46 + tw + 14), 77, PEN.blue, 3.2, { bowing: 2.2, roughness: 1.5 }));
  }
  if (s.subtitle) {
    parts.push(`<text x="48" y="108" font-family="${HAND_FONT}" font-size="18" fill="${PEN.blue}">${escapeHTML(s.subtitle)}</text>`);
    parts.push(roughLine(44, 117, Math.min(width - 44, 50 + textWidth(s.subtitle, 18)), 118, PEN.cyan, 1.8, { bowing: 1.6 }));
  }

  // 分组框 + 组标题
  for (const gl of groupLayout) {
    const color = PEN[gl.group.tone] || PEN.blue;
    parts.push(roughBox(gl.x, gl.y, gl.w, gl.h, color, { radius: 12, width: 2.1 }));
    if (gl.group.label) {
      parts.push(`<text x="${gl.x + 16}" y="${gl.y + 32}" font-family="${HAND_FONT}" font-size="19" font-weight="700" fill="${color}">${escapeHTML(gl.group.label)}</text>`);
      parts.push(roughLine(gl.x + 14, gl.y + 38, gl.x + 14 + Math.min(gl.w - 30, textWidth(gl.group.label, 19)), gl.y + 39, color, 1.4, { roughness: 0.8 }));
    }
  }

  // 节点：简笔图标 + 手写文字
  for (const [id, b] of nodeBox) {
    const n = s.nodes.find(x => x.id === id);
    const color = PEN[TONE[n.kind] ? n.kind : 'blue'] || KIND[n.kind]?.color || PEN.blue;
    parts.push(doodle(n.kind, b.cx, b.cy, color));
    const tx = b.x + 56;
    parts.push(`<text x="${tx}" y="${b.cy + (n.sub ? -2 : 6)}" font-family="${HAND_FONT}" font-size="19" font-weight="700" fill="${INK}">${escapeHTML(n.label)}</text>`);
    if (n.sub) parts.push(`<text x="${tx}" y="${b.cy + 19}" font-family="${HAND_FONT}" font-size="13" fill="${SUBINK}">${escapeHTML(n.sub)}</text>`);
  }

  // 辅助节点：虚线小框 + 手写文字
  for (const a of auxBox.values()) {
    const color = PEN[a.tone] || PEN.gray;
    parts.push(roughBox(a.x, a.y, a.w, a.h, color, {
      radius: 9, width: 1.5, roughness: 0.9, dash: a.dashed ? DASH : undefined,
    }));
    const cy = a.sub ? a.cy - 5 : a.cy + 5;
    parts.push(`<text x="${a.cx}" y="${cy}" font-family="${HAND_FONT}" font-size="15" font-weight="700" text-anchor="middle" fill="${INK}">${escapeHTML(a.label)}</text>`);
    if (a.sub) parts.push(`<text x="${a.cx}" y="${a.cy + 14}" font-family="${HAND_FONT}" font-size="11" text-anchor="middle" fill="${SUBINK}">${escapeHTML(a.sub)}</text>`);
  }

  // ── 主连线 ──
  // 同组：上下直连；相邻组：组间空白列水平直连（同组对多条边上下错开）；
  // 跨多组：底部浅通道。箭头永远落在目标节点边缘。
  const GROUP_GAP_Y = Math.max(groupBottom, auxBottom) + 12;
  const pairSeen = new Map();
  let channelIdx = 0;
  const edgeItems = [];
  for (const e of s.edges) {
    const a = nodeBox.get(e.from), b = nodeBox.get(e.to);
    if (!a || !b) continue;
    const ai = groupLayout.findIndex(g => g.group.id === a.group);
    const bi = groupLayout.findIndex(g => g.group.id === b.group);
    const span = Math.abs(ai - bi);
    const goLeft = b.cx < a.cx;
    let p0, p3, p1, p2;
    if (span === 0) {
      const down = b.cy > a.cy;
      p0 = { x: a.cx, y: down ? a.y + a.h + 2 : a.y - 2 };
      p3 = { x: b.cx, y: down ? b.y - 7 : b.y + b.h + 7 };
      const dy = Math.max(16, Math.abs(p3.y - p0.y) * 0.45);
      p1 = { x: p0.x, y: p0.y + (down ? dy : -dy) };
      p2 = { x: p3.x, y: p3.y + (down ? -dy : dy) };
    } else if (span === 1) {
      const pairKey = `${Math.min(ai, bi)}-${Math.max(ai, bi)}`;
      const k = pairSeen.get(pairKey) || 0;
      pairSeen.set(pairKey, k + 1);
      const gFrom = groupLayout[ai], gTo = groupLayout[bi];
      const gLo = groupLayout[Math.min(ai, bi)], gHi = groupLayout[Math.max(ai, bi)];
      const gapX = (gLo.x + gLo.w + gHi.x) / 2;
      // 双向边各走组框内一条固定水平通道，而不是跟随各自节点中心——
      // 否则正向连第 1 行、反向连第 2 行时会变成互相穿插的斜线。
      const laneY = gLo.y + gLo.h * (k === 0 ? 0.38 : (k === 1 ? 0.72 : 0.38 + (k - 1) * 0.12));
      p0 = { x: goLeft ? gFrom.x - 3 : gFrom.x + gFrom.w + 3, y: laneY };
      p3 = { x: goLeft ? gTo.x + gTo.w + 2 : gTo.x - 2, y: laneY };
      p1 = { x: gapX, y: laneY };
      p2 = { x: gapX, y: laneY };
    } else {
      const laneY = GROUP_GAP_Y + 8 + channelIdx * 20;
      channelIdx++;
      p0 = { x: a.cx, y: a.y + a.h + 4 };
      p3 = { x: b.cx, y: b.y + b.h + 8 };
      p1 = { x: a.cx, y: laneY };
      p2 = { x: b.cx, y: laneY };
    }
    const color = e.primary ? EDGE : EDGE_SOFT;
    if (span === 1) {
      // 相邻组：清晰直线水平连，线本身不抖动，保证结构整洁
      drawLine(parts, p0, p3, color, e.dashed, e.primary ? 1.7 : 1.4);
      edgeItems.push({ e, p0, p1, p2, p3, color, pts: [p0, p3], aboveLine: true });
    } else {
      drawEdge(parts, p0, p1, p2, p3, color, { dashed: e.dashed, width: e.primary ? 1.55 : 1.3 });
      edgeItems.push({ e, p0, p1, p2, p3, color });
    }
  }

  // ── 辅助连线：正交直角路由，从分组框 / 主节点 / 辅助节点锚点出发 ──
  // from/to 可写主节点 id、auxNode id，或分组 id（从整组边框出发，脉络更整洁）。
  // viaY / viaX 指定拐弯所在的水平 / 垂直线；port 指定出入边（top/bottom/left/right）。
  const auxEdgeItems = [];
  for (const ae of auxEdgeSpec) {
    if (!ae || typeof ae !== 'object') continue;
    const from = anchorOf(String(ae.from), nodeBox, auxBox, groupLayout);
    const to = anchorOf(String(ae.to), nodeBox, auxBox, groupLayout);
    if (!from || !to) continue;
    let pts;
    const verticalDominant = Math.abs(to.cy - from.cy) >= Math.abs(to.cx - from.cx);
    const fromPort = ae.fromPort || (verticalDominant
      ? (to.cy > from.cy ? 'bottom' : 'top') : (to.cx > from.cx ? 'right' : 'left'));
    const toPort = ae.toPort || (verticalDominant
      ? (to.cy > from.cy ? 'top' : 'bottom') : (to.cx > from.cx ? 'left' : 'right'));
    const start = portPoint(from, fromPort, 3);
    const end = portPoint(to, toPort, 6);
    if (ae.viaY != null) {
      const vy = Number(ae.viaY);
      pts = [start, { x: start.x, y: vy }, { x: end.x, y: vy }, end];
    } else if (ae.viaX != null) {
      const vx = Number(ae.viaX);
      pts = [start, { x: vx, y: start.y }, { x: vx, y: end.y }, end];
    } else if (Math.abs(end.y - start.y) < 14 || Math.abs(end.x - start.x) < 14) {
      pts = [start, end]; // 同行 / 同列：直线
    } else {
      pts = [start, { x: end.x, y: start.y }, end]; // 默认 L 形
    }
    pts = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 0.5);
    const color = ae.primary ? EDGE : EDGE_SOFT;
    drawOrtho(parts, pts, color, ae.dashed !== false, ae.primary ? 1.5 : 1.35);
    auxEdgeItems.push({
      e: { label: String(ae.label || ''), note: String(ae.note || '') },
      pts, color,
    });
  }

  // ── 标签：纯手写文字 + 括号说明，白底，不套药丸框 ──
  const titleBoxes = groupLayout.filter(g => g.group.label).map(g => ({
    x: g.x + 14, y: g.y + 16, w: Math.min(g.w - 28, textWidth(g.group.label, 19) + 6), h: 22,
  }));
  const nodeTextBoxes = [...nodeBox.entries()].map(([id, b]) => {
    const n = s.nodes.find(x => x.id === id);
    const textW = Math.max(textWidth(n.label, 19), textWidth(n.sub, 13));
    return { x: b.x, y: b.y, w: Math.min(b.w, 56 + textW + 12), h: b.h };
  });
  const occupied = [...nodeTextBoxes, ...titleBoxes];
  const nodeAndTitleCount = occupied.length;
  const placedLabels = [];
  const allLabelItems = [...edgeItems, ...auxEdgeItems];
  for (const item of allLabelItems) {
    if (!item.e.label && !item.e.note) continue;
    const lw = Math.max(textWidth(item.e.label, 14), textWidth(item.e.note, 11)) + 8;
    const lh = item.e.note ? 34 : 22;
    const candidates = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9];
    // 水平通道上的标签默认落在通道上下方，不压住线本身
    const offsets = item.aboveLine ? [-22, 24, -42, 44, 0, -62, 64] : [0, -20, 20, -40, 40, -60, 60];
    let placed = null;
    for (const t of candidates) {
      const c = item.pts ? samplePoly(item.pts, t) : bez(item.p0, item.p1, item.p2, item.p3, t);
      for (const dy of offsets) {
        const box = { x: c.x - lw / 2, y: c.y + dy - lh / 2, w: lw, h: lh };
        if (box.x < 4 || box.y < stageTop - 22 || box.y + box.h > contentBottom + 8 || box.x + box.w > width - 4) continue;
        const hit = occupied.some(o => box.x < o.x + o.w && box.x + box.w > o.x && box.y < o.y + o.h && box.y + box.h > o.y);
        if (hit) continue;
        placed = box; break;
      }
      if (placed) break;
    }
    if (!placed) continue;
    placedLabels.push({ item, box: placed });
    occupied.push(placed);
  }
  for (const { item, box } of placedLabels) {
    parts.push(`<rect x="${box.x.toFixed(1)}" y="${box.y.toFixed(1)}" width="${box.w.toFixed(1)}" height="${box.h.toFixed(1)}" fill="#ffffff"/>`);
    const hasNote = !!item.e.note;
    const y1 = hasNote ? box.y + 15 : box.y + 16;
    parts.push(`<text x="${(box.x + box.w / 2).toFixed(1)}" y="${y1.toFixed(1)}" font-family="${HAND_FONT}" font-size="14" text-anchor="middle" fill="${INK}">${escapeHTML(item.e.label)}</text>`);
    if (hasNote) parts.push(`<text x="${(box.x + box.w / 2).toFixed(1)}" y="${(box.y + 30).toFixed(1)}" font-family="${HAND_FONT}" font-size="11" text-anchor="middle" fill="${SUBINK}">${escapeHTML(item.e.note)}</text>`);
  }

  parts.push('</svg>');

  // ── 校验（和 Archify 渲染器一样，不产出坏图）──
  const checks = {};
  const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const nodeRects = [...nodeBox.values()];
  const groupRects = groupLayout.map(g => ({ x: g.x, y: g.y, w: g.w, h: g.h }));

  const bottomGap = height - contentBottom;
  checks.bottomGap = { ok: bottomGap >= 0 && bottomGap <= 48, detail: `内容尾=${Math.round(contentBottom)}px, 画布底=${height}px, 空白=${Math.round(bottomGap)}px` };

  const overflow = [...groupRects, ...nodeRects, ...auxBox.values(), ...occupied].filter(r =>
    r.x < -1 || r.y < -1 || r.x + r.w > width + 1 || r.y + r.h > height + 1).length;
  checks.canvasOverflow = { ok: overflow === 0, detail: `${overflow} 个元素越出画布` };

  let overlaps = 0;
  for (let i = 0; i < nodeRects.length; i++) {
    for (let j = i + 1; j < nodeRects.length; j++) if (rectsOverlap(nodeRects[i], nodeRects[j])) overlaps++;
  }
  checks.nodeOverlap = { ok: overlaps === 0, detail: `${overlaps} 对节点重叠` };

  const clipped = [];
  for (const n of s.nodes) {
    const b = nodeBox.get(n.id);
    if (!b) continue;
    const avail = b.w - 56 - 8;
    if (textWidth(n.label, 19) > avail) clipped.push(`${n.id}.label`);
    if (textWidth(n.sub, 13) > avail) clipped.push(`${n.id}.sub`);
  }
  checks.textClipped = { ok: clipped.length === 0, detail: clipped.join(',') || 'none' };

  // 箭头必须落在目标「节点框」或「组框」边缘（相邻组连线走组框边缘，属预期）
  const nearBox = (p, b) => {
    const d = Math.min(
      Math.abs(p.x - b.x), Math.abs(p.x - (b.x + b.w)),
      Math.abs(p.y - b.y), Math.abs(p.y - (b.y + b.h))
    );
    return d <= 12;
  };
  const badArrows = edgeItems.filter(it => {
    const t = nodeBox.get(it.e.to);
    if (!t) return false;
    if (nearBox(it.p3, t)) return false;
    const tg = groupLayout.find(g => g.group.id === t.group);
    return !(tg && nearBox(it.p3, tg));
  }).length;
  checks.arrowAtTarget = { ok: badArrows === 0, detail: `${badArrows} 个箭头未落在目标节点/组框` };

  const labelHits = placedLabels.filter(({ box: l }) =>
    occupied.slice(0, nodeAndTitleCount).some(n => rectsOverlap(l, n))).length;
  const labelCount = allLabelItems.filter(it => it.e.label || it.e.note).length;
  const placedCount = placedLabels.length;
  checks.edgeLabels = {
    ok: labelHits === 0, warning: placedCount < labelCount,
    detail: `${placedCount}/${labelCount} 个标签已放置, ${labelHits} 个压住节点/组标题`,
  };

  const blocking = Object.entries(checks).filter(([, v]) => !v.ok);
  const warnings = Object.entries(checks).filter(([, v]) => v.ok && v.warning);
  const audit = {
    passed: blocking.length === 0,
    checks, warnings: warnings.map(([k, v]) => `${k}: ${v.detail}`),
    width, height, contentBottom, bottomGap,
  };
  return { svg: parts.join('\n'), width, height, audit };
}

module.exports = { buildSketchSVG, PEN, HAND_FONT };

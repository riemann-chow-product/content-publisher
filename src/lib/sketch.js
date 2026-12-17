/**
 * 手绘草图渲染器。沿用 diagram 的数据格式，保留 Sketch 专用的
 * groups[].icon、edges[].note/checks、auxNodes 和 auxEdges。
 * 这里只生成 SVG，PNG 由 generator.generateSketch 截图。
 */
'use strict';

const rough = require('roughjs/bundled/rough.cjs.js');
const { normalizeSpec, escapeHTML } = require('./diagram');

const PEN = {
  blue: '#1959ff', cyan: '#0088ab', violet: '#7122e9', green: '#009637',
  amber: '#c46706', pink: '#ce206d', gray: '#43536b',
};
const INK = '#080f24', SUBINK = '#495974', EDGE = '#253650';
const HAND_FONT = "'Xingkai SC','STXingkai','Kaiti SC','STKaiti','KaiTi','Noto Serif CJK SC',cursive";
const MARGIN = 46, NODE_H = 52, NODE_GAP = 22, HEADER = 64, TEXT_X = 66;
const FONT = { title: 30, subtitle: 17, group: 18, label: 17.5, sub: 12.5, edge: 15, note: 12 };
const pen = tone => Object.hasOwn(PEN, tone) ? PEN[tone] : PEN.blue;

function textWidth(text, size) {
  let width = 0;
  for (const ch of String(text || '')) {
    width += ch.codePointAt(0) > 255 ? 1.02 : /[MW@%]/.test(ch) ? 0.95 : 0.56;
  }
  return Math.ceil(width * size);
}

function text(str, x, y, size, color, bold = false, centered = false) {
  // 细小的行楷笔画在文章缩略图里容易消失，给小字补一层同色细描边。
  const weight = bold ? ' font-weight="700"' : ` stroke="${color}" stroke-width="0.2" stroke-linejoin="round"`;
  return `<text x="${x}" y="${y}" font-family="${HAND_FONT}" font-size="${size}"${weight}${centered ? ' text-anchor="middle"' : ''} fill="${color}">${escapeHTML(str)}</text>`;
}

function stroke(d, color, width, dashed = false) {
  return `<path d="${d}" stroke="${color}" stroke-width="${width}"${dashed ? ' stroke-dasharray="6 4"' : ''} stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
}

// 单笔闭合轮廓。轻微弧度只作用于长边，圆角共用端点，虚线节奏不会在接缝处重启。
function frame({ x, y, w, h }, color, auxiliary = false, dashed = false) {
  const r = auxiliary ? 9 : 15, right = x + w, bottom = y + h;
  const bend = auxiliary ? 0.6 : 1.8;
  const d = [
    `M ${x + r} ${y}`,
    `Q ${x + w / 2} ${y - bend} ${right - r} ${y}`,
    `Q ${right} ${y} ${right} ${y + r}`,
    `Q ${right + bend} ${y + h / 2} ${right} ${bottom - r}`,
    `Q ${right} ${bottom} ${right - r} ${bottom}`,
    `C ${x + w * 0.65} ${bottom + bend} ${x + w * 0.35} ${bottom - bend} ${x + r} ${bottom}`,
    `Q ${x} ${bottom} ${x} ${bottom - r}`,
    `Q ${x - bend} ${y + h / 2} ${x} ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y} Z`,
  ].join(' ');
  return stroke(d, color, auxiliary ? 1.75 : 2.35, dashed);
}

function underline(x, y, len, color, width) {
  const dy = Math.min(3, len / 120);
  return stroke(`M ${x} ${y} Q ${x + len * 0.45} ${y - dy} ${x + len} ${y + dy}`, color, width);
}

// 用局部坐标绘制图标，控制接点的抖动量，缩小时仍然能看清轮廓。
const ICONS = {
  shield: 'M 0 -16 Q 5 -12 12 -12 Q 12 11 0 16 Q -12 11 -12 -12 Q -5 -12 0 -16 Z M -6 -1 L -1 5 L 7 -5',
  lock: 'M -9 -3 H 9 V 15 H -9 Z M -5 -3 V -9 C -5 -18 5 -18 5 -9 V -3 M 0 4 V 9 M -1 4 Q 0 1 1 4 Q 0 6 -1 4',
  layers: 'M -14 -6 L 0 -14 L 14 -6 L 0 2 Z M -14 0 L 0 8 L 14 0 M -14 6 L 0 14 L 14 6',
  client: 'M 0 -14 C 9 -14 9 -1 0 -1 C -9 -1 -9 -14 0 -14 Z M -13 13 C -13 -2 13 -2 13 13 Z',
  bell: 'M 0 -13 C -9 -13 -9 -3 -10 2 L -13 8 Q 0 10 13 8 L 10 2 C 9 -3 9 -13 0 -13 Z M -3 12 Q 0 17 3 12 M 0 -15 V -13',
  network: 'M -10 8 C -18 8 -18 -4 -10 -4 C -9 -15 6 -15 8 -6 C 18 -6 18 8 10 8 Z M 0 8 V 14 M -8 14 H 8',
  service: 'M -12 -14 H 12 V 14 H -12 Z M -12 -5 H 12 M -12 5 H 12 M -8 -10 H -6 M -8 0 H -6 M -8 10 H -6',
  db: 'M -12 -9 C -12 -16 12 -16 12 -9 C 12 -2 -12 -2 -12 -9 Z M -12 -9 V 9 C -12 16 12 16 12 9 V -9 M -12 0 C -12 7 12 7 12 0',
  cache: 'M 2 -15 L -10 2 L -2 2 L -5 15 L 10 -3 L 2 -3 Z',
  queue: 'M -13 -10 H 13 V 10 H -13 Z M -13 -10 L 0 2 L 13 -10',
  external: 'M -9 -14 H 9 V 14 H -9 Z M -3 10 H 3',
  default: 'M -11 -11 H 11 V 11 H -11 Z M -6 3 H 6',
};
const generator = rough.generator();
function doodle(kind, x, y, color) {
  const d = Object.hasOwn(ICONS, kind) ? ICONS[kind] : ICONS.default;
  const shape = generator.path(d, {
    seed: 7919, roughness: 0.68, bowing: 1, disableMultiStroke: true,
    preserveVertices: true, fixedDecimalPlaceDigits: 2,
  });
  const paths = generator.toPaths(shape).map(p => stroke(p.d, color, 1.85));
  return `<g transform="translate(${x} ${y})">${paths.join('')}</g>`;
}

function edgeWidth(e) {
  return Math.max(textWidth(e.label, FONT.edge), textWidth(e.note, FONT.note),
    ...e.checks.map(line => 21 + textWidth(line, FONT.edge)));
}

function edgeHeight(e) {
  return (e.label ? 22 : 0) + (e.note ? 18 : 0) + e.checks.length * 26;
}

function sketchEdge(e, raw) {
  return {
    ...e, label: String(e.label || ''), note: String(raw.note || ''),
    checks: Array.isArray(raw.checks) ? raw.checks.map(String).filter(Boolean) : [],
  };
}

// 相邻分组之间按实际文案留白。双向、多条连线先分配各自的高度，再定水平线位置。
function layoutGroups(s, raw) {
  const groups = s.groups.map((g, i) => ({
    ...g, icon: raw.groups[i]?.icon ?? 'layers', nodes: [], links: [], gap: 126,
  }));
  const index = new Map(groups.map((g, i) => [g.id, i]));
  const owner = new Map(), row = new Map();
  for (const [k, n] of s.nodes.entries()) {
    n.icon = raw.nodes[k].icon || n.kind;
    if (!index.has(n.group) && !index.has(null)) {
      index.set(null, groups.length);
      groups.push({ label: '其他组件', tone: 'gray', icon: 'layers', nodes: [], links: [], gap: 126 });
    }
    const i = index.get(n.group) ?? index.get(null);
    row.set(n.id, groups[i].nodes.length);
    groups[i].nodes.push(n);
    owner.set(n.id, i);
  }

  let rowGap = NODE_GAP;
  const inner = new Map(), cross = [];
  for (const e of s.edges) {
    const a = owner.get(e.from), b = owner.get(e.to);
    const g = groups[Math.min(a, b)];
    if (a === b) {
      const start = row.get(e.from), end = row.get(e.to);
      const key = g.nodes[start > end ? start - 1 : start].id;
      if (!inner.has(key)) inner.set(key, { links: [], h: 0 });
      const gap = inner.get(key);
      gap.links.push({ e, adjacent: Math.abs(start - end) === 1 });
      gap.h += edgeHeight(e);
      rowGap = Math.max(rowGap, gap.h + 6);
    } else if (Math.abs(a - b) === 1) {
      g.gap = Math.max(g.gap, edgeWidth(e) + 32);
      g.links.push({ e, forward: a < b, h: Math.max(46, edgeHeight(e) + 42) });
    } else {
      cross.push(e);
    }
  }

  let h = 0, naturalWidth = 2 * MARGIN;
  for (const [i, g] of groups.entries()) {
    g.w = Math.max(204, textWidth(g.label, FONT.group) + (g.icon ? 70 : 36));
    for (const n of g.nodes) {
      g.w = Math.max(g.w, TEXT_X + 18 + Math.max(textWidth(n.label, FONT.label), textWidth(n.sub, FONT.sub)));
      for (const { e } of inner.get(n.id)?.links || []) {
        g.w = Math.max(g.w, TEXT_X + 16 + edgeWidth(e));
      }
    }
    g.bodyH = g.nodes.length * NODE_H + Math.max(0, g.nodes.length - 1) * rowGap;
    g.linkH = g.links.reduce((sum, link) => sum + link.h, 0);
    h = Math.max(h, HEADER + g.bodyH + 16, g.linkH + 28);
    naturalWidth += g.w + (i < groups.length - 1 ? g.gap : 0);
  }
  const heading = Math.max(textWidth(s.title, FONT.title) + 22, textWidth(s.subtitle, FONT.subtitle) + 10);
  const width = Math.ceil(Math.max(naturalWidth, heading + MARGIN * 2) / 64) * 64;
  const extraGap = (width - naturalWidth) / Math.max(1, groups.length - 1);
  const top = (s.title ? 72 : 0) + (s.subtitle ? 51 : 0) + 32;
  const nodes = new Map();
  let x = groups.length === 1 ? (width - groups[0].w) / 2 : MARGIN;
  for (const g of groups) {
    Object.assign(g, { x, y: top, h, cx: x + g.w / 2, cy: top + h / 2 });
    const offset = Math.max(HEADER, (h - g.bodyH) / 2);
    g.nodes.forEach((n, i) => {
      const y = top + offset + i * (NODE_H + rowGap);
      nodes.set(n.id, { x: x + 16, y, w: g.w - 32, h: NODE_H, cx: x + 36, cy: y + NODE_H / 2, group: g });
    });
    x += g.w + g.gap + extraGap;
  }
  return { groups, nodes, inner, cross, width, rowGap, bottom: top + h };
}

function drawGroups(parts, s, layout) {
  const { groups, nodes, inner } = layout;
  const tx = MARGIN - 4;
  if (s.title) {
    parts.push(text(s.title, tx, 55, FONT.title, INK, true));
    parts.push(underline(tx - 6, 67, textWidth(s.title, FONT.title) + 22, PEN.blue, 3.6));
  }
  if (s.subtitle) {
    const y = s.title ? 105 : 33;
    parts.push(text(s.subtitle, tx, y, FONT.subtitle, PEN.blue));
    parts.push(underline(tx - 4, y + 9, textWidth(s.subtitle, FONT.subtitle) + 8, PEN.cyan, 2.15));
  }
  for (const g of groups) {
    const color = pen(g.tone);
    parts.push(frame(g, color));
    if (g.label) {
      const x = g.x + (g.icon ? 51 : 17);
      if (g.icon) parts.push(doodle(g.icon, g.x + 26, g.y + 27, color));
      parts.push(text(g.label, x, g.y + 37, FONT.group, color, true));
      parts.push(underline(x - 2, g.y + 44, textWidth(g.label, FONT.group), color, 2));
    }
    g.nodes.forEach((n, i) => {
      const b = nodes.get(n.id);
      const x = g.x + TEXT_X;
      parts.push(doodle(n.icon, b.cx, b.cy - 2, PEN.blue));
      parts.push(text(n.label, x, b.cy + (n.sub ? -2 : 6), FONT.label, INK, true));
      if (n.sub) parts.push(text(n.sub, x, b.cy + 21, FONT.sub, SUBINK));
      const next = g.nodes[i + 1];
      if (!next) return;
      const y = (b.cy + nodes.get(next.id).cy) / 2;
      // 有方向的组内边保留箭头，并为标签让位。
      const gap = inner.get(n.id);
      if (!gap?.h) {
        parts.push(stroke(`M ${gap ? x : g.x + 18} ${y} H ${g.x + g.w - 18}`, EDGE, 1.4, true));
      }
    });
  }
}

// 单条路径串起正交线段，转角半径不超过相邻线段的一半。
function connector(parts, points, color, dashed, headColor = color, small = false) {
  const pts = points.filter((p, i) => !i || p.x !== points[i - 1].x || p.y !== points[i - 1].y);
  if (pts.length < 2) throw new Error('连线的起点与终点重合');
  const coord = p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let d = `M ${coord(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1];
    const r = Math.min(8, dist(a, b) / 2, dist(b, c) / 2);
    const cut = p => ({ x: b.x + (p.x - b.x) * r / dist(b, p), y: b.y + (p.y - b.y) * r / dist(b, p) });
    d += ` L ${coord(cut(a))} Q ${coord(b)} ${coord(cut(c))}`;
  }
  const tip = pts.at(-1), prev = pts.at(-2);
  parts.push(stroke(`${d} L ${coord(tip)}`, color, dashed ? 1.4 : small ? 1.6 : 2, dashed));
  const angle = Math.atan2(tip.y - prev.y, tip.x - prev.x);
  const length = Math.min(small ? 7 : dashed ? 10 : 11, dist(prev, tip) * 0.8);
  const wing = a => coord({ x: tip.x - length * Math.cos(a), y: tip.y - length * Math.sin(a) });
  parts.push(`<path d="M ${wing(angle - 0.59)} L ${coord(tip)} L ${wing(angle + 0.59)}" fill="none" stroke="${headColor}" stroke-width="${dashed || small ? 1.6 : 2}" stroke-linecap="round" stroke-linejoin="round"/>`);
  return pts;
}

function edgeText(parts, e, cx, top, accent, color = INK) {
  if (e.label) {
    parts.push(text(e.label, cx, top + 16, FONT.edge, color, true, true));
    top += 22;
  }
  if (e.note) {
    parts.push(text(e.note, cx, top + 13, FONT.note, SUBINK, false, true));
    top += 18;
  }
  if (e.checks.length) {
    const x = cx - edgeWidth(e) / 2;
    for (const line of e.checks) {
      parts.push(stroke(`M ${x} ${top + 12} l 3 5 l 7 -10`, accent, 1.45));
      parts.push(text(line, x + 16, top + 18, FONT.edge, accent));
      top += 26;
    }
  }
}

function drawMain(parts, layout, arrows, labels) {
  const { groups, nodes, inner, cross } = layout;
  function addLabel(e, cx, y, accent) {
    if (!edgeHeight(e)) return;
    const w = edgeWidth(e);
    labels.push({ x: cx - w / 2, y, w, h: edgeHeight(e), e, accent });
  }
  for (const [i, g] of groups.entries()) {
    const next = groups[i + 1];
    let lane = g.cy - g.linkH / 2;
    for (const { e, forward, h } of g.links) {
      const source = forward ? g : next, target = forward ? next : g;
      const left = g.x + g.w, right = next.x, cx = (left + right) / 2;
      const above = edgeHeight(e) - e.checks.length * 26;
      const y = g.links.length === 1
        ? Math.max(g.y + 14 + above + 8, Math.min(g.y + g.h * 0.44, g.y + g.h - e.checks.length * 26 - 30))
        : lane + (h - edgeHeight(e)) / 2 + above - 6;
      const start = { x: forward ? left + 1 : right - 1, y };
      const tip = { x: forward ? right - 5 : left + 5, y };
      connector(parts, [start, tip], e.dashed || !e.primary ? EDGE : INK, e.dashed);
      arrows.push({ tip, target });
      addLabel({ ...e, checks: [] }, cx, y - above - 8, pen(source.tone));
      addLabel({ ...e, label: '', note: '' }, cx, y + 14, pen(source.tone));
      lane += h;
    }
  }
  for (const [id, gap] of inner) {
    const upper = nodes.get(id);
    let labelY = upper.y + upper.h + (layout.rowGap - gap.h) / 2;
    for (const [i, { e, adjacent }] of gap.links.entries()) {
      const a = nodes.get(e.from), b = nodes.get(e.to);
      const sign = b.cy > a.cy ? 1 : -1;
      const x = a.cx + (i - (gap.links.length - 1) / 2) * Math.min(16, 32 / gap.links.length);
      const start = { x, y: a.cy + sign * (a.h / 2 + 1) };
      const tip = { x, y: b.cy - sign * (b.h / 2 + 2) };
      const pts = [start, tip];
      if (!adjacent) {
        const side = a.group.x + 9;
        pts.splice(1, 0, { x: side, y: start.y }, { x: side, y: tip.y });
      }
      connector(parts, pts, EDGE, e.dashed, EDGE, true);
      arrows.push({ tip, target: b });
      addLabel(e, a.group.x + TEXT_X + edgeWidth(e) / 2, labelY, pen(a.group.tone));
      labelY += edgeHeight(e);
    }
  }
  let bottom = layout.bottom;
  for (const e of cross) {
    const a = nodes.get(e.from).group, b = nodes.get(e.to).group;
    const y = bottom + 22, tip = { x: b.cx, y: layout.bottom + 4 };
    connector(parts, [{ x: a.cx, y: layout.bottom + 1 }, { x: a.cx, y }, { x: b.cx, y }, tip], EDGE, e.dashed);
    arrows.push({ tip, target: b });
    addLabel(e, (a.cx + b.cx) / 2, y + 4, pen(a.tone));
    bottom = y + 4 + edgeHeight(e);
  }
  return bottom;
}

function layoutAux(raw, layout, bottom) {
  const { groups, nodes, width } = layout;
  const aux = new Map();
  const specs = Array.isArray(raw.auxNodes) ? raw.auxNodes : [];
  for (const [i, a] of specs.entries()) {
    if (!a || typeof a !== 'object') continue;
    const id = String(a.id || `aux${i + 1}`);
    const label = String(a.label || id), sub = String(a.sub || '');
    const w = Math.max(94, textWidth(label, 15) + 44, textWidth(sub, 12) + 24), h = sub ? 56 : 42;
    const anchor = a.anchor || {};
    const ref = nodes.get(anchor.node) || groups.find(g => g.id && g.id === anchor.group);
    let cx = width * (i + 1) / (specs.length + 1);
    // 底部说明尽量与正上方的组框共用中轴，使回程线保持垂直。
    const aligned = groups.find(g => Math.abs(cx - g.cx) < 32);
    if (aligned) cx = aligned.cx;
    let cy = bottom + (specs.length === 1 ? 125 : 74) + h / 2;
    if (ref) {
      cx = ref.cx + (Number(anchor.dx) || 0);
      cy = ref.cy + (Number(anchor.dy) || 0);
    }
    aux.set(id, { id, label, sub, cx, cy, x: cx - w / 2, y: cy - h / 2, w, h,
      dashed: a.dashed !== false, tone: a.tone || 'gray' });
  }
  return aux;
}

function portPoint(box, port, pad) {
  switch (port) {
    case 'top': return { x: box.cx, y: box.y - pad };
    case 'bottom': return { x: box.cx, y: box.y + box.h + pad };
    case 'left': return { x: box.x - pad, y: box.cy };
    case 'right': return { x: box.x + box.w + pad, y: box.cy };
    default: throw new Error(`未知连线端口: ${port}`);
  }
}

// 自动判定回路进出边。优先走组框外侧，保留手动 port 和 viaX/viaY 设置。
function auxRoute(e, from, to, belowFrom, belowTo) {
  const dx = to.cx - from.cx, dy = to.cy - from.cy;
  const vertical = Math.abs(dy) >= Math.abs(dx);
  let fromPort = vertical ? (dy > 0 ? 'bottom' : 'top') : (dx > 0 ? 'right' : 'left');
  let toPort = vertical ? (dy > 0 ? 'top' : 'bottom') : (dx > 0 ? 'left' : 'right');
  if (belowTo) {
    fromPort = 'bottom';
    toPort = Math.abs(dx) <= to.w / 2 + 16 ? 'top' : dx > 0 ? 'left' : 'right';
  } else if (belowFrom) {
    fromPort = Math.abs(dx) <= from.w / 2 + 16 ? 'top' : dx > 0 ? 'right' : 'left';
    toPort = 'bottom';
  }
  fromPort = e.fromPort || fromPort;
  toPort = e.toPort || toPort;
  const a = portPoint(from, fromPort, 2), b = portPoint(to, toPort, 4);
  const viaY = y => [a, { x: a.x, y }, { x: b.x, y }, b];
  const viaX = x => [a, { x, y: a.y }, { x, y: b.y }, b];
  if (e.viaY != null) return viaY(Number(e.viaY));
  if (e.viaX != null) return viaX(Number(e.viaX));
  if (a.x === b.x || a.y === b.y) return [a, b];
  const startV = ['top', 'bottom'].includes(fromPort);
  const endV = ['top', 'bottom'].includes(toPort);
  if (startV && endV) return viaY((a.y + b.y) / 2);
  if (!startV && !endV) return viaX((a.x + b.x) / 2);
  return [a, startV ? { x: a.x, y: b.y } : { x: b.x, y: a.y }, b];
}

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// 标签只放在线段旁边，不用白色矩形覆盖连线或箭头。
function placeLabel(pts, e, occupied, width, bottom, alignY) {
  const w = edgeWidth(e) + 4, h = edgeHeight(e);
  const segments = pts.slice(1).map((b, i) => ({ a: pts[i], b }));
  const length = ({ a, b }) => Math.hypot(b.x - a.x, b.y - a.y);
  const rank = seg => seg.a.x === seg.b.x && length(seg) > h + 16 ? 1 : 0;
  segments.sort((a, b) => rank(b) - rank(a) || length(b) - length(a));
  for (const { a, b } of segments) {
    const vertical = a.x === b.x;
    const positions = [0.5, 0.35, 0.65];
    if (vertical && alignY > Math.min(a.y, b.y) && alignY < Math.max(a.y, b.y)) {
      positions.unshift((alignY - a.y) / (b.y - a.y));
    }
    for (const t of positions) {
      for (const side of [1, -1]) {
        const cx = a.x + (b.x - a.x) * t + (vertical ? side * (w / 2 + 9) : 0);
        const cy = a.y + (b.y - a.y) * t - (vertical ? 0 : side * (h / 2 + 6));
        const box = { x: cx - w / 2, y: cy - h / 2, w, h };
        if (box.x < 4 || box.y < 4 || box.x + w > width - 4 || box.y + h > bottom + 10) continue;
        if (!occupied.some(o => overlaps(box, o))) return box;
      }
    }
  }
}

function drawAux(parts, raw, layout, aux, arrows, labels, width, bottom) {
  for (const a of aux.values()) {
    parts.push(frame(a, pen(a.tone), true, a.dashed));
    parts.push(text(a.label, a.cx, a.cy + (a.sub ? -3 : 5), 15, INK, true, true));
    if (a.sub) parts.push(text(a.sub, a.cx, a.cy + 17, 12, SUBINK, false, true));
  }
  const anchor = id => layout.nodes.get(id) || aux.get(id) || layout.groups.find(g => g.id === id);
  const occupied = [...layout.groups, ...aux.values(), ...labels];
  const pending = [];
  for (const e of Array.isArray(raw.auxEdges) ? raw.auxEdges : []) {
    if (!e || typeof e !== 'object') continue;
    let from = anchor(e.from), to = anchor(e.to);
    if (!from || !to) throw new Error(`auxEdges 引用了不存在的端点: ${e.from} → ${e.to}`);
    const belowTo = !aux.has(e.from) && aux.has(e.to) && to.y > layout.bottom;
    const belowFrom = aux.has(e.from) && !aux.has(e.to) && from.y > layout.bottom;
    if (belowTo && from.group && !e.fromPort) from = from.group;
    if (belowFrom && to.group && !e.toPort) to = to.group;
    const color = belowFrom ? pen(to.tone || to.group?.tone) : INK;
    const route = auxRoute(e, from, to, belowFrom, belowTo);
    const pts = connector(parts, route, e.primary ? INK : EDGE, e.dashed !== false, color);
    arrows.push({ tip: pts.at(-1), target: to });
    for (const [i, a] of pts.slice(0, -1).entries()) {
      const b = pts[i + 1];
      occupied.push({ x: Math.min(a.x, b.x) - 3, y: Math.min(a.y, b.y) - 3,
        w: Math.abs(b.x - a.x) + 6, h: Math.abs(b.y - a.y) + 6 });
    }
    const lower = belowFrom ? from : belowTo ? to : null;
    const alignY = lower && (layout.bottom + lower.y) / 2;
    if (e.label || e.note) pending.push({ pts, e: sketchEdge(e, e), color, alignY });
  }
  let skipped = 0;
  for (const { pts, e, color, alignY } of pending) {
    const box = placeLabel(pts, e, occupied, width, bottom, alignY);
    if (!box) { skipped++; continue; }
    occupied.push(box);
    labels.push({ ...box, e, color, accent: color });
  }
  return skipped;
}

function buildSketchSVG(spec) {
  const raw = typeof spec === 'string' ? JSON.parse(spec) : spec;
  const s = normalizeSpec(raw);
  s.edges = s.edges.map((e, i) => sketchEdge(e, raw.edges[i]));
  const layout = layoutGroups(s, raw);
  const parts = [], arrows = [], labels = [];
  drawGroups(parts, s, layout);
  const mainBottom = drawMain(parts, layout, arrows, labels);
  const aux = layoutAux(raw, layout, mainBottom);
  const boxes = [...aux.values()];
  const width = Math.ceil(Math.max(layout.width, ...boxes.map(a => a.x + a.w + MARGIN)));
  const contentBottom = Math.max(mainBottom, ...boxes.map(a => a.y + a.h));
  const height = Math.floor(contentBottom + (aux.size ? 48 : 22));
  const skipped = drawAux(parts, raw, layout, aux, arrows, labels, width, contentBottom);
  for (const box of labels) edgeText(parts, box.e, box.x + box.w / 2, box.y, box.accent, box.color);
  parts.unshift(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#ffffff"/>`);
  parts.push('</svg>');
  const bottomGap = height - contentBottom;
  const rects = [...layout.nodes.values(), ...boxes];
  const overflow = [...layout.groups, ...rects, ...labels].filter(r =>
    r.x < 0 || r.y < 0 || r.x + r.w > width || r.y + r.h > height).length;
  const collisions = rects.filter((r, i) => rects.slice(i + 1).some(b => overlaps(r, b))).length;
  const clipped = s.nodes.filter(n => {
    const available = layout.nodes.get(n.id).group.w - TEXT_X - 12;
    return Math.max(textWidth(n.label, FONT.label), textWidth(n.sub, FONT.sub)) > available;
  });
  const badArrows = arrows.filter(({ tip: p, target: b }) => {
    const dx = Math.min(Math.abs(p.x - b.x), Math.abs(p.x - b.x - b.w));
    const dy = Math.min(Math.abs(p.y - b.y), Math.abs(p.y - b.y - b.h));
    return !((dx <= 6 && p.y >= b.y && p.y <= b.y + b.h) || (dy <= 6 && p.x >= b.x && p.x <= b.x + b.w));
  }).length;
  const headers = layout.groups.map(g => ({ ...g, h: HEADER - 8 }));
  const obstacles = [...rects, ...headers];
  const hits = labels.filter((l, i) => obstacles.some(r => overlaps(l, r)) ||
    labels.slice(i + 1).some(r => overlaps(l, r))).length;
  const checks = {
    bottomGap: { ok: bottomGap >= 0 && bottomGap <= 48, detail: `底部空白=${bottomGap}px` },
    canvasOverflow: { ok: !overflow, detail: `${overflow} 个元素越出画布` },
    nodeOverlap: { ok: !collisions, detail: `${collisions} 个节点发生重叠` },
    textClipped: { ok: !clipped.length, detail: clipped.map(n => n.id).join(',') || 'none' },
    arrowAtTarget: { ok: !badArrows, detail: `${badArrows} 个箭头未落在目标边缘` },
    edgeLabels: { ok: !hits, warning: skipped > 0, detail: `${hits} 个标签重叠，${skipped} 个辅助标签没有足够空间` },
  };
  const warnings = Object.entries(checks).filter(([, v]) => v.warning).map(([k, v]) => `${k}: ${v.detail}`);
  const audit = { passed: Object.values(checks).every(c => c.ok), checks, warnings, width, height, contentBottom, bottomGap };
  return { svg: parts.join('\n'), width, height, audit };
}

module.exports = { buildSketchSVG, PEN, HAND_FONT };

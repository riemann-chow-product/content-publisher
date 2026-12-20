/**
 * 手绘草图渲染器。沿用 diagram 的数据格式，保留 Sketch 专用的
 * 分组、逐行解释、清单和回路。普通流程图等高，讲解图按各组内容定高。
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
const MARGIN = 46;
const FONT = { title: 30, subtitle: 17, group: 18, label: 17.5, sub: 12.5, edge: 15, note: 12 };
const EXPLAIN = { ...FONT, title: 32, subtitle: 18, group: 19, label: 17, sub: 12, detail: 12.5 };
const FLOW = { font: FONT, header: 64, row: 52, gap: 22, pad: 16, minW: 204, textX: 66, iconX: 36,
  margin: MARGIN, gutter: 126, linkAt: 0.44 };
const MAIN = { font: EXPLAIN, header: 59, row: 42, gap: 13, pad: 17, minW: 174, textX: 65, iconX: 36,
  margin: 76, gutter: 114, linkAt: 0.44 };
const STAGE = { ...MAIN, header: 55, row: 57, pad: 18, margin: 40, gutter: 62, linkAt: 0.39,
  font: { ...EXPLAIN, group: 20, sub: 11.5 } };
const ROOMY = { ...MAIN, header: 55, row: 48, gap: 18, pad: 21, minW: 208, textX: 78, iconX: 44, margin: 62, linkAt: 0.5,
  font: { ...EXPLAIN, group: 21, label: 18 } };
const ASIDE = { font: { ...EXPLAIN, group: 15, label: 13, sub: 11.5 },
  header: 20, row: 38, gap: 11, pad: 19, minW: 168, textX: 60, iconX: 30, gutter: 84, linkAt: 0.5 };
const DETAIL_GAP = 42;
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
function frame({ x, y, w, h, explainer }, color, auxiliary = false, dashed = false) {
  const r = auxiliary ? 9 : explainer ? 12 : 15, right = x + w, bottom = y + h;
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
  const outline = stroke(d, color, auxiliary ? 1.75 : 2.35, dashed);
  if (!explainer) return outline;
  // 模拟转腕时落笔稍重，保留平直的长边，避免整框双描。
  return outline + stroke([
    `M ${x + r} ${y - 0.8} Q ${x - 1} ${y} ${x + 1} ${y + r}`,
    `M ${right - r} ${y - 0.6} Q ${right} ${y - 1} ${right - 1} ${y + r}`,
    `M ${right - r} ${bottom + 1} Q ${right + 1} ${bottom} ${right - 1} ${bottom - r}`,
    `M ${x - 1} ${bottom - r} Q ${x} ${bottom} ${x + r} ${bottom + 1}`,
  ].join(' '), color, 2.3);
}

// 虚线框在标题两端留出断口，避免用白色遮罩切断文字或线条。
function captionFrame(box, label, color, size, centered) {
  const { x, y, w, h } = box;
  if (!label) return frame(box, color, true, true);
  const tw = textWidth(label, size);
  const left = x + (centered ? (w - tw) / 2 : 30);
  const right = x + w, bottom = y + h, r = 8;
  const path = [
    `M ${left + tw + 10} ${y} H ${right - r} Q ${right} ${y} ${right} ${y + r}`,
    `V ${bottom - r} Q ${right} ${bottom} ${right - r} ${bottom} H ${x + r}`,
    `Q ${x} ${bottom} ${x} ${bottom - r} V ${y + r} Q ${x} ${y} ${x + r} ${y} H ${left - 10}`,
  ].join(' ');
  return stroke(path, color, 1.7, true) + text(label, left, y + size * 0.32, size, color, centered);
}

function underline(x, y, len, color, width) {
  const dy = Math.min(3, len / 120);
  return stroke(`M ${x} ${y} Q ${x + len * 0.45} ${y - dy} ${x + len} ${y + dy}`, color, width);
}

// 用局部坐标绘制图标，控制接点的抖动量，缩小时仍然能看清轮廓。
const ICONS = {
  monitor: 'M -14 -11 H 14 V 8 H -14 Z M 0 8 V 13 M -7 13 H 7 M -5 -5 L -8 -2 L -5 1 M 5 -5 L 8 -2 L 5 1',
  terminal: 'M -14 -10 H 14 V 11 H -14 Z M -8 -4 L -4 0 L -8 4 M -1 4 H 5',
  glasses: 'M -15 0 C -15 -10 -2 -10 -2 0 C -2 10 -15 10 -15 0 Z M 2 0 C 2 -10 15 -10 15 0 C 15 10 2 10 2 0 Z M -2 -1 Q 0 -3 2 -1 M -15 -1 L -13 -9 M 15 -1 L 13 -9',
  cube: 'M -12 -6 L 0 -12 L 12 -6 L 0 0 Z M -12 -6 V 6 L 0 13 L 12 6 V -6 M 0 0 V 13',
  repeat: 'M -10 -4 A 11 11 0 0 1 10 -5 L 13 -1 M 13 -9 V -1 H 5 M 10 4 A 11 11 0 0 1 -10 5 L -13 1 M -13 9 V 1 H -5',
  document: 'M -12 -13 L 13 -14 L 12 13 L -13 12 Z M -11 -6 H 11 M -11 0 H 9 M -11 6 H 10 M -9 -10 H -7',
  folder: 'M -13 10 V -9 Q -13 -12 -10 -12 H -4 L -1 -8 H 10 Q 12 -8 12 -6 V -2 M -13 10 L -8 -2 H 15 L 10 10 Z',
  search: 'M 6 -4 C 6 9 -13 9 -13 -4 C -13 -17 6 -17 6 -4 Z M 3 3 L 12 12',
  chart: 'M -12 -12 V 11 H 14 M -7 4 L -1 -3 L 4 1 L 12 -9 M 8 -9 H 12 V -5',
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
function doodle(kind, x, y, color, width = 1.85) {
  const d = Object.hasOwn(ICONS, kind) ? ICONS[kind] : ICONS.default;
  const shape = generator.path(d, {
    seed: 7919, roughness: width >= 2 ? 1.05 : 0.68, bowing: 1, disableMultiStroke: true,
    preserveVertices: true, fixedDecimalPlaceDigits: 2,
  });
  const paths = generator.toPaths(shape).map(p => stroke(p.d, color, width));
  return `<g transform="translate(${x} ${y})">${paths.join('')}</g>`;
}

function edgeWidth(e) {
  return Math.max(textWidth(e.label, FONT.edge), textWidth(e.note, FONT.note),
    ...e.checks.map(line => 21 + textWidth(line, FONT.edge)));
}

function edgeHeight(e) {
  return (e.label ? 22 : 0) + (e.note ? 18 : 0) + e.checks.length * 26;
}

const lines = values => Array.isArray(values) ? values.map(String).filter(Boolean) : [];

function sketchEdge(e, raw) {
  const returnPath = raw.type === 'return';
  return {
    ...e, label: String(e.label || ''), note: String(raw.note || ''), returnPath,
    dashed: returnPath ? raw.dashed !== false : e.dashed, tone: raw.tone,
    checks: lines(raw.checks),
  };
}

function checklistSpec(raw) {
  const { label = '', items } = raw.checklist || {};
  if (!Array.isArray(items)) return null;
  const entries = lines(items).map(value => ({
    value, w: 25 + textWidth(value, EXPLAIN.detail),
  }));
  if (!entries.length) return null;
  const minW = Math.max(textWidth(label, 15) + 60, ...entries.map(item => item.w + 48));
  return { label: String(label), entries, minW };
}

function sizeGroup(g, inner) {
  const { font, header, row, pad, minW, textX } = g.style;
  const titlePad = g.aside ? 58 : g.icon ? 70 : 36;
  let nameW = 0, detailW = 0;
  g.checkW = Math.max(0, ...g.checks.map(line => textWidth(line, 14) + 27));
  g.w = Math.max(minW, textWidth(g.label, font.group) + titlePad, g.checkW + 36);
  for (const n of g.nodes) {
    nameW = Math.max(nameW, textWidth(n.label, font.label), textWidth(n.sub, font.sub));
    if (n.detail) detailW = Math.max(detailW, textWidth(n.detail, font.detail));
    for (const { e } of inner.get(n.id)?.links || []) {
      g.w = Math.max(g.w, textX + 16 + edgeWidth(e));
    }
  }
  // 组内所有解释共用同一列，最长的主文案也要给虚线箭头留够位置。
  g.detailX = textX + nameW + DETAIL_GAP;
  g.w = Math.max(g.w, (detailW ? g.detailX + detailW : textX + nameW) + (g.explainer ? 16 : 18));
  g.bodyH = g.nodes.length * row + Math.max(0, g.nodes.length - 1) * g.rowGap;
  if (g.checks.length) g.bodyH += 14 + g.checks.length * 26;
  g.linkH = g.links.reduce((sum, link) => sum + link.h, 0);
  g.h = header + g.bodyH + pad;
}

function groupStyle(groups, s, raw, checklist) {
  const compact = checklist || groups.some(g => g.aside) || s.nodes.some(n => n.detail);
  const counts = groups.map(g => g.nodes.length);
  const max = Math.max(...counts);
  const uneven = max >= 4 && max - Math.min(...counts) >= 2;
  const wide = groups.length >= 4;
  const auto = wide || uneven || s.edges.some(e => e.returnPath);
  const explainer = compact || groups.some(g => g.checks.length) ||
    raw.sketchLayout === 'explainer' || (raw.sketchLayout !== 'flow' && auto);
  if (!explainer) return FLOW;
  if (wide) return STAGE;
  return compact ? MAIN : ROOMY;
}

// 等高流程图保留统一行距。讲解图只扩展含长文案的那一组，短组相对主体居中。
function layoutGroups(s, raw) {
  const checklist = checklistSpec(raw);
  const groups = s.groups.map((g, i) => ({
    ...g, icon: raw.groups[i]?.icon, aside: raw.groups[i]?.role === 'aside',
    checks: lines(raw.groups[i]?.checks), nodes: [], links: [],
  }));
  const index = new Map(groups.map((g, i) => [g.id, i]));
  const owner = new Map(), row = new Map();
  for (const [k, n] of s.nodes.entries()) {
    n.icon = raw.nodes[k].icon || n.kind;
    n.detail = String(raw.nodes[k].detail || '');
    if (!index.has(n.group) && !index.has(null)) {
      index.set(null, groups.length);
      groups.push({ label: '其他组件', tone: 'gray', checks: [], nodes: [], links: [] });
    }
    const i = index.get(n.group) ?? index.get(null);
    row.set(n.id, groups[i].nodes.length);
    groups[i].nodes.push(n);
    owner.set(n.id, i);
  }

  const style = groupStyle(groups, s, raw, checklist);
  const { margin, font } = style;
  const explainer = style !== FLOW;
  for (const [i, g] of groups.entries()) {
    g.explainer = explainer;
    g.style = g.aside ? ASIDE : style;
    g.icon = g.icon ?? (explainer ? false : 'layers');
    g.rowGap = g.style.gap;
    g.gap = groups[i + 1]?.aside || g.aside ? ASIDE.gutter : style.gutter;
  }
  const inner = new Map(), cross = [], returns = [];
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
      g.rowGap = Math.max(g.rowGap, gap.h + 6);
    } else if (e.returnPath) {
      returns.push(e);
    } else if (Math.abs(a - b) === 1) {
      g.gap = Math.max(g.gap, edgeWidth(e) + 32);
      g.links.push({ e, forward: a < b, h: Math.max(46, edgeHeight(e) + 42) });
    } else {
      cross.push(e);
    }
  }

  const rowGap = Math.max(...groups.map(g => g.rowGap));
  let naturalWidth = 2 * margin;
  for (const [i, g] of groups.entries()) {
    if (!explainer) g.rowGap = rowGap;
    sizeGroup(g, inner);
    naturalWidth += g.w + (i < groups.length - 1 ? g.gap : 0);
  }
  const h = Math.max(...groups.map(g => Math.max(g.h, g.linkH + 28)));
  // 行数相近的主栏共用上下沿，把多余的空间分给行距。
  if (style === ROOMY) {
    for (const g of groups) {
      if (g.nodes.length < 3 || g.checks.length || h - g.h > style.row + style.gap) continue;
      const extra = (h - g.h) / g.nodes.length;
      g.rowGap += extra;
      g.bodyH += extra * (g.nodes.length - 1);
      g.h = h;
    }
  }
  const heading = Math.max(textWidth(s.title, font.title) + 22, textWidth(s.subtitle, font.subtitle) + 10);
  const minW = Math.max(heading, checklist?.minW || 0, ...[...cross, ...returns].map(edgeWidth));
  const width = Math.ceil(Math.max(naturalWidth, minW + margin * 2) / 64) * 64;
  const extraGap = Math.min(explainer ? 48 : Infinity, (width - naturalWidth) / Math.max(1, groups.length - 1));
  const titleOffset = s.title && style === STAGE ? 15 : 0;
  const top = explainer ? (s.title ? 76 : 0) + (s.subtitle ? 45 : 0) + (style === MAIN ? 20 : 30) + titleOffset
    : (s.title ? 72 : 0) + (s.subtitle ? 51 : 0) + 32;
  const nodes = new Map();
  let x = margin + (width - naturalWidth - extraGap * (groups.length - 1)) / 2;
  for (const [i, g] of groups.entries()) {
    const { header, row, iconX } = g.style;
    // 同一水平通道两端都要有足够的框高容纳所有连线。
    g.h = explainer ? Math.max(g.h, g.linkH + 28, (groups[i - 1]?.linkH || 0) + 28) : h;
    g.x = x;
    g.cx = x + g.w / 2;
    g.cy = top + h / 2;
    // 旁注的标题占用框线，内容中轴与主栏正文对齐。
    if (g.aside) g.cy += Math.min((h - g.h) / 2, (style.header - style.pad) / 2);
    g.y = g.cy - g.h / 2;
    const offset = Math.max(header, (g.h - g.bodyH) / 2);
    g.checkY = g.y + offset + g.bodyH - g.checks.length * 26;
    g.nodes.forEach((n, i) => {
      const y = g.y + offset + i * (row + g.rowGap);
      nodes.set(n.id, { x: x + 16, y, w: g.w - 32, h: row, cx: x + iconX, cy: y + row / 2, group: g });
    });
    x += g.w + g.gap + extraGap;
  }
  return { groups, nodes, inner, cross, returns, width, font, margin, titleOffset, explainer, checklist, bottom: top + h };
}

function drawGroups(parts, s, layout) {
  const { groups, nodes, inner, font, explainer } = layout;
  const tx = layout.margin - 4;
  const ink = explainer ? '#1e2b3d' : INK;
  if (s.title) {
    const y = explainer ? 62 + layout.titleOffset : 55;
    parts.push(text(s.title, tx, y, font.title, ink, true));
    parts.push(underline(tx - 6, y + 12, textWidth(s.title, font.title) + 22, PEN.blue, explainer ? 4 : 3.6));
  }
  if (s.subtitle) {
    const y = s.title ? (explainer ? 110 + layout.titleOffset : 105) : 33;
    parts.push(text(s.subtitle, tx, y, font.subtitle, PEN.blue));
    parts.push(underline(tx - 4, y + 9, textWidth(s.subtitle, font.subtitle) + 8, PEN.cyan, 2.15));
  }
  for (const g of groups) {
    const { font: f, textX } = g.style;
    const color = pen(g.tone);
    parts.push(g.aside ? captionFrame(g, g.label, color, f.group, true) : frame(g, color));
    if (g.label && !g.aside) {
      const x = g.x + (g.icon ? 51 : 17);
      if (g.icon) parts.push(doodle(g.icon, g.x + 26, g.y + 27, color));
      const y = g.y + (explainer ? 32 : 37);
      parts.push(text(g.label, x, y, f.group, color, true));
      parts.push(underline(x - 2, y + 7, textWidth(g.label, f.group), color, 2));
    }
    g.nodes.forEach((n, i) => {
      const b = nodes.get(n.id);
      const x = g.x + textX;
      const iconColor = g.aside ? SUBINK : n.icon === 'cube' ? ink : PEN.blue;
      parts.push(doodle(n.icon, b.cx, b.cy - (explainer ? 0 : 2), iconColor, explainer && !g.aside ? 2 : 1.85));
      parts.push(text(n.label, x, b.cy + (n.sub ? -2 : 6), f.label, ink, true));
      if (n.sub) parts.push(text(n.sub, x, b.cy + (explainer ? 16 : 21), f.sub, SUBINK));
      if (n.detail) {
        const dx = g.x + g.detailX;
        connector(parts, [{ x: dx - DETAIL_GAP + 2, y: b.cy }, { x: dx - 7, y: b.cy }], SUBINK, true, SUBINK, true);
        parts.push(text(n.detail, dx, b.cy + 4, f.detail, EDGE));
      }
      const next = g.nodes[i + 1];
      if (explainer || !next) return;
      const y = (b.cy + nodes.get(next.id).cy) / 2;
      const gap = inner.get(n.id);
      if (!gap?.h) {
        parts.push(stroke(`M ${gap ? x : g.x + 18} ${y} H ${g.x + g.w - 18}`, EDGE, 1.4, true));
      }
    });
    g.checks.forEach((line, i) => {
      const x = g.cx - g.checkW / 2, y = g.checkY + 26 * i;
      parts.push(stroke(`M ${x} ${y + 12} l 4 4 l 8 -8`, color, 1.8));
      parts.push(text(line, x + 26, y + 17, 14, EDGE));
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

function edgeText(parts, e, cx, top, accent, color = INK, light = false) {
  if (e.label) {
    parts.push(text(e.label, cx, top + 16, light ? 14 : FONT.edge, light ? EDGE : color, !light, true));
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
  const { groups, nodes, inner, cross, explainer } = layout;
  function addLabel(e, cx, y, accent) {
    if (!edgeHeight(e)) return;
    const w = edgeWidth(e);
    labels.push({ x: cx - w / 2, y, w, h: edgeHeight(e), e, accent, light: explainer });
  }
  for (const [i, g] of groups.entries()) {
    const next = groups[i + 1];
    if (!next) continue;
    const top = Math.max(g.y, next.y);
    const sharedH = Math.min(g.y + g.h, next.y + next.h) - top;
    let lane = top + (sharedH - g.linkH) / 2;
    for (const { e, forward, h } of g.links) {
      const source = forward ? g : next, target = forward ? next : g;
      const left = g.x + g.w, right = next.x, cx = (left + right) / 2;
      const above = edgeHeight(e) - e.checks.length * 26;
      const aside = source.aside || target.aside;
      const ratio = aside ? ASIDE.linkAt : g.style.linkAt;
      const y = g.links.length === 1
        ? Math.max(top + 22 + above, Math.min(top + sharedH * ratio, top + sharedH - e.checks.length * 26 - 30))
        : lane + (h - edgeHeight(e)) / 2 + above - 6;
      const inset = explainer ? 6 : 1;
      const start = { x: forward ? left + inset : right - inset, y };
      const pad = explainer ? 6 : 5;
      const tip = { x: forward ? right - pad : left + pad, y };
      let color = e.dashed || !e.primary ? EDGE : INK;
      if (explainer) color = g.style === STAGE ? EDGE : SUBINK;
      if (aside) color = pen(target.aside ? target.tone : source.tone);
      connector(parts, [start, tip], color, e.dashed, color, explainer && g.style !== STAGE);
      arrows.push({ tip, target });
      addLabel({ ...e, checks: [] }, cx, y - above - 8, pen(source.tone));
      addLabel({ ...e, label: '', note: '' }, cx, y + 14, pen(source.tone));
      lane += h;
    }
  }
  for (const [id, gap] of inner) {
    const upper = nodes.get(id);
    let labelY = upper.y + upper.h + (upper.group.rowGap - gap.h) / 2;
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
      addLabel(e, a.group.x + a.group.style.textX + edgeWidth(e) / 2, labelY, pen(a.group.tone));
      labelY += edgeHeight(e);
    }
  }
  let bottom = layout.bottom;
  for (const e of cross) {
    const a = nodes.get(e.from).group, b = nodes.get(e.to).group;
    const y = bottom + 22, tip = { x: b.cx, y: b.y + b.h + 4 };
    connector(parts, [{ x: a.cx, y: a.y + a.h + 2 }, { x: a.cx, y }, { x: b.cx, y }, tip], EDGE, e.dashed);
    arrows.push({ tip, target: b });
    const half = edgeWidth(e) / 2 + 8;
    addLabel(e, Math.min(layout.width - half, Math.max(half, (a.cx + b.cx) / 2)), y + 4, pen(a.tone));
    bottom = y + 4 + edgeHeight(e);
  }
  return drawReturns(parts, layout, arrows, addLabel, bottom);
}

// 同源、同向且文案样式相同的回路共用一条横线和一个标签，各自保留终点箭头。
function drawReturns(parts, layout, arrows, addLabel, bottom) {
  const routes = new Map();
  for (const e of layout.returns) {
    const from = layout.nodes.get(e.from).group, to = layout.nodes.get(e.to).group;
    const sign = Math.sign(to.cx - from.cx);
    const key = JSON.stringify([e.from, sign, e.label, e.note, e.checks, e.dashed, e.tone]);
    if (!routes.has(key)) routes.set(key, { from, sign, e, targets: [] });
    routes.get(key).targets.push(to);
  }
  const lanes = [...routes.values()];
  for (const lane of lanes) {
    const { from, sign, e, targets } = lane;
    targets.sort((a, b) => sign * (b.cx - a.cx));
    const [to, ...branches] = targets;
    const color = e.tone ? pen(e.tone) : lanes.length > 1 ? EDGE : SUBINK;
    const startX = (sign < 0 ? from.x : from.x + from.w) + sign * 6;
    const space = from.y + from.h - to.y - to.h;
    const adjacent = Math.abs(layout.groups.indexOf(from) - layout.groups.indexOf(to)) === 1;
    const tip = { x: to.cx, y: to.y + to.h + 6 };
    // 短组下方有足够空间时就近折返，在线段中央为文字留出断口。
    if (lanes.length === 1 && !branches.length && adjacent && space >= edgeHeight(e) + 32 &&
        Math.abs(startX - to.cx) >= edgeWidth(e) + 54) {
      const y = to.y + to.h + space / 2, cx = (startX + to.cx) / 2;
      const half = edgeWidth(e) / 2 + 7;
      if (edgeHeight(e)) {
        parts.push(stroke(`M ${startX} ${y} H ${cx - sign * half}`, color, 1.4, e.dashed));
        addLabel(e, cx, y - edgeHeight(e) / 2, color);
      }
      const x = edgeHeight(e) ? cx + sign * half : startX;
      connector(parts, [{ x, y }, { x: to.cx, y }, tip], color, e.dashed, color, true);
    } else {
      const siblings = lanes.filter(l => l.from === from);
      const offset = (siblings.indexOf(lane) - (siblings.length - 1) / 2) * Math.min(20, (from.w - 32) / siblings.length);
      const x = from.cx + offset;
      const above = lanes.length === 1 && !branches.length;
      const y = bottom + (above ? Math.max(55, edgeHeight(e) + 24) : 48);
      connector(parts, [{ x, y: from.y + from.h + 4 }, { x, y }, { x: to.cx, y }, tip], color, e.dashed);
      for (const target of branches) {
        const end = { x: target.cx, y: target.y + target.h + 6 };
        connector(parts, [{ x: target.cx, y }, end], color, true);
        arrows.push({ tip: end, target });
      }
      const half = edgeWidth(e) / 2 + 8;
      const cx = Math.min(layout.width - half, Math.max(half, (x + to.cx) / 2));
      addLabel(e, cx, above ? y - edgeHeight(e) - 7 : y + 14, color);
      bottom = above ? y : y + 14 + edgeHeight(e);
    }
    arrows.push({ tip, target: to });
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

// 清单独占一条横栏。逐行分配剩余间距，长清单会增高画布，字号保持不变。
function drawChecklist(parts, checklist, width, top) {
  const { entries, label, minW } = checklist;
  const maxW = width - 2 * MARGIN;
  const gap = 34, rows = [];
  for (const item of entries) {
    let row = rows.at(-1);
    if (!row || row.w + gap + item.w > maxW - 48) {
      row = { w: 0, items: [] };
      rows.push(row);
    }
    row.w += item.w + (row.items.length ? gap : 0);
    row.items.push(item);
  }
  const w = Math.max(minW, ...rows.map(row => row.w + 48));
  const box = { x: (width - w) / 2, y: top + 26, w, h: 47 + 30 * (rows.length - 1) };
  parts.push(captionFrame(box, label, PEN.blue, 15, false));
  for (const [i, row] of rows.entries()) {
    let x = (width - row.w) / 2;
    const y = box.y + 25 + 30 * i;
    for (const item of row.items) {
      parts.push(`<g transform="translate(${x + 8} ${y})">`,
        stroke('M 4 -6 A 7.5 7.5 0 1 0 7.5 -1 M -3 0 L -0.5 3 L 7 -6', PEN.blue, 1.2),
        '</g>', text(item.value, x + 25, y + 5, EXPLAIN.detail, EDGE));
      x += item.w + gap;
    }
  }
  return box;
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
  const bodyBottom = Math.max(mainBottom, ...boxes.map(a => a.y + a.h));
  const skipped = drawAux(parts, raw, layout, aux, arrows, labels, width, bodyBottom);
  for (const box of labels) edgeText(parts, box.e, box.x + box.w / 2, box.y, box.accent, box.color, box.light);
  const footer = layout.checklist && drawChecklist(parts, layout.checklist, width, bodyBottom);
  const contentBottom = footer ? footer.y + footer.h : bodyBottom;
  const pad = footer ? 24 : aux.size ? 48 : 22;
  const preferred = layout.explainer && !footer ? width * 9 / 16 : 0;
  const height = Math.floor(Math.min(contentBottom + 48, Math.max(contentBottom + pad, preferred)));
  parts.unshift(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#ffffff"/>`);
  parts.push('</svg>');
  const bottomGap = height - contentBottom;
  const rects = [...layout.nodes.values(), ...boxes];
  if (footer) rects.push(footer);
  const overflow = [...layout.groups, ...rects, ...labels].filter(r =>
    r.x < 0 || r.y < 0 || r.x + r.w > width || r.y + r.h > height).length;
  const collisions = rects.filter((r, i) => rects.slice(i + 1).some(b => overlaps(r, b))).length;
  const clipped = s.nodes.filter(n => {
    const { group: g } = layout.nodes.get(n.id);
    const { font, textX } = g.style;
    const available = (n.detail ? g.detailX - DETAIL_GAP : g.w - 12) - textX;
    return Math.max(textWidth(n.label, font.label), textWidth(n.sub, font.sub)) > available ||
      (n.detail && g.detailX + textWidth(n.detail, font.detail) > g.w - 12);
  });
  const badArrows = arrows.filter(({ tip: p, target: b }) => {
    const dx = Math.min(Math.abs(p.x - b.x), Math.abs(p.x - b.x - b.w));
    const dy = Math.min(Math.abs(p.y - b.y), Math.abs(p.y - b.y - b.h));
    return !((dx <= 6 && p.y >= b.y && p.y <= b.y + b.h) || (dy <= 6 && p.x >= b.x && p.x <= b.x + b.w));
  }).length;
  const headers = layout.groups.map(g => ({ ...g, h: g.style.header - 8 }));
  const groupChecks = layout.groups.filter(g => g.checkW).map(g => ({
    x: g.cx - g.checkW / 2, y: g.checkY, w: g.checkW, h: g.checks.length * 26,
  }));
  const obstacles = [...rects, ...headers, ...groupChecks];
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

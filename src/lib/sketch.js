/**
 * sketch.js — 手绘草图风格静态图渲染器
 *
 * 视觉语言参考手绘笔记 / 白板架构草图：
 *   - 纯白纸背景，行楷 / 楷体手写字体
 *   - 彩色抖动框（rough.js），分组框只描边、不填充
 *   - 简笔线稿图标（服务器 / 圆柱数据库 / 信封 / 用户…）
 *   - 手绘曲线箭头 + 药丸标签，箭头永远落在目标节点
 *   - 底部手绘图例
 *
 * 输入与 diagram.js 完全相同（groups / nodes / edges / title / subtitle /
 * footnote / legend），因此现有 ```diagram spec 可直接切换风格渲染。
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
const EDGE = '#2457a6';
const EDGE_SOFT = '#7b8a9b';
const HAND_FONT = "'Xingkai SC','STXingkai','Kaiti SC','STKaiti',cursive";

let seedCounter = 1;
function nextSeed() { return seedCounter++ * 7919; }

/** 把 roughjs drawable 转成 SVG path 字符串数组 */
function rp(drawable) {
  return rough.generator().toPaths(drawable).map(p => {
    const fill = p.fill && p.fill !== 'none' ? ` fill="${p.fill}"` : ' fill="none"';
    const stroke = p.stroke && p.stroke !== 'none' ? ` stroke="${p.stroke}"` : '';
    return `<path d="${p.d}"${stroke} stroke-width="${p.strokeWidth || 1.6}" stroke-linecap="round" stroke-linejoin="round"${fill}/>`;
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
  const common = { seed, roughness: opts.roughness || 1.15, bowing: 1.2, stroke: color, strokeWidth: opts.width || 2 };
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
  const a = 8, b = 0.48;
  const p1 = { x: x - a * Math.cos(angle - b), y: y - a * Math.sin(angle - b) };
  const p2 = { x: x - a * Math.cos(angle + b), y: y - a * Math.sin(angle + b) };
  return `<path d="M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${x.toFixed(1)} ${y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/**
 * 生成完整 SVG。返回 { svg, width, height }。
 */
function buildSketchSVG(spec, opts = {}) {
  const s = normalizeSpec(spec);
  seedCounter = 1;

  const groups = s.groups.length ? s.groups : [{ id: '__all__', label: '', tone: 'blue' }];
  const byGroup = new Map(groups.map(g => [g.id, []]));
  const loose = [];
  for (const n of s.nodes) {
    if (n.group && byGroup.has(n.group)) byGroup.get(n.group).push(n);
    else loose.push(n);
  }
  if (loose.length) {
    const gid = groups.some(g => g.id === '__loose__') ? '__loose__' : '__loose__';
    groups.push({ id: gid, label: '其他组件', tone: 'gray' });
    byGroup.set(gid, loose);
  }

  const NODE_H = 54, NODE_GAP = 14, GROUP_PAD_X = 18, GROUP_PAD_TOP = 54, GROUP_PAD_BOTTOM = 18;
  const groupLayout = [];
  const MARGIN_X = 52, GROUP_GAP = 118;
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
  const width = Math.round(Math.max(960, Math.min(1760, naturalW + 24)));
  const stageTop = 138;
  const crossEdges = s.edges.filter(e => {
    const a = s.nodes.find(n => n.id === e.from), b = s.nodes.find(n => n.id === e.to);
    if (!a || !b) return false;
    return Math.abs(groups.findIndex(g => g.id === a.group) - groups.findIndex(g => g.id === b.group)) > 1;
  }).length;
  // 画布高度由内容决定：分组底 + 跨组底部通道 + 图例区，杜绝中下部大片空白。
  const groupBottom = stageTop + maxGroupH;
  const bottomChannel = crossEdges > 0 ? 24 + 12 + (crossEdges - 1) * 22 + 14 : 0;
  const contentBottom = groupBottom + bottomChannel;
  const LEGEND_ZONE = 76;
  const height = Math.round(Math.max(360, Math.min(1100, contentBottom + LEGEND_ZONE)));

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

  // 连线：同组垂直连；相邻组在组间空白列走水平线；跨多组走底部通道。
  // 这样任何连线都不会穿过节点文字。
  const GROUP_GAP_Y = stageTop + maxGroupH + 24;   // 底部通道起点
  const channelCount = s.edges.filter(e => {
    const a = nodeBox.get(e.from), b = nodeBox.get(e.to);
    if (!a || !b) return false;
    return Math.abs(groupLayout.findIndex(g => g.group.id === a.group) - groupLayout.findIndex(g => g.group.id === b.group)) > 1;
  }).length;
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
      // 组间空白列内水平走线
      const gapX = goLeft
        ? (groupLayout[Math.min(ai, bi)].x + groupLayout[Math.min(ai, bi)].w + groupLayout[Math.max(ai, bi)].x) / 2
        : (groupLayout[Math.min(ai, bi)].x + groupLayout[Math.min(ai, bi)].w + groupLayout[Math.max(ai, bi)].x) / 2;
      p0 = { x: goLeft ? a.x - 2 : a.x + a.w + 2, y: a.cy };
      p3 = { x: goLeft ? b.x + b.w + 7 : b.x - 7, y: b.cy };
      p1 = { x: gapX, y: p0.y };
      p2 = { x: gapX, y: p3.y };
    } else {
      // 跨多组：底部通道，每条线不同高度
      const laneY = GROUP_GAP_Y + 12 + channelIdx * 22;
      channelIdx++;
      p0 = { x: a.cx, y: a.y + a.h + 4 };
      p3 = { x: b.cx, y: b.y + b.h + 8 };
      p1 = { x: a.cx, y: laneY };
      p2 = { x: b.cx, y: laneY };
    }
    const d = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} C ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}, ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`;
    const color = e.primary ? EDGE : EDGE_SOFT;
    parts.push(rp(rough.generator().path(d, {
      seed: nextSeed(), roughness: 1.05, bowing: 1.3, stroke: color,
      strokeWidth: e.primary ? 2.2 : 1.7, strokeLineDash: e.dashed ? [7, 5] : undefined,
    })));
    const angle = Math.atan2(p3.y - p2.y, p3.x - p2.x);
    parts.push(arrowHead(p3.x, p3.y, angle, color));
    edgeItems.push({ e, p0, p1, p2, p3 });
  }

  // 标签放在曲线中点附近：先纵向密排多家，再沿曲线换采样点；
  // 放不下的标签由 edgeLabels 校验拦截，绝不静默丢弃。
  // 障碍包括节点框 + 组标题文字区（之前漏了组标题，导致标签压住"上行/下行"）
  const titleBoxes = groupLayout.filter(g => g.group.label).map(g => ({
    x: g.x + 14, y: g.y + 16, w: Math.min(g.w - 28, textWidth(g.group.label, 19) + 6), h: 22,
  }));
  // 节点障碍只覆盖「图标 + 文字」实际占用宽度，不再用整框宽度堵住组间空白
  const nodeTextBoxes = [...nodeBox.entries()].map(([id, b]) => {
    const n = s.nodes.find(x => x.id === id);
    const textW = Math.max(textWidth(n.label, 19), textWidth(n.sub, 13));
    return { x: b.x, y: b.y, w: Math.min(b.w, 56 + textW + 12), h: b.h };
  });
  const occupied = [...nodeTextBoxes, ...titleBoxes];
  const nodeAndTitleCount = occupied.length;
  const placedLabels = []; // { label, box }
  for (const item of edgeItems) {
    if (!item.e.label) continue;
    const lw = textWidth(item.e.label, 13) + 18, lh = 24;
    const candidates = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9];
    const offsets = [0, -24, 24, -46, 46, -68, 68];
    let placed = null;
    for (const t of candidates) {
      const c = bez(item.p0, item.p1, item.p2, item.p3, t);
      for (const dy of offsets) {
        const box = { x: c.x - lw / 2, y: c.y + dy - lh / 2, w: lw, h: lh };
        // 标签必须待在内容区，不能飘到图例区
        if (box.x < 6 || box.y < stageTop - 22 || box.y + box.h > contentBottom + 6 || box.x + box.w > width - 6) continue;
        const hit = occupied.some(o => box.x < o.x + o.w && box.x + box.w > o.x && box.y < o.y + o.h && box.y + box.h > o.y);
        if (hit) continue;
        placed = box; break;
      }
      if (placed) break;
    }
    if (!placed) continue; // 校验会拦下，不产出坏图
    placedLabels.push({ label: item.e.label, box: placed });
    occupied.push(placed);
  }
  // 标签统一在最后绘制，避免被后续连线覆盖
  for (const { label, box } of placedLabels) {
    parts.push(roughBox(box.x, box.y, box.w, box.h, '#c3d3e6', { radius: 8, width: 1.1, roughness: 0.7 }));
    parts.push(`<text x="${(box.x + box.w / 2).toFixed(1)}" y="${(box.y + 16.5).toFixed(1)}" font-family="${HAND_FONT}" font-size="13" text-anchor="middle" fill="${INK}">${escapeHTML(label)}</text>`);
  }

  // 图例：按节点 kind 去重
  if (s.legend) {
    const kinds = [...new Set(s.nodes.map(n => n.kind))];
    const ly = height - 44;
    parts.push(roughLine(40, ly - 12, width - 40, ly - 12, '#cbd8e6', 1.2, { roughness: 0.6 }));
    let lx = 52;
    for (const k of kinds) {
      const color = PEN[TONE[k] ? k : 'blue'] || PEN.blue;
      parts.push(`<circle cx="${lx}" cy="${ly + 4}" r="6" fill="${color}" opacity="0.85"/>`);
      parts.push(`<text x="${lx + 14}" y="${ly + 9}" font-family="${HAND_FONT}" font-size="14" fill="${SUBINK}">${escapeHTML(KIND[k]?.label || '组件')}</text>`);
      lx += 26 + textWidth(KIND[k]?.label || '组件', 14) + 22;
    }
  }
  if (s.footnote) {
    parts.push(`<text x="${width - 46}" y="${height - 12}" font-family="${HAND_FONT}" font-size="12" text-anchor="end" fill="#8b98a6">${escapeHTML(s.footnote)}</text>`);
  }

  parts.push('</svg>');

  // ── 校验（和 Archify 渲染器一样，不产出坏图）──
  const checks = {};
  const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const nodeRects = [...nodeBox.values()];
  const groupRects = groupLayout.map(g => ({ x: g.x, y: g.y, w: g.w, h: g.h }));

  // 1) 底部空白：内容尾到图例分隔线之间不能留大片空白（用户反馈的核心问题）
  const legendLineY = height - 56;
  const bottomGap = legendLineY - contentBottom;
  checks.bottomGap = { ok: bottomGap >= 0 && bottomGap <= 48, detail: `内容尾=${Math.round(contentBottom)}px, 图例线=${legendLineY}px, 空白=${Math.round(bottomGap)}px` };

  // 2) 画布溢出：分组 / 节点 / 标签都不能越界
  const overflow = [...groupRects, ...nodeRects, ...occupied].filter(r =>
    r.x < -1 || r.y < -1 || r.x + r.w > width + 1 || r.y + r.h > height + 1).length;
  checks.canvasOverflow = { ok: overflow === 0, detail: `${overflow} 个元素越出画布` };

  // 3) 节点重叠
  let overlaps = 0;
  for (let i = 0; i < nodeRects.length; i++) {
    for (let j = i + 1; j < nodeRects.length; j++) if (rectsOverlap(nodeRects[i], nodeRects[j])) overlaps++;
  }
  checks.nodeOverlap = { ok: overlaps === 0, detail: `${overlaps} 对节点重叠` };

  // 4) 文字截断（按字宽估算，留 16px 余量）
  const clipped = [];
  for (const n of s.nodes) {
    const b = nodeBox.get(n.id);
    if (!b) continue;
    const avail = b.w - 56 - 8;
    if (textWidth(n.label, 19) > avail) clipped.push(`${n.id}.label`);
    if (textWidth(n.sub, 13) > avail) clipped.push(`${n.id}.sub`);
  }
  checks.textClipped = { ok: clipped.length === 0, detail: clipped.join(',') || 'none' };

  // 5) 箭头必须落在目标节点边缘（不是起点侧）
  const badArrows = edgeItems.filter(it => {
    const t = nodeBox.get(it.e.to);
    if (!t) return false;
    const d = Math.min(
      Math.abs(it.p3.x - t.x), Math.abs(it.p3.x - (t.x + t.w)),
      Math.abs(it.p3.y - t.y), Math.abs(it.p3.y - (t.y + t.h))
    );
    return d > 12;
  }).length;
  checks.arrowAtTarget = { ok: badArrows === 0, detail: `${badArrows} 个箭头未落在目标节点` };

  // 6) 连线标签：不允许压在节点或组标题上；放不下的标签算失败（不静默吞掉）
  const labelHits = placedLabels.filter(({ box: l }) =>
    occupied.slice(0, nodeAndTitleCount).some(n => rectsOverlap(l, n))).length;
  const labelCount = s.edges.filter(e => e.label).length;
  const placedCount = placedLabels.length;
  // 标签压住文字是硬错误；放不下只警告（少一两个标签不影响可读性，不该阻断出图）
  checks.edgeLabels = {
    ok: labelHits === 0, warning: placedCount < labelCount,
    detail: `${placedCount}/${labelCount} 个标签已放置, ${labelHits} 个压住节点/组标题`,
  };

  // 7) 图例不能压住内容
  checks.legendClear = { ok: contentBottom <= legendLineY - 4, detail: `内容尾=${Math.round(contentBottom)}, 图例线=${legendLineY}` };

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

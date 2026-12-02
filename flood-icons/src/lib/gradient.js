/**
 * Gradient strokes for Category Product Icons.
 *
 * Shared by the manifest build (bakes the default gradient into the shipped
 * SVGs) and the app (live gradient switching). Pure string transforms, no DOM.
 * Always feed it the *source* SVG (see `icon.source`), not an already-painted one.
 *
 * Three modes:
 *  - 'path' / 'path-reverse' (default): the colour travels along each stroke.
 *    SVG can't bend a gradient along a path, so every open stroke is cut by
 *    arc length into short bands, each painted a solid colour sampled from the
 *    gradient (closed loops run P1→P3→P1 so they have no seam). Only strokes
 *    can follow a path — filled/expanded shapes fall back to the axis mode.
 *  - 'diagonal' | 'horizontal' | 'vertical': one userSpaceOnUse linear gradient
 *    across the whole viewBox, shared by every stroke/fill.
 *  - 'freeform': the brand guide's four-corner field (`gradient.corners`) laid
 *    over the whole viewBox, with the artwork as a mask. Unlike the other modes
 *    this can't be re-painted afterwards, so it always needs the source SVG.
 */

export const DIRECTIONS = {
  path: { label: 'Along stroke', hint: 'Colour travels along the stroke path, start → end' },
  'path-reverse': { label: 'Reversed', hint: 'Along the stroke path, end → start' },
  freeform: { label: 'Freeform', hint: 'Brand guide: four-corner freeform gradient across the whole icon' },
  diagonal: { label: 'Diagonal', hint: 'Brand: P1 bottom-left → P3 top-right', axis: [0, 1, 1, 0] },
  horizontal: { label: 'Horizontal', hint: 'Left → right', axis: [0, 0.5, 1, 0.5] },
  vertical: { label: 'Vertical', hint: 'Bottom → top', axis: [0.5, 1, 0.5, 0] },
};

const MARKER = 'fi-grad';
const isPathMode = (d) => d === 'path' || d === 'path-reverse';
const num = (n) => +n.toFixed(3);

function viewBoxOf(svg) {
  const m = svg.match(/<svg\b[^>]*\sviewBox="([^"]+)"/);
  const v = m ? m[1].trim().split(/[\s,]+/).map(Number) : [];
  return v.length === 4 && v.every(Number.isFinite) ? v : [0, 0, 24, 24];
}

/** Remove a gradient previously added by applyGradient. */
function stripGradient(svg) {
  return svg
    .replace(new RegExp(`<defs data-${MARKER}="1">.*?</defs>`, 'gs'), '')
    .replace(new RegExp(`url\\(#${MARKER}[^)]*\\)`, 'g'), 'currentColor');
}

/**
 * Re-paint every stroke and fill in `svg` with a brand gradient.
 * Idempotent — calling again swaps the gradient. Left untouched: `none`,
 * paint-server references (url(#…)), and anything inside <defs>, <mask>
 * or <clipPath> (Figma masks are luminance-based and must stay white/black).
 */
function applyAxisGradient(svg, gradient, { id, direction }) {
  const gid = `${MARKER}-${String(id).replace(/[^\w-]+/g, '-')}`;
  const [x, y, w, h] = viewBoxOf(svg);
  const [ax1, ay1, ax2, ay2] = (DIRECTIONS[direction]?.axis ?? DIRECTIONS.diagonal.axis);

  let out = stripGradient(svg);

  const protectedBlocks = [];
  out = out.replace(/<(defs|mask|clipPath)\b[\s\S]*?<\/\1>/g, (block) => {
    protectedBlocks.push(block);
    return `<!--fi-keep-${protectedBlocks.length - 1}-->`;
  });

  const rootEnd = out.search(/>/);
  const root = out.slice(0, rootEnd + 1);
  const rest = out.slice(rootEnd + 1).replace(
    /\b(fill|stroke)="(?!none"|url\()[^"]*"/g,
    `$1="url(#${gid})"`
  );
  // Strokes inherited from the root <svg stroke="…"> (some exports set it there)
  const rootPainted = root.replace(/\bstroke="(?!none")[^"]*"/, `stroke="url(#${gid})"`);

  const stops = gradient.stops
    .map((s) => `<stop offset="${s.offset}" stop-color="${s.color}"/>`)
    .join('');
  const defs =
    `<defs data-${MARKER}="1"><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" ` +
    `x1="${num(x + ax1 * w)}" y1="${num(y + ay1 * h)}" x2="${num(x + ax2 * w)}" y2="${num(y + ay2 * h)}">` +
    `${stops}</linearGradient></defs>`;

  out = rootPainted + defs + rest;
  return out.replace(/<!--fi-keep-(\d+)-->/g, (_, i) => protectedBlocks[+i]);
}

/* ---------------------------------------------------------------------------
   Freeform (four-corner) mode
--------------------------------------------------------------------------- */

// Fitted to the swatches on pages 62–66 of the Jacobs brand guide: each colour
// holds for the outer 4%, then blends on a curve between linear and smoothstep.
const FIELD_INSET = 0.04;
const FIELD_SMOOTH = 0.625;
const FIELD_STEPS = 12;
const fieldEase = (t) => (1 - FIELD_SMOOTH) * t + FIELD_SMOOTH * t * t * (3 - 2 * t);

/** [offset, eased weight] samples: lets a linear gradient follow the curve. */
const FIELD_SAMPLES = Array.from({ length: FIELD_STEPS + 1 }, (_, i) => {
  const t = i / FIELD_STEPS;
  return [num(FIELD_INSET + t * (1 - 2 * FIELD_INSET)), num(fieldEase(t))];
});
const mixHex = (a, b, f) =>
  '#' + [1, 3, 5].map((i) => {
    const [x, y] = [a, b].map((c) => parseInt(c.slice(i, i + 2), 16));
    return Math.round(x + (y - x) * f).toString(16).padStart(2, '0');
  }).join('');

/**
 * CSS for the four-corner field: the bottom edge as a base layer, and the top
 * edge over it, faded out downwards. Returns styles for two stacked boxes.
 */
export function freeformLayers({ tl, tr, bl, br }) {
  const row = (l, r) =>
    `linear-gradient(to right, ${FIELD_SAMPLES.map(([o, w]) => `${mixHex(l.color, r.color, w)} ${num(o * 100)}%`).join(', ')})`;
  const fade = `linear-gradient(to bottom, ${FIELD_SAMPLES.map(([o, w]) => `rgba(0,0,0,${num(1 - w)}) ${num(o * 100)}%`).join(', ')})`;
  return { base: { background: row(bl, br) }, top: { background: row(tl, tr), maskImage: fade, WebkitMaskImage: fade } };
}

/** Same field in SVG, with the icon's own artwork (painted white) as the mask. */
function applyFreeformGradient(svg, gradient, { id }) {
  const gid = `${MARKER}-${String(id).replace(/[^\w-]+/g, '-')}`;
  const [x, y, w, h] = viewBoxOf(svg).map(num);
  const { tl, tr, bl, br } = gradient.corners;

  // Figma masks and clip paths inside the artwork keep their own colours.
  const protectedBlocks = [];
  const source = stripGradient(svg).replace(/<(defs|mask|clipPath)\b[\s\S]*?<\/\1>/g, (block) => {
    protectedBlocks.push(block);
    return `<!--fi-keep-${protectedBlocks.length - 1}-->`;
  });
  const rootEnd = source.search(/>/);
  const root = source.slice(0, rootEnd + 1);
  const white = (s) => s.replace(/\b(fill|stroke)="(?!none"|url\()[^"]*"/g, '$1="#fff"');
  // Presentation attributes on the root move to the mask's artwork group, so
  // the field rectangles don't inherit them. An unset fill is black by default.
  const inherited = { fill: '#fff' };
  const bareRoot = root.replace(/\s((?:fill|stroke)(?:-[\w-]+)?)="([^"]*)"/g, (_, k, v) => { inherited[k] = v; return ''; });
  const groupAttrs = white(Object.entries(inherited).map(([k, v]) => `${k}="${v}"`).join(' '));
  const art = white(source.slice(rootEnd + 1).replace(/<\/svg>\s*$/, ''))
    .replace(/<!--fi-keep-(\d+)-->/g, (_, i) => protectedBlocks[+i]);

  const box = `x="${x}" y="${y}" width="${w}" height="${h}"`;
  const lg = (name, vertical, stops) =>
    `<linearGradient id="${gid}-${name}" gradientUnits="userSpaceOnUse" x1="${x}" y1="${y}" ` +
    `x2="${vertical ? x : num(x + w)}" y2="${vertical ? num(y + h) : y}">${stops}</linearGradient>`;
  const row = (l, r) => FIELD_SAMPLES.map(([o, f]) => `<stop offset="${o}" stop-color="${mixHex(l.color, r.color, f)}"/>`).join('');
  const fade = FIELD_SAMPLES.map(([o, f]) => `<stop offset="${o}" stop-color="#fff" stop-opacity="${num(1 - f)}"/>`).join('');
  return (
    `${bareRoot}<defs data-${MARKER}="1">${lg('b', false, row(bl, br))}${lg('t', false, row(tl, tr))}${lg('v', true, fade)}` +
    `<mask id="${gid}-fade" maskUnits="userSpaceOnUse" ${box}><rect ${box} fill="url(#${gid}-v)"/></mask></defs>` +
    `<mask id="${gid}-art" maskUnits="userSpaceOnUse" ${box}><g ${groupAttrs}>${art}</g></mask>` +
    `<g mask="url(#${gid}-art)"><rect ${box} fill="url(#${gid}-b)"/>` +
    `<rect ${box} fill="url(#${gid}-t)" mask="url(#${gid}-fade)"/></g></svg>`
  );
}

/* ---------------------------------------------------------------------------
   Along-the-stroke mode
--------------------------------------------------------------------------- */

const fmt = (n) => String(+n.toFixed(2));
const hex = (n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');

function colorAt(stops, t) {
  const c = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (t <= stops[0].offset) return stops[0].color;
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i].offset) {
      const a = stops[i - 1], b = stops[i];
      const f = (t - a.offset) / (b.offset - a.offset || 1);
      const [ca, cb] = [c(a.color), c(b.color)];
      return '#' + ca.map((v, k) => hex(v + (cb[k] - v) * f)).join('');
    }
  }
  return stops[stops.length - 1].color;
}

/** SVG arc → cubic Béziers (endpoint parameterisation, SVG 1.1 F.6). */
function arcToCubics(x1, y1, rx, ry, phiDeg, fa, fs, x2, y2) {
  if ((x1 === x2 && y1 === y2) || rx === 0 || ry === 0) return [[x1, y1, x2, y2, x2, y2]];
  const phi = (phiDeg * Math.PI) / 180, cp = Math.cos(phi), sp = Math.sin(phi);
  rx = Math.abs(rx); ry = Math.abs(ry);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  const co = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const th1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dth = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!fs && dth > 0) dth -= 2 * Math.PI;
  if (fs && dth < 0) dth += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(dth) / (Math.PI / 2) - 1e-9));
  const step = dth / n, k = (4 / 3) * Math.tan(step / 4), out = [];
  const pt = (th) => [
    cx + rx * Math.cos(th) * cp - ry * Math.sin(th) * sp,
    cy + rx * Math.cos(th) * sp + ry * Math.sin(th) * cp,
  ];
  const dv = (th) => [
    -rx * Math.sin(th) * cp - ry * Math.cos(th) * sp,
    -rx * Math.sin(th) * sp + ry * Math.cos(th) * cp,
  ];
  for (let i = 0; i < n; i++) {
    const a = th1 + i * step, b = a + step;
    const [pa, pb, da, db] = [pt(a), pt(b), dv(a), dv(b)];
    out.push([pa[0] + k * da[0], pa[1] + k * da[1], pb[0] - k * db[0], pb[1] - k * db[1], pb[0], pb[1]]);
  }
  out[n - 1][4] = x2; out[n - 1][5] = y2;
  return out;
}

/** Path data → subpaths of segments; each segment is {line, p:[x0,y0,x1,y1,x2,y2,x3,y3]}. */
function parsePath(d) {
  const toks = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
  const subs = [];
  let i = 0, cmd = '', cur = [0, 0], start = [0, 0], prevC = null, prevQ = null, sub = null;
  const num = () => parseFloat(toks[i++]);
  // Arc flags can be glued to the next number (e.g. "a1 1 0 01.5.5")
  const flag = () => {
    const t = toks[i];
    if (t === '0' || t === '1') { i++; return +t; }
    toks[i] = t.slice(1); return +t[0];
  };
  const begin = (pt) => { sub = { segs: [], closed: false }; subs.push(sub); cur = start = pt; };
  const line = (pt) => { sub.segs.push({ line: true, p: [...cur, ...cur, ...pt, ...pt] }); cur = pt; };
  const cubic = (c1, c2, pt) => { sub.segs.push({ line: false, p: [...cur, ...c1, ...c2, ...pt] }); cur = pt; };

  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    else if (cmd === 'M') cmd = 'L'; else if (cmd === 'm') cmd = 'l';
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    const [ox, oy] = rel ? cur : [0, 0];
    if (C !== 'M' && C !== 'Z' && !sub) begin(cur);
    if (C === 'M') { begin([ox + num(), oy + num()]); prevC = prevQ = null; continue; }
    if (C === 'Z') {
      if (sub) { if (Math.hypot(cur[0] - start[0], cur[1] - start[1]) > 1e-6) line(start); sub.closed = true; }
      cur = start; sub = null; prevC = prevQ = null; continue;
    }
    if (sub && sub.closed) begin(cur);
    if (C === 'L') line([ox + num(), oy + num()]);
    else if (C === 'H') line([(rel ? cur[0] : 0) + num(), cur[1]]);
    else if (C === 'V') line([cur[0], (rel ? cur[1] : 0) + num()]);
    else if (C === 'C') {
      const c1 = [ox + num(), oy + num()], c2 = [ox + num(), oy + num()];
      cubic(c1, c2, [ox + num(), oy + num()]); prevC = c2; continue;
    } else if (C === 'S') {
      const c1 = prevC ? [2 * cur[0] - prevC[0], 2 * cur[1] - prevC[1]] : cur, c2 = [ox + num(), oy + num()];
      cubic(c1, c2, [ox + num(), oy + num()]); prevC = c2; continue;
    } else if (C === 'Q' || C === 'T') {
      const q = C === 'Q' ? [ox + num(), oy + num()] : prevQ ? [2 * cur[0] - prevQ[0], 2 * cur[1] - prevQ[1]] : cur;
      const e = [ox + num(), oy + num()], p0 = cur;
      cubic([p0[0] + (2 / 3) * (q[0] - p0[0]), p0[1] + (2 / 3) * (q[1] - p0[1])],
            [e[0] + (2 / 3) * (q[0] - e[0]), e[1] + (2 / 3) * (q[1] - e[1])], e);
      prevQ = q; prevC = null; continue;
    } else if (C === 'A') {
      const [rx, ry, rot] = [num(), num(), num()], fa = flag(), fs = flag();
      const e = [ox + num(), oy + num()], p0 = cur;
      let from = p0;
      for (const c of arcToCubics(p0[0], p0[1], rx, ry, rot, fa, fs, e[0], e[1])) {
        cur = from; cubic([c[0], c[1]], [c[2], c[3]], [c[4], c[5]]); from = cur;
      }
    } else { i++; }
    prevC = prevQ = null;
  }
  return subs.filter((s) => s.segs.length);
}

const SHAPE_GEOMETRY = {
  path: ['d'], circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'],
  rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], line: ['x1', 'y1', 'x2', 'y2'],
  polyline: ['points'], polygon: ['points'],
};

function shapeToPath(tag, a) {
  const n = (k, dflt = 0) => (a[k] != null ? parseFloat(a[k]) : dflt);
  if (tag === 'path') return a.d ?? '';
  if (tag === 'circle' || tag === 'ellipse') {
    const [cx, cy] = [n('cx'), n('cy')], rx = tag === 'circle' ? n('r') : n('rx'), ry = tag === 'circle' ? n('r') : n('ry');
    return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
  }
  if (tag === 'line') return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`;
  if (tag === 'polyline' || tag === 'polygon') {
    const pts = (a.points ?? '').trim().split(/[\s,]+/).map(Number);
    let d = '';
    for (let k = 0; k + 1 < pts.length; k += 2) d += `${k ? 'L' : 'M'}${pts[k]} ${pts[k + 1]}`;
    return d + (tag === 'polygon' ? 'Z' : '');
  }
  if (tag === 'rect') {
    const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')];
    let rx = n('rx', a.ry != null ? n('ry') : 0), ry = n('ry', rx);
    rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
    if (!rx || !ry) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}` +
      `A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}` +
      `V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
  }
  return '';
}

const bez = (p, t) => {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * p[k] + 3 * u * u * t * p[2 + k] + 3 * u * t * t * p[4 + k] + t * t * t * p[6 + k]);
};
const lerpPts = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Sub-cubic of p over parameter range [u0, u1] (de Casteljau). */
function cubicRange(p, u0, u1) {
  const split = (q, t) => {
    const [a, b, c, d] = [q.slice(0, 2), q.slice(2, 4), q.slice(4, 6), q.slice(6, 8)];
    const [ab, bc, cd] = [lerpPts(a, b, t), lerpPts(b, c, t), lerpPts(c, d, t)];
    const [abc, bcd] = [lerpPts(ab, bc, t), lerpPts(bc, cd, t)];
    const m = lerpPts(abc, bcd, t);
    return [[...a, ...ab, ...abc, ...m], [...m, ...bcd, ...cd, ...d]];
  };
  const right = u0 > 0 ? split(p, u0)[1] : p;
  return u1 < 1 ? split(right, (u1 - u0) / (1 - u0))[0] : right;
}

function measure(seg) {
  const N = seg.line ? 1 : 24, cum = [0], pts = [bez(seg.p, 0)];
  for (let k = 1; k <= N; k++) {
    const pt = bez(seg.p, k / N), prev = pts[k - 1];
    pts.push(pt);
    cum.push(cum[k - 1] + Math.hypot(pt[0] - prev[0], pt[1] - prev[1]));
  }
  seg.cum = cum; seg.N = N; seg.len = cum[N];
}
/** Arc length along one segment → curve parameter. */
function paramAt(seg, l) {
  const { cum, N } = seg;
  if (l <= 0) return 0;
  if (l >= seg.len) return 1;
  let k = 1;
  while (cum[k] < l) k++;
  return (k - 1 + (l - cum[k - 1]) / (cum[k] - cum[k - 1] || 1)) / N;
}

/** Path data for the slice [a, b] (arc length) of a measured subpath. */
function slicePath(segs, a, b) {
  let d = '', off = 0, first = true;
  for (const seg of segs) {
    const s0 = off; off += seg.len;
    if (seg.len < 1e-6 || off <= a || s0 >= b) continue;
    const u0 = paramAt(seg, a - s0), u1 = paramAt(seg, b - s0);
    const q = seg.line ? [...lerpPts(seg.p.slice(0, 2), seg.p.slice(6, 8), u0), 0, 0, 0, 0, ...lerpPts(seg.p.slice(0, 2), seg.p.slice(6, 8), u1)] : cubicRange(seg.p, u0, u1);
    if (first) { d += `M${fmt(q[0])} ${fmt(q[1])}`; first = false; }
    d += seg.line ? `L${fmt(q[6])} ${fmt(q[7])}` : `C${fmt(q[2])} ${fmt(q[3])} ${fmt(q[4])} ${fmt(q[5])} ${fmt(q[6])} ${fmt(q[7])}`;
  }
  return d;
}

function parseAttrs(str) {
  const attrs = {};
  for (const m of str.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) attrs[m[1]] = m[2];
  return attrs;
}

function applyPathGradient(svg, gradient, { id, direction, animation = 'none', duration = 3 }) {
  const dur = `${duration}s`;
  const M = 120;
  const flowKinds = new Set();
  const [, , vw, vh] = viewBoxOf(svg);
  const scale = Math.max(vw, vh);
  const gid = `${MARKER}-${String(id).replace(/[^\w-]+/g, '-')}`;
  const reverse = direction === 'path-reverse';
  let needsAxis = false;

  const protectedBlocks = [];
  let out = stripGradient(svg).replace(/<(defs|mask|clipPath)\b[\s\S]*?<\/\1>/g, (block) => {
    protectedBlocks.push(block);
    return `<!--fi-keep-${protectedBlocks.length - 1}-->`;
  });

  const rootEnd = out.search(/>/);
  const root = out.slice(0, rootEnd + 1);
  const rootAttrs = parseAttrs(root);
  const isPaint = (v) => v != null && v !== 'none' && !v.startsWith('url(');

  const rest = out.slice(rootEnd + 1).replace(
    /<(path|circle|ellipse|rect|line|polyline|polygon)\b([^>]*?)(\/?)>/g,
    (whole, tag, attrStr) => {
      const a = parseAttrs(attrStr);
      const stroke = a.stroke ?? rootAttrs.stroke;
      const fill = a.fill ?? rootAttrs.fill;
      const hasStroke = isPaint(stroke);
      const hasFill = isPaint(fill) || (a.fill == null && rootAttrs.fill == null);
      const subs = hasStroke ? parsePath(shapeToPath(tag, a)) : [];

      // Fills (and strokes we can't follow) take the shared axis gradient.
      const axisPaint = () => { needsAxis = true; return `url(#${gid})`; };
      if (!hasStroke || subs.length === 0) {
        const painted = { ...a };
        if (hasStroke) painted.stroke = axisPaint();
        else if (a.stroke != null && isPaint(a.stroke)) painted.stroke = axisPaint();
        if (hasFill && isPaint(fill)) painted.fill = axisPaint();
        else if (a.fill != null && isPaint(a.fill)) painted.fill = axisPaint();
        return `<${tag} ${Object.entries(painted).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`;
      }

      for (const sub of subs) sub.segs.forEach(measure);
      const keep = Object.entries(a).filter(([k]) => !(SHAPE_GEOMETRY[tag].includes(k) || k === 'stroke' || k === 'fill'));
      let body = '';
      if (hasFill && isPaint(fill) && a.fill != null) {
        const fillAttrs = Object.entries(a).filter(([k]) => k !== 'stroke' && !k.startsWith('stroke-'));
        body += `<${tag} ${fillAttrs.map(([k, v]) => `${k}="${k === 'fill' ? axisPaint() : v}"`).join(' ')} stroke="none"/>`;
      }
      for (const sub of subs) {
        const total = sub.segs.reduce((n, s) => n + s.len, 0);
        if (total < 1e-6) continue;
        const loop = sub.closed || Math.hypot(sub.segs[0].p[0] - sub.segs.at(-1).p[6], sub.segs[0].p[1] - sub.segs.at(-1).p[7]) < 1e-3;
        const bands = Math.max(6, Math.min(animation === 'flow' ? 120 : 72, Math.round((total / scale) * 140)));
        const width = total / bands;
        const ramp = (u) => {
          let t = reverse ? 1 - u : u;
          if (loop) t = 1 - Math.abs(2 * t - 1);
          return colorAt(gradient.stops, Math.min(1, Math.max(0, t)));
        };
        for (let k = 0; k < bands; k++) {
          const u0 = (k + 0.5) / bands;
          const end = k < bands - 1 ? Math.min(total, (k + 1) * width + width * 0.35) : total;
          const d = slicePath(sub.segs, k * width, end);
          if (!d) continue;
          if (animation === 'draw') {
            const a = (k / bands) * 0.6;
            const b = ((k + 1) / bands) * 0.6;
            body += `<path d="${d}" stroke="${ramp(u0)}" pathLength="1" stroke-dasharray="1 3" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" dur="${dur}" repeatCount="indefinite" keyTimes="0;${num(a)};${num(b)};1" values="1;1;0;0"/></path>`;
          } else if (animation === 'flow') {
            // One shared keyframe set per path kind; bands only differ by a negative delay.
            const kind = loop ? 'l' : 'o';
            flowKinds.add(kind);
            const delay = -(u0 / (loop ? 1 : 2)) * duration;
            body += `<path d="${d}" stroke="${ramp(u0)}" class="${gid}-f${kind}" style="animation-delay:${num(delay)}s"/>`;
          } else {
            body += `<path d="${d}" stroke="${ramp(u0)}"/>`;
          }
        }
      }
      const groupAttrs = keep.map(([k, v]) => `${k}="${v}"`).join(' ');
      const fade = animation === 'draw' ? `<animate attributeName="opacity" dur="${dur}" repeatCount="indefinite" keyTimes="0;0.85;0.95;1" values="1;1;0;0"/>` : '';
      return `<g ${groupAttrs ? groupAttrs + ' ' : ''}fill="none">${body}${fade}</g>`;
    }
  );

  let flowCss = '';
  for (const kind of flowKinds) {
    const period = kind === 'l' ? 1 : 2;
    const frames = [];
    for (let j = 0; j <= M; j++) {
      const x = (j / M) * period;
      const t = kind === 'l' ? 1 - Math.abs(2 * x - 1) : 1 - Math.abs(x - 1);
      frames.push(`${num((j / M) * 100)}%{stroke:${colorAt(gradient.stops, Math.min(1, Math.max(0, reverse ? 1 - t : t)))}}`);
    }
    flowCss += `@keyframes ${gid}-k${kind}{${frames.join('')}}.${gid}-f${kind}{animation:${gid}-k${kind} ${duration}s linear infinite}`;
  }
  let result = root + rest;
  const flowDefs = flowCss ? `<defs data-${MARKER}="1"><style>${flowCss}</style></defs>` : '';
  if (flowDefs) result = root + flowDefs + rest;
  if (needsAxis) {
    const [x, y, w, h] = viewBoxOf(svg);
    const stops = gradient.stops.map((s) => `<stop offset="${s.offset}" stop-color="${s.color}"/>`).join('');
    const defs = `<defs data-${MARKER}="1"><linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${num(x)}" y1="${num(y + h)}" x2="${num(x + w)}" y2="${num(y)}">${stops}</linearGradient></defs>`;
    result = root + flowDefs + defs + rest;
  }
  return result.replace(/<!--fi-keep-(\d+)-->/g, (_, i) => protectedBlocks[+i]);
}

/** Paint a product icon's source SVG with a brand gradient. */
export function applyGradient(svg, gradient, { id = 'icon', direction = 'path', animation = 'none', duration = 3 } = {}) {
  if (!gradient) return svg;
  if (direction === 'freeform' && gradient.corners) return applyFreeformGradient(svg, gradient, { id });
  return isPathMode(direction)
    ? applyPathGradient(svg, gradient, { id, direction, animation, duration })
    : applyAxisGradient(svg, gradient, { id, direction });
}

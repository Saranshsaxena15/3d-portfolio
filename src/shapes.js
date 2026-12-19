import { wealth, wiki, campus } from './data.js';

// Every shape is a list of [weight, fn]. fn returns [x, y, z, tint].
// Shapes fit in a box about 6 wide and 4.5 high.
// Tints are slots in each section's palette: main colour, highlight, second tone.
const INK = 0, RED = 1, WHITE = 2;

let seed = 7;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a, b) => a + (b - a) * rnd();
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd());

function build(parts, n) {
  const out = new Float32Array(n * 4);
  const total = parts.reduce((s, p) => s + p[0], 0);
  let k = 0, sum = 0;
  parts.forEach(([w, fn], i) => {
    sum += w;
    const end = i === parts.length - 1 ? n : Math.round((sum / total) * n);
    for (; k < end; k++) out.set(fn(), k * 4);
  });
  // Shuffle so points cross over when shapes change.
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    for (let c = 0; c < 4; c++) {
      const t = out[i * 4 + c];
      out[i * 4 + c] = out[j * 4 + c];
      out[j * 4 + c] = t;
    }
  }
  return out;
}

const line = (a, b, tint = INK, r = 0.02) => () => {
  const t = rnd();
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t + gauss() * r).concat(tint);
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ball = (c, r, tint) => () => {
  const z = between(-1, 1), a = rnd() * 6.2832, s = Math.sqrt(1 - z * z);
  return [c[0] + r * s * Math.cos(a), c[1] + r * z, c[2] + r * s * Math.sin(a), tint];
};
// Box surface, with extra points on the edges so it reads as a solid block.
const box = (c, s, tint) => () => {
  const p = [between(-0.5, 0.5), between(-0.5, 0.5), between(-0.5, 0.5)];
  const i = Math.floor(rnd() * 3);
  p[i] = rnd() < 0.5 ? -0.5 : 0.5;
  if (rnd() < 0.45) p[(i + 1) % 3] = rnd() < 0.5 ? -0.5 : 0.5;
  return [c[0] + p[0] * s[0], c[1] + p[1] * s[1], c[2] + p[2] * s[2], tint];
};

// tall stretches the letters so they fill the space.
function word(lines, depth, tall) {
  const W = 1200, H = 260 * lines.length;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.font = '800 230px "Archivo Variable", Archivo, Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((text, i) => {
    // Every line is set to the same width.
    const k = 1160 / g.measureText(text).width;
    g.setTransform(k, 0, 0, 1.1, W / 2, 260 * i + 138);
    g.fillText(text, 0, 0);
  });
  const d = g.getImageData(0, 0, W, H).data;
  const on = (x, y) => d[(y * W + x) * 4 + 3] > 128;
  const fill = [], edge = [];
  for (let y = 4; y < H - 4; y += 2) for (let x = 4; x < W - 4; x += 2) {
    if (!on(x, y)) continue;
    (on(x - 4, y) && on(x + 4, y) && on(x, y - 4) && on(x, y + 4) ? fill : edge).push([x, y]);
  }
  const scale = 6 / W;
  const at = (list, z, tint) => {
    const [x, y] = list[Math.floor(rnd() * list.length)];
    return [(x - W / 2 + between(-1, 1)) * scale, (H / 2 - y + between(-1, 1)) * scale * tall, z, tint];
  };
  return [
    [5, () => at(fill, depth / 2, INK)],
    [2, () => at(edge, depth / 2, INK)],
    [4, () => at(edge, between(-depth / 2, depth / 2), rnd() < 0.5 ? WHITE : RED)],
  ];
}

// hit: the page that has been pulled out, if any
export const pageAt = (i, hit) => [i === hit ? 1.25 : -0.5, -1.6 + i * 0.4, 0];
function docs(hitPage) {
  const parts = [];
  for (let i = 0; i < 9; i++) {
    const hit = i === hitPage;
    const [x, y] = pageAt(i, hitPage);
    parts.push([hit ? 3 : 1.5, () => {
      let u = between(-0.5, 0.5), v = between(-0.5, 0.5);
      if (rnd() < 0.55) {
        if (rnd() < 0.5) u = rnd() < 0.5 ? -0.5 : 0.5;
        else v = rnd() < 0.5 ? -0.5 : 0.5;
      }
      return [x + u * 2.5, y, v * 3, INK];
    }]);
    // Lines of text on each page
    parts.push([hit ? 3 : 1, () => {
      const row = Math.floor(rnd() * 9);
      const len = [0.9, 0.8, 0.95, 0.5, 0.9, 0.85, 0.92, 0.7, 0.4][row];
      return [x - 1 + rnd() * 2 * len, y + 0.03, -1.15 + row * 0.28, hit ? RED : WHITE];
    }]);
  }
  return parts;
}

export const FACE_SPOTS = [
  ['Left eye', -0.55, 0.37, 0.5], ['Right eye', 0.55, 0.37, 0.5], ['Forehead', 0, 1.25, 0.6], ['Mouth', 0, -0.96, 0.8],
];
// spot: which part is tampered with. open: the fake has been found and comes apart.
// night: drawn with light on black instead of ink on colour.
function face({ spot, open, night }) {
  const [, sx, sy] = FACE_SPOTS[spot];
  const g = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
  const depth = (x, y) => {
    const ax = Math.abs(x);
    const w = y < 0 ? 1.45 - 0.1 * y * y : 1.45;
    const r = 1 - (x / w) ** 2 - (y / 2.15) ** 2;
    if (r <= 0) return null;
    let z = 1.45 * Math.sqrt(r);
    z += 0.5 * g(x, y, 0, -0.28, 0.24, 0.26) + 0.3 * g(x, y, 0, 0.2, 0.15, 0.5);
    z -= 0.3 * g(ax, y, 0.55, 0.38, 0.32, 0.2);
    z += 0.13 * g(ax, y, 0.55, 0.36, 0.17, 0.1) + 0.14 * g(ax, y, 0.55, 0.72, 0.42, 0.12);
    z += 0.17 * g(x, y, 0, -0.86, 0.4, 0.09) + 0.17 * g(x, y, 0, -1.07, 0.34, 0.1) - 0.12 * g(x, y, 0, -0.965, 0.42, 0.035);
    z += 0.16 * g(x, y, 0, -1.62, 0.36, 0.24) + 0.08 * g(ax, y, 0.85, -0.2, 0.35, 0.4);
    return z;
  };
  return [[1, () => {
    for (;;) {
      const x = between(-1.5, 1.5);
      // Scan lines make the relief readable.
      const y = rnd() < 0.8 ? -2.1 + Math.floor(rnd() * 62) * 0.068 : between(-2.1, 2.1);
      const z = depth(x, y);
      if (z === null) continue;
      const ax = Math.abs(x);
      // Stipple shading: light from the upper left, more ink where it falls away.
      const e = 0.03, zx = depth(x + e, y) ?? z, zy = depth(x, y + e) ?? z;
      const nx = (z - zx) / e, ny = (z - zy) / e;
      const light = (-0.55 * nx + 0.5 * ny + 0.67) / Math.hypot(nx, ny, 1);
      const pupil = g(ax, y, 0.55, 0.37, 0.12, 0.1), lips = g(x, y, 0, -0.965, 0.42, 0.035), brow = g(ax, y, 0.57, 0.74, 0.34, 0.06);
      const ink = 0.05 + 0.95 * Math.max(0, 0.95 - light) ** 1.3 + pupil + lips + 0.8 * brow;
      if (night) {
        const glow = 0.03 + 0.97 * Math.max(0, light - 0.1) ** 1.7 - 0.9 * pupil - 0.8 * lips - 0.5 * brow;
        if (rnd() > glow) continue;
      }
      const lit = light > 0.93 && rnd() < 0.3;
      if (!night && !lit && rnd() > ink) continue;
      const p = [x, y, z - 0.7, lit ? WHITE : INK];
      const near = g(x, y, sx, sy, open ? 1.1 : 0.3, open ? 1.1 : 0.22);
      if (open && rnd() < 1.3 * g(x, y, sx, sy, 0.5, 0.4)) p[3] = RED;
      // Tampered skin sits in small tiles that don't quite line up.
      const cx = Math.floor(x / 0.2), cy = Math.floor(y / 0.2);
      const h = Math.abs(Math.sin(cx * 12.9 + cy * 78.2) * 43758.5) % 1;
      const push = near * (open ? 1.5 * h : 0.22);
      p[0] += push * (open ? Math.sign(x - sx || 1) * 0.8 : h - 0.2);
      p[1] += push * (h - 0.5);
      p[2] += push * 0.9;
      return p;
    }
  }]];
}

const floor = -1.9;
export const marketAt = (i) => [-3 + (6 * i) / (wealth.nifty.length - 1), floor + wealth.nifty[i] * 1.15, 1.3];
function curves() {
  const ridge = (data, z, tint) => {
    const top = (t) => {
      const f = t * (data.length - 1), i = Math.min(data.length - 2, Math.floor(f));
      return floor + (data[i] + (data[i + 1] - data[i]) * (f - i)) * 1.15;
    };
    return [
      [3, () => { const t = rnd(); return [-3 + 6 * t, top(t) + gauss() * 0.015, z + between(-0.3, 0.3), tint]; }],
      [2.4, () => { const t = Math.round(rnd() * 70) / 70; return [-3 + 6 * t, between(floor, top(t)), z + 0.3, tint]; }],
    ];
  };
  return [...ridge(wealth.nifty, 1.3, INK), ...ridge(wealth.hrp, 0, WHITE), ...ridge(wealth.tilt, -1.3, RED)];
}

export const SPLIT = [10, 2, 8];
export const columnTop = (c, n) => [(c - 1) * 2, -2 + n * 0.36, 0];
function slices(now) {
  const parts = [];
  const block = (x, i, tint) => box([x, -2 + i * 0.36, 0], [1.25, 0.27, 1.25], tint);
  now.forEach((n, c) => {
    // Blocks above the starting split are highlighted.
    for (let i = 0; i < n; i++) parts.push([1, block((c - 1) * 2, i, i >= SPLIT[c] ? RED : c === 1 ? WHITE : INK)]);
  });
  return parts;
}

// Walls traced from the app's floor plan, in its own pixel coordinates.
const ROOMS = [
  [132, 88, 246, 204], [132, 204, 246, 306], [132, 306, 246, 377], [132, 377, 246, 447], [132, 447, 246, 505], [132, 505, 246, 575], [132, 575, 246, 645], [174, 645, 246, 735],
  [246, 88, 310, 204], [310, 88, 420, 224], [310, 224, 420, 316], [310, 316, 420, 408], [310, 408, 420, 505], [420, 430, 604, 560],
  [246, 668, 315, 776], [315, 668, 384, 776], [384, 668, 425, 776], [425, 668, 464, 776], [464, 668, 534, 776], [534, 668, 604, 776],
  [604, 88, 766, 592], [604, 592, 716, 680], [604, 680, 716, 764],
];
export const nodeAt = (id, h = 0.55) => px(campus.nodes[id], h);
const px = ([x, y], h = 0) => [(x - 449) * 0.0082, h, (y - 432) * 0.0082];

export function findRoute(goal, start = 'entrance_top') {
  const { nodes, edges } = campus;
  const d = { [start]: 0 }, prev = {}, open = new Set([start]);
  while (open.size) {
    let cur = null;
    for (const id of open) if (cur === null || d[id] < d[cur]) cur = id;
    if (cur === goal) break;
    open.delete(cur);
    for (const [a, b] of edges) {
      const next = a === cur ? b : b === cur ? a : null;
      if (!next) continue;
      const nd = d[cur] + Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
      if (nd < (d[next] ?? Infinity)) { d[next] = nd; prev[next] = cur; open.add(next); }
    }
  }
  const path = [goal];
  while (prev[path[0]]) path.unshift(prev[path[0]]);
  return { path, length: d[goal] };
}

function campusMap({ goal, route }) {
  const parts = [], wall = 0.42;
  for (const [x0, y0, x1, y1] of ROOMS) {
    const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    for (let i = 0; i < 4; i++) {
      const a = px(c[i]), b = px(c[(i + 1) % 4]);
      parts.push([dist(a, b) * 1.1, () => {
        const t = rnd();
        return [a[0] + (b[0] - a[0]) * t, (Math.floor(rnd() * 4) / 3) * wall, a[2] + (b[2] - a[2]) * t, INK];
      }]);
    }
  }
  for (const [a, b] of campus.edges) {
    const p = px(campus.nodes[a], 0.02), q = px(campus.nodes[b], 0.02);
    parts.push([dist(p, q) * 0.5, line(p, q, WHITE, 0.012)]);
  }
  const { path } = findRoute(goal);
  for (let i = 1; route && i < path.length; i++) {
    const p = px(campus.nodes[path[i - 1]], 0.55), q = px(campus.nodes[path[i]], 0.55);
    parts.push([dist(p, q) * 4, line(p, q, RED, 0.03)]);
  }
  for (const id of route ? [path[0], goal] : [goal]) {
    const p = px(campus.nodes[id], 0.55), q = px(campus.nodes[id], 1.2);
    parts.push([1.2, line(p, q, RED, 0.015)], [2.6, ball(q, 0.17, RED)]);
  }
  return parts;
}

const deck = -0.75;
export const SENSORS = [-3, -1.5, 0, 1.5, 3].map((x, i) => [x, deck + 0.14, i % 2 ? 0.32 : -0.32]);
function bridge() {
  const parts = [];
  const cable = (x) => {
    const t = Math.abs(x);
    return t < 1.8 ? deck + 0.25 + 2.1 * (t / 1.8) ** 2 : deck + 2.35 * Math.max(0, 1 - (t - 1.8) / 1.7);
  };
  parts.push([7, () => [between(-3.5, 3.5), deck - (rnd() < 0.3 ? 0.14 : 0), rnd() < 0.5 ? (rnd() < 0.5 ? -0.6 : 0.6) : between(-0.6, 0.6), INK]]);
  for (const z of [-0.6, 0.6]) {
    parts.push([2.6, () => { const x = between(-3.5, 3.5); return [x, cable(x) + gauss() * 0.012, z + gauss() * 0.012, INK]; }]);
    parts.push([2.4, () => { const x = Math.round(between(-17, 17)) * 0.2; return [x, between(deck, cable(x)), z, WHITE]; }]);
    for (const x of [-1.8, 1.8]) parts.push([1.8, box([x, 0.02, z], [0.2, 3.2, 0.2], INK)]);
  }
  for (const x of [-1.8, 1.8]) parts.push([0.5, box([x, 1.2, 0], [0.16, 0.16, 1.2], INK)]);
  // Water
  parts.push([2.6, () => {
    const x = between(-3.5, 3.5), z = Math.round(between(-7, 7)) * 0.22;
    return [x, -1.75 + 0.06 * Math.sin(x * 3 + z * 2), z, WHITE];
  }]);
  SENSORS.forEach((c, i) => {
    parts.push([0.75, ball(c, 0.12, RED)]);
    if (!i) return;
    const a = SENSORS[i - 1];
    parts.push([0.5, () => {
      const t = rnd();
      return [a[0] + (c[0] - a[0]) * t, a[1] + Math.sin(t * Math.PI) * 0.55, a[2] + (c[2] - a[2]) * t, RED];
    }]);
  });
  return parts;
}

// Largest cluster in the middle, the rest on a spiral. Volume follows the number of edits.
const bubbleAt = (i) => {
  const a = i * 2.4, R = i ? 0.95 + 0.3 * Math.sqrt(i) : 0;
  return [R * Math.cos(a), i ? Math.sin(i * 1.7) * 0.9 : 0, R * Math.sin(a)];
};
const clusters = () => wiki.map((n, i) => {
  const r = 0.083 * Math.cbrt(n);
  return [r * r + 0.004, ball(bubbleAt(i), r, i === 0 ? RED : i % 4 === 1 ? WHITE : INK)];
});
// One bubble near each corner, for the odd-one-out labels
export const CORNERS = [[-2, 0.9, 0.3], [2, 0.9, 0.3], [-2, -0.9, 0.3], [2, -0.9, 0.3]].map((c) => wiki.map((_, i) => bubbleAt(i)).sort((a, b) => dist(a, c) - dist(b, c))[0]);

const LAYERS = [4, 7, 9, 7, 3].map((n, l) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 6.2832 + l * 0.5, r = 0.35 + n * 0.16;
  return [-2.7 + l * 1.35, r * Math.cos(a), r * Math.sin(a)];
}));
// One neuron per layer, alternating high and low
export const NEURONS = LAYERS.map((nodes, l) => [...nodes].sort((a, b) => (l % 2 ? a[1] - b[1] : b[1] - a[1]))[0]);
function net() {
  const parts = [];
  LAYERS.forEach((nodes, l) => nodes.forEach((p, i) => {
    parts.push([1.5, ball(p, 0.17, l === 4 ? RED : l === 0 ? WHITE : INK)]);
    (LAYERS[l + 1] || []).forEach((q, j) => parts.push([0.22, line(p, q, (i + j) % 6 === 0 ? RED : INK, 0.004)]));
  }));
  return parts;
}

// rot: resting angle. sway: how far it turns by itself.
export const VIEWS = {
  name: { rot: [0.1, -0.36], sway: 0.2 },
  docs: { rot: [0.5, -0.6], sway: 0.22 },
  face: { rot: [0.02, -0.22], sway: 0.3 },
  wealth: { rot: [0.24, -0.42], sway: 0.16 },
  slices: { rot: [0.34, -0.55], sway: 0.25 },
  campus: { rot: [0.9, -0.28], sway: 0.16 },
  bridge: { rot: [0.22, -0.5], sway: 0.25 },
  clusters: { rot: [0.35, 0], sway: 0.3 },
  net: { rot: [0.15, -0.5], sway: 0.35 },
  hello: { rot: [0.1, -0.36], sway: 0.2 },
};

export const FIRST_ROOM = 'library_door';
const MAKE = {
  name: () => word(['SARANSH', 'SAXENA'], 0.8, 1.6),
  hello: () => word(['SAY', 'HELLO'], 0.8, 1.6),
  campus: campusMap, docs, face, wealth: curves, slices, bridge, clusters, net,
};
export const makeShape = (name, n, arg) => build(MAKE[name](arg), n);

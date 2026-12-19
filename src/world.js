import {
  Scene, Group, Mesh, InstancedMesh, Object3D, Color, Vector2, Vector3, CatmullRomCurve3, Points, BufferGeometry, Float32BufferAttribute, PointsMaterial,
  MeshLambertMaterial, MeshBasicMaterial, BoxGeometry, SphereGeometry, CylinderGeometry, TorusGeometry, TubeGeometry, LatheGeometry,
  HemisphereLight, DirectionalLight, Fog, DoubleSide,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { Font } from 'three/addons/loaders/FontLoader.js';
import archivo from './letters.json'; // the few Archivo capitals used in 3D
import { wealth, wiki, campus } from './data.js';

export const GAP = 14; // distance between stops
const TILE = 0.7;
const INK = '#0a0a0a', WHITE = '#ffffff', PINK = '#ffbfd9', LILAC = '#c9b6ff', BLUE = '#b5d9ff', CORAL = '#ff9c92', MINT = '#b6efca';

const paints = {};
const paint = (c) => (paints[c] ??= new MeshLambertMaterial({ color: c }));
const add = (g, geo, color, x = 0, y = 0, z = 0) => {
  const m = new Mesh(geo, paint(color));
  m.position.set(x, y, z);
  g.add(m);
  return m;
};
const block = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const ball = (r) => new SphereGeometry(r, 24, 18);
const curve = (points) => new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'catmullrom', 0.05);
const tube = (points, r, g, color) => add(g, new TubeGeometry(curve(points), points.length * 12, r, 8), color);

// Many copies of one shape. items: { at, size, color }
const dummy = new Object3D();
const pose = (mesh, i, at, size = [1, 1, 1]) => {
  dummy.position.set(...at);
  dummy.scale.set(...size);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
};
function many(g, geo, items) {
  const mesh = new InstancedMesh(geo, new MeshLambertMaterial(), items.length), c = new Color();
  mesh.frustumCulled = false;
  items.forEach((it, i) => { pose(mesh, i, it.at, it.size); mesh.setColorAt(i, c.set(it.color)); });
  g.add(mesh);
  return mesh;
}

const font = new Font(archivo);
function letters(g, text, width, y, color, side) {
  const geo = new TextGeometry(text, { font, size: 1, depth: 0.5, curveSegments: 8, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 2 });
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox, k = width / (max.x - min.x);
  geo.translate(-(min.x + max.x) / 2, -min.y, 0);
  geo.scale(k, k * 1.15, 1.2);
  const m = new Mesh(geo, [paint(color), paint(side)]);
  m.position.y = y;
  g.add(m);
}

/* One model per stop. A builder returns a tick function if the model moves. */
const build = {
  top(g) {
    letters(g, 'SAXENA', 6.6, 1.45, LILAC, PINK);
    letters(g, 'SARANSH', 6.6, 3.2, LILAC, PINK);
  },

  // A stack of documents, with the right page lifted out
  bosch(g) {
    for (let i = 0; i < 9; i++) {
      const m = add(g, block(3, 0.3, 2.2), i % 3 === 1 ? WHITE : i % 3 ? BLUE : '#86b9f2', -1.2, 0.2 + i * 0.36, 0);
      m.rotation.y = Math.sin(i * 2.3) * 0.22;
    }
    const page = new Group();
    add(page, block(2, 2.7, 0.1), WHITE);
    [1.4, 1.1, 1.5, 0.9, 1.3].forEach((w, i) => add(page, block(w, 0.13, 0.05, 0.02), i === 2 ? CORAL : INK, w / 2 - 0.75, 0.85 - i * 0.4, 0.07));
    page.position.set(1.9, 2.4, 0.8);
    g.add(page);
    const lens = new Group();
    add(lens, new TorusGeometry(0.55, 0.1, 12, 36), '#86b9f2');
    add(lens, new CylinderGeometry(0.09, 0.09, 0.9), '#86b9f2', 0, -1.05, 0);
    lens.rotation.z = 0.7;
    g.add(lens);
    return (t) => {
      page.position.y = 2.4 + Math.sin(t * 1.4) * 0.12;
      lens.position.set(2.1 + Math.sin(t * 0.9) * 0.5, 2.3 + Math.cos(t * 0.9) * 0.4, 1.25);
    };
  },

  // A face in blocks. One half is real, the other is drifting apart.
  deepfake(g) {
    const bump = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
    const s = 0.2, items = [];
    for (let i = -8; i < 8; i++) for (let j = -11; j < 11; j++) {
      const x = (i + 0.5) * s, y = (j + 0.5) * s, ax = Math.abs(x);
      const r = 1 - (x / (y < 0 ? 1.5 - 0.1 * y * y : 1.5)) ** 2 - (y / 2.15) ** 2;
      if (r <= 0.02) continue;
      const z = 1.2 * Math.sqrt(r) + 0.5 * bump(x, y, 0, -0.25, 0.22, 0.35) + 0.2 * bump(ax, y, 0.55, 0.8, 0.5, 0.12) - 0.2 * bump(ax, y, 0.5, 0.4, 0.35, 0.2);
      const eye = ax > 0.2 && ax < 0.8 && y > 0.2 && y < 0.6, mouth = ax < 0.6 && y > -1.2 && y < -0.95;
      const loose = x > 0 ? Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758.5) % 1 : 0;
      const color = eye ? (ax > 0.4 && ax < 0.6 ? INK : WHITE) : mouth ? '#e5679a' : loose > 0.6 ? LILAC : loose > 0.45 ? WHITE : PINK;
      items.push({ at: [x, y + 2.35, z / 2], size: [s * 0.94, s * 0.94, z + 0.2], color, loose: Math.max(0, loose - 0.35) * (x + 0.3) });
    }
    const mesh = many(g, new BoxGeometry(1, 1, 1), items);
    g.rotation.y = -0.3;
    return (t) => {
      const push = 0.6 + 0.4 * Math.sin(t * 1.1);
      items.forEach(({ at, size, loose }, i) => {
        if (loose) pose(mesh, i, [at[0] + loose * push * 1.3, at[1] + loose * push * 0.3, at[2] + loose * push * 0.8], size);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
  },

  // Real backtest growth. Front to back: NIFTY 50, risk parity, simple tilt.
  portfolio(g) {
    const items = [];
    [[wealth.nifty, WHITE, 1], [wealth.hrp, '#7fd3a0', 0], [wealth.tilt, PINK, -1]].forEach(([data, color, z]) => {
      for (let i = 0; i < 22; i++) {
        const h = data[Math.round((i / 21) * (data.length - 1))] * 1.15;
        items.push({ at: [-3.3 + i * 0.315, h / 2, z * 0.95], size: [0.25, h, 0.6], color });
      }
    });
    many(g, new BoxGeometry(1, 1, 1), items);
    g.rotation.y = -0.18;
  },

  // Radio blocks per slice (12 video, 2 sensors, 6 cars) beside a mast
  slicing(g) {
    const items = [];
    [[-1, 12, '#ffcdb0'], [0.7, 2, WHITE], [2.4, 6, LILAC]].forEach(([x, n, color]) => {
      for (let i = 0; i < n; i++) items.push({ at: [x, 0.2 + i * 0.35, 0], color });
    });
    many(g, block(1.3, 0.3, 1.3), items);
    add(g, new CylinderGeometry(0.06, 0.2, 4.2), WHITE, -3, 2.1, 0);
    add(g, ball(0.2), CORAL, -3, 4.3, 0);
    const waves = [0, 1, 2].map(() => {
      const m = new Mesh(new TorusGeometry(1, 0.035, 8, 48), new MeshBasicMaterial({ color: '#ffcdb0', transparent: true }));
      m.position.set(-3, 4.3, 0);
      g.add(m);
      return m;
    });
    return (t) => waves.forEach((m, i) => {
      const k = (t * 0.45 + i / 3) % 1;
      m.scale.setScalar(0.25 + k * 1.1);
      m.material.opacity = 1 - k;
    });
  },

  // The app's floor plan, tipped up like a map on a table
  indoor(g) {
    const map = new Group(), k = 0.0098, items = [];
    const at = ([x, y], h = 0) => [(x - 449) * k, h, (y - 432) * k];
    add(map, block(6.8, 0.16, 7.2), '#8f9fe8', 0, -0.1, 0);
    for (const [x0, y0, x1, y1] of ROOMS) {
      const [a, , b] = at([x0, y0]), [c, , d] = at([x1, y1]);
      for (const z of [b, d]) items.push({ at: [(a + c) / 2, 0.17, z], size: [c - a + 0.07, 0.36, 0.07], color: WHITE });
      for (const x of [a, c]) items.push({ at: [x, 0.17, (b + d) / 2], size: [0.07, 0.36, d - b], color: WHITE });
    }
    many(map, new BoxGeometry(1, 1, 1), items);
    const path = findRoute('library_door').map((id) => at(campus.nodes[id], 0.5));
    tube(path, 0.07, map, CORAL);
    const pin = new Group();
    add(pin, ball(0.24), CORAL, 0, 0.85, 0);
    add(pin, new CylinderGeometry(0.03, 0.03, 0.7), CORAL, 0, 0.4, 0);
    pin.position.set(...path.at(-1));
    map.add(pin);
    const dot = add(map, ball(0.17), INK), line = curve(path);
    map.rotation.x = 0.85;
    map.scale.setScalar(0.78);
    map.position.set(0, 2.4, -0.2);
    g.add(map);
    return (t) => {
      dot.position.copy(line.getPointAt((t * 0.16) % 1));
      pin.scale.setScalar(1 + 0.12 * Math.sin(t * 4));
    };
  },

  // The path runs straight over this one.
  aegis(g) {
    const cable = (x) => { const t = Math.abs(x); return t < 2.2 ? 0.6 + 2.6 * (t / 2.2) ** 2 : 3.2 * Math.max(0, 1 - (t - 2.2) / 2); };
    add(g, block(8.4, 0.16, 1.9), '#6fc9c4', 0, -0.16, 0);
    const hangers = [];
    for (const z of [-0.95, 0.95]) {
      tube(Array.from({ length: 43 }, (_, i) => [-4.2 + i * 0.2, cable(-4.2 + i * 0.2), z]), 0.045, g, WHITE);
      for (let x = -3.8; x < 3.9; x += 0.4) hangers.push({ at: [x, cable(x) / 2, z], size: [0.025, cable(x), 0.025], color: '#aeeae6' });
      for (const x of [-2.2, 2.2]) add(g, block(0.22, 3.5, 0.22), '#aeeae6', x, 1.6, z);
    }
    many(g, new BoxGeometry(1, 1, 1), hangers);
    for (const x of [-2.2, 2.2]) add(g, block(0.18, 0.18, 1.9), '#aeeae6', x, 3.1, 0);
    const lamps = [-3.4, -1.1, 0, 1.1, 3.4].map((x) => add(g, ball(0.13), CORAL, x, 0.02, 0.99));
    return (t) => lamps.forEach((m, i) => m.scale.setScalar(1 + 0.5 * Math.max(0, Math.sin(t * 3 - i * 0.9))));
  },

  // WikiInsight's 40 largest clusters, sized by number of edits
  more(g) {
    const colors = ['#cdeeb8', WHITE, LILAC, PINK, BLUE], placed = [];
    wiki.slice(0, 40).forEach((n, i) => {
      const r = 0.1 * Math.cbrt(n);
      // Walk outwards on a spiral until there is room.
      for (let a = 0; ; a += 0.25) {
        const x = Math.cos(a) * a * 0.1, y = Math.sin(a) * a * 0.065;
        if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + r + 0.05)) continue;
        placed.push({ x, y, r, at: [x, y, 0], size: [r, r, r], color: colors[i % 5] });
        break;
      }
    });
    const bubbles = new Group(), size = 0.82, low = Math.min(...placed.map((p) => p.y - p.r));
    many(bubbles, ball(1), placed);
    bubbles.scale.setScalar(size);
    g.add(bubbles);
    return (t) => {
      bubbles.rotation.y = Math.sin(t * 0.5) * 0.35;
      bubbles.position.y = 0.35 - low * size + Math.sin(t) * 0.08;
    };
  },

  // Books, a graduation cap and a trophy
  about(g) {
    [[CORAL, 3.1], [WHITE, 2.8], ['#ffbdb5', 2.9]].forEach(([c, w], i) => { add(g, block(w, 0.46, 2.1), c, -1.4, 0.28 + i * 0.5, 0).rotation.y = i * 0.14 - 0.1; });
    const cap = new Group();
    add(cap, new CylinderGeometry(0.72, 0.8, 0.62, 32), '#8f7be0');
    add(cap, block(2.3, 0.12, 2.3), LILAC, 0, 0.38, 0).rotation.y = Math.PI / 4;
    add(cap, ball(0.11), CORAL, 0, 0.48, 0);
    add(cap, new CylinderGeometry(0.03, 0.03, 0.9), CORAL, 1.15, 0, 0.45);
    add(cap, ball(0.12), CORAL, 1.15, -0.5, 0.45);
    cap.rotation.x = 0.22;
    g.add(cap);
    const cup = new Group();
    const shape = [[0, 0], [0.62, 0], [0.62, 0.22], [0.2, 0.36], [0.14, 0.95], [0.5, 1.25], [0.85, 1.9], [0.9, 2.5], [0.82, 2.5], [0.72, 1.9], [0, 1.4]];
    cup.add(new Mesh(new LatheGeometry(shape.map((p) => new Vector2(...p)), 40), new MeshLambertMaterial({ color: '#ffbdb5', side: DoubleSide })));
    for (const s of [-1, 1]) add(cup, new TorusGeometry(0.4, 0.08, 10, 28), '#ffbdb5', s * 0.98, 1.95, 0);
    cup.position.set(2.1, 0.05, 0);
    g.add(cup);
    return (t) => {
      cap.position.set(-1.4, 2.2 + Math.abs(Math.sin(t * 1.3)) * 0.2, 0);
      cup.rotation.y = Math.sin(t * 0.8) * 0.5;
    };
  },

  contact(g) {
    letters(g, 'HELLO', 6.2, 1.45, LILAC, PINK);
    const mail = new Group();
    add(mail, block(1.5, 1, 0.12), WHITE);
    for (const s of [-1, 1]) add(mail, block(0.94, 0.07, 0.06, 0.02), '#8f7be0', s * 0.36, 0.17, 0.08).rotation.z = s * 0.62;
    g.add(mail);
    return (t) => {
      mail.position.set(Math.sin(t * 0.6) * 1.8, 4.3 + Math.sin(t * 1.7) * 0.2, 0.3);
      mail.rotation.z = Math.sin(t * 1.2) * 0.15;
    };
  },
};

// Walls traced from the app's floor plan, in its own pixel coordinates.
const ROOMS = [
  [132, 88, 246, 204], [132, 204, 246, 306], [132, 306, 246, 377], [132, 377, 246, 447], [132, 447, 246, 505], [132, 505, 246, 575], [132, 575, 246, 645], [174, 645, 246, 735],
  [246, 88, 310, 204], [310, 88, 420, 224], [310, 224, 420, 316], [310, 316, 420, 408], [310, 408, 420, 505], [420, 430, 604, 560],
  [246, 668, 315, 776], [315, 668, 384, 776], [384, 668, 425, 776], [425, 668, 464, 776], [464, 668, 534, 776], [534, 668, 604, 776],
  [604, 88, 766, 592], [604, 592, 716, 680], [604, 680, 716, 764],
];

function findRoute(goal, start = 'entrance_top') {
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
  return path;
}

// The path is straight at every stop and swings out between them.
export function pathZ(x) {
  const i = Math.floor(x / GAP), u = Math.min(1, Math.max(0, (x - i * GAP - 4.5) / (GAP - 9)));
  return Math.sin(u * Math.PI) ** 2 * (i % 2 ? -1.3 : 1.3);
}

function robot() {
  const group = new Group(), body = new Group(), head = new Group(), limbs = [];
  group.add(body);
  add(body, block(0.62, 0.56, 0.46, 0.16), LILAC, 0, 0.66, 0);
  add(body, block(0.26, 0.2, 0.05, 0.04), PINK, 0, 0.68, 0.23);
  head.position.y = 1.24;
  add(head, block(0.8, 0.6, 0.6, 0.2), WHITE);
  add(head, block(0.62, 0.38, 0.06, 0.12), INK, 0, 0, 0.29);
  const eyes = [-0.14, 0.14].map((x) => add(head, ball(0.06), MINT, x, 0.01, 0.32));
  add(head, new CylinderGeometry(0.025, 0.025, 0.24), WHITE, 0, 0.4, 0);
  add(head, ball(0.08), CORAL, 0, 0.55, 0);
  for (const x of [-0.43, 0.43]) add(head, ball(0.1), PINK, x, 0, 0);
  body.add(head);
  // Left leg, right leg, left arm, right arm
  for (const [x, y, size, color] of [[-0.17, 0.42, [0.2, 0.42, 0.24], WHITE], [0.17, 0.42, [0.2, 0.42, 0.24], WHITE], [-0.4, 0.86, [0.15, 0.42, 0.17], PINK], [0.4, 0.86, [0.15, 0.42, 0.17], PINK]]) {
    const joint = new Group();
    joint.position.set(x, y, 0);
    add(joint, block(...size, 0.07), color, 0, -size[1] / 2, 0);
    group.add(joint);
    limbs.push(joint);
  }
  return { group, body, head, eyes, limbs };
}

export function makeWorld(ids, colors) {
  const scene = new Scene();
  scene.background = new Color(INK);
  scene.fog = new Fog(INK, 18, 36);
  scene.add(new HemisphereLight('#ffffff', '#8a86a0', 2));
  const sun = new DirectionalLight('#ffffff', 1.7);
  sun.position.set(-4, 7, 9);
  scene.add(sun);
  const end = (ids.length - 1) * GAP;

  // Faint dots on the floor, so walking has something to move against
  const dots = [];
  for (let x = -14; x <= end + 14; x += 1.4) for (let z = -16; z <= 5; z += 1.4) dots.push(x, -0.3, z);
  scene.add(new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(dots, 3)), new PointsMaterial({ color: '#5a5866', size: 0.06 })));

  const stops = ids.map((id, i) => {
    const group = new Group(), inner = new Group();
    group.position.set(i * GAP, 0, id === 'aegis' ? 0 : -3.4);
    const tick = build[id](inner);
    group.add(inner);
    scene.add(group);
    return { x: i * GAP, group, tick, show: 0 };
  });

  const dark = new Color('#2b2a33'), tiles = [];
  for (let x = -5.6; x <= end + 5.6; x += TILE) {
    const near = Math.min(ids.length - 1, Math.max(0, Math.round(x / GAP)));
    tiles.push({ x, z: pathZ(x), on: 0, color: new Color(colors[near]) });
  }
  const tileMesh = many(scene, block(TILE * 0.86, 0.14, 1.3, 0.05), tiles.map((t) => ({ at: [t.x, -0.07, t.z], color: dark })));

  const coins = [];
  for (let i = 0; i < ids.length - 1; i++) for (let k = 0; k < 4; k++) {
    const x = i * GAP + 4.9 + k * 1.4;
    const mesh = add(scene, new CylinderGeometry(0.21, 0.21, 0.08, 24), colors[i + 1], x, 0.9, pathZ(x));
    mesh.rotation.order = 'YXZ';
    mesh.rotation.x = Math.PI / 2;
    coins.push({ x, mesh, got: 0 });
  }

  const bot = robot();
  scene.add(bot.group);

  const bits = Array.from({ length: 140 }, (_, i) => ({ at: [0, -9, 0], size: [0.12, 0.2, 0.03], color: [LILAC, PINK, MINT, BLUE, WHITE][i % 5] }));
  const confetti = many(scene, new BoxGeometry(1, 1, 1), bits);

  const c = new Color();
  return {
    scene, stops, tiles, coins, bot, end,
    paintTile(i) {
      const t = tiles[i];
      tileMesh.setColorAt(i, c.copy(dark).lerp(t.color, t.on));
      pose(tileMesh, i, [t.x, -0.07 - Math.sin(t.on * Math.PI) * 0.09, t.z]);
      tileMesh.instanceColor.needsUpdate = tileMesh.instanceMatrix.needsUpdate = true;
    },
    // age: seconds since the robot reached the last stop
    party(age) {
      bits.forEach((b, i) => {
        const a = i * 2.4, r = 1 + (i % 11) * 0.36, up = 5.5 + (Math.abs(Math.sin(i * 78.2) * 43758.5) % 1) * 5;
        dummy.rotation.set(age * (2 + (i % 4)), age * 3, i);
        pose(confetti, i, [end + Math.cos(a) * r * Math.min(1, age * 2), 1 + age * up - age * age * 4, -1 + Math.sin(a) * r * 0.4], b.size);
      });
      dummy.rotation.set(0, 0, 0);
      confetti.instanceMatrix.needsUpdate = true;
    },
  };
}

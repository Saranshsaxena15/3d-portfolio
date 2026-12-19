import { Scene, PerspectiveCamera, WebGLRenderer, BufferGeometry, BufferAttribute, PlaneGeometry, Mesh, ShaderMaterial, Points, Color, Vector2, Vector3 } from 'three';
import { VIEWS, FIRST_ROOM, makeShape, findRoute } from './shapes.js';
import { games, rooms } from './games.js';

const $ = (s, el = document) => el.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 800px)');
const sections = [...document.querySelectorAll('section')];
const ids = sections.map((s) => s.id);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* Room picker. Works without WebGL too. */
const picker = $('#room');
for (const [label, node] of rooms) picker.add(new Option(label, node));
picker.value = FIRST_ROOM;
const describe = () => {
  const { path, length } = findRoute(picker.value);
  $('#route').textContent = `${path.length - 1} steps, ${Math.round(length)} map units.`;
};
describe();
picker.addEventListener('change', describe);

/* Progress: stars per game, kept between visits. */
const KEY = 'lights';
let stars = {};
try { stars = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* Start fresh. */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(stars)); } catch { /* Private mode: this visit only. */ } };
const levels = Object.keys(games);
const cleared = () => levels.filter((id) => stars[id]).length;
const finished = () => cleared() === levels.length;
const isLit = (id) => (id === 'contact' ? finished() : Boolean(stars[id]));

function tally() {
  const n = cleared(), sum = levels.reduce((t, id) => t + (stars[id] || 0), 0);
  $('#score').textContent = `★ ${sum}/${levels.length * 3}`;
  $('#score').setAttribute('aria-label', `${sum} of ${levels.length * 3} stars`);
  for (const a of document.querySelectorAll('[data-pip]')) a.classList.toggle('lit', isLit(a.dataset.pip));
  for (const p of document.querySelectorAll('.play')) {
    const s = stars[p.dataset.game];
    $('.stars', p).textContent = s ? '★'.repeat(s) + '☆'.repeat(3 - s) : '';
    $('.stars', p).setAttribute('aria-label', s ? `${s} of 3 stars` : '');
  }
  $('#tally').textContent = finished()
    ? `Every light is back on, with ${sum} of 24 stars. Thanks for playing all of it.`
    : n ? `${n} of 8 lights are back on. Clear the rest and this page lights up too.` : 'This page lights up once all eight games are cleared.';
  $('#reset').hidden = !Object.keys(stars).length;
}

/* Sound, off until asked for */
let audio = null;
$('#sound').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', on);
  e.currentTarget.textContent = on ? 'Sound on' : 'Sound off';
  audio = on ? audio ?? new AudioContext() : (audio?.close(), null);
  beep(4);
});
function beep(note, wait = 0) {
  if (!audio) return;
  const at = audio.currentTime + wait, osc = audio.createOscillator(), vol = audio.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 440 * 2 ** (note / 12);
  vol.gain.setValueAtTime(0.12, at);
  vol.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
  osc.connect(vol).connect(audio.destination);
  osc.start(at);
  osc.stop(at + 0.24);
}

let renderer = null;
try {
  renderer = new WebGLRenderer({ canvas: $('#stage'), antialias: true, powerPreference: 'high-performance' });
} catch { /* The page is complete without the 3D layer and the games. */ }
if (renderer) document.fonts.load('800 40px "Archivo Variable"').catch(() => {}).then(() => start(renderer));
else sections.forEach((s) => s.classList.add('lit'));

function start(gl) {
  document.documentElement.classList.add('gl');
  const COUNT = narrow.matches ? 15000 : 26000;
  const names = sections.map((s) => s.dataset.shape);

  // What each shape looks like before and after its game
  const rest = (id, lit) => ({
    bosch: lit ? 5 : undefined,
    deepfake: { spot: 1, open: lit, night: !lit },
    slicing: lit ? [12, 2, 6] : [10, 2, 8],
    indoor: { goal: picker.value, route: lit },
  })[id];
  const cache = {};
  const shape = (i) => (cache[names[i]] ??= makeShape(names[i], COUNT, rest(ids[i], isLit(ids[i]))));

  /* Palettes: [background, main, highlight, second tone] */
  const BLACK = new Color('#0a0a0a'), WHITE = new Color('#ffffff');
  const palettes = sections.map((s) => {
    const bg = new Color(s.style.getPropertyValue('--bg').trim()), pop = new Color(s.style.getPropertyValue('--pop').trim());
    return { dark: [BLACK, bg, pop, WHITE], lit: [bg, BLACK, WHITE, bg.clone().lerp(BLACK, 0.62)] };
  });
  const paint = (i) => palettes[i][isLit(ids[i]) ? 'lit' : 'dark'];
  sections.forEach((s) => s.classList.toggle('lit', isLit(s.id)));

  const geo = new BufferGeometry();
  const from = new BufferAttribute(new Float32Array(COUNT * 4), 4);
  const to = new BufferAttribute(new Float32Array(COUNT * 4), 4);
  // three takes the draw count from the position attribute
  geo.setAttribute('position', new BufferAttribute(new Float32Array(COUNT * 3), 3));
  geo.setAttribute('aFrom', from);
  geo.setAttribute('aTo', to);
  geo.setAttribute('aSeed', new BufferAttribute(new Float32Array(COUNT).map(() => Math.random()), 1));

  const u = {
    uMix: { value: 0 }, uSize: { value: 1 }, uTime: { value: 0 }, uAspect: { value: 1 },
    uPointer: { value: new Vector2(9, 9) }, uPush: { value: 0 }, uBurst: { value: 0 }, uClip: { value: 9 },
    uSplit: { value: 0 }, uFlood: { value: new Vector3(0, 0, 1e6) }, uFloodA: { value: 1 },
    uA: { value: paint(0) }, uB: { value: paint(1) }, uOld: { value: paint(0) },
  };
  // Every pixel picks its own palette: which section it is in, and whether the colour has reached it yet.
  const palette = `
    uniform float uSplit, uFloodA;
    uniform vec3 uFlood, uA[4], uB[4], uOld[4];
    vec3 tone(int k) {
      bool a = gl_FragCoord.y > uSplit;
      bool wait = distance(gl_FragCoord.xy, uFlood.xy) > uFlood.z && a == (uFloodA > .5);
      vec3 now = a ? uA[k] : uB[k];
      return wait ? uOld[k] : now;
    }`;
  const cloud = new Points(geo, new ShaderMaterial({
    uniforms: u,
    vertexShader: `
      attribute vec4 aFrom, aTo;
      attribute float aSeed;
      uniform float uMix, uSize, uTime, uAspect, uPush, uBurst, uClip;
      uniform vec2 uPointer;
      varying float vTint, vFar;
      void main() {
        // Each point leaves at its own moment, so shapes dissolve and reform.
        float m = smoothstep(aSeed * .45, .55 + aSeed * .45, uMix);
        float lift = sin(m * 3.14159);
        float a = aSeed * 40.;
        vec3 p = mix(aFrom.xyz, aTo.xyz, m);
        float gone = step(uClip, p.x);
        // Short moves (one block, one page) stay tidy. Long ones scatter.
        p += lift * min(1., distance(aFrom.xyz, aTo.xyz)) * vec3(cos(a), sin(a * 1.7), sin(a)) * (.35 + aSeed * .9);
        p += uBurst * vec3(cos(a), sin(a * 1.7), sin(a)) * (.2 + aSeed * 1.6);
        p += .012 * sin(uTime * 1.3 + a) * vec3(1., -1., 1.);
        vec4 view = modelViewMatrix * vec4(p, 1.);
        vec4 clip = projectionMatrix * view;
        // Points step aside for the cursor.
        vec2 d = clip.xy / clip.w - uPointer;
        d.x *= uAspect;
        clip.xy += normalize(d + 1e-5) * vec2(1. / uAspect, 1.) * uPush * exp(-dot(d, d) * 45.) * .09 * clip.w;
        gl_Position = gone > .5 ? vec4(2., 2., 2., 1.) : clip;
        gl_PointSize = uSize * (.75 + aSeed * .5) / -view.z;
        vFar = smoothstep(-1., 2.5, -view.z - cameraPosition.z + .6) * .45;
        vTint = m < .5 ? aFrom.w : aTo.w;
      }`,
    fragmentShader: `
      ${palette}
      varying float vTint, vFar;
      void main() {
        gl_FragColor = vec4(mix(tone(int(vTint + 1.5)), tone(0), vFar), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `${palette}
      void main() {
        gl_FragColor = vec4(tone(0), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -1;
  cloud.frustumCulled = sky.frustumCulled = false;
  const scene = new Scene();
  scene.add(sky, cloud);
  const camera = new PerspectiveCamera(32, 1, 0.1, 60);

  let tops = [], W = 1, H = 1, dirty = true;
  function resize() {
    W = gl.domElement.clientWidth;
    H = gl.domElement.clientHeight;
    gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    gl.setSize(W, H, false);
    camera.aspect = W / H;
    // On wide screens the model lives to the right of the text column.
    const free = narrow.matches ? 1 : 0.56;
    if (narrow.matches) camera.setViewOffset(W, H, 0, -H * 0.07, W, H);
    else camera.setViewOffset(W, H, -W * (0.5 - free / 2), -H * 0.02, W, H);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.z = Math.max(3.65 / (tan * camera.aspect * free), 2.85 / tan) + 1;
    camera.updateProjectionMatrix();
    u.uAspect.value = W / H;
    u.uSize.value = H * gl.getPixelRatio() * (narrow.matches ? 0.08 : 0.048);
    tops = sections.map((s) => s.offsetTop);
    dirty = true;
  }

  let pair = '', dragX = 0, dragY = 0, held = null, swap = null, flood = null, burst = 0, calm = 1, time = 0, active = 0;
  let play = null;

  function morph(i, arg, secs = 0.9) {
    const old = shape(i);
    cache[names[i]] = makeShape(names[i], COUNT, arg);
    swap = { i, old, t: 0, secs };
    pair = '';
    dirty = true;
  }

  function light(id, at) {
    const i = ids.indexOf(id);
    if (!sections[i].classList.contains('lit')) {
      u.uOld.value = palettes[i].dark;
      flood = { i, at, t: 0 };
      sections[i].classList.add('lit');
    }
    burst = 1;
    pair = '';
    dirty = true;
  }

  const spot = new Vector3();
  function toScreen(at) {
    spot.set(...at).applyMatrix4(cloud.matrixWorld).project(camera);
    return [(spot.x + 1) * W / 2, (1 - spot.y) * H / 2];
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - time) / 1000);
    time = now;
    if (document.hidden || (still.matches && !dirty && !play && !swap && !flood)) return;
    dirty = false;

    let i = 0;
    while (i < tops.length - 2 && scrollY >= tops[i + 1]) i++;
    const t = smooth(0.3, 0.95, (scrollY - tops[i]) / (tops[i + 1] - tops[i]));
    active = t < 0.5 ? i : i + 1;
    if (play && play.i !== active) stop();
    if (swap && swap.i !== active) { swap = null; pair = ''; }

    const key = swap ? 'swap' : String(i);
    if (key !== pair) {
      from.array.set(swap ? swap.old : shape(i));
      to.array.set(swap ? shape(swap.i) : shape(i + 1));
      from.needsUpdate = to.needsUpdate = true;
      u.uA.value = paint(i);
      u.uB.value = paint(i + 1);
      pair = key;
    }
    if (swap) {
      swap.t = still.matches ? 1 : Math.min(1, swap.t + dt / swap.secs);
      u.uMix.value = swap.t;
      if (swap.t === 1) { swap = null; pair = ''; dirty = true; }
    } else u.uMix.value = still.matches ? Math.round(t) : t;

    const a = VIEWS[names[i]], b = VIEWS[names[i + 1]];
    if (!held && !still.matches) { const k = Math.exp(-dt * 0.9); dragX *= k; dragY *= k; }
    // Hold still while there are things to tap.
    calm = play ? Math.max(0, calm - dt * 2) : Math.min(1, calm + dt * 0.7);
    const sway = still.matches ? 0 : Math.sin(now * 0.00035) * mix(a.sway, b.sway, t) * calm;
    cloud.rotation.x = mix(a.rot[0], b.rot[0], t) + dragY;
    cloud.rotation.y = mix(a.rot[1], b.rot[1], t) + sway + dragX;
    cloud.updateMatrixWorld();
    camera.updateMatrixWorld();

    // The next section's colours start exactly where its top edge is.
    const dpr = gl.getPixelRatio();
    u.uSplit.value = (H - (tops[i + 1] - scrollY)) * dpr;
    if (flood && (flood.i < i || flood.i > i + 1)) flood = null;
    if (flood) {
      flood.t = still.matches ? 1 : Math.min(1, flood.t + dt / 1.1);
      u.uFloodA.value = flood.i === i ? 1 : 0;
      u.uFlood.value.set(flood.at[0] * dpr, (H - flood.at[1]) * dpr, flood.t ** 2 * Math.hypot(W, H) * 1.05 * dpr);
      if (flood.t === 1) flood = null;
    } else u.uFlood.value.z = 1e6;
    burst = Math.max(0, burst - dt / 0.9);
    u.uBurst.value = still.matches ? 0 : burst * burst * Math.sin(Math.min(1, (1 - burst) * 6) * 1.5708) * 1.1;
    u.uTime.value = still.matches ? 0 : now / 1000;
    gl.render(scene, camera);

    if (play) place(play.spots);
  }

  // Pin each target to its 3D point, inside the screen and clear of the other labels.
  function place(spots) {
    const boxes = spots.map(({ el, at }) => {
      const [x, y] = toScreen(at), w = el.offsetWidth, h = el.offsetHeight;
      return { el, w, h, x: Math.min(W - w - 6, Math.max(6, x - w / 2)), y: Math.min(H - h - 4, Math.max(64, y - h / 2)) };
    }).sort((a, b) => a.y - b.y);
    boxes.forEach((box, i) => {
      if (box.el.classList.contains('chip')) for (const up of boxes.slice(0, i)) {
        if (Math.abs(box.x + box.w / 2 - up.x - up.w / 2) < (box.w + up.w) / 2 + 6) box.y = Math.max(box.y, up.y + up.h + 6);
      }
      box.el.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`;
    });
  }

  /* Running a game */
  const layer = $('#spots');
  const panelOf = (id) => $(`.play[data-game="${id}"]`);
  function stop(text) {
    if (!play) return;
    const { id, i, timers, keys, done } = play, panel = panelOf(id);
    timers.forEach(clearTimeout);
    if (keys) removeEventListener('keydown', keys);
    play = null;
    u.uClip.value = 9;
    layer.replaceChildren();
    $('.ctl', panel).replaceChildren();
    panel.classList.remove('on');
    $('.go', panel).textContent = done || stars[id] ? 'Play again' : 'Play';
    $('.say', panel).textContent = text ?? panel.dataset.intro;
    if (!done) {
      cache[names[i]] = null;
      pair = '';
      swap = null;
    }
    dirty = true;
  }

  function begin(id) {
    stop();
    const panel = panelOf(id), i = ids.indexOf(id);
    // Bring the model fully into place first.
    if (active !== i || scrollY > tops[i] + (tops[i + 1] - tops[i]) * 0.3) scrollTo({ top: tops[i], behavior: 'instant' });
    active = i;
    const mine = play = { id, i, spots: [], timers: [], keys: null, done: false };
    panel.classList.add('on');
    $('.go', panel).textContent = 'Stop';
    const live = (fn) => (...a) => { if (play === mine && !mine.done) fn(...a); };
    const button = ({ text = '', name, on }) => {
      const el = document.createElement(on ? 'button' : 'span');
      el.textContent = text;
      if (name) el.setAttribute('aria-label', name);
      if (on) { el.type = 'button'; el.addEventListener('click', live(() => on(el))); }
      return el;
    };
    games[id]({
      again: Boolean(stars[id]),
      beep,
      say: (text) => { $('.say', panel).textContent = text; },
      spots(list) {
        mine.spots = list.map((s) => { const el = button(s); el.className = `spot ${s.kind ?? 'chip'}`; return { el, at: s.at }; });
        layer.replaceChildren(...mine.spots.map((s) => s.el));
        return mine.spots;
      },
      controls(list) {
        const els = list.map(button);
        $('.ctl', panel).replaceChildren(...els);
        return els;
      },
      morph: (arg, secs) => morph(i, arg, secs),
      after: (ms, fn) => mine.timers.push(setTimeout(live(fn), ms)),
      keys: (fn) => { mine.keys = live(fn); addEventListener('keydown', mine.keys); },
      clip: (x) => { u.uClip.value = x; },
      win(n, text) {
        mine.done = true;
        const el = document.activeElement?.closest('#spots') ? document.activeElement : null;
        const box = (el ?? layer.firstChild)?.getBoundingClientRect();
        const was = finished();
        stars[id] = Math.max(stars[id] || 0, n);
        save();
        tally();
        light(id, box ? [box.x + box.width / 2, box.y + box.height / 2] : [W / 2, H / 2]);
        if (finished() && !was) sections.at(-1).classList.add('lit');
        [0, 4, 7, 12].forEach((k, j) => beep(k, j * 0.09));
        stop(text);
        if (el) $('.go', panel).focus({ preventScroll: true });
      },
      lose(text) { beep(-9); stop(text); },
    });
  }

  for (const panel of document.querySelectorAll('.play')) {
    const id = panel.dataset.game;
    panel.dataset.intro = $('.say', panel).textContent;
    if (stars[id]) $('.go', panel).textContent = 'Play again';
    $('.go', panel).addEventListener('click', (e) => {
      if (play?.id === id) return stop();
      begin(id);
      // Keyboard players go straight to the first target.
      if (e.detail === 0) ($('.ctl button', panel) ?? $('button', layer))?.focus({ preventScroll: true });
    });
  }

  $('#start').addEventListener('click', (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    stars.top = 1;
    save();
    tally();
    light('top', [box.x + box.width / 2, box.y + box.height / 2]);
    [0, 4, 7].forEach((k, j) => beep(k, j * 0.09));
    setTimeout(() => $('#bosch').scrollIntoView(), still.matches ? 0 : 1300);
  });

  $('#reset').addEventListener('click', () => {
    stop();
    stars = {};
    save();
    for (const name of names) cache[name] = null;
    for (const panel of document.querySelectorAll('.play')) {
      $('.go', panel).textContent = 'Play';
      $('.say', panel).textContent = panel.dataset.intro;
    }
    sections.forEach((s) => s.classList.remove('lit'));
    tally();
    pair = '';
    dirty = true;
    scrollTo({ top: 0 });
  });

  picker.addEventListener('change', () => {
    stop();
    morph(ids.indexOf('indoor'), { goal: picker.value, route: true });
  });

  const stage = gl.domElement;
  stage.addEventListener('pointerdown', (e) => {
    held = [e.clientX, e.clientY, 0];
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('held');
  });
  addEventListener('pointermove', (e) => {
    if (held) {
      const dx = e.clientX - held[0], dy = e.clientY - held[1];
      dragX += dx * 0.006;
      dragY = Math.max(-0.9, Math.min(0.9, dragY + dy * 0.004));
      held = [e.clientX, e.clientY, held[2] + Math.abs(dx) + Math.abs(dy)];
    }
    u.uPointer.value.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2);
    u.uPush.value = e.pointerType === 'mouse' && !held && !play && !still.matches ? 1 : 0;
    dirty = true;
  });
  addEventListener('pointerup', () => {
    // A tap that isn't a drag scatters the points.
    if (held && held[2] < 6 && !play) { burst = 0.75; beep(Math.floor(Math.random() * 12)); }
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { held = null; stage.classList.remove('held'); });
  addEventListener('scroll', () => { dirty = true; }, { passive: true });
  addEventListener('resize', resize);
  new ResizeObserver(resize).observe($('main'));
  tally();
  resize();
  requestAnimationFrame(frame);

  // Build the other shapes while nothing else is happening, so scrolling never waits.
  const later = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 60));
  let next = 0;
  const warm = () => { if (next < names.length) { shape(next++); later(warm); } };
  later(warm);
}

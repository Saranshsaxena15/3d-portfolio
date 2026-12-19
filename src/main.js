import { Scene, PerspectiveCamera, WebGLRenderer, BufferGeometry, BufferAttribute, ShaderMaterial, Points, Color, Vector2 } from 'three';
import { VIEWS, FIRST_ROOM, makeShape, findRoute } from './shapes.js';
import { campus } from './data.js';

const $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 800px)');
const sections = [...document.querySelectorAll('section')];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* Room picker. Works without WebGL too. */
const picker = $('#room');
for (const [, label, node] of campus.rooms) {
  if (node === 'entrance_top') continue;
  const text = label.charAt(0) + label.slice(1).toLowerCase();
  picker.add(new Option(text.replace(/\b(cse|ece)\b/gi, (m) => m.toUpperCase()), node));
}
picker.value = FIRST_ROOM;
const describe = () => {
  const { path, length } = findRoute(picker.value);
  $('#route').textContent = `${path.length - 1} steps, ${Math.round(length)} map units.`;
};
describe();
picker.addEventListener('change', describe);

let renderer = null;
try {
  renderer = new WebGLRenderer({ canvas: $('#stage'), antialias: true, powerPreference: 'high-performance' });
} catch { /* The page is complete without the 3D layer. */ }
if (renderer) document.fonts.load('800 40px "Archivo Variable"').catch(() => {}).then(() => start(renderer));

function start(gl) {
  document.documentElement.classList.add('gl');
  const COUNT = narrow.matches ? 15000 : 26000;
  const names = sections.map((s) => s.dataset.shape);
  const colors = sections.map((s) => new Color(s.style.getPropertyValue('--bg').trim()));
  const cache = {};
  const shape = (name) => (cache[name] ??= makeShape(name, COUNT));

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
    uPointer: { value: new Vector2(9, 9) }, uPush: { value: 0 },
    uBg: { value: new Color() }, uInk: { value: new Color('#1b1530') }, uRed: { value: new Color('#c8102e') }, uWhite: { value: new Color('#ffffff') },
  };
  const cloud = new Points(geo, new ShaderMaterial({
    uniforms: u,
    vertexShader: `
      attribute vec4 aFrom, aTo;
      attribute float aSeed;
      uniform float uMix, uSize, uTime, uAspect, uPush;
      uniform vec2 uPointer;
      uniform vec3 uBg, uInk, uRed, uWhite;
      varying vec3 vColor;
      vec3 tint(float t) { return t < .5 ? uInk : t < 1.5 ? uRed : uWhite; }
      void main() {
        // Each point leaves at its own moment, so shapes dissolve and reform.
        float m = smoothstep(aSeed * .45, .55 + aSeed * .45, uMix);
        float lift = sin(m * 3.14159);
        float a = aSeed * 40.;
        vec3 p = mix(aFrom.xyz, aTo.xyz, m);
        p += lift * vec3(cos(a), sin(a * 1.7), sin(a)) * (.35 + aSeed * .9);
        p += .012 * sin(uTime * 1.3 + a) * vec3(1., -1., 1.);
        vec4 view = modelViewMatrix * vec4(p, 1.);
        vec4 clip = projectionMatrix * view;
        // Points step aside for the cursor.
        vec2 d = clip.xy / clip.w - uPointer;
        d.x *= uAspect;
        clip.xy += normalize(d + 1e-5) * vec2(1. / uAspect, 1.) * uPush * exp(-dot(d, d) * 45.) * .09 * clip.w;
        gl_Position = clip;
        gl_PointSize = uSize * (.75 + aSeed * .5) / -view.z;
        float far = smoothstep(-1., 2.5, -view.z + cameraPosition.z * -1. + .6);
        vColor = mix(mix(tint(aFrom.w), tint(aTo.w), step(.5, m)), uBg, far * .38);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        if (length(gl_PointCoord - .5) > .5) discard;
        gl_FragColor = vec4(vColor, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  cloud.frustumCulled = false;
  const scene = new Scene();
  scene.add(cloud);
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
    if (narrow.matches) camera.setViewOffset(W, H, 0, -H * 0.05, W, H);
    else camera.setViewOffset(W, H, -W * (0.5 - free / 2), 0, W, H);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.z = Math.max(3.65 / (tan * camera.aspect * free), 2.75 / tan) + 1;
    camera.updateProjectionMatrix();
    u.uAspect.value = W / H;
    u.uSize.value = H * gl.getPixelRatio() * (narrow.matches ? 0.085 : 0.052);
    tops = sections.map((s) => s.offsetTop);
    dirty = true;
  }

  let pair = '', page = '', dragX = 0, dragY = 0, held = null, route = 1, oldCampus = null, time = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - time) / 1000);
    time = now;
    if (document.hidden || (still.matches && !dirty)) return;
    dirty = false;

    let i = 0;
    while (i < tops.length - 2 && scrollY >= tops[i + 1]) i++;
    const t = smooth(0.3, 0.95, (scrollY - tops[i]) / (tops[i + 1] - tops[i]));

    // Picking a room morphs the campus from the old route to the new one.
    const key = route < 1 ? 'route' : String(i);
    if (key !== pair) {
      from.array.set(route < 1 ? oldCampus : shape(names[i]));
      to.array.set(route < 1 ? cache.campus : shape(names[i + 1]));
      from.needsUpdate = to.needsUpdate = true;
      pair = key;
    }
    u.uMix.value = route < 1 ? route : still.matches ? Math.round(t) : t;
    if (route < 1) route = still.matches ? 1 : Math.min(1, route + dt / 0.9);
    if (pair === 'route') dirty = true;

    const a = VIEWS[names[i]], b = VIEWS[names[i + 1]];
    if (!held && !still.matches) { const k = Math.exp(-dt * 0.9); dragX *= k; dragY *= k; }
    const sway = still.matches ? 0 : Math.sin(now * 0.00035) * mix(a.sway, b.sway, t);
    cloud.rotation.x = mix(a.rot[0], b.rot[0], t) + dragY;
    cloud.rotation.y = mix(a.rot[1], b.rot[1], t) + sway + dragX;

    gl.setClearColor(u.uBg.value.lerpColors(colors[i], colors[i + 1], smooth(0.2, 0.8, t)));
    const css = `#${u.uBg.value.getHexString()}`;
    if (css !== page) document.documentElement.style.setProperty('--page', page = css);
    u.uTime.value = still.matches ? 0 : now / 1000;
    gl.render(scene, camera);
  }

  picker.addEventListener('change', () => {
    oldCampus = shape('campus');
    cache.campus = makeShape('campus', COUNT, picker.value);
    route = 0;
    pair = '';
    dirty = true;
  });

  const stage = gl.domElement;
  stage.addEventListener('pointerdown', (e) => {
    held = [e.clientX, e.clientY];
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('held');
  });
  addEventListener('pointermove', (e) => {
    if (held) {
      dragX += (e.clientX - held[0]) * 0.006;
      dragY = Math.max(-0.9, Math.min(0.9, dragY + (e.clientY - held[1]) * 0.004));
      held = [e.clientX, e.clientY];
    }
    u.uPointer.value.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2);
    u.uPush.value = e.pointerType === 'mouse' && !held && !still.matches ? 1 : 0;
    dirty = true;
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { held = null; stage.classList.remove('held'); });
  addEventListener('scroll', () => { dirty = true; }, { passive: true });
  addEventListener('resize', resize);
  new ResizeObserver(resize).observe($('main'));
  resize();
  requestAnimationFrame(frame);

  // Build the other shapes while nothing else is happening, so scrolling never waits.
  const later = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 60));
  const todo = [...names];
  const warm = () => { const n = todo.shift(); if (n) { shape(n); later(warm); } };
  later(warm);
}

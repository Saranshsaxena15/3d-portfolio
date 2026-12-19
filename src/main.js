import { PerspectiveCamera, WebGLRenderer } from 'three';
import { makeWorld, pathZ, GAP } from './world.js';

const $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 900px), (orientation: portrait)');
const sections = [...document.querySelectorAll('section')];
const pips = [...document.querySelectorAll('.pips a')];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const SIDE = 2.5; // the robot waits this far left of each model, so it never hides it
const ease = (t) => t * t * (3 - 2 * t);

/* Sound, off until asked for */
let audio = null;
$('#sound').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', on);
  e.currentTarget.textContent = on ? 'Sound on' : 'Sound off';
  audio = on ? new AudioContext() : (audio?.close(), null);
  beep(7);
});
function beep(note, volume = 0.1, wait = 0) {
  if (!audio) return;
  const at = audio.currentTime + wait, osc = audio.createOscillator(), vol = audio.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 330 * 2 ** (note / 12);
  vol.gain.setValueAtTime(volume, at);
  vol.gain.exponentialRampToValueAtTime(0.001, at + 0.2);
  osc.connect(vol).connect(audio.destination);
  osc.start(at);
  osc.stop(at + 0.22);
}
const SCALE = [0, 2, 4, 7, 9, 12, 9, 7, 4, 2];

let renderer = null;
try {
  renderer = new WebGLRenderer({ canvas: $('#stage'), antialias: true, powerPreference: 'high-performance' });
} catch { /* Without 3D this is a normal page. */ }
if (renderer) start(renderer);

function start(gl) {
  document.documentElement.classList.add('gl');
  const world = makeWorld(sections.map((s) => s.id), sections.map((s) => s.style.getPropertyValue('--bg').trim()));
  const { scene, stops, tiles, coins, bot, end } = world;
  const camera = new PerspectiveCamera(32, 1, 0.1, 60);

  let W = 1, H = 1, view = 1, marks = [];
  function resize() {
    W = gl.domElement.clientWidth;
    H = gl.domElement.clientHeight;
    view = innerHeight;
    gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    gl.setSize(W, H, false);
    camera.aspect = W / H;
    // Cards sit centred between the bar and the bottom, using their own height.
    for (const s of sections) s.style.setProperty('--half', `${s.firstElementChild.offsetHeight / 2}px`);
    // Scroll positions where the robot reaches and leaves each stop
    marks = sections.map((s) => [s.offsetTop, s.offsetTop + Math.max(view * 0.2, s.offsetHeight - view * (narrow.matches ? 0.7 : 1.2))]);
  }

  // Page scroll is the only source of truth. Keys, buttons and touch all just scroll.
  function place(y) {
    for (let i = 0; i < marks.length; i++) {
      const [a, b] = marks[i], x = i * GAP;
      if (y <= b || i === marks.length - 1) return x - SIDE + 2 * SIDE * clamp((y - a) / (b - a), 0, 1);
      if (y < marks[i + 1][0]) return x + SIDE + (GAP - 2 * SIDE) * ((y - b) / (marks[i + 1][0] - b));
    }
    return 0;
  }

  let trip = null, hold = 0, hop = 0, x = 0, shift = 1, facing = 0, stride = 0, active = -1, partyAt = null, time = 0, got = 0;

  function go(i) {
    const to = Math.min(marks[i][0] + 2, document.documentElement.scrollHeight - innerHeight);
    if (still.matches) return scrollTo({ top: to, behavior: 'instant' });
    trip = { from: scrollY, to, t: 0, secs: clamp((Math.abs(to - scrollY) / view) * 1.15, 1, 4) };
  }
  const jump = () => { if (!hop && !still.matches) { hop = 0.001; beep(12); } };
  $('#go').addEventListener('click', () => go(active === sections.length - 1 ? 0 : active + 1));
  $('#back').addEventListener('click', () => go(Math.max(0, active - 1)));
  $('#stage').addEventListener('click', jump);
  for (const a of document.querySelectorAll('header a')) a.addEventListener('click', (e) => {
    e.preventDefault();
    go(sections.findIndex((s) => `#${s.id}` === a.getAttribute('href')));
  });
  for (const type of ['wheel', 'touchstart']) addEventListener(type, () => { trip = null; }, { passive: true });
  const ways = { ArrowRight: 1, KeyD: 1, ArrowLeft: -1, KeyA: -1 };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (ways[e.code]) { e.preventDefault(); trip = null; hold = ways[e.code]; }
    if (e.code === 'Space' && !e.target.closest?.('a, button')) { e.preventDefault(); jump(); }
    if (/^(Arrow(Up|Down)|Page|Home|End)/.test(e.code)) trip = null;
  });
  addEventListener('keyup', (e) => { if (ways[e.code] === hold) hold = 0; });
  addEventListener('blur', () => { hold = 0; });

  function arrive(i) {
    active = i;
    sections.forEach((s, k) => { if (k !== i) s.classList.remove('here'); });
    pips.forEach((a, k) => { if (k === i) { a.classList.add('seen'); a.setAttribute('aria-current', 'true'); } else a.removeAttribute('aria-current'); });
    $('#go span').textContent = i === sections.length - 1 ? 'Walk it again' : `Walk to ${sections[i + 1].dataset.name}`;
    $('#back').disabled = i === 0;
    document.documentElement.style.setProperty('--now', sections[i].style.getPropertyValue('--bg'));
  }
  const count = () => { $('#coins').textContent = `${got}/${coins.length}`; $('#coins').insertAdjacentHTML('beforeend', '<i>&nbsp;coins</i>'); };

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - time) / 1000), t = still.matches ? 0 : now / 1000;
    const glide = (rate) => (still.matches ? 1 : 1 - Math.exp(-dt * rate));
    time = now;
    if (document.hidden) return;

    if (trip) {
      trip.t = Math.min(1, trip.t + dt / trip.secs);
      scrollTo({ top: trip.from + (trip.to - trip.from) * ease(trip.t), behavior: 'instant' });
      if (trip.t === 1) trip = null;
    } else if (hold) scrollBy({ top: hold * view * 0.95 * dt, behavior: 'instant' });

    const was = x, aim = place(scrollY);
    x = Math.abs(aim - x) < 0.002 ? aim : x + (aim - x) * glide(9);
    const speed = (x - was) / Math.max(dt, 0.001), moving = clamp(Math.abs(speed) / 2.5, 0, 1);

    // Open the card of the stop we are standing at.
    const near = clamp(Math.round(x / GAP), 0, stops.length - 1), away = Math.abs(x - near * GAP);
    if (near !== active) arrive(near);
    sections[near].classList.toggle('here', away < 4);

    // Robot
    stride += Math.abs(x - was) * 4.2;
    const swing = Math.sin(stride) * 0.75 * moving;
    bot.limbs.forEach((l, i) => { l.rotation.x = i === 0 || i === 3 ? swing : -swing; });
    if (hop) hop = hop + dt / 0.6 >= 1 ? 0 : hop + dt / 0.6;
    bot.body.position.y = Math.abs(Math.cos(stride)) * 0.06 * moving + Math.sin(t * 2.2) * 0.015;
    bot.head.rotation.z = Math.sin(t * 1.1) * 0.05;
    for (const e of bot.eyes) e.scale.y = !still.matches && t % 3.4 < 0.12 ? 0.1 : 1;
    // It faces where it is going, and turns to you when it stops.
    facing += ((moving > 0.15 ? Math.sign(speed) * 1.25 : 0.15) - facing) * glide(8);
    bot.group.rotation.y = facing;
    bot.group.position.set(x, Math.sin(hop * Math.PI) * 1.3, pathZ(x));

    // Tiles light up under each step and stay lit.
    tiles.forEach((tile, i) => {
      if (tile.on === 1 || (tile.on === 0 && x + 0.3 < tile.x)) return;
      if (tile.on === 0) beep(SCALE[i % SCALE.length], 0.035);
      tile.on = still.matches ? 1 : Math.min(1, tile.on + dt / 0.3);
      world.paintTile(i);
    });
    for (const coin of coins) {
      if (coin.got === 1) continue;
      if (!coin.got && x > coin.x - 0.3) { coin.got = 0.001; got++; count(); beep(16, 0.06); beep(21, 0.06, 0.07); }
      if (coin.got) coin.got = still.matches ? 1 : Math.min(1, coin.got + dt / 0.4);
      coin.mesh.rotation.y = t * 2.5 + coin.x;
      coin.mesh.position.y = 0.95 + Math.sin(t * 2 + coin.x) * 0.08 + coin.got * 1.5;
      coin.mesh.scale.setScalar(Math.max(0.001, 1 - coin.got));
      coin.mesh.visible = coin.got < 1;
    }
    // Models grow out of the ground as the robot comes close.
    stops.forEach((s, i) => {
      if (s.show < 1 && x > s.x - 7.5) s.show = still.matches ? 1 : Math.min(1, s.show + dt / 0.8);
      s.group.visible = s.show > 0 && Math.abs(x - s.x) < GAP * 1.4;
      if (!s.group.visible) return;
      const k = s.show - 1;
      s.group.scale.setScalar(Math.max(0.001, 1 + 2.2 * k ** 3 + 1.2 * k ** 2));
      s.tick?.(t + i);
    });
    if (partyAt === null && x > end - 3 && !still.matches) { partyAt = now; [0, 4, 7, 12, 16].forEach((n, i) => beep(n, 0.1, i * 0.1)); }
    if (partyAt !== null && now - partyAt < 5000) world.party((now - partyAt) / 1000);

    // The robot stands right of an open card, and in the middle between stops.
    shift += ((narrow.matches ? 0 : ease(clamp((5.2 - away) / 2.6, 0, 1))) - shift) * glide(5);
    camera.setViewOffset(W, H, -W * 0.2 * shift, -H * (narrow.matches ? 0.07 : 0.02), W, H);
    // Keep enough of the world in view on tall screens.
    const back = Math.max(13.5, (narrow.matches ? 8.8 : 11.5) / (2 * Math.tan(0.2793) * camera.aspect));
    // Rest on the model at a stop, follow the robot in between.
    const dwell = ease(clamp((5.6 - away) / 3, 0, 1)), eye = x + (near * GAP - x) * dwell;
    scene.fog.near = back + 4.5;
    scene.fog.far = back + 22.5;
    camera.position.set(eye, 0.31 * back, back);
    camera.lookAt(eye, 1.75, -1.2);
    gl.render(scene, camera);
  }

  addEventListener('resize', resize);
  new ResizeObserver(resize).observe($('main'));
  resize();
  count();
  x = place(scrollY);
  requestAnimationFrame(frame);
}

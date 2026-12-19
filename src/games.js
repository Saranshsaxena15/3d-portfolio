import { FACE_SPOTS, SPLIT, SENSORS, CORNERS, NEURONS, pageAt, marketAt, columnTop, nodeAt, findRoute } from './shapes.js';
import { wealth, campus } from './data.js';

/* Every game gets the same small toolkit:
   say(text)            line under the title
   spots(list)          buttons pinned to 3D positions: { at, text, name, on }
   controls(list)       buttons inside the panel: { text, name, on }
   morph(arg, seconds)  rebuild this section's shape with a new state
   after(ms, fn)        timer that stops with the game
   keys(fn)             keyboard handler that stops with the game
   clip(x)              hide points to the right of x
   beep(n)              one note
   win(stars, text)     finish
   again                true if this section is already lit */

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
const starsFor = (slips) => Math.max(1, 3 - slips);
const flash = (el, name, ms = 350) => { el.classList.add(name); setTimeout(() => el.classList.remove(name), ms); };
export const rooms = campus.rooms.filter(([, , node]) => node !== 'entrance_top').map(([, label, node]) => {
  const text = label.charAt(0) + label.slice(1).toLowerCase();
  return [text.replace(/\b(cse|ece)\b/gi, (m) => m.toUpperCase()), node];
});

const PAGES = [
  ['Filter service interval', null],
  ['Filter part numbers', 'It mentions the filter, but not how often to change it. Reranking exists for near misses like this.'],
  ['Warranty terms', 'That covers repairs, not upkeep. Try another page.'],
  ['Cleaning the housing', 'Right machine, wrong job. Try another page.'],
];

const ROUNDS = [
  [['Monsoon rainfall', 'Cyclone track', 'River flooding'], 'Football transfer'],
  [['Album release', 'Concert tour', 'Guitar solo'], 'Railway timetable'],
  [['Election result', 'Cabinet reshuffle', 'Party manifesto'], 'Coral reef'],
  [['Lunar orbit', 'Rocket launch', 'Space telescope'], 'Bread recipe'],
];

const DEMAND = [
  ['Meters report in. Sensors need more.', [8, 6, 6]],
  ['Rush hour. Cars need more.', [7, 2, 11]],
  ['A match kicks off. Video needs more.', [12, 2, 6]],
];

// Which arrow takes you where. Every path out of a node gets its own arrow, with the best overall fit.
const ARROWS = [[0, -1], [-1, 0], [0, 1], [1, 0]];
export function exits(from) {
  const { nodes, edges } = campus;
  const near = edges.filter((e) => e.includes(from)).map(([a, b]) => {
    const id = a === from ? b : a;
    const x = nodes[id][0] - nodes[from][0], y = nodes[id][1] - nodes[from][1], len = Math.hypot(x, y);
    return { id, len, fits: ARROWS.map(([dx, dy]) => (x * dx + y * dy) / len) };
  });
  let best = [], top = -Infinity;
  const place = (k, out, sum) => {
    if (k === near.length) { if (sum > top) { top = sum; best = out; } return; }
    // A slightly-off arrow is fine, a backwards one is not, so misfits cost more.
    near[k].fits.forEach((fit, dir) => { if (!out[dir]) { const o = [...out]; o[dir] = near[k]; place(k + 1, o, sum - (1 - fit) ** 2); } });
  };
  place(0, [], 0);
  return best;
}

export const games = {
  bosch({ say, spots, morph, beep, win }) {
    const places = [8, 5, 3, 0], slips = new Set();
    morph(undefined, 0.5);
    spots(shuffle(PAGES).map(([text, why], i) => ({
      at: [pageAt(places[i])[0] + (i % 2 ? 1 : -1), pageAt(places[i])[1], 1.5],
      text,
      on(el) {
        if (why) { slips.add(text); el.disabled = true; beep(-5); return say(why); }
        morph(places[i], 1);
        win(starsFor(slips.size), 'That page has the answer. The real pipeline does this over whole document sets, with nothing leaving the building.');
      },
    })));
    say('How often should the filter be changed?');
  },

  deepfake({ say, spots, morph, beep, win, again }) {
    const spot = Math.floor(Math.random() * FACE_SPOTS.length);
    let slips = 0;
    morph({ spot, night: !again }, 0.6);
    spots(FACE_SPOTS.map(([name, x, y, z], i) => ({
      at: [x, y, z], name, kind: 'ring',
      on(el) {
        if (i !== spot) { slips++; el.disabled = true; beep(-5); return say(`The ${name.toLowerCase()} is real. Look for small tiles that don't line up.`); }
        morph({ spot, open: true }, 1);
        win(starsFor(slips), `Found it: the ${name.toLowerCase()} was fake. The detector looks for slips like this across 16 frames.`);
      },
    })));
    say('Which part looks wrong?');
  },

  portfolio({ say, spots, controls, clip, after, beep, win }) {
    const tape = wealth.nifty, last = tape.length - 1;
    const you = spots([{ at: marketAt(0), kind: 'tag', text: '₹1.00' }])[0];
    let day = 0, money = 1, inside = false;
    const [trade] = controls([{ text: 'Buy', on() { inside = !inside; trade.textContent = inside ? 'Sell' : 'Buy'; you.el.classList.toggle('on', inside); beep(inside ? 4 : 0); } }]);
    say('You hold cash. Press Buy to get in, Sell to get out.');
    clip(-3);
    const tick = () => {
      day++;
      if (inside) money *= tape[day] / tape[day - 1];
      you.at = marketAt(day);
      you.el.textContent = `₹${money.toFixed(2)}`;
      clip(you.at[0]);
      if (day < last) return after(115, tick);
      clip(9);
      const hold = tape[last], tilt = wealth.tilt[wealth.tilt.length - 1];
      win(money > hold ? 3 : money > 1.5 ? 2 : 1, `₹1 became ₹${money.toFixed(2)}. Holding the NIFTY 50 gave ₹${hold.toFixed(2)}, and my simple tilt gave ₹${tilt.toFixed(2)} in the backtest.`);
    };
    after(900, tick);
  },

  slicing({ say, spots, morph, after, beep, win }) {
    const names = ['Video', 'Sensors', 'Cars'], began = performance.now();
    let have = [...SPLIT], round = 0, open = true;
    morph([...have], 0.3);
    const tags = spots(names.map((name, c) => ({
      at: columnTop(c, have[c]), text: '',
      on() {
        if (!open) return;
        const need = DEMAND[round][1];
        // The column with the most to spare gives up a block.
        const spare = have.map((n, i) => (i === c ? -1 : n - need[i]));
        const giver = spare.indexOf(Math.max(...spare));
        if (have[c] >= need[c] || spare[giver] < 1) { beep(-5); return flash(tags[c].el, 'bad'); }
        have[giver]--; have[c]++;
        beep(have[c] - need[c] + 7);
        morph([...have], 0.22);
        draw();
        if (have.some((n, i) => n < need[i])) return;
        open = false;
        if (++round < DEMAND.length) return after(450, () => { open = true; draw(); });
        const secs = (performance.now() - began) / 1000;
        win(secs < 12 ? 3 : secs < 22 ? 2 : 1, `All three rounds served in ${secs.toFixed(1)} seconds. The agent ends on this same split: 12 for video, 2 for sensors, 6 for cars.`);
      },
    })));
    const draw = () => {
      const [line, need] = DEMAND[Math.min(round, DEMAND.length - 1)];
      say(line);
      tags.forEach((t, c) => {
        t.at = columnTop(c, have[c] + 0.9);
        t.el.textContent = `${names[c]} ${have[c]}/${need[c]}`;
        t.el.classList.toggle('want', have[c] < need[c]);
      });
    };
    draw();
  },

  indoor({ say, spots, controls, morph, after, keys, beep, win, again }) {
    const { edges } = campus, home = 'entrance_top';
    const far = rooms.filter(([, node]) => findRoute(node).path.length > 8);
    const [label, goal] = again ? pick(far) : rooms.find(([, node]) => node === 'library_door');
    const best = findRoute(goal).length;
    let here = home, walked = 0, moving = false;
    morph({ goal }, 0.6);
    const me = spots([{ at: nodeAt(home), kind: 'tag', text: 'You' }])[0];
    const ways = (id) => edges.filter((e) => e.includes(id)).length;
    const step = (dir, first) => {
      const to = exits(here)[dir];
      if (!to) {
        moving = false;
        if (first) { beep(-5); flash(me.el, 'bad'); say(`There's a wall that way. The pin is ${label}.`); }
        return;
      }
      moving = true;
      here = to.id; walked += to.len;
      me.at = nodeAt(here);
      beep(2);
      if (here === goal) {
        morph({ goal, route: true }, 1);
        return win(walked < best * 1.03 ? 3 : walked < best * 1.5 ? 2 : 1, walked < best * 1.03 ? `You found ${label} by the shortest way, ${Math.round(best)} map units.` : `You found ${label} in ${Math.round(walked)} map units. The shortest way, now drawn, is ${Math.round(best)}.`);
      }
      // Keep walking along a corridor until there is a choice to make.
      after(130, () => { if (ways(here) === 2) step(dir, false); else moving = false; });
    };
    const go = (dir) => { if (!moving) step(dir, true); };
    const dirs = { ArrowUp: ['↑', 'Up', 0], ArrowLeft: ['←', 'Left', 1], ArrowDown: ['↓', 'Down', 2], ArrowRight: ['→', 'Right', 3] };
    controls(Object.values(dirs).map(([text, name, dir]) => ({ text, name, on: () => go(dir) })));
    keys((e) => { if (dirs[e.key]) { e.preventDefault(); go(dirs[e.key][2]); } });
    say(`Get to the pin: ${label}.`);
  },

  aegis({ say, spots, after, beep, win, lose }) {
    const rounds = shuffle(['real', 'real', 'real', 'real', 'noise', 'noise', 'noise']);
    let lit = [], real = false, caught = 0, slips = 0, n = 0;
    const tags = spots(SENSORS.map((at, i) => ({
      at, name: `Sensor ${i + 1}`, kind: 'ring',
      on(el) {
        if (real && lit.includes(i)) { caught++; beep(7); say('Fault confirmed. Alert sent.'); clear(); real = false; return; }
        slips++; beep(-5); flash(el, 'bad');
        say(lit.length === 1 ? 'False alarm. Nothing next to it agreed.' : 'Nothing wrong there.');
      },
    })));
    const clear = () => { lit = []; tags.forEach((t) => t.el.classList.remove('lit')); };
    const round = () => {
      if (real) { slips++; say('Missed one.'); }
      clear(); real = false;
      if (n === rounds.length) {
        if (caught < 2) return lose('The bridge needed you there. Two lights side by side mean a real fault.');
        return win(starsFor(slips), `${caught} of 4 faults caught, ${slips} ${slips === 1 ? 'slip' : 'slips'}. Cross-checking neighbours is how AEGIS avoids false alarms.`);
      }
      after(650, () => {
        real = rounds[n++] === 'real';
        const i = Math.floor(Math.random() * (SENSORS.length - 1));
        lit = real ? [i, i + 1] : [i];
        lit.forEach((k) => tags[k].el.classList.add('lit'));
        beep(real ? 3 : 1);
        after(1700, round);
      });
    };
    say('Watch the sensors. Two side by side is real, one alone is noise.');
    after(900, round);
  },

  more({ say, spots, after, beep, win }) {
    const rounds = shuffle(ROUNDS).slice(0, 3);
    let slips = 0;
    const deal = (r) => {
      const [group, odd] = rounds[r];
      say(`Round ${r + 1} of 3. Which edit doesn't belong?`);
      spots(shuffle([...group, odd]).map((text, i) => ({
        at: CORNERS[i], text,
        on(el) {
          if (text !== odd) { slips++; el.disabled = true; beep(-5); return say('That one fits with two others. Look again.'); }
          beep(5);
          if (r < 2) { flash(el, 'lit'); return after(300, () => deal(r + 1)); }
          win(starsFor(slips), 'Sorted. WikiInsight does this with live edits as they arrive.');
        },
      })));
    };
    deal(0);
  },

  about({ say, spots, after, beep, win }) {
    const order = [];
    let at = 0, open = false, slips = 0;
    const notes = [0, 2, 4, 7, 9];
    const fire = (i) => { flash(tags[i].el, 'lit', 320); beep(notes[i]); };
    const tags = spots(NEURONS.map((p, i) => ({
      at: p, name: `Neuron ${i + 1}`, kind: 'ring',
      on(el) {
        if (!open) return;
        if (order[at] !== i) { slips++; beep(-5); flash(el, 'bad'); open = false; say('Not quite. Watch it again.'); return after(900, show); }
        fire(i);
        if (++at < order.length) return;
        open = false;
        if (order.length === 5) return after(400, () => win(starsFor(slips), 'Trained. Five steps, remembered in order.'));
        after(800, grow);
      },
    })));
    const show = () => {
      say('Watch.');
      order.forEach((i, k) => after(500 + k * 520, () => fire(i)));
      after(500 + order.length * 520, () => { at = 0; open = true; say(`Your turn: ${order.length} neurons.`); });
    };
    const grow = () => {
      do {
        // Never the same neuron twice in a row
        let i;
        do i = Math.floor(Math.random() * NEURONS.length); while (i === order.at(-1));
        order.push(i);
      } while (order.length < 3);
      show();
    };
    grow();
  },
};

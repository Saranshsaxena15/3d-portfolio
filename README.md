# 3D portfolio

My portfolio site, built as a short walk. A small robot follows a path, every step lights up a tile, and at each stop a 3D model and a card about that project pop up.

There is one thing to do: press the button and the robot walks to the next stop. Scrolling or holding the arrow keys works too, and the space bar makes it jump.

| Stop | Model | Data behind it |
|---|---|---|
| Bosch Research | Stack of documents with one page pulled out | Illustration |
| Deepfake detector | Block face with one half coming apart | Illustration |
| Portfolio research | Rows of growing bars | Real backtest results, 2020-2025: NIFTY 50, risk parity, simple tilt |
| 5G slicing | Radio mast and blocks per slice | Real 12/2/6 split reached in the stress run |
| Indoor navigation | Floor plan with a route | Real walking graph from the app, shortest way to the library |
| AEGIS | Suspension bridge you walk across | Illustration |
| More projects | Bubbles sized by cluster | 40 largest WikiInsight clusters from one session |
| About, Contact | Books, cap, trophy, letters | Illustration |

## Run it

```bash
npm install
npm run dev
```

`npm run build` writes the finished site to `dist/`. It is fully static, so any host works.

## How it works

- `index.html` holds all the text, one section per stop.
- `src/main.js` turns the scroll position into a place on the path. Buttons and keys only scroll the page, so everything stays in step.
- `src/world.js` builds the path, the robot and one model per stop.
- `src/data.js` has the numbers taken from my projects.
- `src/letters.json` has the few letter outlines needed for the 3D text, taken from the Archivo font.

Built with three.js and Vite.

If the visitor prefers reduced motion, the robot moves straight to each stop and nothing sways. Without WebGL, the cards show as a normal page.

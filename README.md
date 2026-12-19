# 3D portfolio

My portfolio site, built as a set of small 3D games. It starts in the dark. Every project has a quick game based on how that project works, and clearing it floods the section with its colour. You can also skip the games and just scroll.

One cloud of 26,000 points (15,000 on phones) rebuilds itself into each project as you move down the page.

| Section | Game | What it borrows from the project | Shape |
|---|---|---|---|
| Bosch Research | Find the page that answers a question | Retrieval and reranking | Stack of pages, example titles |
| Deepfake detector | Spot the part of the face that was tampered with | Localising the fake region | Face |
| Portfolio research | Trade five years of the NIFTY 50 in 14 seconds | The real backtest, 2020-2025 | Real growth curves |
| 5G slicing | Move radio blocks as demand changes | The 12/2/6 split reached in the stress run | Blocks per slice |
| Indoor navigation | Walk to a room by the shortest way | The app's real walking graph | Campus map |
| AEGIS | Tap real faults, ignore noise | Sensors confirming each other | Suspension bridge |
| WikiInsight and more | Find the edit that doesn't belong | Grouping by meaning | The 60 largest clusters from one session |
| About | Repeat the pattern the neurons fire | Just for fun | Neural network |

Each game gives up to three stars. Progress is stored in the browser only, and there's a link at the bottom to start over.

You can drag the shapes to turn them, or click one to scatter it.

## Run it

```bash
npm install
npm run dev
```

`npm run build` writes the finished site to `dist/`. It is fully static, so any host works.

## How it works

- `src/shapes.js` turns each shape into a list of points with a colour.
- `src/main.js` holds the scene, the score and the code that starts and stops games. One shader moves every point from one shape to the next based on scroll position. Another decides, pixel by pixel, which section's colours to use.
- `src/games.js` has the eight games. Each one is a short function that gets the same set of helpers.
- `src/data.js` has the numbers taken from my projects.
- `index.html` holds all the text.

Built with three.js and Vite.

If the visitor prefers reduced motion, the shapes switch without flying around. Without WebGL, the games are hidden and the rest works as a normal page.

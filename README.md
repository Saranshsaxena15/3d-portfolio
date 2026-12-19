# 3D portfolio

My portfolio site. One cloud of 26,000 points rebuilds itself into each project as you scroll.

| Section | Shape | Data behind it |
|---|---|---|
| Bosch Research | Stack of pages with the retrieved ones pulled out | Illustration |
| Deepfake detector | Face with one half breaking apart | Illustration |
| Portfolio research | Growth curves | Real backtest results, 2020-2025 |
| 5G slicing | Radio blocks per slice | Real split reached in the stress run |
| Indoor navigation | Campus map with a live route | Real walking graph from the app |
| AEGIS | Suspension bridge with sensors | Illustration |
| WikiInsight | Bubbles sized by cluster | 60 largest clusters from one session |

You can drag the shapes to turn them. In the campus section, pick a room and the route is worked out and redrawn in 3D.

## Run it

```bash
npm install
npm run dev
```

`npm run build` writes the finished site to `dist/`. It is fully static, so any host works.

## How it works

- `src/shapes.js` turns each shape into a list of points with a colour.
- `src/main.js` holds the scene. A shader moves every point from one shape to the next based on scroll position.
- `src/data.js` has the numbers taken from my projects.
- `index.html` holds all the text.

Built with three.js and Vite.

If the visitor prefers reduced motion, the shapes switch without flying around. Without WebGL, the page still works as a normal page.

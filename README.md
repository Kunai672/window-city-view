# Window City View

A self-contained Three.js scene: a camera sits inside a room looking out through a window onto a procedurally generated city with animated car traffic and pedestrians. Every load generates a different city (or use `?seed=` to reproduce one).

## How to Run

Serve the repo root with any static HTTP server (ES modules require `http://`, not `file://`):

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080 in a browser.

## Controls

- None required — the camera has a subtle slow sway.
- Reload the page for a new random city.
- Use `?seed=<number>` in the URL to reproduce a specific city (e.g. `http://localhost:8080/?seed=42`).

## Features

- **Room interior**: Floor, walls, ceiling, window with frame, sill, and muntin bars.
- **Procedural city**: Seeded RNG (mulberry32), ~400×400 m extent, street grid with blocks 24–40 m, roads 9 m wide, sidewalks 3 m wide. 1–4 buildings per block, heights 10–90 m.
- **Facade textures**: Shared canvas textures (6 variants) with procedural window grids (lit/unlit windows).
- **Roads & sidewalks**: Textured planes with lane markings.
- **Traffic**: 25–40 cars (body, cabin, wheels, emissive head/taillights) driving in correct lane directions, wrapping at city bounds.
- **Pedestrians**: 30–60 simple figures (body, head, limbs) walking on sidewalks with bobbing gait, wrapping at bounds.
- **Lighting**: Hemisphere + directional sun with PCF soft shadows (2048² shadow map), fog, sky-blue background.
- **Performance**: Merged static geometry where practical, shared materials/textures, target <600 draw calls.
- **Debug hook**: After first frame, `window.__ready = true` and `window.__scene = { seed, buildingCount, carCount, personCount, drawCalls }`. Also `window.__stats()` for live stats.

## Tech Notes

- **Three.js r160** vendored at `vendor/three.module.min.js` (MIT license) — no npm, no bundler.
- **Import map** in `index.html` maps `"three"` to the vendored file.
- **Seeded RNG**: mulberry32, seed from `?seed=` URL param or `Math.random()` each load. Seed displayed on screen and in console.
- **Procedural textures**: Canvas-generated for building facades, roads, sidewalks, lane markings — no image assets needed.
- **Animation**: Delta-time loop, `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`, resize handling.
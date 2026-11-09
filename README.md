# Window City View

A self-contained Three.js scene: a camera sits inside a room looking out through a window onto a procedurally generated city with animated car traffic and pedestrians. Every load generates a different city (or use `?seed=` to reproduce one).

## How to Run

Serve the repo root with any static HTTP server (ES modules require `http://`, not `file://`):

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080 in a browser.

## Controls

- **Mouse drag**: Click and drag on the canvas to rotate the view (yaw/pitch). Yaw clamped to ±70°, pitch clamped to -15°..+35°. Motion is smoothed (lerp). Release to resume gentle idle sway.
- Reload the page for a new random city.
- Use `?seed=<number>` in the URL to reproduce a specific city (e.g. `http://localhost:8080/?seed=42`).

## Features

- **Room interior**: Floor, walls, ceiling, window with frame and sill (no muntin bars — clear glass). Small potted plant and curtain hint on sill for coziness.
- **Camera position**: ~0.9 m from window plane, eye level at 1.65 m (window sill at 1.2 m), 70° FOV for an immersive upper-floor view through the window showing street and buildings.
- **Clear window**: Glass pane is a transparent `MeshPhysicalMaterial` (transmission 0, opacity 0.03, no tint) — reads as essentially invisible open glass. (Any `transmission > 0` would make three.js re-render the whole scene into a full-screen target every frame, so it is kept at 0.)
- **Procedural city**: Seeded RNG (mulberry32), ~400×400 m extent, street grid with blocks 24–40 m, roads 9 m wide, sidewalks 3 m wide. 1–4 buildings per block, heights 12–100 m.
- **Building keep-out zone**: Guaranteed 25 m clearance in front of window — no building can intersect the room or the keep-out volume. Ground plane covers room footprint.
- **Continuous roads**: Each street drawn as a full-length strip spanning the entire city extent — no gaps between intersections. Crosswalks at every intersection.
- **Facade variants**: 8 texture styles (brick, concrete, glass curtain wall, eclectic) with per-building color tint, procedural window grids (70% lit at dusk), material detailing (brick courses, panel joints, mullions).
- **Rooftop clutter**: AC units, water towers, antennas, parapets on ~40% of buildings.
- **Roads & sidewalks**: Asphalt texture with aggregate noise and cracks; concrete paver sidewalk texture with stains; dashed yellow center lines, solid white edge lines; crosswalk stripes.
- **Street lamps**: Poles with arms and emissive bulbs along roads (every 40 m); only the 4 nearest lamps cast real PointLights for warm pools of light (each point light costs per-fragment work on every lit material, so the count is capped).
- **Traffic**: 25–40 cars across 5 body shapes (sedan, SUV, hatchback, coupe, van) with random colors, clearcoat paint, emissive head/taillights, driving in correct lanes with wheels/lights attached to the body, wrapping at bounds.
- **Pedestrians**: 30–60 varied figures (adults, children) with varied heights, clothing colors, skin tones, hair, walking bob/sway gait, some with bags.
- **Dusk sky**: Gradient dome (deep blue zenith → purple twilight → warm orange horizon → pale glow), low western sun disk, 6 drifting cloud layers.
- **Lighting**: Hemisphere (cool sky / warm ground), low directional sun (warm, long shadows, 2048² PCF soft shadow map rendered once — the scene's shadows are static), ambient fill, 4 nearest-lamp point lights, fog tuned to palette, ACES filmic tone mapping.
- **Performance**: InstancedMeshes for buildings (per facade variant), cars (per shape: body + merged parts), pedestrians (per archetype), street lamps (merged). ~210 draw calls / ~37k triangles at seed 42 (target <900).
- **Debug hook**: After first frame, `window.__ready = true` and `window.__scene = { seed, buildingCount, carCount, personCount, drawCalls, clearanceM, fov, cameraDistanceToWindow, cameraHeight, camera: { getYaw, getPitch } }`. Also `window.__stats()` for live stats, `window.__carAnimData`, `window.__pedAnimData` for position inspection.

## Tech Notes

- **Three.js r160** vendored at `vendor/three.module.min.js` (MIT license) — no npm, no bundler.
- **Import map** in `index.html` maps `"three"` to the vendored file.
- **Seeded RNG**: mulberry32, seed from `?seed=` URL param or `Math.random()` each load. Seed displayed on screen and in console.
- **Procedural textures**: Canvas-generated for building facades, roads, sidewalks, lane markings, crosswalks, sky, clouds, sun — no image assets needed.
- **Animation**: Delta-time loop, `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`, resize handling.
- **Mouse drag**: PointerEvents on canvas, clamped yaw/pitch, lerp smoothing, idle sway blend-in on release.
# Window City View

A self-contained Three.js scene: a camera sits inside a high-rise room looking out through a window onto a procedurally generated city with animated car traffic and pedestrians. Every load generates a different city (or use `?seed=` to reproduce one).

## How to Run

Serve the repo root with any static HTTP server (ES modules require `http://`, not `file://`):

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080 in a browser. The asset gallery is at http://localhost:8080/assets (it redirects to /assets.html) or directly at http://localhost:8080/assets.html.

## Controls

- **Mouse drag**: Click and drag on the canvas to rotate the view (yaw/pitch). Yaw clamped to ±70°, pitch clamped to -75°..+30° (high-rise: deep downward pitch allowed to look down at the city from ~25 floors up). Motion is smoothed (lerp). Release to resume gentle idle sway.
- Reload the page for a new random city.
- Use `?seed=<number>` in the URL to reproduce a specific city (e.g. `http://localhost:8080/?seed=42`).
- Optional view sharing: `?yaw=<deg>&pitch=<deg>` overrides initial camera angles (clamped).

## Asset Gallery

Open http://localhost:8080/assets — this route redirects to http://localhost:8080/assets.html (`assets/index.html` → `../assets.html`) — to preview every asset variant in a labeled grid with a slow turntable. Drag to orbit, double-click to toggle auto-spin. All 26 variants come from `src/assets.js`, the single source of truth shared with the main scene.

## Features

- **High-rise interior**: Camera at floor 25 (~91.65 m up: 25 × 3.6 m + 1.65 m eye level), room positioned at the south face of our own tower. Window sill at 0.75 m, resting pitch −27° so the horizon sits above the window centre and the city reads from above.
- **Clear window**: Glass pane is a transparent `MeshPhysicalMaterial` (transmission 0, opacity 0.03, no tint) — reads as essentially invisible open glass.
- **Procedural city**: Seeded RNG (mulberry32), ~400×400 m extent, street grid with blocks 24–40 m, roads 9 m wide, sidewalks 3 m wide. Up to 3 non-overlapping buildings per block, with heights by style.
- **Our building plot**: The block containing (0,0) is reserved for our high-rise tower. No other buildings crowd a 15 m margin around it; an 85 m mid-rise ring keeps foreground blocks below ~41.7 m so the street grid stays visible from the window.
- **Building keep-out zone**: Guaranteed 25 m clearance in front of window — no building can intersect the room or the keep-out volume.
- **Continuous roads**: Each street drawn as a full-length strip spanning the entire city extent — no gaps between intersections. Crosswalks at every intersection.
- **Building styles** (from ASSETS registry): Residential (12–60 m), Office Tower (50–120 m), Shopfront (8–20 m, awning/signage), Mixed Use (20–80 m). Per-style masonry, concrete, and curtain-wall textures use floor- and bay-scaled mapping, varied emissive windows, and roof details.
- **Street furniture** (from ASSETS registry): Benches, trash bins, street trees, planters, bike racks, newsstands, mailboxes — merged into a single mesh for performance.
- **Rooftop clutter**: AC units, water towers, antennas, parapets on buildings per style probability.
- **Roads & sidewalks**: Physically tiled asphalt with aggregate and hairline cracks, staggered concrete pavers, raised curbs, dashed center lines, and transparent zebra-crossing markings.
- **Street lamps**: Poles with arms and emissive bulbs along roads (every 40 m); four nearby lamps create warm street pools, with a low-level practical light inside the room.
- **Traffic** (7 CAR_TYPES from ASSETS registry): Sedan, SUV, Hatchback, Coupe, Van, Taxi (yellow), Small Truck (commercial). Each with distinct proportions, wheel sizes, color palettes. Lane offsets clamped so cars **never enter our building plot** — verified by `scripts/check-collisions.mjs`.
- **Pedestrians** (4 PEDESTRIAN_TYPES from ASSETS registry): Adult (business/casual/winter), Child (casual/school), Elderly (casual/walker), Worker (construction/delivery/maintenance with hi-vis vests). Varied heights, clothing, walking gait with bob/sway.
- **Dusk sky**: Atmospheric blue-hour gradient, soft sunset glow, low sun disk, and five translucent drifting cloud banks.
- **Lighting**: Cool sky and warm ground hemisphere light, warm low-angle sun (2048² PCF soft shadow map rendered once), restrained ambient fill, four street lamps plus one warm room light, distance haze, and ACES filmic tone mapping.
- **Performance**: InstancedMeshes for buildings (per facade variant), cars (per CAR_TYPES entry), pedestrians (per PEDESTRIAN_TYPES entry), street lamps (merged), and street furniture (merged). Live draw-call and object counts are available under Scene details.
- **Debug hook**: After first frame, `window.__ready = true` and `window.__scene = { seed, buildingCount, carCount, personCount, drawCalls, clearanceM, fov, cameraDistanceToWindow, cameraHeight, highriseFloor, ourPlot, assetCounts, camera: { getYaw, getPitch }, carPositions, pedPositions, carIntersectsPlot }`. Also `window.__stats()` for live stats including `assetCounts`, `window.__carAnimData`, `window.__pedAnimData` for position inspection.

## Asset Registry (src/assets.js)

### CAR_TYPES (7)
| ID | Name | Length | Width | Height | Cabin Ratio | Wheel Radius | Color Palettes |
|----|------|--------|-------|--------|-------------|--------------|----------------|
| sedan | Sedan | 4.2–4.8 | 1.7–1.9 | 1.3–1.5 | 0.55 | 0.32 | monochrome, warm, dark, vivid |
| suv | SUV | 4.5–5.0 | 1.8–2.0 | 1.5–1.8 | 0.60 | 0.37 | monochrome, warm, dark, vivid |
| hatchback | Hatchback | 3.8–4.3 | 1.6–1.8 | 1.35–1.5 | 0.50 | 0.31 | monochrome, warm, dark, vivid |
| coupe | Coupe | 4.0–4.6 | 1.7–1.9 | 1.2–1.4 | 0.45 | 0.32 | monochrome, warm, dark, vivid |
| van | Van | 4.8–5.5 | 1.9–2.1 | 1.8–2.1 | 0.70 | 0.37 | monochrome, warm, dark, vivid |
| taxi | Taxi | 4.2–4.8 | 1.7–1.9 | 1.3–1.5 | 0.55 | 0.32 | taxi (yellow) |
| small_truck | Small Truck | 5.0–5.8 | 2.0–2.2 | 2.0–2.4 | 0.40 | 0.40 | commercial |

### PEDESTRIAN_TYPES (4)
| ID | Name | Height | Body Ratio | Speed | Scale | Variations |
|----|------|--------|------------|-------|-------|------------|
| adult | Adult | 1.75 | 0.65 | 0.9–1.5 | 1.0 | business, casual, winter |
| child | Child | 1.25 | 0.55 | 0.6–1.1 | 0.7 | casual, school |
| elderly | Elderly | 1.65 | 0.60 | 0.5–0.9 | 0.95 | casual, walker |
| worker | Worker | 1.80 | 0.62 | 1.0–1.4 | 1.05 | construction, delivery, maintenance |

### BUILDING_STYLES (4)
| ID | Name | Facade Styles | Height Range | Roof Detail Prob | Tint Hue | Tint Sat |
|----|------|---------------|--------------|------------------|----------|----------|
| residential | Residential | 0, 3 | 12–60 | 0.3 | 0–60 | 0.05–0.15 |
| office_tower | Office Tower | 1, 2 | 50–120 | 0.6 | 190–230 | 0.02–0.10 |
| shopfront | Shopfront | 0, 3 | 8–20 | 0.2 | 20–80 | 0.10–0.25 |
| mixed_use | Mixed Use | 0, 1, 3 | 20–80 | 0.4 | 0–360 | 0.05–0.20 |

### STREET_FURNITURE (7)
Bench, Trash Bin, Street Tree, Planter, Bike Rack, Newsstand, Mailbox — each with distinct geometry built from primitives.

## Tech Notes

- **Three.js r160** vendored at `vendor/three.module.min.js` (MIT license) — no npm, no bundler.
- **Import map** in `index.html` maps `"three"` to the vendored file.
- **Seeded RNG**: mulberry32, seed from `?seed=` URL param or `Math.random()` each load. Seed displayed on screen and in console.
- **Procedural textures**: Canvas-generated for building facades, roads, sidewalks, lane markings, crosswalks, sky, clouds, sun — no image assets needed.
- **Animation**: Delta-time loop, `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`, resize handling.
- **Mouse drag**: PointerEvents on canvas, clamped yaw/pitch, lerp smoothing, idle sway blend-in on release.

## Performance Guardrails

- ≤ 6 PointLights (4 nearest street lamps + 1 interior fill)
- NO material with `transmission > 0` (glass uses plain transparent material)
- `renderer.shadowMap.autoUpdate = false` with one `needsUpdate` (static shadows)
- Pixel ratio `Math.min(devicePixelRatio, 2)`
- Merged static geometries + InstancedMesh for all repeated objects
- Draw calls < ~900 (actual 204 at seed 3515738788)

## Verification

```bash
# Syntax check
node --check src/main.js
node --check src/assets.js

# Collision proof (cars never enter our building plot)
node scripts/check-collisions.mjs

# Headless load test (requires Chromium)
# Uses virtual time budget for fast screenshots
```
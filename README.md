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

Open http://localhost:8080/assets — this route redirects to http://localhost:8080/assets.html (`assets/index.html` → `../assets.html`) — to preview every asset variant in four labeled rows (Vehicles, Pedestrians, Buildings, Street Props) with a slow turntable. Drag to orbit, double-click to pause/resume the spin. All 28 variants come from `src/assets.js`, the single source of truth shared with the main scene: 7 vehicles, 10 pedestrian type/variation combinations, 4 building styles, and 7 street props. The gallery exposes `window.__gallery = { variants, expected, rows, labels, missing, scene, camera }` for inspection.

## Features

- **High-rise interior**: Camera at floor 25 (~91.65 m up: 25 × 3.6 m + 1.65 m eye level), room positioned at the south face of our own tower. Window sill at 0.75 m, resting pitch −27° so the horizon sits above the window centre and the city reads from above.
- **Clear window**: Glass pane is a transparent `MeshPhysicalMaterial` (transmission 0, opacity 0.03, no tint) — reads as essentially invisible open glass.
- **Procedural city**: Seeded RNG (mulberry32), ~400×400 m extent, street grid with blocks 24–40 m, roads 9 m wide, sidewalks 3 m wide. 2–4 non-overlapping buildings per block, with heights by style.
- **Our building plot**: The block containing (0,0) is reserved for our high-rise tower. No other buildings crowd a 15 m margin around it; a 112 m ring caps foreground buildings at ~33.6 m and a tighter 58 m ring caps the nearest at 22 m so the street grid stays visible from the window.
- **Building keep-out zone**: Guaranteed 25 m clearance in front of window — no building can intersect the room or the keep-out volume.
- **Continuous roads**: Each street drawn as a full-length strip spanning the entire city extent — no gaps between intersections. Crosswalks at every intersection.
- **Building styles** (from ASSETS registry): Residential (12–60 m), Office Tower (50–120 m), Shopfront (8–20 m), Mixed Use (20–80 m). Eight canvas facade families (brick, concrete, curtain-wall glass, stone, brownstone, shopfront, modern ribbon, deco) are tiled at a floor/bay-scaled world size with lit-window emissive maps. Each style also gets its own ground-floor storefront/lobby band, plus awnings, balconies, mechanical crowns, penthouses, water towers, antennas and parapets so the silhouettes read as different building types.
- **Street furniture** (from ASSETS registry): Benches, trash bins, street trees, planters, bike racks, newsstands, mailboxes — merged into a single vertex-coloured mesh for performance, with one guaranteed visible example of each type.
- **Rooftop clutter**: AC units, water towers, antennas, parapets, crowns and penthouses on buildings per style probability.
- **Roads & sidewalks**: Physically tiled asphalt with aggregate and hairline cracks, staggered concrete pavers, raised curbs, dashed center lines, and transparent zebra-crossing markings.
- **Street lamps**: Poles with arms and emissive bulbs along roads (every 40 m); four nearby lamps create warm street pools, with a low-level practical light inside the room.
- **Traffic** (7 CAR_TYPES from ASSETS registry): Sedan, SUV, Hatchback, Coupe, Van, Taxi (yellow), Small Truck (commercial). Each has a distinct body style, proportions, wheel size and colour palette; extra geometry adds sloped greenhouses, mirrors, roof racks, spoilers, taxi roof signs and truck cargo boxes, with clearcoat paint and a soft contact shadow. 44–56 cars per scene; the first seven are a showcase row on a forward road so one of every type is visible from the window. Lane offsets are clamped so cars **never enter our building plot** — verified by `scripts/check-collisions.mjs`.
- **Pedestrians** (4 PEDESTRIAN_TYPES, 10 variations, from ASSETS registry): Adult (business/casual/winter), Child (casual/school), Elderly (casual/walker), Worker (construction/delivery/maintenance with hi-vis vest and helmet). Accessories include bags, backpacks and canes; heights, clothing, skin/hair tones and walking gait vary. 52–68 people per scene; the first ten showcase every type/variation pair on a visible sidewalk.
- **Night sky**: Deep-night gradient with baked stars, a high moon disc, a faint amber city afterglow on the horizon, five dim drifting cloud banks, one slow blinking airliner crossing the far sky, and a distant skyline silhouette ring.
- **Lighting**: Cool dim hemisphere and moonlight key (2048² PCF soft shadow map rendered once), restrained ambient fill, warm street-lamp pools plus one warm room light, cool distance haze, and ACES filmic tone mapping.
- **Performance**: InstancedMeshes for buildings (per facade variant), cars (per CAR_TYPES entry), pedestrians (per PEDESTRIAN_TYPES entry), base bands, balconies and rooftop details; merged geometry for street lamps, awnings and street furniture. Live draw-call and object counts are available under Scene details.
- **Debug hook**: After first frame, `window.__ready = true` and `window.__scene = { seed, buildingCount, carCount, personCount, drawCalls, clearanceM, fov, cameraDistanceToWindow, cameraHeight, highriseFloor, ourPlot, assetCounts, camera: { getYaw, getPitch }, carPositions, pedPositions, carIntersectsPlot, variantCoverage, sampleFrame, registry, scene, renderer, THREE, cam }`. `assetCounts` includes `carTypes`, `pedestrianTypes`, `pedestrianVariations`, `buildingStyles`, `facadeVariants` and `streetFurniture`. `variantCoverage()` returns per-variant `{ count, visible }` for cars, pedestrians, pedestrian variations, building styles, facade variants and street furniture. Also `window.__stats()` for live stats and `window.__carAnimData` / `window.__pedAnimData` for position inspection.

## Asset Registry (src/assets.js)

### CAR_TYPES (7)
| ID | Name | Length | Width | Height | Cabin Ratio | Wheel Radius | Body Style | Distinct Features | Color Palettes |
|----|------|--------|-------|--------|-------------|--------------|------------|-------------------|----------------|
| sedan | Sedan | 4.2–4.8 | 1.7–1.9 | 1.3–1.5 | 0.55 | 0.32 | sedan | long hood/trunk, mirrors | monochrome, warm, dark, vivid |
| suv | SUV | 4.5–5.0 | 1.8–2.0 | 1.5–1.8 | 0.60 | 0.37 | suv | tall roof, roof rack, mirrors | monochrome, warm, dark, vivid |
| hatchback | Hatchback | 3.8–4.3 | 1.6–1.8 | 1.35–1.5 | 0.50 | 0.31 | hatchback | short rear deck, mirrors | monochrome, warm, dark, vivid |
| coupe | Coupe | 4.0–4.6 | 1.7–1.9 | 1.2–1.4 | 0.45 | 0.32 | coupe | low roof, rear spoiler | monochrome, warm, dark, vivid |
| van | Van | 4.8–5.5 | 1.9–2.1 | 1.8–2.1 | 0.70 | 0.37 | van | tall boxy body, mirrors | monochrome, warm, dark, vivid |
| taxi | Taxi | 4.2–4.8 | 1.7–1.9 | 1.3–1.5 | 0.55 | 0.32 | sedan | yellow paint, roof sign | taxi (yellow) |
| small_truck | Small Truck | 5.0–5.8 | 2.0–2.2 | 2.0–2.4 | 0.40 | 0.40 | truck | forward cab, cargo box | commercial |

### PEDESTRIAN_TYPES (4 types, 10 variations)
| ID | Name | Height | Body Ratio | Speed | Scale | Accessory | Variations |
|----|------|--------|------------|-------|-------|-----------|------------|
| adult | Adult | 1.75 | 0.65 | 0.9–1.5 | 1.0 | shoulder bag | business, casual, winter |
| child | Child | 1.25 | 0.55 | 0.6–1.1 | 0.7 | backpack | casual, school |
| elderly | Elderly | 1.65 | 0.60 | 0.5–0.9 | 0.95 | cane | casual, walker |
| worker | Worker | 1.80 | 0.62 | 1.0–1.4 | 1.05 | hi-vis vest + helmet | construction, delivery, maintenance |

### BUILDING_STYLES (4 styles, 8 facade families)
| ID | Name | Facade Variants | Height Range | Roof Detail Prob | Base Band | Signature Details |
|----|------|-----------------|--------------|------------------|-----------|-------------------|
| residential | Residential | 0 (brick), 4 (brownstone) | 12–60 | 0.55 | residential stoops | balconies, water towers |
| office_tower | Office Tower | 1 (concrete), 2 (curtain wall), 7 (deco) | 50–120 | 0.92 | office lobby | mechanical crown, antenna |
| shopfront | Shopfront | 5 (shopfront) | 8–20 | 0.60 | lit storefronts | awnings, parapet |
| mixed_use | Mixed Use | 3 (stone), 6 (modern) | 20–80 | 0.68 | mixed storefronts | awnings, rooftop penthouse |

### STREET_FURNITURE (7)
Bench, Trash Bin, Street Tree, Planter, Bike Rack, Newsstand, Mailbox — each with distinct geometry and colour, merged into one vertex-coloured mesh, with one guaranteed visible showcase example of each type.

## Tech Notes

- **Three.js r160** vendored at `vendor/three.module.min.js` (MIT license) — no npm, no bundler.
- **Import map** in `index.html` maps `"three"` to the vendored file.
- **Seeded RNG**: mulberry32, seed from `?seed=` URL param or `Math.random()` each load. Seed displayed on screen and in console.
- **Procedural textures**: Canvas-generated for 8 building facade families, ground-floor storefront bands, distant skyline windows, roads, sidewalks, lane markings, crosswalks, sky, stars, clouds and moon — no image assets needed.
- **Animation**: Delta-time loop, `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`, resize handling.
- **Mouse drag**: PointerEvents on canvas, clamped yaw/pitch, lerp smoothing, idle sway blend-in on release.

## Performance Guardrails

- ≤ 6 PointLights (4 nearest street lamps + 1 interior fill)
- NO material with `transmission > 0` (glass uses plain transparent material)
- `renderer.shadowMap.autoUpdate = false` with one `needsUpdate` (static shadows)
- Pixel ratio `Math.min(devicePixelRatio, 2)`
- Merged static geometries + InstancedMesh for all repeated objects
- Estimated draw units (meshes + material groups) < 900; `scripts/check-variants.mjs` measures ~607–657 across the seeded test set

## Verification

```bash
# Syntax checks
node --check src/main.js
node --check src/assets.js
node --check scripts/check-variants.mjs

# Variant coverage + scene-state proof (no browser or GPU required)
node scripts/check-variants.mjs
node scripts/check-variants.mjs 42 3515738788   # custom seeds

# Collision proof (cars never enter our building plot)
node scripts/check-collisions.mjs
```

`scripts/check-variants.mjs` maps the bare `three` specifier to the vendored build and stubs only `WebGLRenderer` plus a minimal DOM/canvas, so it runs the real `src/main.js` scene in Node and inspects `window.__scene`. It verifies that every car type, pedestrian type/variation pair, building style and street-prop type is instantiated and visible in normal seeded scenes; that all eight facade families are used in the scene; that the gallery builds all 28 previews; that car part material groups map 1:1 to their material list; that seeded scenes reproduce exactly; that `?yaw=`/`?pitch=` overrides clamp correctly; and that the point-light, transmission and draw-unit guardrails hold. It requires Node ≥ 22.15 for `module.registerHooks`. No image files are produced; failures are reported as text and exit code 1.
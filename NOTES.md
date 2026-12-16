# NOTES.md — Design Decisions & Implementation Notes

## Project Overview
Self-contained Three.js r160 scene: interior high-rise room view through a window onto a procedural city with traffic and pedestrians. No build step, no npm dependencies.

## Layout Parameters

| Parameter | Value | Notes |
|-----------|-------|-------|
| City extent | 520 × 520 m | Square area centered at origin |
| Block size | 20–34 m | Random per block, plus road/sidewalk width |
| Road width | 9 m | Two-lane (one each direction) |
| Sidewalk width | 3 m | On both sides of every road |
| Buildings per block | 5–10 | Random; more in the forward view corridor; ~300 buildings total |
| Building footprint | 6–20 m | Clamped to block size; small + packed for a dense rooftop sea |
| Building height | by style, capped 55–80 m | Below the eye line so the city reads as a rooftop sea; our tower excepted |
| Car count | 60–78 | Random per load; one of every 7 registry type guaranteed on a visible road |
| Pedestrian count | 52–68 | Random per load; every type/variation pair guaranteed on a visible sidewalk |
| Car speed | 4–14 m/s | ~14–50 km/h |
| Pedestrian speed | 0.5–1.5 m/s | Walking pace by type |
| **High-rise floor** | **25** | 91.65 m eye level (15–40 range) |
| **Floor height** | **3.6 m** | 25 × 3.6 m + 1.65 m eye level |
| **Keep-out distance** | **25 m** | Minimum clearance from window plane to any building |
| **Plot margin** | **15 m** | Clear plaza around our tower |
| **Near ring** | **112 m / 58 m** | Foreground capped at ~46.6 m; nearest ring capped at 28 m |
| **Resting pitch** | **−14°** | Near-level reference framing: horizon mid-frame, rooftop sea below |
| **Camera FOV** | **70°** | Immersive, shows street & buildings |
| **Camera distance to window** | **0.55 m** | Close to glass; bold pane grid (4 mullions + 2 transoms) crosses the view |
| **Camera height** | **91.65 m** | Floor 25 (90 m) + 1.65 m eye level |
| **Window size** | **4 × 2.55 m** | Bottom at 0.75 m (upper-floor sill) |
| **Pitch clamp** | **-75°..+30°** | Deep downward allowed (look down at city) |
| **Yaw clamp** | **±70°** | Prevents looking through side walls |

## Asset Registry (src/assets.js) — Single Source of Truth

### CAR_TYPES (7 types)
Cars share a `MeshPhysicalMaterial` with clearcoat. Each type has its own body style (hood/trunk steps, roof ratio, greenhouse taper), wheel size, and optional mirrors, roof rack, spoiler, taxi roof sign or truck cargo box. Windows/wheels/lights/shadow/cargo are merged into one InstancedMesh per type with one material group per part. Lane offset clamped to `|o| <= ROAD_WIDTH/2 - width/2 - 0.3` so the whole car stays in the road strip — **our building plot is inset from every road by SIDEWALK_WIDTH (3 m), so collision is geometrically impossible**. Verified by `scripts/check-collisions.mjs` (8 seeds, 1.15M samples, 0 intersections). The first seven cars are a showcase row on a forward road so every type is visible from the window.

| ID | Length | Width | Height | Cabin Ratio | Wheel R/W | Body Style / Features | Color Palettes |
|----|--------|-------|--------|-------------|-----------|-----------------------|----------------|
| sedan | 4.2–4.8 | 1.7–1.9 | 1.3–1.5 | 0.55 | 0.32/0.22 | sedan, mirrors | mono, warm, dark, vivid |
| suv | 4.5–5.0 | 1.8–2.0 | 1.5–1.8 | 0.60 | 0.37/0.25 | SUV, roof rack, mirrors | mono, warm, dark, vivid |
| hatchback | 3.8–4.3 | 1.6–1.8 | 1.35–1.5 | 0.50 | 0.31/0.20 | hatchback, mirrors | mono, warm, dark, vivid |
| coupe | 4.0–4.6 | 1.7–1.9 | 1.2–1.4 | 0.45 | 0.32/0.22 | coupe, spoiler | mono, warm, dark, vivid |
| van | 4.8–5.5 | 1.9–2.1 | 1.8–2.1 | 0.70 | 0.37/0.25 | van, mirrors | mono, warm, dark, vivid |
| taxi | 4.2–4.8 | 1.7–1.9 | 1.3–1.5 | 0.55 | 0.32/0.22 | sedan, roof sign | taxi (fixed yellow) |
| small_truck | 5.0–5.8 | 2.0–2.2 | 2.0–2.4 | 0.40 | 0.40/0.30 | forward cab, cargo box | commercial |

### PEDESTRIAN_TYPES (4 types, 10 variations)
Merged geometry per type: clothing (torso+hips+arms), skin (head), hair, pivoted legs with vertex-coloured shoes, and a vertex-coloured accessory (bag, backpack, cane, or hi-vis vest + helmet). Each mesh uses `instanceColor`. Walking animation: bob (0.022 m), body sway, alternating leg swing. **Sidewalks never enter our plot; double-checked at spawn.** The first ten pedestrians showcase every type/variation pair on a visible sidewalk.

| ID | Height | Body Ratio | Speed | Scale | Accessory | Variations |
|----|--------|------------|-------|-------|-----------|------------|
| adult | 1.75 | 0.65 | 0.9–1.5 | 1.0 | shoulder bag | business (dark blue), casual, winter (cool) |
| child | 1.25 | 0.55 | 0.6–1.1 | 0.7 | backpack | casual, school |
| elderly | 1.65 | 0.60 | 0.5–0.9 | 0.95 | cane | casual, walker |
| worker | 1.80 | 0.62 | 1.0–1.4 | 1.05 | hi-vis vest + helmet | construction/delivery/maintenance |

### BUILDING_STYLES (4 styles, 8 facade families)
Facade variants come directly from the style's `facadeVariants` list (0 brick, 1 concrete, 2 curtain wall, 3 stone, 4 brownstone, 5 shopfront, 6 modern ribbon, 7 deco). Each facade atlas is a 2×2 tile of 256×320 cells with punched/ribbon/curtain windows, lit-window emissive maps, masonry or panel joints and per-tile tone shifts; a vertex shader maps tiles to world size so window rhythm stays believable. Per-instance tint HSL comes from style ranges. The forward view corridor cycles every (style, variant) pair so all four styles and all eight facade families appear in the scene. **Our tower uses variant 2 (glass curtain wall), placed at north of our plot; room at south face so tower never blocks +Z view.**

| ID | Facade Variants | Height Range | Roof Detail | Base Band / Signature Details |
|----|-----------------|--------------|-------------|-------------------------------|
| residential | 0 (brick), 4 (brownstone) | 12–60 | 0.55 | residential stoops, balconies, water towers |
| office_tower | 1 (concrete), 2 (curtain wall), 7 (deco) | 50–120 | 0.92 | office lobby, mechanical crown + antenna |
| shopfront | 5 (shopfront) | 8–20 | 0.60 | lit storefronts, awnings, parapet |
| mixed_use | 3 (stone), 6 (modern) | 20–80 | 0.68 | mixed storefronts, awnings, rooftop penthouse |

### STREET_FURNITURE (7 types)
Merged into one vertex-coloured mesh (bench, cylinder, tree, box, rack). Placed on sidewalks, skipped if within 2 m of our plot. One visible showcase example of every type is guaranteed on a forward sidewalk.

## Seed Handling
- **Source**: `?seed=` URL query parameter, else `Math.random()` (32-bit).
- **RNG**: mulberry32 (fast, good quality, deterministic).
- **Exposed**: On-screen (`#seed-value`), console (`console.log`), `window.__scene.seed`.
- **Reproducibility**: Same seed → identical city layout, building placements, traffic/pedestrian initial positions, texture variants.

## Procedural Textures (Canvas-based, no external assets)

| Texture | Variants | Size | Details |
|---------|----------|------|---------|
| Building facade | 8 | 512×640 | 2×2 atlas of 256×320 cells; brick, concrete, curtain wall, stone, brownstone, shopfront, modern ribbon and deco families; punched/ribbon/curtain windows, lit-window emissive maps, masonry/panel joints, sills, tone shifts |
| Base band | 4 | 512×128 | Ground-floor storefronts/lobbies for shopfront, mixed, office and residential: lit bays, awnings, doors, interior silhouettes, emissive map |
| Distant skyline | 1 | 128×256 | Dark silhouette with sparse warm/cool window dots |
| Road | 1 | 512×512 | Dark asphalt + aggregate noise + crack lines |
| Sidewalk | 1 | 512×512 | Concrete pavers with joint lines + stains |
| Lane markings | 1 | 512×64 | Dashed yellow center, solid white edges |
| Crosswalk | 1 | 512×128 | White stripes on asphalt |
| Sky dome | 1 | 1024×512 | Gradient: deep blue → purple twilight → warm orange → pale horizon |
| Cloud | 1 | 512×192 | Soft radial puffs, transparent edges |
| Sun disk | 1 | 256×256 | Radial gradient: bright core → warm glow → transparent |

All textures use `THREE.CanvasTexture` with `RepeatWrapping`/`ClampToEdgeWrapping`, `SRGBColorSpace`. Facade and base-band textures are mapped in the vertex shader to each building's real world width and height, so the tile size stays constant as buildings vary.

## Geometry & Materials

### High-Rise Room Interior
- Dimensions: 8 × 6 × 3.5 m (W × D × H), wall thickness 0.3 m.
- Window: 4 × 2.55 m, bottom at 0.75 m (upper-floor sill), centered.
- Frame/sill: Brown wood material (0x3d2b1f), interior + exterior sills. Exterior sill back face is offset 0.08 m beyond the bottom frame front face (no coplanar z-fighting); glass sits 0.03 m outside the frame and uses `depthWrite: false`.
- **Glass**: `MeshPhysicalMaterial` with `transmission: 0`, `opacity: 0.03`, `color: 0xffffff`, `depthWrite: false` — essentially invisible clear glass. (`transmission > 0` forces three.js to re-render the whole opaque scene into a full-screen transmission target every frame; at opacity 0.03 the pane looks identical without it.)
- **No muntin bars** — removed entirely for unobstructed view.
- **Cozy details**: Potted plant on interior sill, sheer curtain hint on left.
- Positioned at world Y = HIGHRISE_FLOOR * FLOOR_HEIGHT (25 * 3.6 = 90 m), X = ourTower.x, Z = ourTower.southFace + ROOM_DEPTH/2 + WALL_THICKNESS/2 (back wall flush with tower south face).

### Buildings (InstancedMesh per facade variant)
- Unit cube `BoxGeometry` scaled per instance via instanceMatrix.
- Facade material: shared canvas texture variant, per-instance color tint via `instanceColor` (InstancedBufferAttribute). `onBeforeCompile` scales UVs by each instance's real world width/height so the facade tile rhythm stays constant.
- Roof: separate InstancedMesh (slightly larger, dark material).
- Rooftop clutter (per style probability): AC units, water towers, antennas, parapets, mechanical crowns and penthouses — separate InstancedMesh per type.
- Ground-floor style layers: one instanced base band per style (storefront/lobby texture), merged awnings for shopfront/mixed-use, instanced balconies for residential. All share the same footprint as their building.
- Shadows: cast + receive.
- **Keep-out enforcement**: Building placement loop checks AABB against keep-out box. Any intersecting building is skipped. Post-placement assertion verifies zero intersections for every non-tower building.
- **Forward view corridor**: cycles every (style, facade variant) pair so all four styles and all eight facade families appear in the initial view, not just city-wide.
- **Our tower**: Glass curtain wall (variant 2), footprint = plot width - 4, depth = plot depth * 0.4, height = floor * 3.6 + room height + 2. Water tower on roof.

### Roads & Sidewalks (continuous full-extent strips)
- Horizontal roads: `PlaneGeometry(CITY_EXTENT, ROAD_WIDTH)` at each grid line Y.
- Vertical roads: `PlaneGeometry(ROAD_WIDTH, CITY_EXTENT)` at each grid line X.
- Sidewalks: same full-extent strips on both sides of each road.
- Lane markings: dashed yellow center lines on transparent planes.
- Crosswalks: white stripes at every intersection (both directions).
- All receive shadows.

### Street Lamps (merged)
- Lamp parts (post, arm, head, bulb) merged into three meshes (post+arm, head, bulb) across the whole city.
- Emissive bulbs (`MeshBasicMaterial` warm yellow).
- Only the **4 nearest lamps (<60 m from the camera)** get a real `PointLight` (warm, 35 m range, decay 1.8) for light pools — each point light is evaluated per-fragment on every lit material, so the count is hard-capped.

### Street Furniture (merged single mesh)
- All furniture items merged into one BufferGeometry, one vertex-coloured MeshStandardMaterial.
- Cast + receive shadows.

### Cars (InstancedMesh per CAR_TYPES entry: 7 types)
- Per-type merged geometry: body+cabin+hood/trunk/pillars/mirrors/rack/spoiler, plus one parts mesh (glass greenhouse, wheels, headlights, taillights, contact shadow, cargo box) with one material group per part.
- Per-instance: random color from palette, position/orientation via instanceMatrix.
- Animation: update instanceMatrix each frame (delta-time movement along roads, lane offset, wrapping).
- **Runtime collision guard**: `carIntersectsPlot()` asserts no car center+half-extents ever enters our plot. Lane clamping at spawn guarantees this.

### Pedestrians (InstancedMesh per PEDESTRIAN_TYPES entry: 4 types)
- Per-type geometry: clothing, skin (head), hair, two pivoted legs with vertex-coloured shoes, accessory geometry, contact shadow — each with `instanceColor` where appropriate.
- Per-instance: variation-tinted clothing color, skin tone, hair color, height, bulk.
- Animation: walking bob, body sway, alternating leg swing via instanceMatrix update each frame.

## Sky & Atmosphere
- **Sky dome**: Inverted sphere (500 m radius) with gradient canvas texture, `BackSide`, no fog/depthWrite.
- **Clouds**: 5 large planes (110×30 m) at 112–145 m height, drifting slowly (0.2–0.6 m/s), wrapping.
- **Sun disk**: Plane at (-260, 142, 440) with radial gradient texture, billboarded.
- **Distant skyline**: 46 low-detail silhouette blocks on a 280–380 m ring, with a window-dot texture.
- **Fog**: `THREE.Fog(0x252c38, 140, 390)` — cool night haze that hides the finite ground edge.

## Lighting (Night from Altitude)
- **HemisphereLight**: Sky 0x8fa5c8 (cool) / Ground 0x3c3a44, intensity 0.75.
- **DirectionalLight (moonlight)**: 0xbfd2f0 (cool), intensity 0.85, position (-120, 170, 240) normalized — same direction as the old dusk sun so the one-shot shadow map still means something.
  - Shadow map: 2048×2048, PCFSoftShadowMap.
  - Shadow camera: orthographic, ±220, near 1, far 500.
  - Bias: -0.0003, normalBias 0.02.
- **Cool fill**: 0x93a8cc, intensity 0.4, from (70, 95, -160) to lift facades at night.
- **AmbientLight**: 0xa8b4c8 (cool fill), intensity 0.32.
- **PointLights**: 4 nearest street lamps (warm 0xfff0d0, 1.2 intensity, 35 m range, decay 1.8) + one warm room light (0xffd3a1, 1.4, 13 m).
- **Tone mapping**: ACESFilmic, exposure 1.12.

## Renderer Settings
- `antialias: true`
- `setPixelRatio(Math.min(devicePixelRatio, 2))`
- `shadowMap.enabled = true`, `shadowMap.type = THREE.PCFSoftShadowMap`, **`shadowMap.autoUpdate = false` + one `needsUpdate`** — the sun and all casters are static, so the 2048² map is rendered once instead of every frame (moving cars/pedestrians have `castShadow = false` so they don't freeze shadows).
- `toneMapping = THREE.ACESFilmicToneMapping`, `toneMappingExposure = 1.12`

## Camera Motion (High-Rise)
- **Base position**: (ourTower.x, ROOM_WORLD_Y + 1.65, windowWorldZ - 0.55).
- **Idle sway** (always running, blended with drag):
  - Pan (yaw): ±2.5°, period 14 s, sine.
  - Tilt (pitch): ±1.0°, period 10 s, cosine.
  - Positional drift: X ±0.04 m (18 s), Y ±0.02 m (14 s), Z ±0.012 m (16 s).
- **Mouse drag**: PointerEvents on canvas.
  - Drag sensitivity: 0.004 rad/px.
  - Yaw clamp: ±70° (prevents looking through side walls).
  - Pitch clamp: -75°..+30° (allows deep downward look at city from altitude; never reads as underground — ground is right below).
  - Smoothing: lerp factor 0.1 toward drag target.
  - On release: idle sway blends back in (targetYaw/targetPitch lerp toward idle at 0.02).
- **Shareable view**: `?yaw=<deg>&pitch=<deg>` overrides initial angles (clamped).

## Asset Preview Page (/assets → assets.html)
- `/assets` serves `assets/index.html`, which redirects to `../assets.html`; `/assets.html` is the canonical gallery.
- Renders every CAR_TYPE (7), every PEDESTRIAN_TYPE variation (10 combos), BUILDING_STYLE (4), STREET_FURNITURE (7) = 28 variants in four labeled rows (Vehicles, Pedestrians, Buildings, Street Props).
- Slow auto-spin turntable, drag to orbit, double-click to pause/resume.
- Uses the exact same builder functions (`buildCarPreview`, `buildPedestrianPreview`, `buildBuildingPreview`, `buildFurniturePreview`) from `src/assets.js`.
- Exposes `window.__gallery = { variants, expected, rows, labels, missing, scene, camera }`; `missing` is computed against the registry, and a non-empty list logs an error.
- Lightweight: 1 hemisphere + 1 warm key + 1 cool fill + 1 ambient, no point lights, 45° FOV, 1024² single shadow map.

## Collision Verification (scripts/check-collisions.mjs)
Two-layer proof that cars **never** intersect OUR_BUILDING_PLOT:
1. **Static geometric proof**: For every road and the maximum car size (small_truck: 2.2 m wide, 5.8 m long), the clamped lane offset keeps the car's z-extent (or x-extent for vertical roads) strictly inside the road strip. The plot is separated from every road by at least SIDEWALK_WIDTH (3 m). Gap = SIDEWALK_WIDTH + 0.3 m > 0. Verified numerically for all roads × all seeds.
2. **Dynamic simulation**: Spawns 40 cars exactly like `createCars()` (same RNG, same clamps), steps for 120 simulated seconds at 30 Hz (144,000 samples/seed). Asserts no car AABB ever intersects the plot. Tested on 8 seeds (1, 2, 42, 99, 1234, 3172460532, 7, 2024) — **1,152,000 samples, 0 intersections**.
- Exit code 0 = pass, 1 = fail. Run with `node scripts/check-collisions.mjs [seed...]`.

## Performance Characteristics
- **Estimated draw units**: `scripts/check-variants.mjs` counts meshes + material groups across the whole scene. The seeded test set measures **~607–657 units** (target <900). Actual rendered calls are lower after frustum culling; this is a conservative upper bound.
- **Scene counts**: 54–67 buildings, 44–56 cars, 52–68 pedestrians across the checked seeds, with every registry variant represented and visible.
- **Lights**: 1 hemisphere + 1 warm directional sun + 1 cool directional fill + 1 ambient + **4** point lights (nearest street lamps) + 1 room light = 5 point lights total.
- **Transmission pass**: none (glass uses plain transparent material; car windows use a standard metallic material).
- **Shadow map**: 2048² PCFSoft single directional light, rendered **once** (static) instead of per frame.
- **Pixel ratio**: `Math.min(devicePixelRatio, 2)`.
- **Per-frame allocations**: none in the hot loop (shared `animDummy` Object3D, hoisted camera vectors).
- **No browser/GPU measurement in this environment**: the host had severe memory pressure, so validation used the Node scene-state harness rather than headless Chrome. Hardware frame rate should be spot-checked in a browser after deployment.

## Verification Checklist (programmatic, no browser)
1. `node --check src/main.js`, `node --check src/assets.js`, `node --check scripts/check-variants.mjs` → syntax OK ✓
2. `node scripts/check-variants.mjs` → 8/8 seeds pass; every car type, pedestrian type/variation pair, building style and street prop is instantiated and inside the initial view frustum; all 8 facade families are used; gallery builds 28/28 previews; car part material groups map 1:1; seed reproducibility and `?yaw=`/`?pitch=` clamps hold; no scene assertion errors; ≤6 point lights; no transmission materials; estimated draw units <900 ✓
3. `node scripts/check-collisions.mjs` → 8/8 seeds pass, 1,152,000 simulated car-position samples, 0 plot intersections ✓
4. Representative scene counts: seed 1 → 67 buildings / 45 cars / 68 people; seed 42 → 64 / 44 / 56; seed 3515738788 → 61 / 54 / 68. All pass coverage and guardrails.
5. Rendered appearance (materials, lighting, composition) should be spot-checked in a browser with `python3 -m http.server 8080`, then `http://localhost:8080/?seed=42` and `http://localhost:8080/assets`; no screenshots were produced during this task because no browser was launched.

## Three.js r160 API Notes
- `THREE.SRGBColorSpace` for canvas textures (replaces legacy `encoding`).
- `MeshPhysicalMaterial.transmission` for glass; `clearcoat`/`clearcoatRoughness` for car paint.
- `InstancedMesh.instanceMatrix` + `instanceColor` (InstancedBufferAttribute) for per-instance transforms/colors.
- `renderer.info.render.calls/triangles/points/lines` for stats.
- Import map in HTML maps `"three"` → `./vendor/three.module.min.js`.
- No `OrbitControls` or addons used (vendor is core only).

## File Structure
```
index.html              # Entry point, import map, canvas, UI
assets.html             # Asset gallery preview page (28 variants, 4 rows)
assets/index.html       # /assets redirect to ../assets.html
style.css               # Styling (fullscreen canvas, overlay info)
src/main.js             # Main scene logic (single module, ~1900 lines)
src/assets.js           # ASSETS registry + geometry/texture builders (shared)
vendor/
  three.module.min.js   # Three.js r160 ES module (670 KB)
  README.md             # License & source info
scripts/
  check-collisions.mjs  # Node-side collision proof (run with node)
  check-variants.mjs    # Node scene-state + gallery variant proof (no browser)
README.md               # User-facing documentation
NOTES.md                # This file
```

## Provenance
This branch (`fm/window-city-view-polish`) builds on main's blue-hour high-rise scene and the ASSETS registry / preview work already landed there. The polish pass adds distinct car body styles and accessories, pedestrian variation showcases, eight facade families with ground-floor base bands, awnings/balconies/crowns/penthouses, a distant skyline ring, a four-row asset gallery, and the browser-free `scripts/check-variants.mjs` scene-state proof. Earlier salvage from `fm/window-city-view-seed-fixes` and `fm/window-city-view-highrise-assets-v2` remains part of main's history.

## Known Limitations
- No collision detection between cars/pedestrians.
- Cars/pedestrians wrap instantly at bounds (no turnaround).
- Building interiors not modeled (facade only).
- Facade families are texture variants, not unique floor plans.
- No day/night cycle or dynamic time-of-day.
- Mouse drag is the only interaction (no keyboard, no touch pinch-zoom).
- No browser/GPU frame-rate measurement in this pass; validation used the Node scene-state harness.
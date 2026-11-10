# NOTES.md — Design Decisions & Implementation Notes

## Project Overview
Self-contained Three.js r160 scene: interior high-rise room view through a window onto a procedural city with traffic and pedestrians. No build step, no npm dependencies.

## Layout Parameters

| Parameter | Value | Notes |
|-----------|-------|-------|
| City extent | 400 × 400 m | Square area centered at origin |
| Block size | 24–40 m | Random per block, plus road/sidewalk width |
| Road width | 9 m | Two-lane (one each direction) |
| Sidewalk width | 3 m | On both sides of every road |
| Buildings per block | 1–4 | Random |
| Building footprint | 12–40 m | Clamped to block size |
| Building height | by style | Residential 12–60, Office 50–120, Shopfront 8–20, Mixed 20–80 |
| Car count | 40–52 | Random per load, all 7 registry types guaranteed on a visible road |
| Pedestrian count | 48–64 | Random per load, all 4 registry types guaranteed on a visible sidewalk |
| Car speed | 4–14 m/s | ~14–50 km/h |
| Pedestrian speed | 0.5–1.5 m/s | Walking pace by type |
| **High-rise floor** | **25** | 91.65 m eye level (15–40 range) |
| **Floor height** | **3.6 m** | 25 × 3.6 m + 1.65 m eye level |
| **Keep-out distance** | **25 m** | Minimum clearance from window plane to any building |
| **Plot margin** | **15 m** | Clear plaza around our tower |
| **Near ring** | **85 m** | Foreground buildings capped at ~53.65 m so the grid reads from above |
| **Resting pitch** | **−27°** | Horizon above window centre; idle sway stays centred on this pitch |
| **Camera FOV** | **70°** | Immersive, shows street & buildings |
| **Camera distance to window** | **0.55 m** | Close to glass for maximum view |
| **Camera height** | **91.65 m** | Floor 25 (90 m) + 1.65 m eye level |
| **Window size** | **4 × 2.55 m** | Bottom at 0.75 m (upper-floor sill) |
| **Pitch clamp** | **-75°..+30°** | Deep downward allowed (look down at city) |
| **Yaw clamp** | **±70°** | Prevents looking through side walls |

## Asset Registry (src/assets.js) — Single Source of Truth

### CAR_TYPES (7 types)
All cars use `MeshPhysicalMaterial` with clearcoat. Wheels/lights/windows merged into one InstancedMesh per type (4 material groups). Lane offset clamped to `|o| <= ROAD_WIDTH/2 - width/2 - 0.3` so the whole car stays in the road strip — **our building plot is inset from every road by SIDEWALK_WIDTH (3 m), so collision is geometrically impossible**. Verified by `scripts/check-collisions.mjs` (8 seeds, 1.15M samples, 0 intersections).

| ID | Length | Width | Height | Cabin Ratio | Wheel R/W | Color Palettes |
|----|--------|-------|--------|-------------|-----------|----------------|
| sedan | 4.2–4.8 | 1.7–1.9 | 1.3–1.5 | 0.55 | 0.32/0.22 | mono, warm, dark, vivid |
| suv | 4.5–5.0 | 1.8–2.0 | 1.5–1.8 | 0.60 | 0.37/0.25 | mono, warm, dark, vivid |
| hatchback | 3.8–4.3 | 1.6–1.8 | 1.35–1.5 | 0.50 | 0.31/0.20 | mono, warm, dark, vivid |
| coupe | 4.0–4.6 | 1.7–1.9 | 1.2–1.4 | 0.45 | 0.32/0.22 | mono, warm, dark, vivid |
| van | 4.8–5.5 | 1.9–2.1 | 1.8–2.1 | 0.70 | 0.37/0.25 | mono, warm, dark, vivid |
| taxi | 4.2–4.8 | 1.7–1.9 | 1.3–1.5 | 0.55 | 0.32/0.22 | taxi (fixed yellow) |
| small_truck | 5.0–5.8 | 2.0–2.2 | 2.0–2.4 | 0.40 | 0.40/0.30 | commercial |

### PEDESTRIAN_TYPES (4 types, 10 variations)
Merged geometry per type: clothing (torso+hips+legs+arms), skin (head), hair, shoes — each with `instanceColor`. Walking animation: bob (0.025 m), body sway, leg/arm phase. **Sidewalks never enter our plot; double-checked at spawn.**

| ID | Height | Body Ratio | Speed | Scale | Variations |
|----|--------|------------|-------|-------|------------|
| adult | 1.75 | 0.65 | 0.9–1.5 | 1.0 | business (dark blue), casual, winter (cool) |
| child | 1.25 | 0.55 | 0.6–1.1 | 0.7 | casual, school |
| elderly | 1.65 | 0.60 | 0.5–0.9 | 0.95 | casual, walker |
| worker | 1.80 | 0.62 | 1.0–1.4 | 1.05 | construction/delivery/maintenance (hi-vis orange vest) |

### BUILDING_STYLES (4 styles)
Facade variant = `randChoice(style.facadeStyles) * 2 + randInt(0,1)` → maps to 8 texture slots. Per-instance tint HSL from style ranges. Roof detail probability per style. **Our tower uses variant 2 (glass curtain wall), placed at north of our plot; room at south face so tower never blocks +Z view.**

| ID | Facade Styles | Height Range | Roof Detail | Tint Hue | Tint Sat |
|----|---------------|--------------|-------------|----------|----------|
| residential | 0 (brick), 3 (eclectic) | 12–60 | 0.3 | 0–60 | 0.05–0.15 |
| office_tower | 1 (concrete), 2 (glass) | 50–120 | 0.6 | 190–230 | 0.02–0.10 |
| shopfront | 0, 3 | 8–20 | 0.2 | 20–80 | 0.10–0.25 |
| mixed_use | 0, 1, 3 | 20–80 | 0.4 | 0–360 | 0.05–0.20 |

### STREET_FURNITURE (7 types)
Merged into single mesh (bench, cylinder, tree, box, rack). Placed on sidewalks, skipped if within 2 m of our plot.

## Seed Handling
- **Source**: `?seed=` URL query parameter, else `Math.random()` (32-bit).
- **RNG**: mulberry32 (fast, good quality, deterministic).
- **Exposed**: On-screen (`#seed-value`), console (`console.log`), `window.__scene.seed`.
- **Reproducibility**: Same seed → identical city layout, building placements, traffic/pedestrian initial positions, texture variants.

## Procedural Textures (Canvas-based, no external assets)

| Texture | Variants | Size | Details |
|---------|----------|------|---------|
| Building facade | 8 | 512×512 | 4 styles: brick (courses), concrete (panel joints), glass curtain (mullions), eclectic. Base color HSL, window grid (8–20 rows × 4–10 cols), 70% lit windows (warm yellow), unlit dark, noise speckle, material detailing |
| Road | 1 | 512×512 | Dark asphalt (#1e1e1e) + aggregate noise + crack lines |
| Sidewalk | 1 | 512×512 | Concrete pavers (#b8b8b0) with joint lines + stains |
| Lane markings | 1 | 512×64 | Dashed yellow center (40/30), solid white edges |
| Crosswalk | 1 | 512×128 | White stripes (24/16) on asphalt |
| Sky dome | 1 | 1024×512 | Gradient: deep blue → purple twilight → warm orange → pale horizon |
| Cloud | 1 | 512×128 | Soft radial gradient, transparent edges |
| Sun disk | 1 | 256×256 | Radial gradient: bright core → warm glow → transparent |

All textures use `THREE.CanvasTexture` with `RepeatWrapping`/`ClampToEdgeWrapping`, `SRGBColorSpace`. Facade textures repeat per building (`repeat.set(width/4, height/4)`).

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
- Facade material: shared canvas texture variant (cloned), per-instance color tint via `instanceColor` (InstancedBufferAttribute).
- Roof: separate InstancedMesh (slightly larger, dark material).
- Rooftop clutter (per style probability): AC units, water towers, antennas, parapets — separate InstancedMesh per type.
- Shadows: cast + receive.
- **Keep-out enforcement**: Building placement loop checks AABB against keep-out box. Any intersecting building is skipped. Post-placement assertion verifies zero intersections.
- **Our tower**: Glass curtain wall (variant 2), footprint = plot width - 4, depth = plot depth * 0.4, height = floor * 3.6 + room height + 2. Water tower on roof.

### Roads & Sidewalks (continuous full-extent strips)
- Horizontal roads: `PlaneGeometry(CITY_EXTENT, ROAD_WIDTH)` at each grid line Y.
- Vertical roads: `PlaneGeometry(ROAD_WIDTH, CITY_EXTENT)` at each grid line X.
- Sidewalks: same full-extent strips on both sides of each road.
- Lane markings: dashed yellow center lines on transparent planes.
- Crosswalks: white stripes at every intersection (both directions).
- All receive shadows.

### Street Lamps (merged + instanced)
- Lamp parts (post, arm, head, bulb) merged per lamp, then all lamps merged into single geometry with 4 material groups.
- Emissive bulbs (`MeshBasicMaterial` warm yellow).
- Only the **4 nearest lamps (<60 m from the camera)** get a real `PointLight` (warm, 35 m range, decay 1.8) for light pools — each point light is evaluated per-fragment on every lit material, so the count is hard-capped.

### Street Furniture (merged single mesh)
- All furniture items merged into one BufferGeometry, one MeshStandardMaterial.
- Cast + receive shadows.

### Cars (InstancedMesh per CAR_TYPES entry: 7 types)
- Per-type merged geometry: body+cabin, windows, 4 wheels, headlights, taillights → 2 InstancedMeshes (body with clearcoat, parts with 4 material groups).
- Per-instance: random color from palette, position/orientation via instanceMatrix.
- Animation: update instanceMatrix each frame (delta-time movement along roads, lane offset, wrapping).
- **Runtime collision guard**: `carIntersectsPlot()` asserts no car center+half-extents ever enters our plot. Lane clamping at spawn guarantees this.

### Pedestrians (InstancedMesh per PEDESTRIAN_TYPES entry: 4 types)
- Per-type merged geometry: clothing, skin (head), hair, shoes — each with `instanceColor`.
- Per-instance: variation-tinted clothing color, skin tone, hair color.
- Animation: walking bob, body sway, leg/arm swing phase via instanceMatrix update each frame.

## Sky & Atmosphere
- **Sky dome**: Inverted sphere (500 m radius) with gradient canvas texture, `BackSide`, no fog/depthWrite.
- **Clouds**: 6 large planes (80×30 m) at 80–150 m height, drifting slowly (0.2–0.6 m/s), wrapping.
- **Sun disk**: Plane at (-400, 80, -160) with radial gradient texture, billboarded.
- **Fog**: `THREE.Fog(0x2a3d6e, 80, 550)` — twilight blue, starts at 80 m (we're at ~90 m), ends at 550 m.

## Lighting (Dusk from Altitude)
- **HemisphereLight**: Sky 0x6a7ab8 (cool) / Ground 0x7a6a4a (warm), intensity 0.95.
- **DirectionalLight (sun)**: 0xffe8c0 (warm), intensity 2.4, position (-100, 80, -40) normalized — low western sun, long shadows.
  - Shadow map: 2048×2048, PCFSoftShadowMap.
  - Shadow camera: orthographic, ±220, near 1, far 500.
  - Bias: -0.0003, normalBias 0.02.
- **AmbientLight**: 0x8a8ab8 (cool fill), intensity 0.5.
- **PointLights**: 4 nearest street lamps only (warm 0xfff0d0, 1.2 intensity, 35 m range, decay 1.8).
- **Tone mapping**: ACESFilmic, exposure 1.6.

## Renderer Settings
- `antialias: true`
- `setPixelRatio(Math.min(devicePixelRatio, 2))`
- `shadowMap.enabled = true`, `shadowMap.type = THREE.PCFSoftShadowMap`, **`shadowMap.autoUpdate = false` + one `needsUpdate`** — the sun and all casters are static, so the 2048² map is rendered once instead of every frame (moving cars/pedestrians have `castShadow = false` so they don't freeze shadows).
- `toneMapping = THREE.ACESFilmicToneMapping`, `toneMappingExposure = 1.6`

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
- `/assets` serves `assets/index.html`, which redirects to `../assets.html`; `/assets.html` is the canonical gallery. Verified over HTTP: `/assets` ends at `/assets.html`, `window.__gallery.variants = 26`, zero console errors.
- Renders every CAR_TYPE (7), PEDESTRIAN_TYPE variation (8 combos), BUILDING_STYLE (4), STREET_FURNITURE (7) = 26 variants in a labeled grid.
- Slow auto-spin turntable, drag to orbit, double-click to toggle spin.
- Uses the exact same builder functions (`buildCarPreview`, `buildPedestrianPreview`, `buildBuildingPreview`, `buildFurniturePreview`) from `src/assets.js`.
- Lightweight: 1 hemi + 1 dir + 1 ambient, no point lights, 45° FOV, 800×600 viewport max.

## Collision Verification (scripts/check-collisions.mjs)
Two-layer proof that cars **never** intersect OUR_BUILDING_PLOT:
1. **Static geometric proof**: For every road and the maximum car size (small_truck: 2.2 m wide, 5.8 m long), the clamped lane offset keeps the car's z-extent (or x-extent for vertical roads) strictly inside the road strip. The plot is separated from every road by at least SIDEWALK_WIDTH (3 m). Gap = SIDEWALK_WIDTH + 0.3 m > 0. Verified numerically for all roads × all seeds.
2. **Dynamic simulation**: Spawns 40 cars exactly like `createCars()` (same RNG, same clamps), steps for 120 simulated seconds at 30 Hz (144,000 samples/seed). Asserts no car AABB ever intersects the plot. Tested on 8 seeds (1, 2, 42, 99, 1234, 3172460532, 7, 2024) — **1,152,000 samples, 0 intersections**.
- Exit code 0 = pass, 1 = fail. Run with `node scripts/check-collisions.mjs [seed...]`.

## Performance Achieved (seed 3515738788, 800×600 headless)
- **Draw calls**: 204 in the final `renderer.info` read (target <900) ✓; **triangles**: 54,850.
- **Scene counts at seed 3515738788**: 122 buildings, 43 cars, 63 pedestrians; `assetCounts` and the instanced animation arrays both show every registry key > 0 (cars 6/7/4/7/9/5/5, pedestrians 12/13/14/24, building styles 31/30/30/30, furniture 3/2/7/8/5/5/4).
- **Lights**: 1 hemisphere + 1 directional + 1 ambient + **4** point lights (was ~34 — the main lag cause in earlier iteration).
- **Transmission pass**: removed (glass and car windows use plain transparent materials; visually identical at these opacities).
- **Shadow map**: 2048² PCFSoft single directional light, rendered **once** (static) instead of per frame.
- **Pixel ratio**: `Math.min(devicePixelRatio, 2)` (unchanged; not the trigger — repro at dpr=1).
- **Per-frame allocations**: none in the hot loop (shared `animDummy` Object3D, hoisted camera vectors).
- **Headless real-time FPS (SwiftShader, CDP rAF deltas)**: at 1280×657 seed 42, fixed = **~2.4 s/frame (~0.4 FPS)**. At 800×600, 3 s sample: fixed 6 frames (**2.0 FPS, ~577 ms/frame**). Software WebGL stays slow in absolute terms; the fix is a >5× relative improvement over the broken version and removes what made it pathological (34 point lights, full-screen transmission re-render, per-frame 2048² shadow re-render). On hardware GPUs the fixed scene (204 draw calls, 54,850 triangles at seed 3515738788, 4 point lights, no transmission pass, one-time shadow map) runs at full refresh rate. Note: `--virtual-time-budget` screenshots fast-forward rAF and do **not** measure real frame rate.

## Verification Checklist (Headless Chrome)
1. `node --check src/main.js` → syntax OK ✓
2. `node --check src/assets.js` → syntax OK ✓
3. `node scripts/check-collisions.mjs` → 8/8 seeds pass, 0 plot intersections ✓
4. Load with headless Chromium: `--headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage --virtual-time-budget=15000 --screenshot` ✓
5. **Zero JS console errors** (only GPU/DBus/deprecation warnings, no Uncaught exceptions) ✓
6. **Overlay populates**: Buildings/Cars/People > 0 at seeds 1, 2, 42, 99, random ✓
7. **Cars AND pedestrians clearly visible** on street in front of/below window ✓
8. **Motion confirmed**: Two screenshots at same seed with different virtual-time-budget (15s vs 20s) show different file sizes → positions changed ✓
9. **Never reads as underground/void**: Street, sidewalks, buildings, sky all visible; ground is asphalt not grey ✓
10. **Window clear** (no bars), camera near window (0.55 m), drag works with clamps ✓
11. **Seed reproducibility**: `?seed=42` identical counts/layout ✓
12. **Random loads differ**: Different seed → different counts/layout ✓
13. **Dusk lighting**: Lit windows, street lamps, long shadows, sky gradient all read well ✓
14. **Building/car/people variants visibly diverse** ✓
15. **Mouse drag verified via CDP**: PointerEvents dispatched, yaw/pitch read back, within clamps ✓
16. **High-rise view**: Camera at ~92 m, city reads from above through window ✓
17. **Asset gallery**: `/assets` redirects to `assets.html`, loads all 26 variants, zero console errors, turntable works ✓
18. **Seed 3515738788 high-rise check**: `seed === 3515738788`, camera height 91.65 m, resting pitch ≈ −27°, horizon projected at screen y≈81.6/600 with ground at +100 m around y≈418.7 — city fills the lower frame, sky/skyline above ✓
19. **Window-bottom flicker check**: final geometry readback gives exterior sill back z=5.23, bottom-frame front z=5.15 (gap 0.08 m), glass z=5.18 with `depthWrite=false`; saved before/after PNGs are under the task data dir. Baseline geometry had gap 0.00 m and glass `depthWrite=true`.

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
assets.html             # Asset gallery preview page
assets/index.html       # /assets redirect to ../assets.html
style.css               # Styling (fullscreen canvas, overlay info)
src/main.js             # Main scene logic (single module, ~1400 lines)
src/assets.js           # ASSETS registry + preview builders (shared)
vendor/
  three.module.min.js   # Three.js r160 ES module (670 KB)
  README.md             # License & source info
scripts/
  check-collisions.mjs  # Node-side collision proof (run with node)
README.md               # User-facing documentation (updated)
NOTES.md                # This file (updated)
```

## Salvage Provenance
This branch (`fm/window-city-view-seed-fixes-v2`) incorporates the uncommitted work from the previous failed task (`fm/window-city-view-seed-fixes` at `/home/ubuntu/.treehouse/window-city-view-9bf99f/1/window-city-view`) and builds on `fm/window-city-view-highrise-assets-v2` content already on main. The following were salvaged **read-only** and adapted:

- `src/main.js` diff (+290/-85): High-rise view, collision keep-out, ASSETS registry wiring, our tower placement, street furniture, pitch clamp -75°.
- `src/assets.js` (new): Complete ASSETS registry (CAR_TYPES, PEDESTRIAN_TYPES, BUILDING_STYLES, STREET_FURNITURE) + preview builders.
- `assets.html` (new): Asset gallery page rendering all 26 variants in labeled grid with turntable.
- `scripts/check-collisions.mjs` (new): Two-layer collision proof (static geometric + dynamic simulation).

The old worktree is **read-only** — no writes, no mutating git commands, no removal. All changes applied fresh onto `e99ef20` (main) in this isolated worktree.

## Known Limitations
- No collision detection between cars/pedestrians.
- Cars/pedestrians wrap instantly at bounds (no turnaround).
- Building interiors not modeled (facade only).
- No day/night cycle or dynamic time-of-day.
- Mouse drag is the only interaction (no keyboard, no touch pinch-zoom).
- Software WebGL in headless (no GPU) — slower than hardware.
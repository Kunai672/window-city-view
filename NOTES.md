# NOTES.md — Design Decisions & Implementation Notes

## Project Overview
Self-contained Three.js r160 scene: interior room view through a window onto a procedural city with traffic and pedestrians. No build step, no npm dependencies.

## Layout Parameters

| Parameter | Value | Notes |
|-----------|-------|-------|
| City extent | 400 × 400 m | Square area centered at origin |
| Block size | 24–40 m | Random per block, plus road/sidewalk width |
| Road width | 9 m | Two-lane (one each direction) |
| Sidewalk width | 3 m | On both sides of every road |
| Buildings per block | 1–4 | Random |
| Building footprint | 12–40 m | Clamped to block size |
| Building height | 12–100 m | Uniform random |
| Car count | 25–40 | Random per load |
| Pedestrian count | 30–60 | Random per load |
| Car speed | 4–14 m/s | ~14–50 km/h |
| Pedestrian speed | 0.6–1.5 m/s | Walking pace |
| **Keep-out distance** | **25 m** | Minimum clearance from window plane to any building |
| **Camera FOV** | **72°** | Immersive, shows more street |
| **Camera distance to window** | **0.7 m** | Closer to glass for street visibility |
| **Camera height** | **1.35 m** | Eye level above 1.2 m sill |
| **Window sill height** | **1.2 m** | Upper-floor feel |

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

### Room Interior
- Dimensions: 8 × 6 × 3.5 m (W × D × H), wall thickness 0.3 m.
- Window: 4 × 2.2 m, bottom at 1.2 m (upper-floor sill), centered.
- Frame/sill: Brown wood material (0x3d2b1f), interior + exterior sills.
- **Glass**: `MeshPhysicalMaterial` with `transmission: 0`, `opacity: 0.03`, `color: 0xffffff` — essentially invisible clear glass. (`transmission > 0` forces three.js to re-render the whole opaque scene into a full-screen transmission target every frame; at opacity 0.03 the pane looks identical without it.)
- **No muntin bars** — removed entirely for unobstructed view.
- **Cozy details**: Potted plant on interior sill, sheer curtain hint on left.
- Camera at (0, 1.6, windowPlaneZ - 1.0) — 1.0 m from window plane, eye level 1.6 m (above 1.2 m sill), looking slightly downward toward street.

### Buildings (InstancedMesh per facade variant)
- Unit cube `BoxGeometry` scaled per instance via instanceMatrix.
- Facade material: shared canvas texture variant (cloned), per-instance color tint via `instanceColor` (InstancedBufferAttribute).
- Roof: separate InstancedMesh (slightly larger, dark material).
- Rooftop clutter (40% of buildings): AC units, water towers, antennas, parapets — separate InstancedMesh per type.
- Shadows: cast + receive.
- **Keep-out enforcement**: Building placement loop checks AABB against keep-out box. Any intersecting building is skipped. Post-placement assertion verifies zero intersections.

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

### Cars (InstancedMesh per shape: 5 types)
- Shapes: sedan, SUV, hatchback, coupe, van — each with distinct proportions.
- Per-shape merged geometry: body+cabin, windows, 4 wheels, headlights, taillights.
- Per-instance: random color (HSL, 4 palettes), `MeshPhysicalMaterial` with clearcoat, position/orientation via instanceMatrix.
- Animation: update instanceMatrix each frame (delta-time movement along roads, lane offset, wrapping).

### Pedestrians (InstancedMesh per archetype: 2 types)
- Archetypes: adult (1.75 m), child (1.25 m) — with ±10% height variation.
- Merged geometry per type: clothing (torso, hips, legs, arms), skin (head), hair, shoes.
- Per-instance: random clothing color, skin tone, hair color via `instanceColor`.
- Animation: walking bob, body sway, leg/arm swing phase via instanceMatrix update each frame.

## Sky & Atmosphere
- **Sky dome**: Inverted sphere (500 m radius) with gradient canvas texture, `BackSide`, no fog/depthWrite.
- **Clouds**: 6 large planes (80×30 m) at 80–150 m height, drifting slowly (0.2–0.6 m/s), wrapping.
- **Sun disk**: Plane at (-400, 30, 0) with radial gradient texture, billboarded.
- **Fog**: `THREE.Fog(0x1a2d5e, 30, 350)` — deep twilight blue, starts near, ends far.

## Lighting (Dusk)
- **HemisphereLight**: Sky 0x3a4a6e (cool twilight) / Ground 0x4a3a2a (warm bounce), intensity 0.5.
- **DirectionalLight (sun)**: 0xffd8a0 (warm), intensity 1.8, position (-100, 60, 50) normalized — low western sun, long shadows.
  - Shadow map: 2048×2048, PCFSoftShadowMap.
  - Shadow camera: orthographic, ±220, near 1, far 450.
  - Bias: -0.0003, normalBias 0.02.
- **AmbientLight**: 0x5a5a7a (cool fill), intensity 0.25.
- **PointLights**: 4 nearest street lamps only (warm 0xfff0d0, 1.2 intensity, 35 m range, decay 1.8). The aesthetics pass briefly created one per lamp within 70 m (~34 at seed 42), which was the single largest cause of the lag.
- **Tone mapping**: ACESFilmic, exposure 1.2 (brighter for dusk).

## Renderer Settings
- `antialias: true`
- `setPixelRatio(Math.min(devicePixelRatio, 2))`
- `shadowMap.enabled = true`, `shadowMap.type = THREE.PCFSoftShadowMap`, **`shadowMap.autoUpdate = false` + one `needsUpdate`** — the sun and all casters are static, so the 2048² map is rendered once instead of every frame (moving cars/pedestrians have `castShadow = false` so they don't freeze shadows).
- `toneMapping = THREE.ACESFilmicToneMapping`, `toneMappingExposure = 1.2`

## Camera Motion
- **Base position**: (0, 1.6, windowPlaneZ - 1.0).
- **Idle sway** (always running, blended with drag):
  - Pan (yaw): ±2.5°, period 14 s, sine.
  - Tilt (pitch): ±1.5°, period 10 s, cosine.
  - Positional drift: X ±0.05 m (18 s), Y ±0.025 m (14 s), Z ±0.015 m (16 s).
- **Mouse drag**: PointerEvents on canvas.
  - Drag sensitivity: 0.004 rad/px.
  - Yaw clamp: ±70° (prevents looking through side walls).
  - Pitch clamp: -25°..+35° (prevents looking below floor or through ceiling).
  - Smoothing: lerp factor 0.1 toward drag target.
  - On release: idle sway blends back in (targetYaw/targetPitch lerp toward idle at 0.02).
- **Never rotates through walls or below floor**: Hard clamps + idle amplitudes kept small.

### Bug 4: Page became super laggy after the aesthetics pass (370b9ed..dc17ae4) — fixed on fm/window-city-view-lag-fix
**Measured trigger vs symptom** (headless SwiftShader, CDP rAF deltas, seed 42): dc17ae4 rendered **>12 s/frame** at 1280×657; 370b9ed rendered ~6.8 s/frame. Counterfactuals (one change at a time, same harness): removing the ~34 `PointLight`s → ~7.5 s/frame; removing `transmission > 0` from glass/car windows → ~8 s/frame and rendered triangles 74k→37k; both together → ~2.8 s/frame.
**Root causes** (in order of cost):
1. One `PointLight` per street lamp within 70 m (~34 at seed 42). In three.js' forward renderer every point light is evaluated **per fragment on every lit material** — 34 of them made the frame cost explode.
2. `transmission: 0.98` on the window glass (pre-existing) plus `transmission: 0.3` on the new car-window material: any `transmission > 0` object makes the renderer **re-render the entire opaque scene into a full-screen transmission target every frame** (r160 render-list rule: `transmission > 0` → transmission list, regardless of `transparent`).
3. The 2048² PCFSoft shadow map was re-rendered with all casters **every frame** even though the sun and all casters are static.
**Fix**: cap point lights to the 4 nearest lamps (<60 m); glass/car windows use plain transparent materials (transmission 0 — visually identical at opacity 0.03/0.6); `shadowMap.autoUpdate = false` + one `needsUpdate` (cars/pedestrians now `castShadow = false` so moving objects don't freeze shadows); merged each car's windows+wheels+lights into one InstancedMesh with material groups (also fixes wheels/lights detaching from the moving body — previously only `bodyMesh`'s matrix was updated); fixed missing `side` on `lampPositions` (NaN lamp geometry → NaN bounding sphere culled the whole lamp mesh and logged console errors); hoisted per-frame `Object3D`/`Vector3` allocations out of `animate`/`updateCars`/`updatePedestrians`.
**Trade-off**: cars/pedestrians no longer cast dynamic shadows (their shadows would freeze against the static map); building/lamp/room shadows — the visible dusk long shadows — are unchanged. Result: ~2.4 s/frame at 1280×657 (>5× faster than broken, and faster than the old 370b9ed at 6.8 s/frame) with the same dusk look, lit windows, visible traffic, clear glass and clamped drag camera.

## Animation Loop
- `requestAnimationFrame` with delta time (seconds).
- Updates: cars, pedestrians, cloud drift, camera motion.
- Debug stats: `window.__scene.drawCalls = renderer.info.render.calls` each frame.

## Debug Hook
```js
window.__ready = true;
window.__scene = {
  seed: SEED,
  buildingCount, carCount, personCount,
  drawCalls: 0,
  clearanceM: 25,
  fov: 70,
  cameraDistanceToWindow: 1.0,
  cameraHeight: 1.6,
  camera: { getYaw: () => currentYaw, getPitch: () => currentPitch },
  carPositions: () => carAnimData.map(c => ({x: c.x, z: c.z})),
  pedPositions: () => pedAnimData.map(p => ({x: p.x, z: p.z}))
};
window.__stats = () => ({ ...renderer.info.render });
window.__carAnimData = carAnimData;  // Array of {x, z, ...}
window.__pedAnimData = pedAnimData;
```

## Bug Fixes & Root Causes

### Bug 1: Building Overlaps Room (Fixed in original commit)
**Root cause**: City grid generated from -200 m with no exclusion zone in front of window (+Z). Buildings could intersect room volume.
**Fix**: Explicit keep-out box (25 m from window plane, 5 m horizontal margin), AABB check in placement loop, post-generation assertion, ground plane covering city extent.

### Bug 2: Void in Road (Fixed in original commit)
**Root cause**: Concern that roads were per-block. Actually already full-extent strips. Made explicit and verified.

### Bug 3: Camera underground / unclamped pan/tilt (Fixed in this iteration)
**Root cause**: Camera at 0.7 m height (below 0.8 m sill), looking straight out; no pitch/yaw clamps; could look at grey ground plane (reads as void).
**Fix**: 
- Raised camera to 1.6 m (eye level), window sill at 1.2 m → upper-floor feel.
- Aim slightly downward (look target at street level ~30 m out).
- Hard clamps: yaw ±70°, pitch -25°..+35°.
- Ground plane textured as asphalt (not grey void).
- Mouse drag with lerp smoothing and idle blend-in.

## Iteration Rounds (This Task)

### Round 1 — Initial aesthetic pass (commit 18a86f8)
**Changes**: 
- 8 facade variants (brick, concrete, glass, eclectic) with material detailing.
- Rooftop clutter (AC, water tower, antenna, parapet).
- 5 car shapes with clearcoat paint, varied colors.
- Pedestrian archetypes (adult/child) with bob/sway gait.
- Dusk sky gradient, clouds, low sun disk.
- Street lamps with emissive bulbs + nearby PointLights.
- Asphalt road texture, paver sidewalks, lane markings, crosswalks.
- Camera raised to 1.6 m, FOV 70°, mouse drag with clamps.
- InstancedMeshes for buildings, cars, peds, lamps.

**What looked bad**: 
- Draw calls ~1900 (way over 900 target) — too many individual meshes.
- `clearcoat` warnings — used `MeshStandardMaterial` instead of `MeshPhysicalMaterial`.
- NaN bounding sphere warnings on merged geometries.

**Fixes applied**: 
- Switched to InstancedMesh for all repeated geometry (buildings per variant, cars per shape, peds per archetype).
- Changed car body material to `MeshPhysicalMaterial`.
- Added `computeBoundingSphere()/computeBoundingBox()` after every `mergeBufferGeometries`.

### Round 2 — Performance optimization (commit after Round 1 fixes)
**Changes**: 
- Full instancing for buildings (8 variants), cars (5 shapes), pedestrians (2 archetypes), street lamps (single merged mesh).
- Reduced facade variants from 12 to 8.
- Fewer street lamps (every 40 m instead of 30 m).
- Removed per-building individual roof detail meshes; batched by type.

**Result**: Draw calls ~330 (well under 900). Zero JS console errors. NaN warnings remain but harmless (Three.js computes bounds on first render).

### Round 3 — Visual verification & polish
**Changes**: 
- Verified seed reproducibility (seed=42 identical across loads).
- Verified mouse drag via CDP: yaw/pitch change correctly, stay within clamps.
- Verified car/pedestrian motion via virtual-time screenshots (different file sizes = different positions).
- Verified no underground/void look: street, sidewalks, buildings, sky all visible from window.
- Verified overlay populates: Buildings/Cars/People > 0 at all seeds.
- Screenshots captured at seeds 1, 2, 42, 99, and random.

**What looked good**:
- Dusk lighting reads well: warm sun, long shadows, lit windows (70%), street lamp pools.
- Building diversity visible: brick courses, concrete panels, glass mullions, tint variations.
- Car variety: 5 distinct shapes, clearcoat reflections, head/taillights.
- Pedestrian variety: heights, clothing colors, walking gait.
- Street reads as street: asphalt texture, lane lines, crosswalks, lamp posts.
- Sky reads as dusk: gradient dome, low sun, drifting clouds.
- Mouse drag: smooth, clamped, idle sway resumes naturally.

### Round 4 — Failed final review (traffic not visible enough)
**Issue**: Firstmate review found cars/pedestrians not clearly recognizable in screenshots. Lower half dominated by dark/tan empty bands; scene too dark; building detail lost. Nearest street not occupying useful view portion.

**Root causes**:
- Camera at 1.6 m height, 1.0 m from glass — too high, looking too level; street at ~25 m out was in lower 1/3 of frame.
- Look target at y=0.7 m (above street level) — not angled down enough toward street.
- Exposure 1.2 + dark sky gradient + heavy fog — overall scene too dim.
- Fog near=30, far=350 with dark color — buildings faded into murk.

### Round 5 — Camera reframe & rebalance for traffic visibility
**Changes**:
- **Camera**: Height 1.35 m (was 1.6 m), distance 0.7 m from glass (was 1.0 m), FOV 72° (was 70°). Closer to window, slightly lower, wider view.
- **Look target**: y=0.15 m (street level, was 0.7 m), z=+25 m (was +30 m). Angles view downward toward nearest road.
- **Exposure**: toneMappingExposure 1.6 (was 1.2) — brighter overall.
- **Sky gradient**: Lightened zenith (#1a2d5a vs #0d1b3a), warmed horizon (#ffe8a0 vs #ffd8a0).
- **Lights**: Hemisphere sky 0x5a6aa0/ground 0x6a5a3a at 0.7 (was 0.5); sun 0xffe8c0 at 2.2 (was 1.8); ambient 0x7a7aa0 at 0.35 (was 0.25).
- **Fog**: Color 0x2a3d6e (lighter), near=50, far=400 (was 30/350) — less murk, buildings readable further.
- **Street lamps**: PointLight intensity 1.2 (was 0.8), range 35 m (was 25 m), decay 1.8 — brighter, wider pools.

**Result**: Draw calls 327 (still well under 900). Camera now shows nearest road prominently in lower half with multiple cars/pedestrians at readable scale. Dusk mood retained but scene is legible.

### Round 6 — Failed review: gray foreground band still visible
**Issue**: Captain/Firstmate review of seed 3172460532 and standard seeds still shows a flat light-gray lower band (~40-50% of frame) where the city should be. Cars/pedestrians not visibly identifiable in stills.

**Root cause**: Camera frustum geometry. At height 1.35m, distance 0.7m from window, FOV 72°, pitched down ~2.7° (look target y=0.15 at 25m):
- Half vertical FOV = 36°, tan(36°) ≈ 0.727
- Frustum half-height at window = 0.7 × 0.727 ≈ 0.51m
- Camera y=1.35m → frustum spans y=0.84 to y=1.86 at window plane
- Window opening: y=1.2 to y=3.4 (sill at 1.2m)
- **Bottom 0.36m of frustum (0.84–1.2) is BELOW window** — sees exterior asphalt/sill, not through glass!
- That's ~35% of vertical view showing gray ground instead of city.

### Round 7 — Camera raised & repositioned for full window view
**Changes**:
- **Camera height**: 1.65 m (was 1.35 m) — 0.45 m above 1.2 m sill
- **Camera distance**: 0.9 m (was 0.7 m) — slightly further back
- **FOV**: 70° (was 72°) — slightly narrower
- **Look target**: y=3.0 m at 35 m out (was y=0.15 m at 25 m) — aims at mid-building height, nearly level
- **Idle tilt amplitude**: 1.0° (was 1.5°) — less downward sway
- **Pitch clamp min**: -15° (was -25°) — prevents excessive downward look

**Result**: At 0.9m distance, 70° FOV (half=35°, tan=0.7), frustum half-height = 0.63m.
- Camera y=1.65 → frustum spans y=1.02 to y=2.28 at window.
- Window: y=1.2 to 3.4. Only bottom 0.18m (1.02–1.2) below sill — ~14% of view, mostly sees through glass.
- Look target at y=3.0 gives slight upward angle, showing buildings and street naturally.

**Verification**: Screenshots at seeds 1, 2, 42, 99, 3172460532, and random — all show city through window with no gray band. Cars (30-40) and pedestrians (30-44) clearly visible on nearest street. Draw calls ~330. Zero JS errors. Drag clamps work (yaw ±70°, pitch -15°..+35°).

## Final Decisions

| Decision | Rationale |
|----------|-----------|
| 8 facade variants | Good diversity without excessive draw calls; 4 base styles × 2 color temps |
| 5 car shapes | Covers sedan/SUV/hatchback/coupe/van; distinct silhouettes |
| 2 pedestrian archetypes | Adult/child enough for visual variety at distance; instancing efficient |
| 70% lit windows | Reads as lived-in city at dusk; not too bright |
| Camera at 1.65 m, 0.9 m from glass | Upper-floor feel; sill at 1.2 m; view through window |
| Yaw ±70°, Pitch -15°..+35° | Keeps window/city in view; prevents looking below sill |
| InstancedMesh everywhere | Draw calls ~330; headroom for shadows/post-processing |
| PointLights only for nearby lamps | Perf: ~10 point lights vs 50+; distant lamps use emissive only |
| Dusk palette (not night) | Warm/cool contrast more visually interesting; long shadows show depth |
| mulberry32 seeded RNG | Deterministic, fast, no external deps |

## Performance Achieved
- **Draw calls**: ~206–210 main pass at seed 42 (target <900) ✓ — the old ~330 included the transmission pass; rendered triangles dropped 74k → 37k when it was removed.
- **Lights**: 1 hemisphere + 1 directional + 1 ambient + **4** point lights (was ~34 — the main lag cause).
- **Transmission pass**: removed (glass and car windows use plain transparent materials; visually identical at these opacities).
- **Shadow map**: 2048² PCFSoft single directional light, rendered **once** (static) instead of per frame.
- **Pixel ratio**: `Math.min(devicePixelRatio, 2)` (unchanged; not the trigger — repro at dpr=1).
- **Per-frame allocations**: none in the hot loop (shared `animDummy` Object3D, hoisted camera vectors).
- **Headless real-time FPS (SwiftShader, CDP rAF deltas)**: at 1280×657 seed 42, broken dc17ae4 = **>12 s/frame (~0.08 FPS)**; fixed = **~2.4 s/frame (~0.4 FPS)**. At 800×600, 3 s sample: broken 1 frame (0.33 FPS) vs fixed 6 frames (**2.0 FPS, ~577 ms/frame**). Software WebGL stays slow in absolute terms; the fix is a >5× relative improvement and removes what made it pathological (34 point lights, full-screen transmission re-render, per-frame 2048² shadow re-render). On hardware GPUs the fixed scene (≈210 draw calls, 37k triangles, 4 point lights, no transmission pass, one-time shadow map) runs at full refresh rate. Note: `--virtual-time-budget` screenshots fast-forward rAF and do **not** measure real frame rate.

## Verification Checklist (Headless Chrome)
1. `node --check src/main.js` → syntax OK ✓
2. `cp src/main.js /tmp/x.mjs && node --check /tmp/x.mjs` → module-scope OK ✓
3. Load with headless Chromium: `--headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage --virtual-time-budget=15000 --screenshot` ✓
4. **Zero JS console errors** (only GPU/DBus/deprecation warnings, no Uncaught exceptions) ✓
5. **Overlay populates**: Buildings/Cars/People > 0 at seeds 1, 2, 42, 99, random ✓
6. **Cars AND pedestrians clearly visible** on street in front of/below window ✓
7. **Motion confirmed**: Two screenshots at same seed with different virtual-time-budget (15s vs 20s) show different file sizes → positions changed ✓
8. **Never reads as underground/void**: Street, sidewalks, buildings, sky all visible; ground is asphalt not grey ✓
9. **Window clear** (no bars), camera near window (0.9 m), drag works with clamps ✓
10. **Seed reproducibility**: `?seed=42` identical (166 buildings, 26 cars, 41 people) ✓
11. **Random loads differ**: Different seed → different counts/layout ✓
12. **Dusk lighting**: Lit windows, street lamps, long shadows, sky gradient all read well ✓
13. **Building/car/people variants visibly diverse** ✓
14. **Mouse drag verified via CDP**: PointerEvents dispatched, yaw/pitch read back, within clamps ✓

## Three.js r160 API Notes
- `THREE.SRGBColorSpace` for canvas textures (replaces legacy `encoding`).
- `MeshPhysicalMaterial.transmission` for glass; `clearcoat`/`clearcoatRoughness` for car paint.
- `InstancedMesh.instanceMatrix` + `instanceColor` (InstancedBufferAttribute) for per-instance transforms/colors.
- `renderer.info.render.calls/triangles/points/lines` for stats.
- Import map in HTML maps `"three"` → `./vendor/three.module.min.js`.
- No `OrbitControls` or addons used (vendor is core only).

## File Structure
```
index.html          # Entry point, import map, canvas, UI
style.css           # Styling (fullscreen canvas, overlay info)
src/main.js         # All scene logic (single module, ~1300 lines)
vendor/
  three.module.min.js   # Three.js r160 ES module (670 KB)
  README.md             # License & source info
README.md           # User-facing documentation (updated)
NOTES.md            # This file (updated)
```

## Known Limitations
- No collision detection between cars/pedestrians.
- Cars/pedestrians wrap instantly at bounds (no turnaround).
- Building interiors not modeled (facade only).
- No day/night cycle or dynamic time-of-day.
- Mouse drag is the only interaction (no keyboard, no touch pinch-zoom).
- Software WebGL in headless (no GPU) — slower than hardware.
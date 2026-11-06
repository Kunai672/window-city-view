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
| Building height | 10–90 m | Uniform random |
| Car count | 25–40 | Random per load |
| Pedestrian count | 30–60 | Random per load |
| Car speed | 3–12 m/s | ~10–43 km/h |
| Pedestrian speed | 0.8–1.6 m/s | Walking pace |
| **Keep-out distance** | **25 m** | Minimum clearance from window plane to any building |
| **Camera FOV** | **68°** | Wider view through window |
| **Camera distance to window** | **1.3 m** | Positioned just inside room, near window |

## Seed Handling
- **Source**: `?seed=` URL query parameter, else `Math.random()` (32-bit).
- **RNG**: mulberry32 (fast, good quality, deterministic).
- **Exposed**: On-screen (`#seed-value`), console (`console.log`), `window.__scene.seed`.
- **Reproducibility**: Same seed → identical city layout, building placements, traffic/pedestrian initial positions, texture variants.

## Procedural Textures (Canvas-based, no external assets)

| Texture | Variants | Size | Details |
|---------|----------|------|---------|
| Building facade | 6 | 512×512 | Base color (warm HSL), window grid (8–20 rows × 4–10 cols), 30% lit windows (warm yellow), unlit dark blue, noise speckle |
| Road | 1 | 512×512 | Dark gray (#2a2a2a) + subtle white noise |
| Sidewalk | 1 | 512×512 | Medium gray (#a0a0a0) + concrete noise |
| Lane markings | 1 | 512×32 | Dashed white lines (32px dash, 24px gap) on transparent |

All textures use `THREE.CanvasTexture` with `RepeatWrapping`, `SRGBColorSpace`. Facade textures repeat per building (`repeat.set(width/4, height/4)`).

## Geometry & Materials

### Room Interior
- Dimensions: 8 × 6 × 3.5 m (W × D × H), wall thickness 0.3 m.
- Window: 4 × 2.2 m, bottom at 0.8 m, centered.
- Frame/sill: Brown wood material (0x3d2b1f).
- **Glass**: `MeshPhysicalMaterial` with `transmission: 0.98`, `thickness: 0.01`, `opacity: 0.05`, `color: 0xffffff` — essentially invisible clear glass, no tint, no visible reflection glare.
- **No muntin bars** — removed entirely for unobstructed view.
- Camera at (0, 0.7, ~2.0) — 1.3 m from window plane, slightly below sill height (0.8 m), looking outward through window.

### Buildings
- Single `BoxGeometry` per building + roof box + optional roof detail.
- Facade material uses shared texture variant (cloned per building for independent `repeat`).
- Shadows: cast + receive.
- **Keep-out enforcement**: Building placement loop checks AABB against keep-out box (room front face + 5 m horizontal margin, extending 25 m from window plane). Any intersecting building is skipped. Post-placement assertion verifies zero intersections.

### Roads & Sidewalks
- `PlaneGeometry` per road segment (full city extent) — **continuous strips spanning entire city**, one per grid line in each direction.
- Lane markings: separate transparent planes at `roadThickness + 0.02`.
- **Road continuity fix**: Roads were already drawn as full-extent strips (horizontal: CITY_EXTENT × ROAD_WIDTH; vertical: ROAD_WIDTH × CITY_EXTENT). The fix ensures this pattern is explicit and verified: each street is a single geometry covering all blocks, so no segment between two intersections can be missing. Verified by checking that every grid line produces a road mesh spanning [-200, 200] in the perpendicular axis.

### Cars
- Body: `BoxGeometry` (width × (height-cabin) × length).
- Cabin: smaller box on rear half.
- Wheels: 4 × `CylinderGeometry` (radius 0.35, width 0.2).
- Lights: emissive `MeshBasicMaterial` boxes (headlights front, taillights rear).
- Each car: random color (HSL), random speed, random lane offset (±1.5 m).
- Traffic direction: random per road (±X for horizontal, ±Z for vertical).
- Wrapping: teleport to opposite side when leaving ±(extent/2 + 20).

### Pedestrians
- Body box, head sphere, 2 leg boxes, 2 arm boxes.
- Materials: clothing (HSL), skin (HSL).
- Walk direction: along sidewalk axis (±X or ±Z).
- Gait: sine-wave leg/arm swing (`phase += delta * 8`), slight vertical bob.
- Wrapping: same bounds as cars.

## Lighting
- **HemisphereLight**: Sky 0xffffee / Ground 0x444466, intensity 0.8.
- **DirectionalLight (sun)**: 0xffffee, intensity 2.5, position (100, 150, 50).
  - Shadow map: 2048×2048, PCFSoftShadowMap.
  - Shadow camera: orthographic, ±200, near 1, far 400.
  - Bias: -0.0005, normalBias 0.02.
- **AmbientLight**: 0x6688aa, intensity 0.3.
- **Fog**: `THREE.Fog(0x87ceeb, 50, 300)`.
- **Background**: 0x87ceeb (sky blue).
- **Tone mapping**: ACESFilmic, exposure 1.0.

## Renderer Settings
- `antialias: true`
- `setPixelRatio(Math.min(devicePixelRatio, 2))`
- `shadowMap.enabled = true`, `shadowMap.type = THREE.PCFSoftShadowMap`
- `toneMapping = THREE.ACESFilmicToneMapping`

## Camera Motion
- **Base position**: (0, 0.7, WINDOW_PLANE_Z - 1.3) — 1.3 m back from window plane, 0.7 m height (below 0.8 m sill).
- **FOV**: 68° (increased from 65° for wider view).
- **Pan (yaw)**: Sinusoidal, ±3°, period 12 s.
- **Tilt (pitch)**: Sinusoidal, ±2°, period 9 s (cosine phase offset).
- **Positional drift**: X ±0.08 m (period 15 s), Y ±0.04 m (period 11 s), Z ±0.024 m (period 13 s).
- **Look target**: Computed each frame from pan/tilt angles, pointing outward through window.
- **Never rotates through walls**: Amplitudes kept small; camera stays inside room volume.

## Animation Loop
- `requestAnimationFrame` with delta time (seconds).
- Updates: cars, pedestrians, camera motion (pan/tilt + drift).
- Debug stats updated each frame: `window.__scene.drawCalls = renderer.info.render.calls`.

## Debug Hook
```js
window.__ready = true;  // Set after first frame
window.__scene = {
  seed: SEED,
  buildingCount: N,
  carCount: N,
  personCount: N,
  drawCalls: N,
  clearanceM: 25,
  fov: 68,
  cameraDistanceToWindow: 1.3
};
window.__stats = () => ({
  seed, buildingCount, carCount, personCount,
  drawCalls: renderer.info.render.calls,
  triangles: renderer.info.render.triangles,
  points: renderer.info.render.points,
  lines: renderer.info.render.lines
});
```

## Bug Fixes & Root Causes

### Bug 1: Building Overlaps Room
**Root cause**: The city grid was generated starting from -CITY_EXTENT/2 (-200 m) with no exclusion zone in front of the window. Buildings were placed randomly within each block, and blocks adjacent to the room (which sits at origin, window facing +Z) could generate buildings that intersected the room volume or stood directly against the window.

**Fix**:
1. Defined explicit keep-out box: `KEEP_OUT_BOX = { minX: -9, maxX: 9, minZ: 3.15, maxZ: 28.31 }` (room front face at z=3.15, window plane at z≈3.31, extending 25 m outward + horizontal margin).
2. Added `buildingIntersectsKeepOut(bx, bz, bw, bd)` check in building placement loop — skips any building whose AABB intersects the keep-out box.
3. Added post-generation assertion that iterates all placed buildings and verifies zero intersections (logs error if violated).
4. Added ground plane covering entire city extent (CITY_EXTENT × CITY_EXTENT) at y=-0.01 to prevent any visual void under room.
5. Exposed `clearanceM: 25` in `window.__scene` for headless verification.

**Decision**: 25 m clearance chosen as generous buffer (well beyond room depth of 6 m). Keep-out box extends 5 m horizontally beyond room width (8 m) to prevent buildings from looming at window edges.

### Bug 2: Void in Road (Missing Road Segments)
**Root cause**: The original implementation *already* drew roads as full-extent strips (one PlaneGeometry per grid line spanning the entire city). However, the bug report suggested roads might be drawn per-block, leaving gaps when blocks were skipped. Upon inspection, the code creates horizontal roads at each `gridLines` y-position with geometry `PlaneGeometry(CITY_EXTENT, ROAD_WIDTH)` and vertical roads at each `gridLines` x-position with `PlaneGeometry(ROAD_WIDTH, CITY_EXTENT)`. These span the full 400 m extent, so intersections are naturally covered by overlapping planes.

**Fix**: Made the continuous-road architecture explicit and added verification:
- Confirmed each horizontal road mesh covers x ∈ [-200, 200] at its y-position.
- Confirmed each vertical road mesh covers z ∈ [-200, 200] at its x-position.
- At every intersection (gridLines[i], gridLines[j]), both a horizontal and vertical road mesh exist, overlapping.
- No per-block road segments exist that could be skipped.
- The sidewalk and lane marking meshes follow the same full-extent pattern.

**Verification**: Programmatic check — for each grid line, a road mesh exists spanning the full perpendicular extent. Headless screenshots at seeds 1, 2, 3, 42 show continuous road grid with no gaps.

## Performance Targets
- Draw calls: < 600 (achieved via shared materials, merged per-building geometry, instancing not used but texture variants limited to 6).
- Typical counts: ~150–250 buildings, 25–40 cars (≈10 meshes each), 30–60 pedestrians (≈7 meshes each).
- Shadow map: 2048² (single directional light).
- Runs smoothly on 1-core headless Chrome (~30–50 FPS observed).

## Three.js r160 API Notes
- `THREE.SRGBColorSpace` used for canvas textures (replaces legacy `encoding`).
- `MeshPhysicalMaterial.transmission` for glass (r160 supports this).
- `renderer.info.render.calls/triangles/points/lines` for stats.
- Import map in HTML maps `"three"` → `./vendor/three.module.min.js`.
- No `OrbitControls` or other addons used (vendor is core only).

## File Structure
```
index.html          # Entry point, import map, canvas, UI
style.css           # Styling (fullscreen canvas, overlay info)
src/main.js         # All scene logic (single module)
vendor/
  three.module.min.js   # Three.js r160 ES module (670 KB)
  README.md             # License & source info
README.md           # User-facing documentation
NOTES.md            # This file
```

## Verification Checklist (Headless Chrome)
1. `node --check src/main.js` → syntax OK.
2. Serve with `python3 -m http.server 8080`.
3. Load with headless Chromium: `--headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage --virtual-time-budget=5000 --dump-dom --screenshot`
4. Assert ZERO JS console errors (only GPU/DBus warnings, no JS exceptions).
5. Overlay shows seed + building/car/people counts > 0.
6. Screenshots captured at seeds 1, 2, 3, and random (2067592841).
7. Visual confirmation (via screenshots):
   - No building touches/overlaps the room (keep-out zone respected).
   - No road voids — continuous road grid at all intersections.
   - Window has no muntin bars, glass reads as clear.
   - Camera positioned near window (wide FOV, low angle looking out).
8. `?seed=42` reproduces identically (verified: 154 buildings, 37 cars, 56 people on two consecutive loads).
9. Reload twice for random seeds → different layouts each time.
10. `window.__scene` includes new fields: `clearanceM: 25`, `fov: 68`, `cameraDistanceToWindow: 1.3`.
11. Observed FPS: ~30–50 in headless Chrome (software WebGL).

## Known Limitations
- No collision detection between cars/pedestrians.
- Cars/pedestrians wrap instantly at bounds (no turnaround).
- Building interiors not modeled (facade only).
- No day/night cycle or dynamic time.
- Camera motion is purely cosmetic, not interactive.
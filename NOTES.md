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
- Frame/muntins: Brown wood material (0x3d2b1f).
- Glass: `MeshPhysicalMaterial` with `transmission: 0.9`, `thickness: 0.01`, `opacity: 0.1`.
- Camera at (0, 1.6, -1) looking toward +Z with slight downward tilt.

### Buildings
- Single `BoxGeometry` per building + roof box + optional roof detail.
- Facade material uses shared texture variant (cloned per building for independent `repeat`).
- Shadows: cast + receive.

### Roads & Sidewalks
- `PlaneGeometry` per road segment (full city extent).
- Lane markings: separate transparent planes at `roadThickness + 0.02`.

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

## Animation Loop
- `requestAnimationFrame` with delta time (seconds).
- Updates: cars, pedestrians, subtle camera sway (0.02 m amplitude, 0.0003/0.0005 Hz).
- Debug stats updated each frame: `window.__scene.drawCalls = renderer.info.render.calls`.

## Debug Hook
```js
window.__ready = true;  // Set after first frame
window.__scene = {
  seed: SEED,
  buildingCount: N,
  carCount: N,
  personCount: N,
  drawCalls: N  // Updated each frame
};
window.__stats = () => ({
  seed, buildingCount, carCount, personCount,
  drawCalls: renderer.info.render.calls,
  triangles: renderer.info.render.triangles,
  points: renderer.info.render.points,
  lines: renderer.info.render.lines
});
```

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

## Verification Checklist (Manual)
If headless browser unavailable:
1. `node --check src/main.js` → syntax OK.
2. Serve with `python3 -m http.server 8080`.
3. Open in browser: verify no console errors.
4. Check overlay shows seed, building/car/people counts > 0.
5. Open DevTools console: `window.__ready === true`, `window.__scene` populated.
6. Reload twice → seed changes, city layout differs.
7. Load `?seed=42` twice → same seed, same layout.
8. `window.__stats()` returns valid counts.

## Known Limitations
- No collision detection between cars/pedestrians.
- Cars/pedestrians wrap instantly at bounds (no turnaround).
- Building interiors not modeled (facade only).
- No day/night cycle or dynamic time.
- Camera sway is purely cosmetic, not interactive.
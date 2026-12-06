#!/usr/bin/env node
// ============================================================================
// check-variants.mjs — headless scene-state proof that every ASSETS registry
// variant is actually instantiated and visible in normal seeded scenes.
//
// No browser and no npm dependencies: a tiny Node shim maps the bare "three"
// specifier to the vendored Three.js build and swaps only WebGLRenderer for a
// no-op, while a minimal DOM/canvas stub satisfies the procedural texture
// builders. src/main.js therefore builds the exact same seeded scene graph it
// builds in the browser, and we inspect it through window.__scene.
//
// Per seed it checks:
//   - every CAR_TYPES id: instantiated and inside the initial view frustum
//   - every PEDESTRIAN_TYPES id and every (type, variation) pair: same
//   - every BUILDING_STYLES id: instantiated and inside the view frustum
//   - every facade texture variant (0..FACADE_TEXTURE_VARIANTS-1): used
//   - every STREET_FURNITURE id: instantiated and inside the view frustum
//   - no scene assertion errors, no transmission materials, <= 6 point lights
//   - estimated draw calls (mesh + material groups) stay under the 900 guardrail
//   - seeded reproducibility (same seed -> identical counts and positions)
//   - ?yaw= / ?pitch= URL overrides respect their documented clamps
// Gallery coverage:
//   - every registry variant has a preview builder that returns real geometry
//   - car part material groups map 1:1 to partKeys (catches cargo-group bugs)
//
// Usage: node scripts/check-variants.mjs [seed ...]
// Exit code 0 = pass, 1 = fail.
// Requires Node >= 22.15 (module.registerHooks). No browser/GPU required.
// ============================================================================

import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR_URL = pathToFileURL(path.join(ROOT, 'vendor', 'three.module.min.js')).href;

// ---- three shim: real Three core, stub WebGLRenderer -----------------------
const SHIM_SOURCE = `
import * as REAL from ${JSON.stringify(VENDOR_URL)};
export * from ${JSON.stringify(VENDOR_URL)};
export class WebGLRenderer {
  constructor(opts = {}) {
    this.domElement = opts.canvas || { width: 800, height: 600 };
    this.shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false };
    this.info = { render: { calls: 0, triangles: 0, points: 0, lines: 0 } };
    this.toneMapping = 0;
    this.toneMappingExposure = 1;
  }
  setSize() {}
  setPixelRatio() {}
  render() {}
  getContext() { return { readPixels() {} }; }
}
`;
const SHIM_URL = 'data:text/javascript;base64,' + Buffer.from(SHIM_SOURCE).toString('base64');

if (typeof registerHooks !== 'function') {
  console.error('check-variants requires Node >= 22.15 (module.registerHooks).');
  process.exit(2);
}
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three') return { url: SHIM_URL, shortCircuit: true };
    return nextResolve(specifier, context);
  }
});

// ---- minimal DOM / canvas stubs -------------------------------------------
function makeCanvas() {
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(target, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      if (prop === 'measureText') return () => ({ width: 10 });
      return () => {};
    },
    set() { return true; }
  });
  return {
    width: 0, height: 0, getContext: () => ctx, style: {},
    addEventListener() {}, setPointerCapture() {}, releasePointerCapture() {}
  };
}
const elements = new Map();
function element(id) {
  if (!elements.has(id)) {
    elements.set(id, {
      textContent: '', style: {},
      addEventListener() {}, setPointerCapture() {}, releasePointerCapture() {}
    });
  }
  return elements.get(id);
}
const mainCanvas = makeCanvas();
globalThis.document = {
  createElement(tag) { return tag === 'canvas' ? makeCanvas() : element('_' + tag); },
  getElementById(id) { return id === 'canvas' ? mainCanvas : element(id); }
};
const win = {
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  location: { search: '' }, addEventListener() {}
};
globalThis.window = win;
globalThis.requestAnimationFrame = () => 0;

// ---- helpers --------------------------------------------------------------
const failures = [];
function fail(message) { failures.push(message); }
function check(condition, message) { if (!condition) fail(message); }

let loadCounter = 0;
async function loadScene(seed, extraQuery = '') {
  win.location.search = '?seed=' + seed + extraQuery;
  win.__scene = null;
  win.__ready = false;
  const url = pathToFileURL(path.join(ROOT, 'src', 'main.js')).href
    + '?seed=' + seed + '&check=' + (loadCounter++);
  const originalLog = console.log;
  console.log = () => {};
  try {
    await import(url);
  } finally {
    console.log = originalLog;
  }
  return win.__scene;
}

function estimateDrawCalls(scene) {
  let calls = 0;
  let meshes = 0;
  let instanced = 0;
  let sprites = 0;
  scene.traverse((object) => {
    if (object.isInstancedMesh) {
      instanced++;
      calls += Math.max(1, object.geometry.groups.length);
    } else if (object.isMesh) {
      meshes++;
      calls += Math.max(1, object.geometry.groups.length);
    } else if (object.isSprite || object.isPoints || object.isLine) {
      sprites++;
      calls += 1;
    }
  });
  return { calls, meshes, instanced, sprites };
}

function auditScene(scene, seed, coverage) {
  check(scene && scene.seed === seed, `seed ${seed}: window.__scene missing or seed mismatch`);
  if (!scene) return;

  const groups = ['cars', 'pedestrians', 'pedestrianVariations', 'buildings', 'streetFurniture'];
  for (const group of groups) {
    const entries = coverage[group] || {};
    check(Object.keys(entries).length > 0, `seed ${seed}: coverage group ${group} is empty`);
    for (const [id, entry] of Object.entries(entries)) {
      check(entry.count > 0, `seed ${seed}: ${group}.${id} count=0`);
      check(entry.visible > 0, `seed ${seed}: ${group}.${id} visible=0 in the initial view`);
    }
  }
  for (const [variant, entry] of Object.entries(coverage.facades || {})) {
    check(entry.count > 0, `seed ${seed}: facade variant ${variant} is never used`);
  }

  for (const group of ['carTypes', 'pedestrianTypes', 'pedestrianVariations', 'buildingStyles', 'streetFurniture']) {
    for (const [id, count] of Object.entries(scene.assetCounts[group] || {})) {
      check(count > 0, `seed ${seed}: assetCounts.${group}.${id} is 0`);
    }
  }
  for (const [variant, count] of Object.entries(scene.assetCounts.facadeVariants || {})) {
    check(count > 0, `seed ${seed}: assetCounts.facadeVariants.${variant} is 0`);
  }

  const THREE = scene.THREE;
  let pointLights = 0;
  let transmissionMaterials = 0;
  scene.scene.traverse((object) => {
    if (object.isPointLight) pointLights++;
    if (!object.material) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) if ((material.transmission || 0) > 0) transmissionMaterials++;
  });
  check(pointLights <= 6, `seed ${seed}: ${pointLights} point lights (guardrail <= 6)`);
  check(transmissionMaterials === 0, `seed ${seed}: ${transmissionMaterials} material(s) use transmission > 0`);

  const draws = estimateDrawCalls(scene.scene);
  check(draws.calls < 900, `seed ${seed}: estimated draw calls ${draws.calls} (guardrail < 900)`);

  check(Math.abs(scene.cameraHeight - 91.6) < 0.2, `seed ${seed}: cameraHeight ${scene.cameraHeight} is not ~91.6 m`);
  check(scene.highriseFloor === 25, `seed ${seed}: highriseFloor ${scene.highriseFloor} != 25`);
  check(scene.carPositions().length === scene.carCount, `seed ${seed}: carPositions length != carCount`);
  check(scene.pedPositions().length === scene.personCount, `seed ${seed}: pedPositions length != personCount`);

  const plot = scene.ourPlot;
  const insideX = (plot.minX + plot.maxX) / 2;
  const insideZ = (plot.minZ + plot.maxZ) / 2;
  check(scene.carIntersectsPlot(insideX, insideZ, 1, 1) === true, `seed ${seed}: collision helper misses plot centre`);
  check(scene.carIntersectsPlot(plot.maxX + 80, plot.maxZ + 80, 1, 1) === false, `seed ${seed}: collision helper flags a far point`);

  return draws;
}

async function checkSeed(seed, expectReproducible) {
  const failuresBefore = failures.length;
  const errors = [];
  const originalError = console.error;
  console.error = (...args) => errors.push(args.map(String).join(' '));
  let scene;
  try {
    scene = await loadScene(seed);
  } finally {
    console.error = originalError;
  }
  check(errors.length === 0, `seed ${seed}: scene logged ${errors.length} error(s): ${errors.slice(0, 2).join(' | ')}`);
  const coverage = scene && scene.variantCoverage();
  if (!coverage) { fail(`seed ${seed}: variantCoverage() unavailable`); return; }
  const draws = auditScene(scene, seed, coverage);

  if (expectReproducible) {
    const again = await loadScene(seed);
    check(again.buildingCount === scene.buildingCount, `seed ${seed}: buildingCount is not reproducible`);
    check(again.carCount === scene.carCount, `seed ${seed}: carCount is not reproducible`);
    check(again.personCount === scene.personCount, `seed ${seed}: personCount is not reproducible`);
    check(JSON.stringify(again.assetCounts) === JSON.stringify(scene.assetCounts), `seed ${seed}: assetCounts are not reproducible`);
    check(JSON.stringify(again.carPositions()) === JSON.stringify(scene.carPositions()), `seed ${seed}: car positions are not reproducible`);
    check(JSON.stringify(again.pedPositions()) === JSON.stringify(scene.pedPositions()), `seed ${seed}: pedestrian positions are not reproducible`);
  }

  const facadeVisible = Object.values(coverage.facades).filter((entry) => entry.visible > 0).length;
  const status = failures.length === failuresBefore ? 'PASS' : 'FAIL';
  console.log(
    `${status} seed=${seed} buildings=${scene.buildingCount} cars=${scene.carCount} people=${scene.personCount}`
    + ` | variants: ${Object.keys(coverage.cars).length} cars, ${Object.keys(coverage.pedestrianVariations).length} ped combos,`
    + ` ${Object.keys(coverage.buildings).length} styles, ${Object.keys(coverage.streetFurniture).length} props`
    + ` | ${facadeVisible}/${Object.keys(coverage.facades).length} facades visible, ~${draws.calls} draw units`
  );
}

async function checkUrlControls(seed) {
  const yawScene = await loadScene(seed, '&yaw=15&pitch=-20');
  check(Math.abs(yawScene.camera.getYaw() - 15 * Math.PI / 180) < 1e-6, 'URL yaw=15 was not applied');
  check(Math.abs(yawScene.camera.getPitch() - -20 * Math.PI / 180) < 1e-6, 'URL pitch=-20 was not applied');
  const clampScene = await loadScene(seed, '&yaw=200&pitch=-90');
  check(Math.abs(clampScene.camera.getYaw() - 70 * Math.PI / 180) < 1e-6, 'URL yaw=200 was not clamped to +70 deg');
  check(Math.abs(clampScene.camera.getPitch() - -75 * Math.PI / 180) < 1e-6, 'URL pitch=-90 was not clamped to -75 deg');
  console.log('PASS url controls (?yaw / ?pitch overrides and clamps)');
}

async function checkGallery() {
  const assets = await import(pathToFileURL(path.join(ROOT, 'src', 'assets.js')).href);
  const { ASSETS, buildCarPreview, buildPedestrianPreview, buildBuildingPreview, buildFurniturePreview, buildCarGeometry } = assets;

  const ids = (items) => items.map((item) => item.id);
  for (const [name, list] of [['CAR_TYPES', ASSETS.CAR_TYPES], ['PEDESTRIAN_TYPES', ASSETS.PEDESTRIAN_TYPES],
    ['BUILDING_STYLES', ASSETS.BUILDING_STYLES], ['STREET_FURNITURE', ASSETS.STREET_FURNITURE]]) {
    const listIds = ids(list);
    check(new Set(listIds).size === listIds.length, `${name} contains duplicate ids`);
  }
  for (const type of ASSETS.PEDESTRIAN_TYPES) {
    check(type.variations.length > 0, `pedestrian ${type.id} has no variations`);
    check(type.variations.every((variation) => typeof variation === 'string' && variation.length > 0), `pedestrian ${type.id} has an empty variation`);
  }
  for (const style of ASSETS.BUILDING_STYLES) {
    check(style.facadeVariants.length > 0, `building ${style.id} has no facade variants`);
    for (const variant of style.facadeVariants) {
      check(Number.isInteger(variant) && variant >= 0 && variant < assets.FACADE_TEXTURE_VARIANTS,
        `building ${style.id} facade variant ${variant} is out of range`);
    }
    check(style.heightRange[0] > 0 && style.heightRange[1] > style.heightRange[0], `building ${style.id} has an invalid height range`);
  }

  let galleryCount = 0;
  for (const type of ASSETS.CAR_TYPES) {
    const preview = buildCarPreview(type, 0x8899bb);
    check(preview.isGroup && preview.children.length === 2, `car preview ${type.id} did not build body+parts`);
    const built = buildCarGeometry(type);
    check(built.partsGeo.groups.length === built.partKeys.length,
      `car ${type.id}: ${built.partsGeo.groups.length} part groups for ${built.partKeys.length} materials`);
    built.partsGeo.groups.forEach((group, index) => {
      check(group.materialIndex === index, `car ${type.id}: part group ${index} maps to material ${group.materialIndex}`);
    });
    galleryCount++;
  }
  const pedCombos = [];
  for (const type of ASSETS.PEDESTRIAN_TYPES) {
    for (const variation of type.variations) {
      const preview = buildPedestrianPreview(type, variation);
      check(preview.isGroup && preview.children.length >= 4, `pedestrian preview ${type.id}/${variation} is incomplete`);
      pedCombos.push(type.id + '/' + variation);
      galleryCount++;
    }
  }
  for (const [index, style] of ASSETS.BUILDING_STYLES.entries()) {
    const preview = buildBuildingPreview(style, index);
    check(preview.isGroup && preview.children.length >= 2, `building preview ${style.id} is incomplete`);
    galleryCount++;
  }
  for (const furniture of ASSETS.STREET_FURNITURE) {
    const preview = buildFurniturePreview(furniture);
    check(preview.isGroup && preview.children.length >= 1, `furniture preview ${furniture.id} is incomplete`);
    galleryCount++;
  }

  const expected = ASSETS.CAR_TYPES.length + pedCombos.length + ASSETS.BUILDING_STYLES.length + ASSETS.STREET_FURNITURE.length;
  check(galleryCount === expected, `gallery built ${galleryCount} previews, expected ${expected}`);
  check(new Set(pedCombos).size === pedCombos.length, 'pedestrian gallery combinations are not unique');
  console.log(
    `PASS gallery: ${galleryCount} previews (${ASSETS.CAR_TYPES.length} cars, ${pedCombos.length} pedestrian combos,`
    + ` ${ASSETS.BUILDING_STYLES.length} buildings, ${ASSETS.STREET_FURNITURE.length} props)`
  );
  return galleryCount;
}

// ---- run ------------------------------------------------------------------
const cliSeeds = process.argv.slice(2).map(Number).filter((value) => !Number.isNaN(value));
const seeds = cliSeeds.length > 0 ? cliSeeds : [1, 2, 42, 99, 1234, 3172460532, 7, 2024];

for (const [index, seed] of seeds.entries()) {
  await checkSeed(seed >>> 0, index === 0);
}
await checkUrlControls(seeds[0] >>> 0);
const galleryCount = await checkGallery();

console.log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `${failures.length} CHECK(S) FAILED`}`
  + ` — ${seeds.length} seed(s), ${galleryCount} gallery variants.`);
if (failures.length > 0) {
  for (const failure of failures.slice(0, 20)) console.error('  FAIL: ' + failure);
  process.exit(1);
}
process.exit(0);

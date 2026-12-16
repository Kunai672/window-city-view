import * as THREE from 'three';
import {
  ASSETS,
  FACADE_TEXTURE_VARIANTS,
  FACADE_TILE_WORLD_W,
  FACADE_TILE_WORLD_H,
  makeFacadeTexture,
  makeBaseBandTexture,
  makeSkylineTexture,
  createCarMaterials,
  buildCarGeometry,
  createPedestrianMaterials,
  buildPedestrianGeometry,
  buildBaseBandGeometry,
  buildAwningGeometry,
  buildBalconyBandGeometry,
  buildCrownGeometry,
  buildPenthouseGeometry,
  buildWaterTowerGeometry,
  buildParapetGeometry,
  buildFurnitureGeometry,
  mergeGeometries
} from './assets.js';

// ============================================================================
// Geometry merge (shared with the asset gallery via src/assets.js)
// ============================================================================
const BufferGeometryUtils = { mergeBufferGeometries: mergeGeometries };

// ============================================================================
// Seeded RNG (mulberry32)
// ============================================================================
function mulberry32(a) {
  return function() {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function getSeed() {
  const params = new URLSearchParams(window.location.search);
  const seedParam = params.get('seed');
  if (seedParam !== null) {
    const parsed = parseInt(seedParam, 10);
    if (!isNaN(parsed)) return parsed >>> 0;
  }
  return Math.floor(Math.random() * 0x100000000);
}

const SEED = getSeed();
const rand = mulberry32(SEED);
function randInt(min, max) { return Math.floor(rand() * (max - min + 1)) + min; }
function randFloat(min, max) { return rand() * (max - min) + min; }
function randChoice(arr) { return arr[randInt(0, arr.length - 1)]; }

// Per-registry instance counts are exposed through window.__stats() so asset
// visibility can be verified without scraping the scene graph.
const assetCounts = {
  carTypes: Object.fromEntries(ASSETS.CAR_TYPES.map((a) => [a.id, 0])),
  pedestrianTypes: Object.fromEntries(ASSETS.PEDESTRIAN_TYPES.map((a) => [a.id, 0])),
  pedestrianVariations: Object.fromEntries(
    ASSETS.PEDESTRIAN_TYPES.flatMap((t) => t.variations.map((v) => [t.id + '/' + v, 0]))
  ),
  buildingStyles: Object.fromEntries(ASSETS.BUILDING_STYLES.map((a) => [a.id, 0])),
  facadeVariants: Object.fromEntries(Array.from({ length: FACADE_TEXTURE_VARIANTS }, (_, i) => [String(i), 0])),
  streetFurniture: Object.fromEntries(ASSETS.STREET_FURNITURE.map((a) => [a.id, 0]))
};

// (The ASSETS registry — CAR_TYPES, PEDESTRIAN_TYPES, BUILDING_STYLES,
//  STREET_FURNITURE — lives in src/assets.js and is imported above, so the
//  asset preview page and the main scene share one source of truth.)

// ============================================================================
// Global scene state
// ============================================================================
let scene, camera, renderer;
let buildingCount = 0, carCount = 0, personCount = 0;
const CITY_EXTENT = 520;
const BLOCK_SIZE_MIN = 20;
const BLOCK_SIZE_MAX = 34;
const ROAD_WIDTH = 9;
const SIDEWALK_WIDTH = 3;

// High-rise configuration: our building footprint (the block containing the window).
// The concrete plot is selected by the seeded city layout in createCity() and is
// then shared with traffic/pedestrian placement and the debug hooks.
let OUR_BUILDING_PLOT = null;
const HIGHRISE_FLOOR = 25; // Floor number (15-40 range)
const FLOOR_HEIGHT = 3.6; // 25 × 3.6 m + 1.65 m eye height ≈ 92 m
const HIGHRISE_EYE_HEIGHT = HIGHRISE_FLOOR * FLOOR_HEIGHT + 1.6; // Eye level above ground

// Car/pedestrian animation data (for instanced meshes)
const carAnimData = [];
const pedAnimData = [];
// Shared scratch object for per-frame instance-matrix updates (avoids per-frame allocation)
const animDummy = new THREE.Object3D();

// Mouse drag camera control state
let isDragging = false;
let dragStartX = 0, dragStartY = 0;
let targetYaw = 0, targetPitch = 0;
let currentYaw = 0, currentPitch = 0;
const YAW_CLAMP = THREE.MathUtils.degToRad(70);
// High-rise: we look DOWN at the city from ~25 floors up, so allow a deep downward
// pitch (never reads as underground — the ground/plaza is right below) and a modest
// upward pitch toward the sky/skyline.
const PITCH_CLAMP_MIN = THREE.MathUtils.degToRad(-75);
const PITCH_CLAMP_MAX = THREE.MathUtils.degToRad(30);
// Keep the resting view unmistakably high-rise: the horizon sits above the
// window centre and the street grid is visible below the buildings.
// Reference match: near-level framing — the horizon sits near mid-frame, a sea
// of rooftops fills the lower half and the pane grid leans only slightly.
const DEFAULT_PITCH = THREE.MathUtils.degToRad(-14);
let idlePitchCenter = DEFAULT_PITCH;
const DRAG_SENSITIVITY = 0.004;
const LERP_FACTOR = 0.1;

// ============================================================================
// Facade / storefront / skyline textures (builders shared with the gallery)
// ============================================================================
const facadeTextures = [];
for (let i = 0; i < FACADE_TEXTURE_VARIANTS; i++) {
  facadeTextures.push(makeFacadeTexture(i, rand));
}

const baseBandTextures = {};
for (const kind of ['shopfront', 'mixed', 'office', 'residential']) {
  baseBandTextures[kind] = makeBaseBandTexture(kind, rand);
}
const skylineTexture = makeSkylineTexture(rand);

// Road texture
function generateRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#292b2b'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3000; i++) {
    const b = randFloat(28, 72); ctx.fillStyle = `rgba(${b},${b},${b},${randFloat(0.08, 0.26)})`;
    ctx.fillRect(rand() * 512, rand() * 512, 1, 1);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.26)'; ctx.lineWidth = 1.2;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath(); ctx.moveTo(rand() * 512, rand() * 512);
    for (let j = 0; j < 5; j++) ctx.lineTo(rand() * 512, rand() * 512);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const roadTexture = generateRoadTexture();

// Sidewalk texture
function generateSidewalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9a9a91'; ctx.fillRect(0, 0, 512, 512);
  const paverSize = 64;
  for (let y = 0; y < 512; y += paverSize) {
    const offset = (y / paverSize) % 2 ? paverSize / 2 : 0;
    for (let x = -paverSize; x < 512; x += paverSize) {
      const tone = randInt(142, 166);
      ctx.fillStyle = `rgb(${tone},${tone},${tone - randInt(0, 5)})`;
      ctx.fillRect(x + offset + 2, y + 2, paverSize - 4, paverSize - 4);
      ctx.strokeStyle = 'rgba(44,46,44,0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + offset + 2, y + 2, paverSize - 4, paverSize - 4);
    }
  }
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = `rgba(60,60,50,${randFloat(0.025, 0.07)})`;
    ctx.fillRect(rand() * 512, rand() * 512, randInt(2, 12), randInt(2, 12));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const sidewalkTexture = generateSidewalkTexture();

function generateGroundTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#4d4b45';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 7000; i++) {
    const shade = randInt(52, 112);
    ctx.fillStyle = `rgba(${shade},${shade - 1},${shade - 4},${randFloat(0.025, 0.12)})`;
    ctx.fillRect(rand() * 512, rand() * 512, randInt(1, 3), randInt(1, 3));
  }
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = `rgba(20,20,18,${randFloat(0.025, 0.06)})`;
    ctx.beginPath();
    ctx.ellipse(rand() * 512, rand() * 512, randInt(8, 45), randInt(6, 28), rand(), 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const groundTexture = generateGroundTexture();

function repeatPlaneUv(geometry, width, height, tileSize) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * width / tileSize, uv.getY(i) * height / tileSize);
  }
  uv.needsUpdate = true;
}

// Lane marking texture
function generateLaneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 64);
  ctx.fillStyle = '#e0b956';
  for (let x = 0; x < 512; x += 96) ctx.fillRect(x, 29, 32, 5);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(8, 1); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const laneTexture = generateLaneTexture();

// Crosswalk texture
function generateCrosswalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = '#e4e0d5';
  for (let x = 0; x < 512; x += 72) ctx.fillRect(x, 0, 42, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3.5, 1); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const crosswalkTexture = generateCrosswalkTexture();

function generateWoodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const plankWidth = 16;
  for (let x = 0; x < 512; x += plankWidth) {
    const tone = randInt(75, 108);
    ctx.fillStyle = `rgb(${tone + 20},${tone + 8},${tone - 2})`;
    ctx.fillRect(x, 0, plankWidth, 512);
    ctx.fillStyle = 'rgba(38,24,16,0.34)';
    ctx.fillRect(x, 0, 1, 512);
    for (let y = (Math.floor(x / plankWidth) % 2) * 92; y < 512; y += 184) {
      ctx.fillStyle = 'rgba(34,23,17,0.55)';
      ctx.fillRect(x + 1, y, plankWidth - 2, 2);
    }
    for (let grain = 0; grain < 16; grain++) {
      const gy = rand() * 512;
      ctx.strokeStyle = `rgba(238,196,142,${randFloat(0.025, 0.1)})`;
      ctx.lineWidth = randFloat(0.5, 1.5);
      ctx.beginPath();
      ctx.moveTo(x + randFloat(2, 5), gy);
      ctx.bezierCurveTo(x + 6, gy + randFloat(20, 80), x + 10, gy - randFloat(20, 80), x + 14, gy + randFloat(20, 120));
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const woodTexture = generateWoodTexture();

function generatePlasterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d9d2c8';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const shade = rand() > 0.5 ? 255 : 70;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${randFloat(0.015, 0.055)})`;
    ctx.fillRect(rand() * 256, rand() * 256, randInt(1, 3), randInt(1, 3));
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const plasterTexture = generatePlasterTexture();

// ============================================================================
// Room Interior
// ============================================================================
const ROOM_WIDTH = 8; const ROOM_DEPTH = 6; const ROOM_HEIGHT = 3.5;
const WALL_THICKNESS = 0.3;
const WINDOW_WIDTH = 4; const WINDOW_HEIGHT = 2.55; const WINDOW_BOTTOM = 0.75;
const WINDOW_TOP = WINDOW_BOTTOM + WINDOW_HEIGHT;
const FRAME_DEPTH = 0.15; const FRAME_WIDTH = 0.12;
const WINDOW_PLANE_Z = ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH + 0.03;
const KEEP_OUT_DISTANCE = 25;
const KEEP_OUT_BOX = {
  minX: -ROOM_WIDTH / 2 - 5, maxX: ROOM_WIDTH / 2 + 5,
  minZ: ROOM_DEPTH / 2 + WALL_THICKNESS / 2,
  maxZ: WINDOW_PLANE_Z + KEEP_OUT_DISTANCE
};

function createRoom() {
  const roomGroup = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: plasterTexture, roughness: 0.92 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: woodTexture, roughness: 0.78 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e8, roughness: 0.95 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x34383a, roughness: 0.42, metalness: 0.58 });
  // Clear glass: plain transparent pane. NOTE: any material with transmission > 0
  // makes three.js re-render the entire opaque scene into a full-screen transmission
  // target every frame — that pass alone doubled the frame cost, so we keep it at 0
  // (the pane reads as invisible open glass either way at opacity 0.03).
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.1, transmission: 0,
    transparent: true, opacity: 0.03, side: THREE.DoubleSide,
    // A nearly invisible pane must not write depth over the sill/frame. This
    // removes the intermittent bottom-edge shimmer caused by the transparent
    // surface competing with adjacent opaque geometry.
    depthWrite: false
  });

  // Floor
  const floor = new THREE.Mesh(new THREE.BoxGeometry(ROOM_WIDTH, WALL_THICKNESS, ROOM_DEPTH), floorMat);
  floor.position.set(0, -WALL_THICKNESS / 2, 0); floor.receiveShadow = true; roomGroup.add(floor);
  // Ceiling
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(ROOM_WIDTH, WALL_THICKNESS, ROOM_DEPTH), ceilingMat);
  ceiling.position.set(0, ROOM_HEIGHT + WALL_THICKNESS / 2, 0); roomGroup.add(ceiling);
  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(ROOM_WIDTH, ROOM_HEIGHT, WALL_THICKNESS), wallMat);
  backWall.position.set(0, ROOM_HEIGHT / 2, -ROOM_DEPTH / 2); backWall.receiveShadow = true; roomGroup.add(backWall);
  // Side walls
  const sideWallGeo = new THREE.BoxGeometry(WALL_THICKNESS, ROOM_HEIGHT, ROOM_DEPTH);
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat); leftWall.position.set(-ROOM_WIDTH / 2, ROOM_HEIGHT / 2, 0); leftWall.receiveShadow = true; roomGroup.add(leftWall);
  const rightWall = new THREE.Mesh(sideWallGeo, wallMat); rightWall.position.set(ROOM_WIDTH / 2, ROOM_HEIGHT / 2, 0); rightWall.receiveShadow = true; roomGroup.add(rightWall);

  // Front wall with window opening
  if (WINDOW_BOTTOM > 0) {
    const geo = new THREE.BoxGeometry(ROOM_WIDTH, WINDOW_BOTTOM, WALL_THICKNESS);
    const mesh = new THREE.Mesh(geo, wallMat); mesh.position.set(0, WINDOW_BOTTOM / 2, ROOM_DEPTH / 2); mesh.receiveShadow = true; roomGroup.add(mesh);
  }
  const topWallHeight = ROOM_HEIGHT - WINDOW_TOP;
  if (topWallHeight > 0) {
    const geo = new THREE.BoxGeometry(ROOM_WIDTH, topWallHeight, WALL_THICKNESS);
    const mesh = new THREE.Mesh(geo, wallMat); mesh.position.set(0, WINDOW_TOP + topWallHeight / 2, ROOM_DEPTH / 2); mesh.receiveShadow = true; roomGroup.add(mesh);
  }
  const leftSegWidth = (ROOM_WIDTH - WINDOW_WIDTH) / 2;
  if (leftSegWidth > 0) {
    const geo = new THREE.BoxGeometry(leftSegWidth, WINDOW_HEIGHT, WALL_THICKNESS);
    let mesh = new THREE.Mesh(geo, wallMat); mesh.position.set(-ROOM_WIDTH / 2 + leftSegWidth / 2, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2); mesh.receiveShadow = true; roomGroup.add(mesh);
    mesh = new THREE.Mesh(geo, wallMat); mesh.position.set(ROOM_WIDTH / 2 - leftSegWidth / 2, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2); mesh.receiveShadow = true; roomGroup.add(mesh);
  }

  // Window frame
  const frameBottomGeo = new THREE.BoxGeometry(WINDOW_WIDTH + FRAME_WIDTH * 2, FRAME_WIDTH, FRAME_DEPTH);
  let frame = new THREE.Mesh(frameBottomGeo, frameMat); frame.position.set(0, WINDOW_BOTTOM - FRAME_WIDTH / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2); frame.castShadow = true; roomGroup.add(frame);
  frame = new THREE.Mesh(frameBottomGeo, frameMat); frame.position.set(0, WINDOW_TOP + FRAME_WIDTH / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2); frame.castShadow = true; roomGroup.add(frame);
  const frameSideGeo = new THREE.BoxGeometry(FRAME_WIDTH, WINDOW_HEIGHT + FRAME_WIDTH * 2, FRAME_DEPTH);
  frame = new THREE.Mesh(frameSideGeo, frameMat); frame.position.set(-WINDOW_WIDTH / 2 - FRAME_WIDTH / 2, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2); frame.castShadow = true; roomGroup.add(frame);
  frame = new THREE.Mesh(frameSideGeo, frameMat); frame.position.set(WINDOW_WIDTH / 2 + FRAME_WIDTH / 2, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2); frame.castShadow = true; roomGroup.add(frame);

  // Bold pane grid (reference match): at the 0.55 m camera the frustum edge is
  // ~±0.57 m on the mullion plane, so bars at ±0.38/±0.14 land at ~12/35/65/88%
  // of frame width — four strong dividers crossing the full view, five panes,
  // like the reference's heavy black window grid. Bars are deep and dark.
  const mullionMat = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.55, metalness: 0.35 });
  const mullionGeo = new THREE.BoxGeometry(0.028, WINDOW_HEIGHT, FRAME_DEPTH * 0.9);
  for (const x of [-0.38, -0.14, 0.14, 0.38]) {
    const mullion = new THREE.Mesh(mullionGeo, mullionMat);
    mullion.position.set(x, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2);
    mullion.castShadow = true;
    roomGroup.add(mullion);
  }
  // Transoms at ~1.7 / ~1.22 m — at the shallow resting pitch the upper one
  // reads as the reference's dark header band, the lower as its footer line.
  const transomGeo = new THREE.BoxGeometry(WINDOW_WIDTH, 0.045, FRAME_DEPTH * 0.9);
  for (const y of [1.7, 1.22]) {
    const transom = new THREE.Mesh(transomGeo, mullionMat);
    transom.position.set(0, y, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2);
    transom.castShadow = true;
    roomGroup.add(transom);
  }

  // Window glass
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(WINDOW_WIDTH, WINDOW_HEIGHT), glassMat);
  glass.position.set(0, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH + 0.03); glass.renderOrder = 1; roomGroup.add(glass);

  // The interior sill is a deep dark-wood window seat — at resting pitch
  // distance its surface fills the lower frame, so it must read as a designed
  // surface (lamp-lit wood with the plant and mug), not a bare slab. The
  // exterior ledge stays a separate shallow band so it never intrudes.
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x4f3d2e, map: woodTexture, roughness: 0.7 });
  const sill = new THREE.Mesh(new THREE.BoxGeometry(WINDOW_WIDTH + FRAME_WIDTH * 2 + 0.3, 0.12, 0.62), seatMat);
  sill.position.set(0, WINDOW_BOTTOM - 0.06, ROOM_DEPTH / 2 - 0.36); sill.castShadow = true; sill.receiveShadow = true; roomGroup.add(sill);
  const extSill = new THREE.Mesh(new THREE.BoxGeometry(WINDOW_WIDTH + FRAME_WIDTH * 2 + 0.4, 0.12, 0.08), frameMat);
  extSill.position.set(0, WINDOW_BOTTOM - 0.06, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH + 0.04); extSill.castShadow = true; roomGroup.add(extSill);

  // A small sill plant softens the otherwise hard architectural edges.
  const plantGroup = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.18, 16), new THREE.MeshStandardMaterial({ color: 0x786257, roughness: 0.82 }));
  pot.position.set(-WINDOW_WIDTH / 3, WINDOW_BOTTOM + 0.04, ROOM_DEPTH / 2 - 0.25); pot.castShadow = true; plantGroup.add(pot);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x435c3d, roughness: 0.88 });
  const leafGeo = new THREE.SphereGeometry(0.09, 10, 8);
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    const angle = i * Math.PI * 2 / 7;
    leaf.position.set(
      -WINDOW_WIDTH / 3 + Math.cos(angle) * 0.1,
      WINDOW_BOTTOM + 0.22 + (i % 3) * 0.065,
      ROOM_DEPTH / 2 - 0.25 + Math.sin(angle) * 0.08
    );
    leaf.scale.set(0.75, 1.7, 0.72);
    leaf.rotation.z = Math.cos(angle) * 0.38;
    leaf.rotation.x = Math.sin(angle) * 0.35;
    leaf.castShadow = true;
    plantGroup.add(leaf);
  }
  roomGroup.add(plantGroup);

  // A mug on the sill — the smallest possible "someone lives here" prop. With the
  // camera at 1.2 m its silhouette peeks into the lower frame against the lit
  // streets; placed on the right to balance the plant on the left.
  const mugMat = new THREE.MeshStandardMaterial({ color: 0x9d4f3c, roughness: 0.55 });
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 14), mugMat);
  const MUG_X = WINDOW_WIDTH / 3 + 0.12;
  mug.position.set(MUG_X, WINDOW_BOTTOM + 0.05, ROOM_DEPTH / 2 - 0.22); mug.castShadow = true; roomGroup.add(mug);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 14), mugMat);
  handle.position.set(MUG_X + 0.05, WINDOW_BOTTOM + 0.05, ROOM_DEPTH / 2 - 0.22); roomGroup.add(handle);

  const curtainGeo = new THREE.PlaneGeometry(0.52, WINDOW_HEIGHT * 0.92, 18, 8);
  const curtainPositions = curtainGeo.attributes.position;
  for (let i = 0; i < curtainPositions.count; i++) {
    const pleat = Math.sin((curtainPositions.getX(i) + 0.26) * Math.PI * 2 / 0.095) * 0.016;
    curtainPositions.setZ(i, pleat);
  }
  curtainGeo.computeVertexNormals();
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0xb7a995, roughness: 0.96, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const curtain = new THREE.Mesh(curtainGeo, curtainMat);
    curtain.position.set(side * (WINDOW_WIDTH / 2 - 0.25), WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 - 0.06);
    roomGroup.add(curtain);
  }

  return roomGroup;
}

// ============================================================================
// City Generation
// ============================================================================
function furnitureColor(furniture) {
  return furniture.color ?? furniture.canopyColor ?? 0x6a5a4a;
}

function createCity() {
  const cityGroup = new THREE.Group();
  const roads = []; const sidewalks = []; const laneMarkings = []; const crosswalks = [];
  const streetFurniture = [];

  // Generate street grid
  const gridLines = [];
  let pos = -CITY_EXTENT / 2;
  while (pos < CITY_EXTENT / 2) {
    gridLines.push(pos);
    pos += randInt(BLOCK_SIZE_MIN, BLOCK_SIZE_MAX) + ROAD_WIDTH + SIDEWALK_WIDTH * 2;
  }
  if (gridLines[gridLines.length - 1] < CITY_EXTENT / 2 - 50) gridLines.push(CITY_EXTENT / 2);

  // Identify OUR_BUILDING_PLOT: the block containing (0, 0) — our high-rise tower sits here
  let ourBlockX = 0, ourBlockZ = 0;
  for (let i = 0; i < gridLines.length - 1; i++) {
    if (gridLines[i] < 0 && gridLines[i + 1] > 0) { ourBlockX = i; break; }
  }
  for (let j = 0; j < gridLines.length - 1; j++) {
    if (gridLines[j] < 0 && gridLines[j + 1] > 0) { ourBlockZ = j; break; }
  }
  const ourBlockX1 = gridLines[ourBlockX] + ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
  const ourBlockX2 = gridLines[ourBlockX + 1] - ROAD_WIDTH / 2 - SIDEWALK_WIDTH;
  const ourBlockZ1 = gridLines[ourBlockZ] + ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
  const ourBlockZ2 = gridLines[ourBlockZ + 1] - ROAD_WIDTH / 2 - SIDEWALK_WIDTH;
  OUR_BUILDING_PLOT = { minX: ourBlockX1, maxX: ourBlockX2, minZ: ourBlockZ1, maxZ: ourBlockZ2 };

  const roadThickness = 0.1;
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.95, color: 0x222222 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTexture, roughness: 0.95, color: 0xaaaaaa });
  const laneMat = new THREE.MeshStandardMaterial({ map: laneTexture, transparent: true, opacity: 0.95, depthWrite: false });
  const roadEdgeMat = new THREE.MeshStandardMaterial({ color: 0xc8c5ba, roughness: 0.92 });
  const crosswalkMat = new THREE.MeshStandardMaterial({ map: crosswalkTexture, transparent: true, opacity: 0.95, depthWrite: false });
  const curbGeometries = [];

  // Horizontal roads — skip the road that would cut through our block's interior (roads are on gridLines, so they frame blocks)
  for (const y of gridLines) {
    const roadGeo = new THREE.PlaneGeometry(CITY_EXTENT, ROAD_WIDTH);
    repeatPlaneUv(roadGeo, CITY_EXTENT, ROAD_WIDTH, 6);
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2; road.position.set(0, roadThickness, y); road.receiveShadow = true; cityGroup.add(road);
    roads.push({ type: 'h', y, x1: -CITY_EXTENT/2, x2: CITY_EXTENT/2 });

    for (const side of [-1, 1]) {
      const sidewalkGeo = new THREE.PlaneGeometry(CITY_EXTENT, SIDEWALK_WIDTH);
      repeatPlaneUv(sidewalkGeo, CITY_EXTENT, SIDEWALK_WIDTH, 4.8);
      const sw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      sw.rotation.x = -Math.PI / 2; sw.position.set(0, roadThickness + 0.01, y + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2)); sw.receiveShadow = true; cityGroup.add(sw);
      sidewalks.push({ type: 'h', y: y + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), side });
      for (let k = 0; k < gridLines.length - 1; k++) {
        const start = gridLines[k] + ROAD_WIDTH / 2;
        const end = gridLines[k + 1] - ROAD_WIDTH / 2;
        if (end <= start) continue;
        const curb = new THREE.BoxGeometry(end - start, 0.2, 0.18);
        curb.translate((start + end) / 2, 0.2, y + side * ROAD_WIDTH / 2);
        curbGeometries.push(curb);
      }
    }

    const lane = new THREE.Mesh(new THREE.PlaneGeometry(CITY_EXTENT, 0.18), laneMat);
    lane.rotation.x = -Math.PI / 2; lane.position.set(0, roadThickness + 0.02, y); cityGroup.add(lane);
    laneMarkings.push({ type: 'h', y, dir: 1 });
    for (const side of [-1, 1]) {
      const edgeLine = new THREE.Mesh(new THREE.PlaneGeometry(CITY_EXTENT, 0.12), roadEdgeMat);
      edgeLine.rotation.x = -Math.PI / 2;
      edgeLine.position.set(0, roadThickness + 0.02, y + side * (ROAD_WIDTH / 2 - 0.55));
      cityGroup.add(edgeLine);
    }

    for (const x of gridLines) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(SIDEWALK_WIDTH * 2 + ROAD_WIDTH, 4), crosswalkMat);
      cw.rotation.x = -Math.PI / 2; cw.position.set(x, roadThickness + 0.03, y); cityGroup.add(cw);
      crosswalks.push({ x, y, type: 'h' });
    }
  }

  // Vertical roads
  for (const x of gridLines) {
    const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, CITY_EXTENT);
    repeatPlaneUv(roadGeo, ROAD_WIDTH, CITY_EXTENT, 6);
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2; road.position.set(x, roadThickness + 0.002, 0); road.receiveShadow = true; cityGroup.add(road);
    roads.push({ type: 'v', x, z1: -CITY_EXTENT/2, z2: CITY_EXTENT/2 });

    for (const side of [-1, 1]) {
      const sidewalkGeo = new THREE.PlaneGeometry(SIDEWALK_WIDTH, CITY_EXTENT);
      repeatPlaneUv(sidewalkGeo, SIDEWALK_WIDTH, CITY_EXTENT, 4.8);
      const sw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      sw.rotation.x = -Math.PI / 2; sw.position.set(x + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), roadThickness + 0.012, 0); sw.receiveShadow = true; cityGroup.add(sw);
      sidewalks.push({ type: 'v', x: x + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), side });
      for (let k = 0; k < gridLines.length - 1; k++) {
        const start = gridLines[k] + ROAD_WIDTH / 2;
        const end = gridLines[k + 1] - ROAD_WIDTH / 2;
        if (end <= start) continue;
        const curb = new THREE.BoxGeometry(0.18, 0.2, end - start);
        curb.translate(x + side * ROAD_WIDTH / 2, 0.2, (start + end) / 2);
        curbGeometries.push(curb);
      }
    }

    const lane = new THREE.Mesh(new THREE.PlaneGeometry(0.18, CITY_EXTENT), laneMat);
    lane.rotation.x = -Math.PI / 2; lane.position.set(x, roadThickness + 0.022, 0); cityGroup.add(lane);
    laneMarkings.push({ type: 'v', x, dir: 1 });
    for (const side of [-1, 1]) {
      const edgeLine = new THREE.Mesh(new THREE.PlaneGeometry(0.12, CITY_EXTENT), roadEdgeMat);
      edgeLine.rotation.x = -Math.PI / 2;
      edgeLine.position.set(x + side * (ROAD_WIDTH / 2 - 0.55), roadThickness + 0.022, 0);
      cityGroup.add(edgeLine);
    }

    for (const y of gridLines) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(4, SIDEWALK_WIDTH * 2 + ROAD_WIDTH), crosswalkMat);
      cw.rotation.x = -Math.PI / 2; cw.position.set(x, roadThickness + 0.031, y); cityGroup.add(cw);
      crosswalks.push({ x, y, type: 'v' });
    }
  }

  const curbGeometry = BufferGeometryUtils.mergeBufferGeometries(curbGeometries, false);
  curbGeometry.computeBoundingSphere();
  const curbMesh = new THREE.Mesh(curbGeometry, new THREE.MeshStandardMaterial({ color: 0x77766f, roughness: 0.92 }));
  curbMesh.receiveShadow = true;
  cityGroup.add(curbMesh);

  // Street lamps - every 30m, avoid placing inside our building plot
  const lampPositions = [];
  for (const y of gridLines) {
    for (let x = -CITY_EXTENT/2; x < CITY_EXTENT/2; x += 30) {
      const lz1 = y + (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2) - 1.5;
      const lz2 = y + (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2) + 1.5;
      if (x > OUR_BUILDING_PLOT.minX && x < OUR_BUILDING_PLOT.maxX && lz1 > OUR_BUILDING_PLOT.minZ && lz2 < OUR_BUILDING_PLOT.maxZ) continue;
      for (const side of [-1, 1]) {
        lampPositions.push({ x: x + randFloat(-2, 2), z: y + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2) + side * 1.5, side });
      }
    }
  }
  for (const x of gridLines) {
    for (let z = -CITY_EXTENT/2; z < CITY_EXTENT/2; z += 30) {
      const lx1 = x + (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2) - 1.5;
      const lx2 = x + (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2) + 1.5;
      if (z > OUR_BUILDING_PLOT.minZ && z < OUR_BUILDING_PLOT.maxZ && lx1 > OUR_BUILDING_PLOT.minX && lx2 < OUR_BUILDING_PLOT.maxX) continue;
      for (const side of [-1, 1]) {
        lampPositions.push({ x: x + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2) + side * 1.5, z: z + randFloat(-2, 2), side });
      }
    }
  }

  // Instanced street lamps
  const lampPostGeo = new THREE.CylinderGeometry(0.08, 0.12, 6, 8);
  const lampHeadGeo = new THREE.SphereGeometry(0.25, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const lampArmGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6);
  const lampBulbGeo = new THREE.SphereGeometry(0.08, 8, 6);
  const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.7, metalness: 0.5 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.5, metalness: 0.6 });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfff5e0 });

  // Merge each lamp part type across the whole city. Four meshes total keeps
  // the lamp draw cost flat instead of one draw per material group per lamp.
  const lampPostGeos = [];
  const lampHeadGeos = [];
  const lampBulbGeos = [];
  for (const lp of lampPositions) {
    const post = lampPostGeo.clone(); post.translate(lp.x, 0.11 + 3, lp.z); lampPostGeos.push(post);
    const arm = lampArmGeo.clone();
    arm.rotateZ(lp.side * -Math.PI / 2);
    arm.translate(lp.x + lp.side * 0.75, 0.11 + 5.5, lp.z);
    lampPostGeos.push(arm);
    const head = lampHeadGeo.clone(); head.translate(lp.x + lp.side * 1.5, 0.11 + 5.8, lp.z); lampHeadGeos.push(head);
    const bulb = lampBulbGeo.clone(); bulb.translate(lp.x + lp.side * 1.5, 0.11 + 5.65, lp.z); lampBulbGeos.push(bulb);
  }
  const lampMeshes = [
    new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(lampPostGeos, false), lampPostMat),
    new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(lampHeadGeos, false), lampHeadMat),
    new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(lampBulbGeos, false), lampBulbMat)
  ];
  for (const mesh of lampMeshes) {
    mesh.castShadow = true;
    cityGroup.add(mesh);
  }

  // Buildings
  const buildingsByVariant = new Map();
  // Per-style instance data feeds the storefront bands, awnings, balconies and
  // roof silhouettes that make each registry style read as a different building.
  const styleBuildings = Object.fromEntries(ASSETS.BUILDING_STYLES.map((s) => [s.id, []]));

  // Draw from a shuffled registry bag instead of allowing one style to miss
  // the city entirely. Every accepted building still comes from ASSETS and the
  // bag is rebuilt from the registry, so all four styles are guaranteed.
  const buildingStyleBag = [];
  function shuffleInto(bag, items) {
    bag.push(...items);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = randInt(0, i);
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  function pickBuildingStyle() {
    if (buildingStyleBag.length === 0) shuffleInto(buildingStyleBag, ASSETS.BUILDING_STYLES);
    return randChoice(buildingStyleBag);
  }
  function consumeBuildingStyle(style) {
    const i = buildingStyleBag.indexOf(style);
    if (i >= 0) buildingStyleBag.splice(i, 1);
  }

  // The forward corridor is what the window actually sees. Cycle through every
  // (style, facade variant) pair so each style and each of the eight facade
  // families gets a visible example, not just a city-wide one.
  const viewPairs = ASSETS.BUILDING_STYLES.flatMap((style) =>
    style.facadeVariants.map((variant) => ({ style, variant }))
  );
  function shuffled(items) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randInt(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  let viewPairBag = [];
  function refillViewPairBag() {
    // Consume one random facade variant per style first (so the nearest view
    // buildings always cover all four styles), then the remaining variants.
    const first = shuffled(ASSETS.BUILDING_STYLES).map((style) => ({ style, variant: randChoice(style.facadeVariants) }));
    const used = new Set(first.map((p) => p.style.id + ':' + p.variant));
    const rest = viewPairs.filter((p) => !used.has(p.style.id + ':' + p.variant));
    viewPairBag = [...shuffled(rest), ...first];
  }
  function pickViewPair() {
    if (viewPairBag.length === 0) refillViewPairBag();
    return viewPairBag.pop();
  }
  const viewBuildings = [];

  function buildingIntersectsKeepOut(bx, bz, bw, bd) {
    const bMinX = bx - bw / 2, bMaxX = bx + bw / 2;
    const bMinZ = bz - bd / 2, bMaxZ = bz + bd / 2;
    return !(bMaxX <= KEEP_OUT_BOX.minX || bMinX >= KEEP_OUT_BOX.maxX ||
             bMaxZ <= KEEP_OUT_BOX.minZ || bMinZ >= KEEP_OUT_BOX.maxZ);
  }

  // High-rise: keep a clear margin around our own plot so no neighbouring tower
  // crowds the window view from ~25 floors up.
  function buildingIntersectsOurMargin(bx, bz, bw, bd) {
    const PLOT_MARGIN = 15;
    const bMinX = bx - bw / 2, bMaxX = bx + bw / 2;
    const bMinZ = bz - bd / 2, bMaxZ = bz + bd / 2;
    return !(bMaxX <= OUR_BUILDING_PLOT.minX - PLOT_MARGIN || bMinX >= OUR_BUILDING_PLOT.maxX + PLOT_MARGIN ||
             bMaxZ <= OUR_BUILDING_PLOT.minZ - PLOT_MARGIN || bMinZ >= OUR_BUILDING_PLOT.maxZ + PLOT_MARGIN);
  }

  // Keep the nearest blocks to a mid-rise scale so they frame the streets
  // without filling the lower half of the window with a single facade. A second,
  // tighter ring keeps the immediate foreground low enough to read the street.
  const NEAR_RING = 112;
  const NEAR_RING_MAX_HEIGHT = HIGHRISE_EYE_HEIGHT - 45;
  const INNER_RING = 58;
  const INNER_RING_MAX_HEIGHT = 28;
  function buildingIntersectsRing(bx, bz, bw, bd, ring) {
    const bMinX = bx - bw / 2, bMaxX = bx + bw / 2;
    const bMinZ = bz - bd / 2, bMaxZ = bz + bd / 2;
    return !(bMaxX <= OUR_BUILDING_PLOT.minX - ring || bMinX >= OUR_BUILDING_PLOT.maxX + ring ||
             bMaxZ <= OUR_BUILDING_PLOT.minZ - ring || bMinZ >= OUR_BUILDING_PLOT.maxZ + ring);
  }

  for (let i = 0; i < gridLines.length - 1; i++) {
    for (let j = 0; j < gridLines.length - 1; j++) {
      const x1 = gridLines[i] + ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
      const x2 = gridLines[i + 1] - ROAD_WIDTH / 2 - SIDEWALK_WIDTH;
      const z1 = gridLines[j] + ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
      const z2 = gridLines[j + 1] - ROAD_WIDTH / 2 - SIDEWALK_WIDTH;
      const blockWidth = x2 - x1; const blockDepth = z2 - z1;
      if (blockWidth < 10 || blockDepth < 10) continue;

      const blockCenterX = (x1 + x2) / 2;
      const blockCenterZ = (z1 + z2) / 2;
      const plotCenterX = (OUR_BUILDING_PLOT.minX + OUR_BUILDING_PLOT.maxX) / 2;
      const inViewCorridor = blockCenterZ > OUR_BUILDING_PLOT.maxZ + 32 && Math.abs(blockCenterX - plotCenterX) < 78;
      // Dense metropolis packing (reference match): more, smaller buildings per
      // block so the view reads as a sea of lit facades rather than spaced towers.
      const numBuildings = randInt(5, inViewCorridor ? 10 : 8);
      // Skip our own block — our high-rise tower is placed separately below
      const isOurBlock = (i === ourBlockX && j === ourBlockZ);
      if (isOurBlock) continue;
      const placedInBlock = [];
      for (let b = 0; b < numBuildings; b++) {
        const viewPair = inViewCorridor ? pickViewPair() : null;
        const style = viewPair ? viewPair.style : pickBuildingStyle();
        const minWidth = Math.min(6, blockWidth * 0.35);
        const minDepth = Math.min(6, blockDepth * 0.35);
        const maxWidth = Math.min(20, blockWidth * 0.85);
        const maxDepth = Math.min(20, blockDepth * 0.85);
        let placement = null;
        for (let attempt = 0; attempt < 14 && !placement; attempt++) {
          const bw = randFloat(minWidth, maxWidth);
          const bd = randFloat(minDepth, maxDepth);
          // Reference match: the city reads as a mid-rise rooftop SEA — cap
          // buildings below the eye line so nothing spikes above the horizon
          // rhythm (our own tower is placed separately and stays tall).
          const bh = Math.min(randFloat(style.heightRange[0], style.heightRange[1]), randFloat(55, 80));
          const bx = randFloat(x1 + bw / 2, x2 - bw / 2);
          const bz = randFloat(z1 + bd / 2, z2 - bd / 2);
          if (buildingIntersectsKeepOut(bx, bz, bw, bd)) continue;
          if (buildingIntersectsOurMargin(bx, bz, bw, bd)) continue;
          if (buildingIntersectsRing(bx, bz, bw, bd, INNER_RING) && bh > INNER_RING_MAX_HEIGHT) continue;
          if (buildingIntersectsRing(bx, bz, bw, bd, NEAR_RING) && bh > NEAR_RING_MAX_HEIGHT) continue;
          const overlapsNeighbor = placedInBlock.some((other) =>
            Math.abs(bx - other.x) < (bw + other.w) / 2 + 0.35 &&
            Math.abs(bz - other.z) < (bd + other.d) / 2 + 0.35
          );
          if (overlapsNeighbor) continue;
          placement = { x: bx, z: bz, w: bw, d: bd, h: bh };
          placedInBlock.push(placement);
        }
        if (!placement) continue;
        const { x: bx, z: bz, w: bw, d: bd, h: bh } = placement;

        const variant = viewPair ? viewPair.variant : randChoice(style.facadeVariants);
        const clampedVariant = Math.min(variant, FACADE_TEXTURE_VARIANTS - 1);
        assetCounts.facadeVariants[String(clampedVariant)]++;
        if (inViewCorridor) viewBuildings.push({ x: bx, z: bz, w: bw, d: bd, h: bh, style: style.id, variant: clampedVariant });
        // Office towers always get their mechanical crown; other styles use
        // their registry probability. The silhouette is what makes the style
        // readable from across the city.
        const hasRoofDetail = style.id === 'office_tower' || rand() < style.roofDetailProb;
        const roofDetailW = hasRoofDetail ? randFloat(2, bw * 0.6) : 0;
        const roofDetailD = hasRoofDetail ? randFloat(2, bd * 0.6) : 0;
        const roofDetailH = hasRoofDetail ? randFloat(1.5, 5) : 0;
        const roofDetailX = hasRoofDetail ? randFloat(-bw/3, bw/3) : 0;
        const roofDetailZ = hasRoofDetail ? randFloat(-bd/3, bd/3) : 0;
        const roofDetailType = hasRoofDetail ? style.roofDetailType : -1;

        if (!buildingsByVariant.has(clampedVariant)) {
          buildingsByVariant.set(clampedVariant, { positions: [], scales: [], heights: [], roofDetails: [], roofTypes: [], tints: [], styles: [] });
        }
        const arr = buildingsByVariant.get(clampedVariant);
        arr.positions.push(bx, bh/2, bz);
        arr.scales.push(bw, bh, bd);
        arr.heights.push(bh);
        arr.roofDetails.push(hasRoofDetail ? 1 : 0, roofDetailW, roofDetailH, roofDetailD, roofDetailX, roofDetailZ);
        arr.roofTypes.push(roofDetailType);
        const tint = new THREE.Color().setHSL(randFloat(style.tintHueRange[0], style.tintHueRange[1]), randFloat(style.tintSatRange[0], style.tintSatRange[1]), randFloat(0.86, 1.0));
        arr.tints.push(tint.r, tint.g, tint.b);
        arr.styles.push(style.id);
        styleBuildings[style.id].push({ x: bx, z: bz, w: bw, d: bd, h: bh });
        assetCounts.buildingStyles[style.id]++;
        consumeBuildingStyle(style);
        buildingCount++;
      }
    }
  }

  // Our high-rise tower at the center of our block (the building we look out from).
  // Footprint occupies the NORTHERN part of our plot; the window room sits in the
  // southern part with its back wall flush against the tower's south face, so the
  // tower never blocks the window view (+Z).
  let ourTower = null;
  {
    const plotW = OUR_BUILDING_PLOT.maxX - OUR_BUILDING_PLOT.minX;
    const plotD = OUR_BUILDING_PLOT.maxZ - OUR_BUILDING_PLOT.minZ;
    const tw = plotW - 4;
    const td = plotD * 0.4;
    const th = HIGHRISE_FLOOR * FLOOR_HEIGHT + ROOM_HEIGHT + 2; // roof above the occupied high-rise floor
    const tx = (OUR_BUILDING_PLOT.minX + OUR_BUILDING_PLOT.maxX) / 2;
    const tz = OUR_BUILDING_PLOT.minZ + 2 + td / 2;
    const variant = 2; // glass curtain wall for our tower
    if (!buildingsByVariant.has(variant)) {
      buildingsByVariant.set(variant, { positions: [], scales: [], heights: [], roofDetails: [], roofTypes: [], tints: [], styles: [] });
    }
    const arr = buildingsByVariant.get(variant);
    arr.positions.push(tx, th/2, tz);
    arr.scales.push(tw, th, td);
    arr.heights.push(th);
    arr.roofDetails.push(1, 4, 3, 4, 0, 0);
    arr.roofTypes.push(1); // water tower on our roof
    arr.tints.push(1.0, 1.0, 1.0);
    arr.styles.push('our_highrise');
    assetCounts.facadeVariants['2']++;
    ourTower = { x: tx, z: tz, w: tw, d: td, h: th, southFace: tz + td / 2 };
    buildingCount++;
  }

  // Street furniture — placed on sidewalks, never inside our building plot
  {
    for (const sw of sidewalks) {
      const count = randInt(0, 2);
      for (let k = 0; k < count; k++) {
        const furniture = randChoice(ASSETS.STREET_FURNITURE);
        let fx, fz;
        if (sw.type === 'h') { fx = randFloat(-CITY_EXTENT/2, CITY_EXTENT/2); fz = sw.y + sw.side * 0.8; }
        else { fx = sw.x + sw.side * 0.8; fz = randFloat(-CITY_EXTENT/2, CITY_EXTENT/2); }
        // Skip if inside our building plot (expanded by furniture size)
        const margin = 2;
        if (fx > OUR_BUILDING_PLOT.minX - margin && fx < OUR_BUILDING_PLOT.maxX + margin &&
            fz > OUR_BUILDING_PLOT.minZ - margin && fz < OUR_BUILDING_PLOT.maxZ + margin) continue;
        streetFurniture.push({ ...furniture, x: fx, z: fz, rotation: randFloat(0, Math.PI * 2) });
        assetCounts.streetFurniture[furniture.id]++;
      }
    }

    // Guarantee one visible example of every furniture registry type. These
    // are placed on the first sidewalk beyond the foreground blocks, where the
    // high-rise camera can actually see them.
    const showcaseSidewalk = sidewalks.find((sw) => sw.type === 'h' && sw.y >= OUR_BUILDING_PLOT.maxZ + 45)
      || sidewalks.find((sw) => sw.type === 'h')
      || randChoice(sidewalks);
    const plotCenterX = (OUR_BUILDING_PLOT.minX + OUR_BUILDING_PLOT.maxX) / 2;
    const plotCenterZ = (OUR_BUILDING_PLOT.minZ + OUR_BUILDING_PLOT.maxZ) / 2;
    ASSETS.STREET_FURNITURE.forEach((furniture, i) => {
      const fx = showcaseSidewalk.type === 'h' ? plotCenterX - 18 + i * 6 : showcaseSidewalk.x + showcaseSidewalk.side * 0.8;
      const fz = showcaseSidewalk.type === 'h' ? showcaseSidewalk.y + showcaseSidewalk.side * 0.8 : plotCenterZ - 18 + i * 6;
      streetFurniture.push({ ...furniture, x: fx, z: fz, rotation: randFloat(0, Math.PI * 2) });
      assetCounts.streetFurniture[furniture.id]++;
    });
  }

  // Build merged street furniture geometry (one mesh, few draw calls)
  {
    const furnitureGeos = [];
    const dummyF = new THREE.Object3D();
    for (const f of streetFurniture) {
      const merged = buildFurnitureGeometry(f);
      if (!merged.attributes.position) continue;
      dummyF.position.set(f.x, 0.11, f.z); dummyF.rotation.set(0, f.rotation, 0); dummyF.updateMatrix();
      merged.applyMatrix4(dummyF.matrix);
      // Per-registry colour keeps the seven furniture types distinguishable
      // while the entire collection remains one merged, one-draw-call mesh.
      // Trees carry their own brown trunk / green canopy vertex colours.
      if (!merged.attributes.color) {
        const itemColor = new THREE.Color(furnitureColor(f));
        const colorArray = new Float32Array(merged.attributes.position.count * 3);
        for (let i = 0; i < merged.attributes.position.count; i++) {
          colorArray[i * 3] = itemColor.r; colorArray[i * 3 + 1] = itemColor.g; colorArray[i * 3 + 2] = itemColor.b;
        }
        merged.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
      }
      merged.computeBoundingSphere(); merged.computeBoundingBox();
      furnitureGeos.push(merged);
    }
    if (furnitureGeos.length > 0) {
      const allFurnitureGeo = BufferGeometryUtils.mergeBufferGeometries(furnitureGeos, false);
      allFurnitureGeo.computeBoundingSphere(); allFurnitureGeo.computeBoundingBox();
      const furnitureMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8 });
      const furnitureMesh = new THREE.Mesh(allFurnitureGeo, furnitureMat);
      furnitureMesh.castShadow = true; furnitureMesh.receiveShadow = true;
      cityGroup.add(furnitureMesh);
    }
  }

  // Verification — our own tower is intentionally inside its plot; check all others
  for (const [, data] of buildingsByVariant) {
    const count = data.positions.length / 3;
    for (let i = 0; i < count; i++) {
      if (data.styles[i] === 'our_highrise') continue;
      const x = data.positions[i * 3], z = data.positions[i * 3 + 2];
      const sx = data.scales[i * 3], sz = data.scales[i * 3 + 2];
      if (buildingIntersectsKeepOut(x, z, sx, sz)) console.error('ASSERTION FAILED: Building intersects keep-out zone!', { x, z, sx, sz });
    }
  }

  const buildingInstancedMeshes = [];
  const dummy = new THREE.Object3D();

  const detailGeos = [
    new THREE.BoxGeometry(1, 1, 1),          // 0 AC unit
    buildWaterTowerGeometry(),               // 1 residential water tower
    new THREE.CylinderGeometry(0.5, 0.25, 1, 6), // 2 antenna
    buildParapetGeometry(),                  // 3 shopfront parapet
    buildCrownGeometry(),                    // 4 office mechanical crown
    buildPenthouseGeometry()                 // 5 mixed-use rooftop penthouse
  ];
  const detailScales = [
    { w: 2, h: 1, d: 2 }, { w: 5, h: 5, d: 5 }, { w: 0.2, h: 8, d: 0.2 },
    { w: 1, h: 1.2, d: 1 }, { w: 1, h: 4, d: 1 }, { w: 1, h: 3.4, d: 1 }
  ];
  const roofDetailMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.8 });
  const balconyMat = new THREE.MeshStandardMaterial({ color: 0x9a9188, roughness: 0.9 });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0x5a2a24, roughness: 0.82 });
  const baseBandMats = {};
  for (const style of ASSETS.BUILDING_STYLES) {
    const tex = baseBandTextures[style.baseBand];
    const mat = new THREE.MeshStandardMaterial({
      map: tex.map, emissiveMap: tex.emissiveMap, emissive: 0xffc78b,
      emissiveIntensity: 1.45, roughness: 0.78, metalness: 0.04
    });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#if defined(USE_MAP) && defined(USE_INSTANCING)
          vec3 bandSize = vec3(
            length(instanceMatrix[0].xyz),
            length(instanceMatrix[1].xyz),
            length(instanceMatrix[2].xyz)
          );
          float bandWidth = mix(bandSize.x, bandSize.z, abs(objectNormal.x));
          vMapUv *= vec2(bandWidth / 6.0, 1.0);
          vEmissiveMapUv *= vec2(bandWidth / 6.0, 1.0);
        #endif
        #include <project_vertex>`
      );
    };
    baseBandMats[style.id] = mat;
  }

  for (const [variant, data] of buildingsByVariant) {
    const count = data.positions.length / 3; if (count === 0) continue;
    const tintArray = new Float32Array(data.tints);

    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    const facadeTex = facadeTextures[variant].map;
    const emissiveTex = facadeTextures[variant].emissiveMap;
    const glassFacade = variant === 2 || variant === 7;
    const concreteFacade = variant === 1 || variant === 6;
    const buildingMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      emissiveMap: emissiveTex,
      emissive: 0xffc78b,
      emissiveIntensity: 1.15,
      roughness: glassFacade ? 0.34 : (concreteFacade ? 0.72 : 0.86),
      metalness: glassFacade ? 0.26 : 0.04,
      color: 0xffffff
    });
    buildingMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#if defined(USE_MAP) && defined(USE_INSTANCING)
          vec3 facadeSize = vec3(
            length(instanceMatrix[0].xyz),
            length(instanceMatrix[1].xyz),
            length(instanceMatrix[2].xyz)
          );
          float facadeWidth = mix(facadeSize.x, facadeSize.z, abs(objectNormal.x));
          vMapUv *= vec2(facadeWidth / ${FACADE_TILE_WORLD_W.toFixed(2)}, facadeSize.y / ${FACADE_TILE_WORLD_H.toFixed(2)});
          vEmissiveMapUv *= vec2(facadeWidth / ${FACADE_TILE_WORLD_W.toFixed(2)}, facadeSize.y / ${FACADE_TILE_WORLD_H.toFixed(2)});
        #endif
        #include <project_vertex>`
      );
    };
    const buildingMesh = new THREE.InstancedMesh(buildingGeo, buildingMat, count);
    buildingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    buildingMesh.instanceColor = new THREE.InstancedBufferAttribute(tintArray, 3);
    buildingMesh.castShadow = true; buildingMesh.receiveShadow = true; buildingMesh.count = count;
    cityGroup.add(buildingMesh);

    const roofGeo = new THREE.BoxGeometry(1.015, 0.16, 1.015);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x383b3d, roughness: 0.88 });
    const roofMesh = new THREE.InstancedMesh(roofGeo, roofMat, count);
    roofMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); roofMesh.castShadow = true;
    cityGroup.add(roofMesh);

    const detailCounts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < count; i++) {
      if (data.roofDetails[i * 6] === 1 && data.roofTypes[i] >= 0) detailCounts[data.roofTypes[i]]++;
    }

    const detailMeshes = [];
    for (let t = 0; t < detailGeos.length; t++) {
      if (detailCounts[t] > 0) {
        const dm = new THREE.InstancedMesh(detailGeos[t], roofDetailMat, detailCounts[t]);
        dm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); dm.castShadow = true; cityGroup.add(dm);
        detailMeshes.push({ mesh: dm, type: t, count: detailCounts[t], idx: 0 });
      } else detailMeshes.push({ mesh: null, type: t, count: 0, idx: 0 });
    }

    for (let i = 0; i < count; i++) {
      const x = data.positions[i * 3], y = data.positions[i * 3 + 1], z = data.positions[i * 3 + 2];
      const sx = data.scales[i * 3], sy = data.scales[i * 3 + 1], sz = data.scales[i * 3 + 2];
      const h = data.heights[i];

      dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
      buildingMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, h + 0.08, z); dummy.scale.set(sx, 1, sz); dummy.updateMatrix();
      roofMesh.setMatrixAt(i, dummy.matrix);

      const rd = data.roofDetails.slice(i * 6, i * 6 + 6);
      const dtype = data.roofTypes[i];
      if (rd[0] === 1 && dtype >= 0) {
        const dm = detailMeshes[dtype].mesh;
        if (dm) {
          const ds = detailScales[dtype];
          if (dtype === 3) {
            dummy.position.set(x, h + 0.16 + ds.h / 2, z);
            dummy.scale.set(sx * 0.94, ds.h, sz * 0.94);
          } else if (dtype === 0 || dtype === 2) {
            dummy.position.set(x + rd[4], h + 0.16 + ds.h / 2, z + rd[5]);
            dummy.scale.set(ds.w, ds.h, ds.d);
          } else if (dtype === 4) {
            dummy.position.set(x, h + 0.16, z);
            dummy.scale.set(sx * 0.55, ds.h, sz * 0.55);
          } else if (dtype === 5) {
            dummy.position.set(x, h + 0.16, z);
            dummy.scale.set(sx * 0.5, ds.h, sz * 0.5);
          } else {
            dummy.position.set(x + rd[4], h + 0.16, z + rd[5]);
            dummy.scale.set(ds.w, ds.h, ds.d);
          }
          dummy.updateMatrix(); dm.setMatrixAt(detailMeshes[dtype].idx, dummy.matrix);
          detailMeshes[dtype].idx++;
        }
      }
    }
    buildingMesh.instanceMatrix.needsUpdate = true; roofMesh.instanceMatrix.needsUpdate = true;
    for (const dm of detailMeshes) if (dm.mesh) dm.mesh.instanceMatrix.needsUpdate = true;
    buildingInstancedMeshes.push({ buildingMesh, roofMesh, detailMeshes });
  }

  // ---- Style detail layers: storefront bands, awnings, balconies ----
  const plotCenterZ = (OUR_BUILDING_PLOT.minZ + OUR_BUILDING_PLOT.maxZ) / 2;
  for (const style of ASSETS.BUILDING_STYLES) {
    const items = styleBuildings[style.id];
    if (items.length === 0) continue;
    const baseGeo = buildBaseBandGeometry(style.baseHeight);
    const baseMesh = new THREE.InstancedMesh(baseGeo, baseBandMats[style.id], items.length);
    baseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    baseMesh.castShadow = false; baseMesh.receiveShadow = true;
    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      dummy.position.set(b.x, 0.02, b.z);
      dummy.scale.set(b.w + 0.14, 1, b.d + 0.14);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      baseMesh.setMatrixAt(i, dummy.matrix);
    }
    baseMesh.instanceMatrix.needsUpdate = true;
    cityGroup.add(baseMesh);

    if (style.awnings) {
      // Awnings protrude a fixed ~1 m from the facade, so each is built at the
      // building's real footprint and all of them are merged into one mesh.
      const awningGeos = [];
      for (const b of items) {
        const geo = buildAwningGeometry(style.baseHeight, b.w + 0.14, b.d + 0.14);
        dummy.position.set(b.x, 0.02, b.z);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        geo.applyMatrix4(dummy.matrix);
        awningGeos.push(geo);
      }
      const awningMesh = new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(awningGeos, false), awningMat);
      awningMesh.castShadow = false; awningMesh.receiveShadow = true;
      cityGroup.add(awningMesh);
    }
  }

  const balconyItems = [];
  for (const b of styleBuildings.residential) {
    if (b.h < 14) continue;
    const faceZ = b.z > plotCenterZ ? -1 : 1;
    for (let level = 0; level < 3; level++) {
      balconyItems.push({
        x: b.x,
        y: b.h * (0.36 + level * 0.2),
        z: b.z + faceZ * (b.d / 2 + 0.55),
        w: b.w * 0.72,
        faceZ
      });
    }
  }
  if (balconyItems.length > 0) {
    const balconyGeo = buildBalconyBandGeometry();
    const balconyMesh = new THREE.InstancedMesh(balconyGeo, balconyMat, balconyItems.length);
    balconyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    balconyMesh.castShadow = false; balconyMesh.receiveShadow = true;
    for (let i = 0; i < balconyItems.length; i++) {
      const b = balconyItems[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.set(b.w, 1, 1);
      dummy.rotation.set(0, b.faceZ === -1 ? Math.PI : 0, 0);
      dummy.updateMatrix();
      balconyMesh.setMatrixAt(i, dummy.matrix);
    }
    balconyMesh.instanceMatrix.needsUpdate = true;
    cityGroup.add(balconyMesh);
  }

  // Distant skyline: a low-detail silhouette ring beyond the playable city so
  // the horizon reads as a metropolis instead of an empty fog bank.
  {
    const skylineCount = 110;
    const skylineGeo = new THREE.BoxGeometry(1, 1, 1);
    const skylineMat = new THREE.MeshBasicMaterial({ map: skylineTexture, color: 0x333c48, fog: true });
    const skyline = new THREE.InstancedMesh(skylineGeo, skylineMat, skylineCount);
    const skylineDummy = new THREE.Object3D();
    for (let i = 0; i < skylineCount; i++) {
      const angle = (i / skylineCount) * Math.PI * 2 + randFloat(-0.03, 0.03);
      const radius = randFloat(300, 460);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const w = randFloat(12, 30);
      const d = randFloat(12, 26);
      const h = randFloat(22, 85);
      skylineDummy.position.set(x, h / 2, z);
      skylineDummy.scale.set(w, h, d);
      skylineDummy.rotation.set(0, randFloat(0, Math.PI), 0);
      skylineDummy.updateMatrix();
      skyline.setMatrixAt(i, skylineDummy.matrix);
    }
    skyline.instanceMatrix.needsUpdate = true;
    cityGroup.add(skyline);
  }

  cityGroup.userData = {
    roads, sidewalks, laneMarkings, crosswalks, gridLines, buildingInstancedMeshes,
    lampPositions, ourTower, ourPlot: OUR_BUILDING_PLOT, styleBuildings, streetFurniture,
    facadeVariants: buildingsByVariant, viewBuildings
  };

  return cityGroup;
}

// ============================================================================
// Traffic - Cars (InstancedMesh per CAR_TYPES registry entry, merged geometry per type)
// ============================================================================

// Collision helper: does a car of half-extents (hw, hl) at (x, z) intersect our building plot?
function carIntersectsPlot(x, z, hw, hl) {
  return !(x + hl <= OUR_BUILDING_PLOT.minX || x - hl >= OUR_BUILDING_PLOT.maxX ||
           z + hw <= OUR_BUILDING_PLOT.minZ || z - hw >= OUR_BUILDING_PLOT.maxZ);
}

function pickCarColor(shape) {
  const palette = randChoice(shape.colorPalettes);
  if (palette === 'taxi') return new THREE.Color(0xffc832);
  if (palette === 'commercial') return new THREE.Color().setHSL(randFloat(0.08, 0.12), randFloat(0.03, 0.12), randFloat(0.64, 0.84));
  if (palette === 'monochrome') {
    const tone = randChoice([0.08, 0.16, 0.3, 0.62, 0.82, 0.92]);
    return new THREE.Color().setHSL(randFloat(0.55, 0.62), randFloat(0.01, 0.05), tone);
  }
  if (palette === 'warm') return new THREE.Color().setHSL(randFloat(0.02, 0.1), randFloat(0.55, 0.82), randFloat(0.34, 0.54));
  if (palette === 'dark') return new THREE.Color().setHSL(randFloat(0.55, 0.68), randFloat(0.28, 0.52), randFloat(0.12, 0.26));
  return new THREE.Color().setHSL(randFloat(0, 1), randFloat(0.62, 0.9), randFloat(0.4, 0.58));
}

function createCars(cityData) {
  const { roads } = cityData.userData;
  const numCars = randInt(60, 78);
  carCount = numCars;

  const plotCenterX = (OUR_BUILDING_PLOT.minX + OUR_BUILDING_PLOT.maxX) / 2;
  const plotCenterZ = (OUR_BUILDING_PLOT.minZ + OUR_BUILDING_PLOT.maxZ) / 2;

  // Put one of every registry car type on the first road far enough ahead of
  // the tower to be visible from floor 25. The seven showcase cars are spread
  // across the centre of the view, alternating direction/lane so their shapes
  // read clearly instead of stacking into one blob.
  const forwardHorizontalRoads = roads
    .filter((road) => road.type === 'h' && road.y >= OUR_BUILDING_PLOT.maxZ + 50)
    .sort((a, b) => a.y - b.y);
  const showcaseRoad = forwardHorizontalRoads[0] || roads.find((road) => road.type === 'h') || randChoice(roads);
  const nearRoads = roads.filter((road) => {
    const coord = road.type === 'h' ? road.y : road.x;
    const center = road.type === 'h' ? plotCenterZ : plotCenterX;
    return Math.abs(coord - center) < 135;
  });

  // Group cars by registry type for instancing
  const carsByShape = new Map();
  const showcaseCount = ASSETS.CAR_TYPES.length;
  for (let i = 0; i < numCars; i++) {
    const isShowcase = i < showcaseCount;
    const shape = isShowcase ? ASSETS.CAR_TYPES[i] : randChoice(ASSETS.CAR_TYPES);
    const length = randFloat(...shape.length);
    const width = randFloat(...shape.width);
    const height = randFloat(...shape.height);
    const bodyColor = pickCarColor(shape);

    // Pick a road and clamp the lane so the car NEVER enters our building plot.
    // Roads run on grid lines between blocks; a car on road at coordinate c with
    // lane offset o has center at c+o. We clamp |o| <= ROAD_WIDTH/2 - width/2 - 0.3,
    // which keeps the whole car body inside the road strip. Since our plot is
    // inset from every road by at least SIDEWALK_WIDTH, no car can reach it.
    let road, x, z, rotation, dir, roadType, roadCoord, laneOffset;
    let attempts = 0;
    do {
      road = isShowcase ? showcaseRoad : (nearRoads.length > 0 && rand() < 0.6 ? randChoice(nearRoads) : randChoice(roads));
      const maxLane = Math.max(0.35, ROAD_WIDTH / 2 - width / 2 - 0.3);
      if (isShowcase) {
        dir = i % 2 === 0 ? 1 : -1;
        laneOffset = dir * randFloat(Math.min(1.0, maxLane * 0.45), maxLane);
      } else {
        dir = randChoice([1, -1]);
        laneOffset = randFloat(-maxLane, maxLane);
      }
      if (road.type === 'h') {
        const showcaseX = plotCenterX - 23 + (showcaseCount > 1 ? i * 46 / (showcaseCount - 1) : 0);
        x = isShowcase ? showcaseX + randFloat(-1.2, 1.2) : randFloat(-CITY_EXTENT / 2 + 10, CITY_EXTENT / 2 - 10);
        z = road.y + laneOffset;
        // Geometry points +Z; rotate so the nose follows travel direction.
        rotation = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        roadType = 'h'; roadCoord = road.y;
      } else {
        z = randFloat(-CITY_EXTENT / 2 + 10, CITY_EXTENT / 2 - 10);
        x = road.x + laneOffset;
        rotation = dir === 1 ? 0 : Math.PI;
        roadType = 'v'; roadCoord = road.x;
      }
      attempts++;
    } while (
      carIntersectsPlot(
        x, z,
        road.type === 'h' ? width / 2 : length / 2,
        road.type === 'h' ? length / 2 : width / 2
      ) && attempts < 10
    );
    // Safety: never spawn inside the plot (extents are oriented by road axis).
    const halfX = road.type === 'h' ? length / 2 : width / 2;
    const halfZ = road.type === 'h' ? width / 2 : length / 2;
    if (carIntersectsPlot(x, z, halfZ, halfX)) continue;
    const speed = randFloat(4, 14);

    if (!carsByShape.has(shape.id)) carsByShape.set(shape.id, []);
    carsByShape.get(shape.id).push({
      length, width, height, x, z, rotation, dir, roadType, roadCoord, laneOffset,
      speed, bodyColor, shape: shape.id, type: shape.id,
      wheelRadius: shape.wheelRadius, wheelWidth: shape.wheelWidth
    });
    assetCounts.carTypes[shape.id]++;
  }

  const carGroup = new THREE.Group();
  const dummy = new THREE.Object3D();
  const carMaterials = createCarMaterials();

  for (const [shapeId, cars] of carsByShape) {
    const count = cars.length;
    if (count === 0) continue;
    const typeDef = ASSETS.CAR_TYPES.find((t) => t.id === shapeId);
    const { bodyGeo, partsGeo, partKeys, baseDims } = buildCarGeometry(typeDef);

    const bodyMesh = new THREE.InstancedMesh(bodyGeo, carMaterials.body, count);
    bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bodyMesh.receiveShadow = true;
    // Moving objects do not cast shadows: the shadow map is rendered once (static),
    // so a moving caster would leave a frozen shadow behind.
    bodyMesh.castShadow = false;
    carGroup.add(bodyMesh);

    // Windows/wheels/lights/shadow/cargo merged into ONE InstancedMesh with
    // material groups: one instanceMatrix to update per car.
    const partsMesh = new THREE.InstancedMesh(partsGeo, partKeys.map((key) => carMaterials[key]), count);
    partsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); partsMesh.castShadow = false;
    carGroup.add(partsMesh);

    // Instance colors
    const colorArray = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const c = cars[i].bodyColor;
      colorArray[i * 3] = c.r; colorArray[i * 3 + 1] = c.g; colorArray[i * 3 + 2] = c.b;
    }
    bodyMesh.instanceColor = new THREE.InstancedBufferAttribute(colorArray, 3);

    // Set matrices
    for (let i = 0; i < count; i++) {
      const c = cars[i];
      const sx = c.width / baseDims.W;
      const sy = c.height / baseDims.H;
      const sz = c.length / baseDims.L;

      dummy.position.set(c.x, 0.1, c.z);
      dummy.rotation.set(0, c.rotation, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();

      bodyMesh.setMatrixAt(i, dummy.matrix);
      partsMesh.setMatrixAt(i, dummy.matrix);

      carAnimData.push({ mesh: bodyMesh, partsMesh, index: i, ...c, scaleX: sx, scaleY: sy, scaleZ: sz });
    }

    bodyMesh.instanceMatrix.needsUpdate = true;
    partsMesh.instanceMatrix.needsUpdate = true;
  }

  carCount = carAnimData.length;
  return carGroup;
}

// ============================================================================
// Pedestrians (InstancedMesh per PEDESTRIAN_TYPES registry entry)
// ============================================================================
function pedestrianBase(typeDef) {
  const height = typeDef.height * typeDef.scale;
  return {
    height,
    bodyH: height * typeDef.bodyRatio,
    legL: height * (1 - typeDef.bodyRatio),
    bodyW: 0.4 * (height / 1.75),
    bodyD: 0.25 * (height / 1.75)
  };
}

function createPedestrians(cityData) {
  const { sidewalks } = cityData.userData;
  const numPeds = randInt(52, 68);
  personCount = numPeds;

  const pedGroup = new THREE.Group();
  const dummy = new THREE.Object3D();
  const pedTypes = ASSETS.PEDESTRIAN_TYPES;
  const plotCenterX = (OUR_BUILDING_PLOT.minX + OUR_BUILDING_PLOT.maxX) / 2;

  // Group by type. Every (type, variation) pair is showcased on one visible
  // sidewalk ahead of the tower, so height, clothing and accessory variants read
  // in the high-rise view instead of being lost in the crowd.
  const showcaseCombos = [];
  for (const type of pedTypes) {
    for (const variation of type.variations) showcaseCombos.push({ type, variation });
  }
  const showcaseSidewalk = sidewalks.find((sw) => sw.type === 'h' && sw.y >= OUR_BUILDING_PLOT.maxZ + 45)
    || sidewalks.find((sw) => sw.type === 'h')
    || randChoice(sidewalks);
  const pedsByType = new Map();
  const showcaseCount = showcaseCombos.length;
  for (let i = 0; i < numPeds; i++) {
    const isShowcase = i < showcaseCount;
    const showcase = isShowcase ? showcaseCombos[i] : null;
    const type = showcase ? showcase.type : randChoice(pedTypes);
    const base = pedestrianBase(type);
    const variation = showcase ? showcase.variation : randChoice(type.variations);
    const height = base.height * randFloat(0.9, 1.1);
    const scale = height / base.height;
    let bulk = type.bulk;
    if (variation === 'winter') bulk *= 1.1;
    else if (variation === 'business') bulk *= 0.95;
    else if (variation === 'construction') bulk *= 1.06;

    // Variation-tinted clothing colors
    let clothingColor;
    if (variation === 'construction') clothingColor = new THREE.Color().setHSL(0.08, 0.9, 0.55); // hi-vis orange
    else if (variation === 'business') clothingColor = new THREE.Color().setHSL(randFloat(0.55, 0.75), randFloat(0.1, 0.3), randFloat(0.15, 0.3));
    else if (variation === 'winter') clothingColor = new THREE.Color().setHSL(randFloat(0.5, 0.9), randFloat(0.05, 0.2), randFloat(0.2, 0.4));
    else if (variation === 'delivery' || variation === 'maintenance') clothingColor = new THREE.Color().setHSL(0.6, 0.5, 0.4);
    else if (variation === 'school') clothingColor = new THREE.Color().setHSL(randFloat(0.55, 0.65), randFloat(0.4, 0.65), randFloat(0.25, 0.4));
    else clothingColor = new THREE.Color().setHSL(rand(), randFloat(0.2, 0.7), randFloat(0.15, 0.55));
    const skinColor = new THREE.Color().setHSL(randFloat(0.02, 0.12), randFloat(0.3, 0.7), randFloat(0.35, 0.75));
    const hairColor = new THREE.Color().setHSL(randFloat(0.02, 0.12), randFloat(0.2, 0.6), randFloat(0.1, 0.3));

    const sw = isShowcase ? showcaseSidewalk : randChoice(sidewalks);
    let x, z, walkDirX, walkDirZ;
    if (sw.type === 'h') {
      const showcaseX = plotCenterX - 22 + i * 5;
      x = isShowcase ? showcaseX + randFloat(-0.6, 0.6) : randFloat(-CITY_EXTENT/2, CITY_EXTENT/2);
      z = sw.y; walkDirX = isShowcase ? (i % 2 === 0 ? 1 : -1) : randChoice([-1, 1]); walkDirZ = 0;
    } else {
      x = sw.x; z = randFloat(-CITY_EXTENT/2, CITY_EXTENT/2); walkDirX = 0; walkDirZ = randChoice([-1, 1]);
    }

    // Keep pedestrians out of our building plot (sidewalks never enter the plot, but double-check)
    if (x > OUR_BUILDING_PLOT.minX - 1 && x < OUR_BUILDING_PLOT.maxX + 1 && z > OUR_BUILDING_PLOT.minZ - 1 && z < OUR_BUILDING_PLOT.maxZ + 1) continue;

    if (!pedsByType.has(type.id)) pedsByType.set(type.id, []);
    pedsByType.get(type.id).push({
      height, scale, bulk, base,
      clothingColor, skinColor, hairColor, x, z, walkDirX, walkDirZ, variation, type: type.id,
      speed: randFloat(...type.speed), phase: rand() * Math.PI * 2
    });
    assetCounts.pedestrianTypes[type.id]++;
    assetCounts.pedestrianVariations[type.id + '/' + variation]++;
  }

  const pedMaterials = createPedestrianMaterials();

  for (const [typeId, peds] of pedsByType) {
    const count = peds.length; if (count === 0) continue;
    const typeDef = ASSETS.PEDESTRIAN_TYPES.find((t) => t.id === typeId);
    const { clothingGeo, skinGeo, hairGeo, leftLegGeo, rightLegGeo, accessoryGeo, shadowGeo, base } = buildPedestrianGeometry(typeDef);

    const clothingMesh = new THREE.InstancedMesh(clothingGeo, pedMaterials.clothing, count);
    clothingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); clothingMesh.castShadow = false; pedGroup.add(clothingMesh);
    const skinMesh = new THREE.InstancedMesh(skinGeo, pedMaterials.skin, count);
    skinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); skinMesh.castShadow = false; pedGroup.add(skinMesh);
    const hairMesh = new THREE.InstancedMesh(hairGeo, pedMaterials.hair, count);
    hairMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); hairMesh.castShadow = false; pedGroup.add(hairMesh);
    const leftLegMesh = new THREE.InstancedMesh(leftLegGeo, pedMaterials.leg, count);
    leftLegMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); leftLegMesh.castShadow = false; pedGroup.add(leftLegMesh);
    const rightLegMesh = new THREE.InstancedMesh(rightLegGeo, pedMaterials.leg, count);
    rightLegMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); rightLegMesh.castShadow = false; pedGroup.add(rightLegMesh);
    const accessoryMesh = accessoryGeo ? new THREE.InstancedMesh(accessoryGeo, pedMaterials.accessory, count) : null;
    if (accessoryMesh) {
      accessoryMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); accessoryMesh.castShadow = false; pedGroup.add(accessoryMesh);
    }
    const shadowMesh = new THREE.InstancedMesh(shadowGeo, pedMaterials.shadow, count);
    shadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shadowMesh.castShadow = false; pedGroup.add(shadowMesh);

    // Instance colors
    const clothingColorArray = new Float32Array(count * 3);
    const skinColorArray = new Float32Array(count * 3);
    const hairColorArray = new Float32Array(count * 3);
    const legColorArray = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const c = peds[i].clothingColor; const s = peds[i].skinColor; const h = peds[i].hairColor;
      clothingColorArray[i*3]=c.r; clothingColorArray[i*3+1]=c.g; clothingColorArray[i*3+2]=c.b;
      skinColorArray[i*3]=s.r; skinColorArray[i*3+1]=s.g; skinColorArray[i*3+2]=s.b;
      hairColorArray[i*3]=h.r; hairColorArray[i*3+1]=h.g; hairColorArray[i*3+2]=h.b;
      legColorArray[i*3]=c.r; legColorArray[i*3+1]=c.g; legColorArray[i*3+2]=c.b;
    }
    clothingMesh.instanceColor = new THREE.InstancedBufferAttribute(clothingColorArray, 3);
    skinMesh.instanceColor = new THREE.InstancedBufferAttribute(skinColorArray, 3);
    hairMesh.instanceColor = new THREE.InstancedBufferAttribute(hairColorArray, 3);
    leftLegMesh.instanceColor = new THREE.InstancedBufferAttribute(legColorArray, 3);
    rightLegMesh.instanceColor = new THREE.InstancedBufferAttribute(legColorArray, 3);

    for (let i = 0; i < count; i++) {
      const p = peds[i];
      const heading = Math.atan2(p.walkDirX, p.walkDirZ);
      const bodyScale = p.scale;
      const widthScale = p.scale * p.bulk;

      dummy.position.set(p.x, 0.11, p.z);
      dummy.rotation.set(0, heading, 0);
      dummy.scale.set(widthScale, bodyScale, widthScale);
      dummy.updateMatrix();
      clothingMesh.setMatrixAt(i, dummy.matrix);
      if (accessoryMesh) accessoryMesh.setMatrixAt(i, dummy.matrix);

      dummy.scale.set(bodyScale, bodyScale, bodyScale);
      dummy.updateMatrix();
      skinMesh.setMatrixAt(i, dummy.matrix);
      hairMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, 0.11 + base.legL * bodyScale, p.z);
      dummy.rotation.set(0, heading, 0);
      dummy.updateMatrix();
      leftLegMesh.setMatrixAt(i, dummy.matrix);
      rightLegMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, 0.115, p.z);
      dummy.rotation.set(0, heading, 0);
      dummy.scale.set(widthScale, 1, widthScale);
      dummy.updateMatrix();
      shadowMesh.setMatrixAt(i, dummy.matrix);

      pedAnimData.push({
        clothingMesh, skinMesh, hairMesh, leftLegMesh, rightLegMesh, accessoryMesh, shadowMesh,
        index: i, ...p, legLength: base.legL
      });
    }

    for (const mesh of [clothingMesh, skinMesh, hairMesh, leftLegMesh, rightLegMesh, accessoryMesh, shadowMesh]) {
      if (mesh) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  personCount = pedAnimData.length;
  return pedGroup;
}

// ============================================================================
// Animation updates for instanced meshes
// ============================================================================
function updateCars(delta) {
  const bounds = CITY_EXTENT / 2 + 25;
  const dummy = animDummy;
  for (const car of carAnimData) {
    const speed = car.speed * delta;
    if (car.roadType === 'h') {
      car.x += car.dir * speed;
      if (car.dir === 1 && car.x > bounds) car.x = -bounds;
      else if (car.dir === -1 && car.x < -bounds) car.x = bounds;
      car.z = car.roadCoord + car.laneOffset;
    } else {
      car.z += car.dir * speed;
      if (car.dir === 1 && car.z > bounds) car.z = -bounds;
      else if (car.dir === -1 && car.z < -bounds) car.z = bounds;
      car.x = car.roadCoord + car.laneOffset;
    }
    // Runtime collision guard: a car must never enter our building plot.
    // Extents are oriented by the road axis (length along the road, width across).
    // Lane clamping at spawn guarantees this; this assert catches any regression cheaply.
    const halfX = car.roadType === 'h' ? car.length / 2 : car.width / 2;
    const halfZ = car.roadType === 'h' ? car.width / 2 : car.length / 2;
    if (carIntersectsPlot(car.x, car.z, halfZ, halfX)) {
      console.error('COLLISION: car entered our building plot!', { x: car.x, z: car.z, shape: car.shape });
    }
    dummy.position.set(car.x, 0.1, car.z);
    dummy.rotation.set(0, car.rotation, 0);
    dummy.scale.set(car.scaleX, car.scaleY, car.scaleZ);
    dummy.updateMatrix();
    car.mesh.setMatrixAt(car.index, dummy.matrix);
    car.mesh.instanceMatrix.needsUpdate = true;
    // Keep the merged parts (windows/wheels/lights) attached to the body
    car.partsMesh.setMatrixAt(car.index, dummy.matrix);
    car.partsMesh.instanceMatrix.needsUpdate = true;
  }
}

function updatePedestrians(delta) {
  const bounds = CITY_EXTENT / 2 + 15;
  const dummy = animDummy;
  for (const ped of pedAnimData) {
    const speed = ped.speed * delta;
    ped.x += ped.walkDirX * speed;
    ped.z += ped.walkDirZ * speed;
    if (ped.x > bounds) ped.x = -bounds;
    if (ped.x < -bounds) ped.x = bounds;
    if (ped.z > bounds) ped.z = -bounds;
    if (ped.z < -bounds) ped.z = bounds;

    ped.phase += delta * (7 + ped.speed * 2);
    const walkCycle = ped.phase;
    const bob = Math.sin(walkCycle * 2) * 0.022;
    const heading = Math.atan2(ped.walkDirX, ped.walkDirZ);
    const bodyScale = ped.scale;
    const widthScale = ped.scale * ped.bulk;

    dummy.position.set(ped.x, 0.11 + bob, ped.z);
    dummy.rotation.set(Math.cos(walkCycle) * 0.012, heading, Math.sin(walkCycle) * 0.018);
    dummy.scale.set(widthScale, bodyScale, widthScale);
    dummy.updateMatrix();
    ped.clothingMesh.setMatrixAt(ped.index, dummy.matrix);
    if (ped.accessoryMesh) ped.accessoryMesh.setMatrixAt(ped.index, dummy.matrix);

    dummy.scale.set(bodyScale, bodyScale, bodyScale);
    dummy.updateMatrix();
    ped.skinMesh.setMatrixAt(ped.index, dummy.matrix);
    ped.hairMesh.setMatrixAt(ped.index, dummy.matrix);

    // Alternating leg swing around the hip gives the crowd a readable gait.
    const swing = Math.sin(walkCycle) * 0.45;
    dummy.position.set(ped.x, 0.11 + ped.legLength * bodyScale + bob, ped.z);
    dummy.rotation.set(swing, heading, 0);
    dummy.scale.set(bodyScale, bodyScale, bodyScale);
    dummy.updateMatrix();
    ped.leftLegMesh.setMatrixAt(ped.index, dummy.matrix);

    dummy.rotation.set(-swing, heading, 0);
    dummy.updateMatrix();
    ped.rightLegMesh.setMatrixAt(ped.index, dummy.matrix);

    dummy.position.set(ped.x, 0.115, ped.z);
    dummy.rotation.set(0, heading, 0);
    dummy.scale.set(widthScale, 1, widthScale);
    dummy.updateMatrix();
    ped.shadowMesh.setMatrixAt(ped.index, dummy.matrix);

    for (const mesh of [ped.clothingMesh, ped.skinMesh, ped.hairMesh, ped.leftLegMesh, ped.rightLegMesh, ped.accessoryMesh, ped.shadowMesh]) {
      if (mesh) mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

// ============================================================================
// Sky and clouds
// ============================================================================
function createSky() {
  const skyGroup = new THREE.Group();
  const skyGeo = new THREE.SphereGeometry(500, 32, 16);

  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 1024; skyCanvas.height = 512;
  const ctx = skyCanvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#04070f');
  grad.addColorStop(0.3, '#0a1220');
  grad.addColorStop(0.5, '#12202f');
  grad.addColorStop(0.62, '#1a2836');
  grad.addColorStop(0.74, '#27303a');
  grad.addColorStop(0.86, '#453631');
  grad.addColorStop(0.95, '#7a4a30');
  grad.addColorStop(1, '#8a5230');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1024, 512);
  // The reference's signature: an intense orange band burning along the horizon
  // (residual dusk glow + the city's own up-light), strongest to one side.
  const horizonGlow = ctx.createRadialGradient(620, 400, 5, 620, 400, 420);
  horizonGlow.addColorStop(0, 'rgba(255, 158, 74, 0.7)');
  horizonGlow.addColorStop(0.35, 'rgba(250, 140, 70, 0.38)');
  horizonGlow.addColorStop(0.7, 'rgba(230, 120, 70, 0.14)');
  horizonGlow.addColorStop(1, 'rgba(220, 110, 60, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(120, 120, 920, 390);
  // A thin hot band right at the horizon line — the ref's saturated orange seam.
  const seam = ctx.createLinearGradient(0, 388, 0, 434);
  seam.addColorStop(0, 'rgba(255, 150, 60, 0)');
  seam.addColorStop(0.45, 'rgba(255, 165, 70, 0.75)');
  seam.addColorStop(1, 'rgba(255, 140, 55, 0)');
  ctx.fillStyle = seam;
  ctx.fillRect(0, 388, 1024, 46);

  // Stars baked into the upper sky — a couple hundred pinpoints is enough to
  // read as a clear night; brighter-than-average ones get a tiny cross glint.
  for (let i = 0; i < 340; i++) {
    const x = randFloat(0, 1024);
    const y = randFloat(0, 300) * randFloat(0, 1); // density falls toward the haze
    const r = randFloat(0.35, 1.1);
    const a = randFloat(0.25, 0.9) * (1 - y / 340);
    ctx.fillStyle = `rgba(235, 242, 255, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    if (r > 0.95) {
      ctx.fillStyle = `rgba(235, 242, 255, ${(a * 0.5).toFixed(3)})`;
      ctx.fillRect(x - r * 3.4, y - 0.35, r * 6.8, 0.7);
      ctx.fillRect(x - 0.35, y - r * 3.4, 0.7, r * 6.8);
    }
  }

  for (let i = 0; i < 26; i++) {
    const x = randFloat(-100, 1024);
    const y = randFloat(185, 325);
    const width = randFloat(45, 190);
    const height = randFloat(5, 17);
    const wisp = ctx.createLinearGradient(x, y, x + width, y);
    wisp.addColorStop(0, 'rgba(180, 195, 220, 0)');
    wisp.addColorStop(0.5, `rgba(190, 205, 228, ${randFloat(0.02, 0.07)})`);
    wisp.addColorStop(1, 'rgba(180, 195, 220, 0)');
    ctx.fillStyle = wisp;
    ctx.beginPath();
    ctx.ellipse(x + width / 2, y, width / 2, height / 2, randFloat(-0.05, 0.05), 0, Math.PI * 2);
    ctx.fill();
  }
  const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace; skyTex.wrapS = THREE.RepeatWrapping; skyTex.wrapT = THREE.ClampToEdgeWrapping;
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false });
  const sky = new THREE.Mesh(skyGeo, skyMat); sky.rotation.y = Math.PI; skyGroup.add(sky);

  const cloudGeo = new THREE.PlaneGeometry(110, 30);
  const cloudCanvas = document.createElement('canvas'); cloudCanvas.width = 512; cloudCanvas.height = 192;
  const cctx = cloudCanvas.getContext('2d');
  for (let i = 0; i < 18; i++) {
    const cx = randFloat(35, 477);
    const cy = randFloat(54, 142);
    const radius = randFloat(24, 82);
    const puff = cctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    puff.addColorStop(0, `rgba(200, 212, 232, ${randFloat(0.08, 0.16)})`);
    puff.addColorStop(0.55, 'rgba(190, 202, 224, 0.06)');
    puff.addColorStop(1, 'rgba(185, 198, 220, 0)');
    cctx.fillStyle = puff;
    cctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }
  const cloudTex = new THREE.CanvasTexture(cloudCanvas); cloudTex.colorSpace = THREE.SRGBColorSpace;
  const cloudMat = new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });

  for (let i = 0; i < 5; i++) {
    const cloud = new THREE.Mesh(cloudGeo, cloudMat);
    cloud.position.set(randFloat(-260, 260), randFloat(112, 145), randFloat(270, 470));
    cloud.lookAt(0, cloud.position.y, 0);
    cloud.userData = { driftSpeed: randFloat(0.2, 0.6) }; skyGroup.add(cloud);
  }

  // The moon sits high instead of the dusk's low sun — a small bright disc with
  // a cool halo, off to the left so it shares the frame with the tallest towers.
  const moonGeo = new THREE.PlaneGeometry(26, 26);
  const moonCanvas = document.createElement('canvas'); moonCanvas.width = 256; moonCanvas.height = 256;
  const mctx = moonCanvas.getContext('2d');
  const mgrad = mctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  mgrad.addColorStop(0, 'rgba(240, 246, 255, 0.95)');
  mgrad.addColorStop(0.18, 'rgba(226, 236, 252, 0.75)');
  mgrad.addColorStop(0.4, 'rgba(180, 200, 235, 0.22)');
  mgrad.addColorStop(1, 'rgba(160, 185, 225, 0)');
  mctx.fillStyle = mgrad; mctx.fillRect(0, 0, 256, 256);
  // A suggestion of mare so it reads as the moon, not a lamp.
  mctx.fillStyle = 'rgba(190, 205, 232, 0.35)';
  mctx.beginPath(); mctx.arc(116, 112, 9, 0, Math.PI * 2); mctx.fill();
  mctx.beginPath(); mctx.arc(136, 138, 6, 0, Math.PI * 2); mctx.fill();
  mctx.beginPath(); mctx.arc(122, 144, 4, 0, Math.PI * 2); mctx.fill();
  const moonTex = new THREE.CanvasTexture(moonCanvas); moonTex.colorSpace = THREE.SRGBColorSpace;
  const moonMat = new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const moon = new THREE.Mesh(moonGeo, moonMat); moon.position.set(-200, 236, 420); moon.lookAt(0, 105, 0); skyGroup.add(moon);

  // One slow airliner crossing the far sky — a warm navigation dot with a
  // blinking beacon, the classic "someone is still out there" night detail.
  const planeGroup = new THREE.Group();
  const dotGeo = new THREE.PlaneGeometry(2.6, 2.6);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xfff3e2, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const dot = new THREE.Mesh(dotGeo, dotMat); planeGroup.add(dot);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff5040, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beacon = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), beaconMat);
  beacon.position.set(-2.2, 0, 0); planeGroup.add(beacon);
  planeGroup.position.set(-420, 190, 430);
  planeGroup.userData = { isPlane: true, speed: 6.5, beacon, blinkPhase: randFloat(0, 2) };
  skyGroup.add(planeGroup);

  skyGroup.userData = { moon, plane: planeGroup, clouds: skyGroup.children.filter(c => c.userData.driftSpeed) };
  return skyGroup;
}

function updateSky(delta, skyGroup) {
  if (!skyGroup) return;
  for (const child of skyGroup.children) {
    if (child.userData.driftSpeed) { child.position.x += child.userData.driftSpeed * delta; if (child.position.x > 500) child.position.x = -500; }
    if (child.userData.isPlane) {
      child.position.x += child.userData.speed * delta;
      if (child.position.x > 480) child.position.x = -480;
      child.userData.blinkPhase += delta;
      // ~1.1 s blink cycle — short flash, mostly off, reads as an aircraft strobe.
      child.userData.beacon.material.opacity = (child.userData.blinkPhase % 1.1) < 0.12 ? 0.95 : 0.12;
    }
  }
}

// ============================================================================
// Mouse drag camera controls
// ============================================================================
function setupMouseControls() {
  const canvas = document.getElementById('canvas');
  canvas.addEventListener('pointerdown', (e) => { isDragging = true; dragStartX = e.clientX; dragStartY = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', (e) => { if (!isDragging) return; const dx = e.clientX - dragStartX; const dy = e.clientY - dragStartY; targetYaw -= dx * DRAG_SENSITIVITY; targetPitch += dy * DRAG_SENSITIVITY; targetYaw = THREE.MathUtils.clamp(targetYaw, -YAW_CLAMP, YAW_CLAMP); targetPitch = THREE.MathUtils.clamp(targetPitch, PITCH_CLAMP_MIN, PITCH_CLAMP_MAX); dragStartX = e.clientX; dragStartY = e.clientY; });
  canvas.addEventListener('pointerup', (e) => { isDragging = false; canvas.releasePointerCapture(e.pointerId); canvas.style.cursor = 'grab'; });
  canvas.addEventListener('pointerleave', () => { isDragging = false; canvas.style.cursor = 'grab'; });
  canvas.style.cursor = 'grab'; canvas.style.touchAction = 'none';
}

// ============================================================================
// Main initialization
// ============================================================================
function init() {
  scene = new THREE.Scene();
  // Fade the finite street grid into the warm horizon instead of exposing a hard
  // ground-plane edge at the far side of the city. A distant skyline ring sits
  // inside this haze so the horizon reads as a metropolis.
  scene.fog = new THREE.Fog(0x2b2830, 140, 430);

  const canvas = document.getElementById('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Static shadow map: the sun and every shadow-casting object are static, so render
  // the 2048² shadow map ONCE instead of re-rendering all casters into it every frame.
  // (Moving cars/pedestrians have castShadow=false so they don't freeze shadows.)
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.16;

  const CAMERA_DISTANCE_FROM_WINDOW = 0.55; const CAMERA_FOV = 70;

  // Create the city FIRST so we know our building plot, then place the room
  // (window bay) at the high-rise floor inside our plot, back wall flush with
  // our tower's south face so the tower never blocks the +Z view.
  const city = createCity(); scene.add(city);
  const { ourTower, ourPlot } = city.userData;

  const room = createRoom();
  const ROOM_WORLD_Y = HIGHRISE_FLOOR * FLOOR_HEIGHT; // high-rise floor level
  const ROOM_WORLD_X = ourTower.x;
  const ROOM_WORLD_Z = ourTower.southFace + ROOM_DEPTH / 2 + WALL_THICKNESS / 2;
  room.position.set(ROOM_WORLD_X, ROOM_WORLD_Y, ROOM_WORLD_Z);
  scene.add(room);

  const CAMERA_HEIGHT = ROOM_WORLD_Y + 1.65; // eye level inside the high-rise room
  const windowWorldZ = ROOM_WORLD_Z + WINDOW_PLANE_Z;
  const cameraBaseZ = windowWorldZ - CAMERA_DISTANCE_FROM_WINDOW;

  const PAN_AMPLITUDE = THREE.MathUtils.degToRad(2.5); const TILT_AMPLITUDE = THREE.MathUtils.degToRad(1.0);
  const PAN_PERIOD = 14.0; const TILT_PERIOD = 10.0;
  const DRIFT_AMPLITUDE = 0.04; const DRIFT_PERIOD_X = 18.0; const DRIFT_PERIOD_Y = 14.0; const DRIFT_PERIOD_Z = 16.0;

  const aspect = window.innerWidth / window.innerHeight;
  camera = new THREE.PerspectiveCamera(CAMERA_FOV, aspect, 0.05, 900);
  camera.position.set(0, CAMERA_HEIGHT, cameraBaseZ);
  // Initial view: straight out (+Z) with a fixed high-rise downward pitch, so the
  // horizon sits above the window centre and the street grid fills the lower frame.
  currentYaw = 0; targetYaw = 0;
  currentPitch = DEFAULT_PITCH; targetPitch = currentPitch;
  // Optional shareable-view overrides: ?yaw=<deg>&pitch=<deg>
  {
    const p = new URLSearchParams(window.location.search);
    if (p.has('yaw')) { const v = THREE.MathUtils.degToRad(parseFloat(p.get('yaw'))); if (!isNaN(v)) { currentYaw = targetYaw = THREE.MathUtils.clamp(v, -YAW_CLAMP, YAW_CLAMP); } }
    if (p.has('pitch')) { const v = THREE.MathUtils.degToRad(parseFloat(p.get('pitch'))); if (!isNaN(v)) { currentPitch = targetPitch = idlePitchCenter = THREE.MathUtils.clamp(v, PITCH_CLAMP_MIN, PITCH_CLAMP_MAX); } }
  }
  camera.lookAt(camera.position.x, CAMERA_HEIGHT - 51, cameraBaseZ + 100);

  const carGroup = createCars(city); scene.add(carGroup);
  const pedGroup = createPedestrians(city); scene.add(pedGroup);
  const sky = createSky(); scene.add(sky);

  const hemiLight = new THREE.HemisphereLight(0x8fa5c8, 0x3c3a44, 0.75); scene.add(hemiLight);
  // Moonlight key: cooler and dimmer than the dusk sun it replaces — the same
  // direction keeps the one-shot shadow map meaningful.
  const sunLight = new THREE.DirectionalLight(0xbfd2f0, 0.85);
  sunLight.position.set(-120, 170, 240).normalize(); sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048; sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 1; sunLight.shadow.camera.far = 500;
  sunLight.shadow.camera.left = -220; sunLight.shadow.camera.right = 220; sunLight.shadow.camera.top = 220; sunLight.shadow.camera.bottom = -220;
  sunLight.shadow.bias = -0.0003; sunLight.shadow.normalBias = 0.02; scene.add(sunLight);
  // Cool sky fill from behind the camera lifts the facades we actually see at
  // night without flattening the lamp pools and lit-window contrast.
  const fillLight = new THREE.DirectionalLight(0x93a8cc, 0.4);
  fillLight.position.set(70, 95, -160); scene.add(fillLight);
  const ambient = new THREE.AmbientLight(0xa8b4c8, 0.4); scene.add(ambient);

  // Street lamp point lights — keep only the few nearest lamps as real lights.
  // Every PointLight is evaluated per-fragment on every lit material in the forward
  // renderer; ~34 of them (the old "dist < 70" loop) made the frame cost explode.
  // The 4 nearest lamps still give the warm light pools on the street right outside.
  const { lampPositions } = city.userData;
  const nearLamps = lampPositions
    .map((lp) => ({ lp, dist: Math.hypot(lp.x, lp.z - cameraBaseZ) }))
    .filter((o) => o.dist < 60)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 4);
  for (const { lp } of nearLamps) {
    const pl = new THREE.PointLight(0xfff0d0, 1.2, 35, 1.8);
    pl.position.set(lp.x, 5.76, lp.z); scene.add(pl);
  }

  const roomLight = new THREE.PointLight(0xffd3a1, 1.4, 13, 2);
  roomLight.position.set(ROOM_WORLD_X, ROOM_WORLD_Y + 2.7, ROOM_WORLD_Z - 2.2);
  scene.add(roomLight);

  // Ground plane extends well past the city so the distant skyline ring sits on
  // solid ground; fog hides the far edge.
  const GROUND_EXTENT = 1200;
  const groundGeo = new THREE.PlaneGeometry(GROUND_EXTENT, GROUND_EXTENT);
  repeatPlaneUv(groundGeo, GROUND_EXTENT, GROUND_EXTENT, 8);
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1.0, map: groundTexture }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01; ground.receiveShadow = true; scene.add(ground);

  window.addEventListener('resize', onResize); setupMouseControls();

  let lastTime = performance.now();
  const camForward = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const X_AXIS = new THREE.Vector3(1, 0, 0);
  function animate(time) {
    const delta = (time - lastTime) / 1000; lastTime = time;
    updateCars(delta); updatePedestrians(delta); updateSky(delta, sky);

    const t = time * 0.001;
    const idlePan = Math.sin(t * (2 * Math.PI / PAN_PERIOD)) * PAN_AMPLITUDE;
    const idleTilt = idlePitchCenter + Math.cos(t * (2 * Math.PI / TILT_PERIOD)) * TILT_AMPLITUDE;
    const idleDriftX = Math.sin(t * (2 * Math.PI / DRIFT_PERIOD_X)) * DRIFT_AMPLITUDE;
    const idleDriftY = Math.cos(t * (2 * Math.PI / DRIFT_PERIOD_Y)) * DRIFT_AMPLITUDE * 0.5;
    const idleDriftZ = Math.sin(t * (2 * Math.PI / DRIFT_PERIOD_Z)) * DRIFT_AMPLITUDE * 0.3;

    if (!isDragging) { targetYaw += (idlePan - targetYaw) * 0.02; targetPitch += (idleTilt - targetPitch) * 0.02; }
    currentYaw += (targetYaw - currentYaw) * LERP_FACTOR;
    currentPitch += (targetPitch - currentPitch) * LERP_FACTOR;
    currentYaw = THREE.MathUtils.clamp(currentYaw, -YAW_CLAMP, YAW_CLAMP);
    currentPitch = THREE.MathUtils.clamp(currentPitch, PITCH_CLAMP_MIN, PITCH_CLAMP_MAX);

    camera.position.x = ROOM_WORLD_X + idleDriftX; camera.position.y = CAMERA_HEIGHT + idleDriftY; camera.position.z = cameraBaseZ + idleDriftZ;
    const forward = camForward.set(0, 0, 1).applyAxisAngle(Y_AXIS, currentYaw).applyAxisAngle(X_AXIS, -currentPitch);
    const target = camTarget.copy(camera.position).add(forward.multiplyScalar(100)); camera.lookAt(target);

    renderer.render(scene, camera);
    if (window.__scene) window.__scene.drawCalls = renderer.info.render.calls;
    document.getElementById('draw-calls').textContent = renderer.info.render.calls;
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  // ---------------------------------------------------------------------
  // Programmatic inspection hooks used by scripts/check-variants.mjs
  // ---------------------------------------------------------------------
  const coverageFrustum = new THREE.Frustum();
  const coverageMatrix = new THREE.Matrix4();
  const coverageSphere = new THREE.Sphere();
  function variantCoverage() {
    camera.updateMatrixWorld();
    coverageMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    coverageFrustum.setFromProjectionMatrix(coverageMatrix);
    const visibleSphere = (x, y, z, radius) => {
      coverageSphere.center.set(x, y, z);
      coverageSphere.radius = radius;
      return coverageFrustum.intersectsSphere(coverageSphere);
    };
    const cars = {};
    for (const t of ASSETS.CAR_TYPES) cars[t.id] = { count: 0, visible: 0 };
    for (const c of carAnimData) {
      const entry = cars[c.type];
      if (!entry) continue;
      entry.count++;
      if (visibleSphere(c.x, 0.8, c.z, 3.4)) entry.visible++;
    }
    const pedestrians = {};
    for (const t of ASSETS.PEDESTRIAN_TYPES) pedestrians[t.id] = { count: 0, visible: 0 };
    const pedestrianVariations = {};
    for (const t of ASSETS.PEDESTRIAN_TYPES) {
      for (const v of t.variations) pedestrianVariations[t.id + '/' + v] = { count: 0, visible: 0 };
    }
    for (const p of pedAnimData) {
      const entry = pedestrians[p.type];
      const variationEntry = pedestrianVariations[p.type + '/' + p.variation];
      const visible = visibleSphere(p.x, 0.9, p.z, 1.4);
      if (entry) {
        entry.count++;
        if (visible) entry.visible++;
      }
      if (variationEntry) {
        variationEntry.count++;
        if (visible) variationEntry.visible++;
      }
    }
    const buildings = {};
    for (const style of ASSETS.BUILDING_STYLES) {
      const items = city.userData.styleBuildings[style.id] || [];
      const entry = { count: items.length, visible: 0 };
      for (const b of items) {
        const radius = Math.hypot(b.w / 2, b.h / 2, b.d / 2);
        if (visibleSphere(b.x, b.h / 2, b.z, radius)) entry.visible++;
      }
      buildings[style.id] = entry;
    }
    const facades = {};
    for (let v = 0; v < FACADE_TEXTURE_VARIANTS; v++) facades[v] = { count: 0, visible: 0 };
    for (const [variant, data] of city.userData.facadeVariants) {
      const entry = facades[variant];
      if (!entry) continue;
      const count = data.positions.length / 3;
      for (let i = 0; i < count; i++) {
        const x = data.positions[i * 3], y = data.positions[i * 3 + 1], z = data.positions[i * 3 + 2];
        const sx = data.scales[i * 3], sy = data.scales[i * 3 + 1], sz = data.scales[i * 3 + 2];
        entry.count++;
        if (visibleSphere(x, y, z, Math.hypot(sx / 2, sy / 2, sz / 2))) entry.visible++;
      }
    }
    const streetFurniture = {};
    for (const f of ASSETS.STREET_FURNITURE) streetFurniture[f.id] = { count: 0, visible: 0 };
    for (const f of city.userData.streetFurniture) {
      const entry = streetFurniture[f.id];
      if (!entry) continue;
      entry.count++;
      if (visibleSphere(f.x, 1, f.z, 2.2)) entry.visible++;
    }
    return { cars, pedestrians, pedestrianVariations, buildings, facades, streetFurniture };
  }

  function sampleFrame() {
    renderer.render(scene, camera);
    const gl = renderer.getContext();
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let samples = 0, sum = 0, sumSq = 0, nonDark = 0;
    const buckets = new Set();
    const step = 8;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const i = (y * width + x) * 4;
        const luma = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
        samples++; sum += luma; sumSq += luma * luma;
        if (luma > 26) nonDark++;
        buckets.add(Math.floor(luma / 16));
      }
    }
    const mean = sum / samples;
    return {
      width, height, samples,
      meanLuma: Number(mean.toFixed(2)),
      variance: Number((sumSq / samples - mean * mean).toFixed(2)),
      nonDark: Number((nonDark / samples).toFixed(3)),
      lumaBuckets: buckets.size
    };
  }

  window.__scene = { seed: SEED, buildingCount, carCount, personCount, drawCalls: 0, clearanceM: KEEP_OUT_DISTANCE, fov: CAMERA_FOV, cameraDistanceToWindow: CAMERA_DISTANCE_FROM_WINDOW, cameraHeight: CAMERA_HEIGHT, highriseFloor: HIGHRISE_FLOOR, ourPlot: OUR_BUILDING_PLOT, assetCounts, camera: { getYaw: () => currentYaw, getPitch: () => currentPitch }, carPositions: () => carAnimData.map(c => ({x: c.x, z: c.z})), pedPositions: () => pedAnimData.map(p => ({x: p.x, z: p.z})), carIntersectsPlot: (x, z, hw, hl) => carIntersectsPlot(x, z, hw, hl) };
  window.__carAnimData = carAnimData;
  window.__pedAnimData = pedAnimData;
  window.__scene.scene = scene; window.__scene.renderer = renderer; window.__scene.THREE = THREE; window.__scene.cam = camera;
  window.__scene.variantCoverage = variantCoverage;
  window.__scene.sampleFrame = sampleFrame;
  window.__scene.registry = {
    carTypes: ASSETS.CAR_TYPES.map((t) => t.id),
    pedestrianTypes: ASSETS.PEDESTRIAN_TYPES.map((t) => t.id),
    pedestrianVariations: ASSETS.PEDESTRIAN_TYPES.flatMap((t) => t.variations.map((v) => t.id + '/' + v)),
    buildingStyles: ASSETS.BUILDING_STYLES.map((t) => t.id),
    facadeVariants: Array.from({ length: FACADE_TEXTURE_VARIANTS }, (_, i) => i),
    streetFurniture: ASSETS.STREET_FURNITURE.map((t) => t.id)
  };
  window.__stats = () => ({ seed: SEED, buildingCount, carCount, personCount, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, points: renderer.info.render.points, lines: renderer.info.render.lines, cameraHeight: CAMERA_HEIGHT, highriseFloor: HIGHRISE_FLOOR, cameraYaw: currentYaw, cameraPitch: currentPitch, assetCounts, variantCoverage: variantCoverage() });
  window.__ready = true;

  document.getElementById('seed-value').textContent = SEED;
  document.getElementById('building-count').textContent = buildingCount;
  document.getElementById('car-count').textContent = carCount;
  document.getElementById('person-count').textContent = personCount;

  console.log('Window City View initialized'); console.log('Seed:', SEED); console.log('Buildings:', buildingCount, 'Cars:', carCount, 'People:', personCount);
}

function onResize() { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); }

init();
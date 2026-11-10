import * as THREE from 'three';
import { ASSETS } from './assets.js';

// ============================================================================
// Inlined BufferGeometryUtils.mergeBufferGeometries (from three.js r160)
// ============================================================================
const BufferGeometryUtils = {
  mergeBufferGeometries: function (geometries, useGroups = false) {
    const isIndexed = geometries[0].index !== null;
    const attributesUsed = new Set(Object.keys(geometries[0].attributes));
    const morphAttributesUsed = new Set(Object.keys(geometries[0].morphAttributes));
    const attributes = {};
    const morphAttributes = {};
    const mergedGeometry = new THREE.BufferGeometry();
    let vertexOffset = 0;
    let indexArray = [];
    for (let i = 0; i < geometries.length; i++) {
      const geometry = geometries[i];
      const attributesArray = Object.keys(geometry.attributes);
      for (let j = 0; j < attributesArray.length; j++) {
        const name = attributesArray[j];
        if (!attributesUsed.has(name)) continue;
        if (!attributes[name]) attributes[name] = [];
        attributes[name].push(geometry.attributes[name]);
      }
      const morphAttributesArray = Object.keys(geometry.morphAttributes);
      for (let j = 0; j < morphAttributesArray.length; j++) {
        const name = morphAttributesArray[j];
        if (!morphAttributesUsed.has(name)) continue;
        if (!morphAttributes[name]) morphAttributes[name] = [];
        morphAttributes[name].push(geometry.morphAttributes[name]);
      }
      if (isIndexed) {
        const index = geometry.index;
        const idxArray = index.array;
        for (let j = 0; j < idxArray.length; j++) {
          indexArray.push(idxArray[j] + vertexOffset);
        }
        vertexOffset += geometry.attributes.position.count;
      } else {
        vertexOffset += geometry.attributes.position.count;
      }
    }
    if (isIndexed) {
      const TypedArray = indexArray.length > 65535 ? Uint32Array : Uint16Array;
      mergedGeometry.setIndex(new THREE.BufferAttribute(new TypedArray(indexArray), 1));
    }
    for (const name in attributes) {
      const combined = BufferGeometryUtils._mergeBufferAttributes(attributes[name]);
      mergedGeometry.setAttribute(name, combined);
    }
    for (const name in morphAttributes) {
      const combined = BufferGeometryUtils._mergeBufferAttributes(morphAttributes[name]);
      mergedGeometry.setMorphAttribute(name, combined);
    }
    if (useGroups) {
      let groupStart = 0;
      for (let i = 0; i < geometries.length; i++) {
        const geometry = geometries[i];
        const count = isIndexed ? geometry.index.count : geometry.attributes.position.count;
        mergedGeometry.addGroup(groupStart, count, i);
        groupStart += count;
      }
    }
    return mergedGeometry;
  },
  _mergeBufferAttributes: function (attributes) {
    let TypedArray;
    const array = attributes[0].array;
    if (array instanceof Float32Array) TypedArray = Float32Array;
    else if (array instanceof Uint32Array) TypedArray = Uint32Array;
    else if (array instanceof Uint16Array) TypedArray = Uint16Array;
    else if (array instanceof Int32Array) TypedArray = Int32Array;
    else if (array instanceof Int16Array) TypedArray = Int16Array;
    else if (array instanceof Uint8Array) TypedArray = Uint8Array;
    else TypedArray = Float32Array;
    const itemSize = attributes[0].itemSize;
    const normalized = attributes[0].normalized;
    let size = 0;
    for (let i = 0; i < attributes.length; i++) size += attributes[i].array.length;
    const mergedArray = new TypedArray(size);
    let offset = 0;
    for (let i = 0; i < attributes.length; i++) {
      mergedArray.set(attributes[i].array, offset);
      offset += attributes[i].array.length;
    }
    return new THREE.BufferAttribute(mergedArray, itemSize, normalized);
  }
};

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
  buildingStyles: Object.fromEntries(ASSETS.BUILDING_STYLES.map((a) => [a.id, 0])),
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
const CITY_EXTENT = 400;
const BLOCK_SIZE_MIN = 24;
const BLOCK_SIZE_MAX = 40;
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
const DEFAULT_PITCH = THREE.MathUtils.degToRad(-27);
let idlePitchCenter = DEFAULT_PITCH;
const DRAG_SENSITIVITY = 0.004;
const LERP_FACTOR = 0.1;

// ============================================================================
// Facade texture generation
// ============================================================================
const facadeTextures = [];
const FACADE_TEXTURE_VARIANTS = 8; // Reduced variants for fewer draw calls
const TEXTURE_SIZE = 512;

function generateFacadeTexture(variant) {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const ctx = canvas.getContext('2d');

  const style = variant % 4;
  let baseColor, unlitColor;

  if (style === 0) { // Warm brick/stone
    const hue = randFloat(5, 35);
    const saturation = randFloat(20, 50);
    const lightness = randFloat(35, 65);
    baseColor = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
    unlitColor = `hsl(220, 30%, 10%)`;
  } else if (style === 1) { // Cool concrete/modern
    const hue = randFloat(190, 230);
    const saturation = randFloat(5, 20);
    const lightness = randFloat(45, 75);
    baseColor = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
    unlitColor = `hsl(210, 40%, 15%)`;
  } else if (style === 2) { // Glass curtain wall
    const hue = randFloat(190, 220);
    const saturation = randFloat(10, 40);
    const lightness = randFloat(30, 55);
    baseColor = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
    unlitColor = `hsl(200, 50%, 20%)`;
  } else { // Mixed/eclectic
    const hue = randFloat(0, 60);
    const saturation = randFloat(15, 40);
    const lightness = randFloat(40, 70);
    baseColor = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
    unlitColor = `hsl(220, 25%, 12%)`;
  }

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);

  if (style === 0) { // Brick courses
    ctx.strokeStyle = `rgba(0,0,0,${randFloat(0.05, 0.12)})`;
    ctx.lineWidth = 1;
    for (let y = 0; y < TEXTURE_SIZE; y += randInt(18, 28)) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(TEXTURE_SIZE, y); ctx.stroke();
    }
    ctx.strokeStyle = `rgba(0,0,0,${randFloat(0.03, 0.08)})`;
    for (let x = 0; x < TEXTURE_SIZE; x += randInt(50, 80)) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, TEXTURE_SIZE); ctx.stroke();
    }
  } else if (style === 1) { // Concrete panel joints
    ctx.strokeStyle = `rgba(0,0,0,${randFloat(0.04, 0.1)})`;
    ctx.lineWidth = 2;
    const panelW = randInt(60, 120); const panelH = randInt(80, 160);
    for (let x = 0; x < TEXTURE_SIZE; x += panelW) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, TEXTURE_SIZE); ctx.stroke(); }
    for (let y = 0; y < TEXTURE_SIZE; y += panelH) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(TEXTURE_SIZE, y); ctx.stroke(); }
  } else if (style === 2) { // Glass mullions
    ctx.strokeStyle = `rgba(255,255,255,${randFloat(0.05, 0.12)})`;
    ctx.lineWidth = 1;
    const mullionW = randInt(40, 80); const mullionH = randInt(60, 120);
    for (let x = 0; x < TEXTURE_SIZE; x += mullionW) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, TEXTURE_SIZE); ctx.stroke(); }
    for (let y = 0; y < TEXTURE_SIZE; y += mullionH) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(TEXTURE_SIZE, y); ctx.stroke(); }
  }

  const windowRows = randInt(8, 20);
  const windowCols = randInt(4, 10);
  const windowWidth = TEXTURE_SIZE / windowCols * 0.6;
  const windowHeight = TEXTURE_SIZE / windowRows * 0.7;
  const gapX = (TEXTURE_SIZE - windowWidth * windowCols) / (windowCols + 1);
  const gapY = (TEXTURE_SIZE - windowHeight * windowRows) / (windowRows + 1);

  const litProbability = 0.7;

  for (let row = 0; row < windowRows; row++) {
    for (let col = 0; col < windowCols; col++) {
      const lit = rand() < litProbability;
      if (lit) {
        const warmth = randFloat(35, 55);
        const brightness = randFloat(70, 95);
        ctx.fillStyle = `hsl(${warmth}, 85%, ${brightness}%)`;
      } else {
        ctx.fillStyle = unlitColor;
      }
      const x = gapX + col * (windowWidth + gapX);
      const y = gapY + row * (windowHeight + gapY);
      ctx.fillRect(x, y, windowWidth, windowHeight);
    }
  }

  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = `rgba(0,0,0,${randFloat(0.02, 0.08)})`;
    ctx.fillRect(rand() * TEXTURE_SIZE, rand() * TEXTURE_SIZE, randInt(1, 4), randInt(1, 4));
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

for (let i = 0; i < FACADE_TEXTURE_VARIANTS; i++) {
  facadeTextures.push(generateFacadeTexture(i));
}

// Road texture
function generateRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1e1e1e'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3000; i++) {
    const b = randFloat(20, 50); ctx.fillStyle = `rgb(${b},${b},${b})`;
    ctx.fillRect(rand() * 512, rand() * 512, 1, 1);
  }
  ctx.strokeStyle = `rgba(0,0,0,0.3)`; ctx.lineWidth = 1;
  for (let i = 0; i < 15; i++) {
    ctx.beginPath(); ctx.moveTo(rand() * 512, rand() * 512);
    for (let j = 0; j < 5; j++) ctx.lineTo(rand() * 512, rand() * 512);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const roadTexture = generateRoadTexture();

// Sidewalk texture
function generateSidewalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#b8b8b0'; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = `rgba(80,80,70,0.4)`; ctx.lineWidth = 1.5;
  const paverSize = 48;
  for (let x = 0; x < 512; x += paverSize) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
  for (let y = 0; y < 512; y += paverSize) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = `rgba(60,60,50,${randFloat(0.03, 0.08)})`;
    ctx.fillRect(rand() * 512, rand() * 512, randInt(2, 12), randInt(2, 12));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const sidewalkTexture = generateSidewalkTexture();

// Lane marking texture
function generateLaneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1e1e1e'; ctx.fillRect(0, 0, 512, 64);
  ctx.fillStyle = '#ffcc00';
  for (let x = 0; x < 512; x += 70) ctx.fillRect(x, 24, 40, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 4, 512, 3); ctx.fillRect(0, 57, 512, 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(16, 1); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const laneTexture = generateLaneTexture();

// Crosswalk texture
function generateCrosswalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1e1e1e'; ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#ffffff';
  for (let x = 0; x < 512; x += 40) ctx.fillRect(x, 0, 24, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(8, 1); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const crosswalkTexture = generateCrosswalkTexture();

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
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe8e0d8, roughness: 0.9 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x8b7355, roughness: 0.8 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e8, roughness: 0.95 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.7 });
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

  // Window glass
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(WINDOW_WIDTH, WINDOW_HEIGHT), glassMat);
  glass.position.set(0, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH + 0.03); glass.renderOrder = 1; roomGroup.add(glass);

  // Sills. Keep each solid in its own depth band: the old exterior sill began
  // at exactly the bottom frame's front face (z=3.30), so the coplanar faces
  // z-fought and made the lower window edge flicker.
  const sill = new THREE.Mesh(new THREE.BoxGeometry(WINDOW_WIDTH + FRAME_WIDTH * 2 + 0.3, 0.1, 0.3), frameMat);
  sill.position.set(0, WINDOW_BOTTOM - 0.05, ROOM_DEPTH / 2 - 0.25); sill.castShadow = true; roomGroup.add(sill);
  const extSill = new THREE.Mesh(new THREE.BoxGeometry(WINDOW_WIDTH + FRAME_WIDTH * 2 + 0.4, 0.12, 0.4), frameMat);
  extSill.position.set(0, WINDOW_BOTTOM - 0.06, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH + 0.28); extSill.castShadow = true; roomGroup.add(extSill);

  // Plant on sill
  const plantGroup = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.9 }));
  pot.position.set(-WINDOW_WIDTH / 3, WINDOW_BOTTOM + 0.04, ROOM_DEPTH / 2 - 0.25); pot.castShadow = true; plantGroup.add(pot);
  const foliage = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.9 }));
  foliage.position.set(-WINDOW_WIDTH / 3, WINDOW_BOTTOM + 0.2, ROOM_DEPTH / 2 - 0.25); foliage.castShadow = true; plantGroup.add(foliage);
  roomGroup.add(plantGroup);

  // Curtain hint
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(0.5, WINDOW_HEIGHT * 0.9), new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.4 }));
  curtain.position.set(-WINDOW_WIDTH / 2 - FRAME_WIDTH - 0.02, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2 + 0.02); curtain.rotation.y = Math.PI / 2; roomGroup.add(curtain);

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
  const crosswalkMat = new THREE.MeshStandardMaterial({ map: crosswalkTexture, transparent: true, opacity: 0.95, depthWrite: false });

  // Horizontal roads — skip the road that would cut through our block's interior (roads are on gridLines, so they frame blocks)
  for (const y of gridLines) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(CITY_EXTENT, ROAD_WIDTH), roadMat);
    road.rotation.x = -Math.PI / 2; road.position.set(0, roadThickness, y); road.receiveShadow = true; cityGroup.add(road);
    roads.push({ type: 'h', y, x1: -CITY_EXTENT/2, x2: CITY_EXTENT/2 });

    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(CITY_EXTENT, SIDEWALK_WIDTH), sidewalkMat);
      sw.rotation.x = -Math.PI / 2; sw.position.set(0, roadThickness + 0.01, y + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2)); sw.receiveShadow = true; cityGroup.add(sw);
      sidewalks.push({ type: 'h', y: y + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), side });
    }

    const lane = new THREE.Mesh(new THREE.PlaneGeometry(CITY_EXTENT, 0.4), laneMat);
    lane.rotation.x = -Math.PI / 2; lane.position.set(0, roadThickness + 0.02, y); cityGroup.add(lane);
    laneMarkings.push({ type: 'h', y, dir: 1 });

    for (const x of gridLines) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(SIDEWALK_WIDTH * 2 + ROAD_WIDTH, 4), crosswalkMat);
      cw.rotation.x = -Math.PI / 2; cw.position.set(x, roadThickness + 0.03, y); cityGroup.add(cw);
      crosswalks.push({ x, y, type: 'h' });
    }
  }

  // Vertical roads
  for (const x of gridLines) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, CITY_EXTENT), roadMat);
    road.rotation.x = -Math.PI / 2; road.position.set(x, roadThickness, 0); road.receiveShadow = true; cityGroup.add(road);
    roads.push({ type: 'v', x, z1: -CITY_EXTENT/2, z2: CITY_EXTENT/2 });

    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(SIDEWALK_WIDTH, CITY_EXTENT), sidewalkMat);
      sw.rotation.x = -Math.PI / 2; sw.position.set(x + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), roadThickness + 0.01, 0); sw.receiveShadow = true; cityGroup.add(sw);
      sidewalks.push({ type: 'v', x: x + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), side });
    }

    const lane = new THREE.Mesh(new THREE.PlaneGeometry(0.4, CITY_EXTENT), laneMat);
    lane.rotation.x = -Math.PI / 2; lane.position.set(x, roadThickness + 0.02, 0); cityGroup.add(lane);
    laneMarkings.push({ type: 'v', x, dir: 1 });

    for (const y of gridLines) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(4, SIDEWALK_WIDTH * 2 + ROAD_WIDTH), crosswalkMat);
      cw.rotation.x = -Math.PI / 2; cw.position.set(x, roadThickness + 0.03, y); cityGroup.add(cw);
      crosswalks.push({ x, y, type: 'v' });
    }
  }

  // Street lamps - every 40m, avoid placing inside our building plot
  const lampPositions = [];
  for (const y of gridLines) {
    for (let x = -CITY_EXTENT/2; x < CITY_EXTENT/2; x += 40) {
      const lz1 = y + (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2) - 1.5;
      const lz2 = y + (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2) + 1.5;
      if (x > OUR_BUILDING_PLOT.minX && x < OUR_BUILDING_PLOT.maxX && lz1 > OUR_BUILDING_PLOT.minZ && lz2 < OUR_BUILDING_PLOT.maxZ) continue;
      for (const side of [-1, 1]) {
        lampPositions.push({ x: x + randFloat(-2, 2), z: y + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2) + side * 1.5, side });
      }
    }
  }
  for (const x of gridLines) {
    for (let z = -CITY_EXTENT/2; z < CITY_EXTENT/2; z += 40) {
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

  // Merge all lamp parts into one geometry per lamp, then instance
  const lampGeos = [];
  for (const lp of lampPositions) {
    const parts = [];
    const post = lampPostGeo.clone(); post.translate(0, 3, 0); parts.push(post);
    const arm = lampArmGeo.clone(); arm.translate(lp.side * 0.75, 5.5, 0); arm.rotateZ(lp.side * -Math.PI / 2); parts.push(arm);
    const head = lampHeadGeo.clone(); head.translate(lp.side * 1.5, 5.8, 0); parts.push(head);
    const bulb = lampBulbGeo.clone(); bulb.translate(lp.side * 1.5, 5.65, 0); parts.push(bulb);
    const merged = BufferGeometryUtils.mergeBufferGeometries(parts, true);
    merged.translate(lp.x, 0, lp.z);
    lampGeos.push(merged);
  }
  const allLampsGeo = BufferGeometryUtils.mergeBufferGeometries(lampGeos, true);
  allLampsGeo.computeBoundingSphere();
  allLampsGeo.computeBoundingBox();
  // Split into groups by material (post/arm, head, bulb)
  // For simplicity, use two materials: metal parts + bulb
  // Actually, let's use a single mesh with multiple materials via groups
  const lampMesh = new THREE.Mesh(allLampsGeo, [lampPostMat, lampPostMat, lampHeadMat, lampBulbMat]);
  lampMesh.castShadow = true;
  cityGroup.add(lampMesh);

  // Buildings
  const buildingsByVariant = new Map();

  // Draw from a shuffled registry bag instead of allowing one style to miss
  // the city entirely. Every accepted building still comes from ASSETS and the
  // bag is rebuilt from the registry, so all four styles are guaranteed.
  const buildingStyleBag = [];
  function pickBuildingStyle() {
    if (buildingStyleBag.length === 0) {
      buildingStyleBag.push(...ASSETS.BUILDING_STYLES);
      for (let i = buildingStyleBag.length - 1; i > 0; i--) {
        const j = randInt(0, i);
        [buildingStyleBag[i], buildingStyleBag[j]] = [buildingStyleBag[j], buildingStyleBag[i]];
      }
    }
    return randChoice(buildingStyleBag);
  }
  function consumeBuildingStyle(style) {
    const i = buildingStyleBag.indexOf(style);
    if (i >= 0) buildingStyleBag.splice(i, 1);
  }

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

  // Wider "low-rise only" ring: foreground blocks stay below the window's
  // sightline so the street grid reads from above; the taller office skyline
  // begins beyond this ring instead of blocking the middle of the window.
  const NEAR_RING = 85;
  const NEAR_RING_MAX_HEIGHT = HIGHRISE_EYE_HEIGHT - 38;
  function buildingIntersectsNearRing(bx, bz, bw, bd) {
    const bMinX = bx - bw / 2, bMaxX = bx + bw / 2;
    const bMinZ = bz - bd / 2, bMaxZ = bz + bd / 2;
    return !(bMaxX <= OUR_BUILDING_PLOT.minX - NEAR_RING || bMinX >= OUR_BUILDING_PLOT.maxX + NEAR_RING ||
             bMaxZ <= OUR_BUILDING_PLOT.minZ - NEAR_RING || bMinZ >= OUR_BUILDING_PLOT.maxZ + NEAR_RING);
  }

  for (let i = 0; i < gridLines.length - 1; i++) {
    for (let j = 0; j < gridLines.length - 1; j++) {
      const x1 = gridLines[i] + ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
      const x2 = gridLines[i + 1] - ROAD_WIDTH / 2 - SIDEWALK_WIDTH;
      const z1 = gridLines[j] + ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
      const z2 = gridLines[j + 1] - ROAD_WIDTH / 2 - SIDEWALK_WIDTH;
      const blockWidth = x2 - x1; const blockDepth = z2 - z1;
      if (blockWidth < 10 || blockDepth < 10) continue;

      const numBuildings = randInt(1, 4);
      // Skip our own block — our high-rise tower is placed separately below
      const isOurBlock = (i === ourBlockX && j === ourBlockZ);
      if (isOurBlock) continue;
      for (let b = 0; b < numBuildings; b++) {
        const style = pickBuildingStyle();
        const bw = randFloat(12, Math.min(40, blockWidth * 0.8));
        const bd = randFloat(12, Math.min(40, blockDepth * 0.8));
        const bh = randFloat(style.heightRange[0], style.heightRange[1]);
        const bx = randFloat(x1 + bw/2, x2 - bw/2);
        const bz = randFloat(z1 + bd/2, z2 - bd/2);
        if (buildingIntersectsKeepOut(bx, bz, bw, bd)) continue;
        if (buildingIntersectsOurMargin(bx, bz, bw, bd)) continue; // clear plaza around our high-rise
        if (buildingIntersectsNearRing(bx, bz, bw, bd) && bh > NEAR_RING_MAX_HEIGHT) continue; // low-rise ring only

        const variant = randChoice(style.facadeStyles) * 2 + randInt(0, 1); // map style to facade variant
        const clampedVariant = Math.min(variant, FACADE_TEXTURE_VARIANTS - 1);
        const hasRoofDetail = rand() < style.roofDetailProb;
        const roofDetailW = hasRoofDetail ? randFloat(2, bw * 0.6) : 0;
        const roofDetailD = hasRoofDetail ? randFloat(2, bd * 0.6) : 0;
        const roofDetailH = hasRoofDetail ? randFloat(1.5, 5) : 0;
        const roofDetailX = hasRoofDetail ? randFloat(-bw/3, bw/3) : 0;
        const roofDetailZ = hasRoofDetail ? randFloat(-bd/3, bd/3) : 0;
        // Style-specific roof silhouettes make registry building types
        // recognisable in the skyline (AC, water tank, antenna, or parapet).
        const roofDetailType = hasRoofDetail
          ? ({ office_tower: 2, residential: 1, mixed_use: 0, shopfront: 3 }[style.id] ?? randInt(0, 3))
          : -1;

        if (!buildingsByVariant.has(clampedVariant)) {
          buildingsByVariant.set(clampedVariant, { positions: [], scales: [], heights: [], roofDetails: [], roofTypes: [], tints: [], styles: [] });
        }
        const arr = buildingsByVariant.get(clampedVariant);
        arr.positions.push(bx, bh/2, bz);
        arr.scales.push(bw, bh, bd);
        arr.heights.push(bh);
        arr.roofDetails.push(hasRoofDetail ? 1 : 0, roofDetailW, roofDetailH, roofDetailD, roofDetailX, roofDetailZ);
        arr.roofTypes.push(roofDetailType);
        const tint = new THREE.Color().setHSL(randFloat(style.tintHueRange[0], style.tintHueRange[1]), randFloat(style.tintSatRange[0], style.tintSatRange[1]), randFloat(0.9, 1.1));
        arr.tints.push(tint.r, tint.g, tint.b);
        arr.styles.push(style.id);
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
      buildingsByVariant.set(variant, { positions: [], scales: [], heights: [], roofDetails: [], roofTypes: [], tints: [], styles: [], ourTower: true });
    }
    const arr = buildingsByVariant.get(variant);
    arr.positions.push(tx, th/2, tz);
    arr.scales.push(tw, th, td);
    arr.heights.push(th);
    arr.roofDetails.push(1, 4, 3, 4, 0, 0);
    arr.roofTypes.push(1); // water tower on our roof
    arr.tints.push(1.0, 1.0, 1.0);
    arr.styles.push('our_highrise');
    arr.isOurTower = true;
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
    const showcaseSidewalk = sidewalks.find((sw) => sw.type === 'h' && sw.y >= OUR_BUILDING_PLOT.maxZ + 45) || randChoice(sidewalks);
    ASSETS.STREET_FURNITURE.forEach((furniture, i) => {
      const fx = showcaseSidewalk.type === 'h' ? -21 + i * 7 : showcaseSidewalk.x + showcaseSidewalk.side * 0.8;
      const fz = showcaseSidewalk.type === 'h' ? showcaseSidewalk.y + showcaseSidewalk.side * 0.8 : -21 + i * 7;
      streetFurniture.push({ ...furniture, x: fx, z: fz, rotation: randFloat(0, Math.PI * 2) });
      assetCounts.streetFurniture[furniture.id]++;
    });
  }

  // Build merged street furniture geometry (one mesh, few draw calls)
  {
    const furnitureGeos = [];
    const dummyF = new THREE.Object3D();
    for (const f of streetFurniture) {
      const parts = [];
      if (f.type === 'bench') {
        const seat = new THREE.BoxGeometry(f.width, 0.08, f.depth); seat.translate(0, f.height, 0); parts.push(seat);
        const back = new THREE.BoxGeometry(f.width, f.height, 0.08); back.translate(0, f.height + f.height/2, -f.depth/2 + 0.04); parts.push(back);
        for (const lx of [-f.width/2 + 0.1, f.width/2 - 0.1]) {
          const leg = new THREE.BoxGeometry(0.08, f.height, f.depth - 0.1); leg.translate(lx, f.height/2, 0); parts.push(leg);
        }
      } else if (f.type === 'cylinder') {
        const c = new THREE.CylinderGeometry(f.radius, f.radius * 0.9, f.height, 10); c.translate(0, f.height/2, 0); parts.push(c);
      } else if (f.type === 'tree') {
        const trunk = new THREE.CylinderGeometry(f.trunkRadius, f.trunkRadius * 1.2, f.trunkHeight, 8); trunk.translate(0, f.trunkHeight/2, 0); parts.push(trunk);
        const canopy = new THREE.SphereGeometry(f.canopyRadius, 10, 8); canopy.translate(0, f.trunkHeight + f.canopyRadius * 0.6, 0); parts.push(canopy);
      } else if (f.type === 'box') {
        const b = new THREE.BoxGeometry(f.width, f.height, f.depth); b.translate(0, f.height/2, 0); parts.push(b);
      } else if (f.type === 'rack') {
        for (let r = 0; r < 3; r++) {
          const bar = new THREE.CylinderGeometry(0.03, 0.03, f.width, 6); bar.rotateZ(Math.PI/2); bar.translate(0, f.height * (0.5 + r * 0.25), 0); parts.push(bar);
        }
      }
      if (parts.length === 0) continue;
      const merged = BufferGeometryUtils.mergeBufferGeometries(parts, false);
      dummyF.position.set(f.x, 0, f.z); dummyF.rotation.set(0, f.rotation, 0); dummyF.updateMatrix();
      merged.applyMatrix4(dummyF.matrix);
      // Per-registry colour keeps the seven furniture types distinguishable
      // while the entire collection remains one merged, one-draw-call mesh.
      const itemColor = new THREE.Color(furnitureColor(f));
      const colorArray = new Float32Array(merged.attributes.position.count * 3);
      for (let i = 0; i < merged.attributes.position.count; i++) {
        colorArray[i * 3] = itemColor.r; colorArray[i * 3 + 1] = itemColor.g; colorArray[i * 3 + 2] = itemColor.b;
      }
      merged.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));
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
  for (const [variant, data] of buildingsByVariant) {
    if (data.isOurTower) continue;
    const count = data.positions.length / 3;
    for (let i = 0; i < count; i++) {
      const x = data.positions[i * 3], z = data.positions[i * 3 + 2];
      const sx = data.scales[i * 3], sz = data.scales[i * 3 + 2];
      if (buildingIntersectsKeepOut(x, z, sx, sz)) console.error('ASSERTION FAILED: Building intersects keep-out zone!', { x, z, sx, sz });
    }
  }

  const buildingInstancedMeshes = [];
  const dummy = new THREE.Object3D();

  const acGeo = new THREE.BoxGeometry(1, 1, 1);
  const waterTowerGeo = new THREE.CylinderGeometry(1.5, 1.5, 4, 12);
  const antennaGeo = new THREE.CylinderGeometry(0.1, 0.05, 8, 6);
  const parapetGeo = new THREE.BoxGeometry(1, 1, 1);
  const roofDetailMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.8 });

  for (const [variant, data] of buildingsByVariant) {
    const count = data.positions.length / 3; if (count === 0) continue;
    const tintArray = new Float32Array(data.tints);

    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    const facadeTex = facadeTextures[variant].clone(); facadeTex.needsUpdate = true;
    const buildingMat = new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.6, metalness: 0.1, color: 0xffffff });
    const buildingMesh = new THREE.InstancedMesh(buildingGeo, buildingMat, count);
    buildingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    buildingMesh.instanceColor = new THREE.InstancedBufferAttribute(tintArray, 3);
    buildingMesh.castShadow = true; buildingMesh.receiveShadow = true; buildingMesh.count = count;
    cityGroup.add(buildingMesh);

    const roofGeo = new THREE.BoxGeometry(1.05, 0.5, 1.05);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
    const roofMesh = new THREE.InstancedMesh(roofGeo, roofMat, count);
    roofMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); roofMesh.castShadow = true;
    cityGroup.add(roofMesh);

    const detailCounts = [0, 0, 0, 0];
    for (let i = 0; i < count; i++) if (data.roofDetails[i * 6] === 1) detailCounts[data.roofTypes[i]]++;

    const detailMeshes = [];
    const detailGeos = [acGeo, waterTowerGeo, antennaGeo, parapetGeo];
    const detailScales = [
      { w: 2, h: 1, d: 2 }, { w: 3, h: 4, d: 3 }, { w: 0.2, h: 8, d: 0.2 }, { w: 1, h: 1.5, d: 1 }
    ];

    for (let t = 0; t < 4; t++) {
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

      dummy.position.set(x, h + 0.25, z); dummy.scale.set(sx * 1.05, 0.5, sz * 1.05); dummy.updateMatrix();
      roofMesh.setMatrixAt(i, dummy.matrix);

      const rd = data.roofDetails.slice(i * 6, i * 6 + 6);
      if (rd[0] === 1) {
        const dtype = data.roofTypes[i]; const dm = detailMeshes[dtype].mesh;
        if (dm) {
          const ds = detailScales[dtype];
          dummy.position.set(x + rd[4], h + 2.5 + ds.h/2, z + rd[5]);
          if (dtype === 3) dummy.scale.set(sx * 0.8, ds.h, sz * 0.8);
          else dummy.scale.set(ds.w, ds.h, ds.d);
          dummy.updateMatrix(); dm.setMatrixAt(detailMeshes[dtype].idx, dummy.matrix);
          detailMeshes[dtype].idx++;
        }
      }
    }
    buildingMesh.instanceMatrix.needsUpdate = true; roofMesh.instanceMatrix.needsUpdate = true;
    for (const dm of detailMeshes) if (dm.mesh) dm.mesh.instanceMatrix.needsUpdate = true;
    buildingInstancedMeshes.push({ buildingMesh, roofMesh, detailMeshes });
  }

  cityGroup.userData = { roads, sidewalks, laneMarkings, crosswalks, gridLines, buildingInstancedMeshes, lampPositions, ourTower, ourPlot: OUR_BUILDING_PLOT };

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

function createCars(cityData) {
  const { roads } = cityData.userData;
  const numCars = randInt(40, 52);
  carCount = numCars;

  // Put one of every registry car type on the first road far enough ahead of
  // the tower to be visible from floor 25. The remaining traffic is distributed
  // across the whole city instead of starting exclusively at the map edges.
  const forwardHorizontalRoads = roads
    .filter((road) => road.type === 'h' && road.y >= OUR_BUILDING_PLOT.maxZ + 55)
    .sort((a, b) => a.y - b.y);
  const showcaseRoad = forwardHorizontalRoads[0] || roads.find((road) => road.type === 'h') || randChoice(roads);

  // Group cars by registry type for instancing
  const carsByShape = new Map();
  for (let i = 0; i < numCars; i++) {
    const isShowcase = i < ASSETS.CAR_TYPES.length;
    const shape = isShowcase ? ASSETS.CAR_TYPES[i] : randChoice(ASSETS.CAR_TYPES);
    const length = randFloat(...shape.length);
    const width = randFloat(...shape.width);
    const height = randFloat(...shape.height);
    const cabinLength = length * shape.cabinRatio;
    const cabinHeight = height * shape.cabinHeightRatio;
    const bodyHeight = height - cabinHeight;
    const cabinWidth = width * 0.85;

    // Color palettes from the asset definition
    const palette = randChoice(shape.colorPalettes);
    let bodyColor;
    if (palette === 'taxi') bodyColor = new THREE.Color(0xffc832); // yellow taxi
    else if (palette === 'commercial') bodyColor = new THREE.Color().setHSL(randFloat(0, 1), randFloat(0.05, 0.2), randFloat(0.6, 0.8));
    else {
      const colorType = randInt(0, 3);
      if (colorType === 0) bodyColor = new THREE.Color().setHSL(rand(), randFloat(0.4, 0.8), randFloat(0.25, 0.45));
      else if (colorType === 1) bodyColor = new THREE.Color().setHSL(randFloat(20, 50), randFloat(0.3, 0.6), randFloat(0.3, 0.5));
      else if (colorType === 2) bodyColor = new THREE.Color().setHSL(rand(), randFloat(0.1, 0.3), randFloat(0.15, 0.35));
      else bodyColor = new THREE.Color().setHSL(rand(), randFloat(0.6, 0.9), randFloat(0.35, 0.55));
    }

    // Pick a road and clamp the lane so the car NEVER enters our building plot.
    // Roads run on grid lines between blocks; a car on road at coordinate c with
    // lane offset o has center at c+o. We clamp |o| <= ROAD_WIDTH/2 - width/2 - 0.3,
    // which keeps the whole car body inside the road strip. Since our plot is
    // inset from every road by at least SIDEWALK_WIDTH, no car can reach it.
    let road, x, z, rotation, dir, roadType, roadCoord, laneOffset;
    let attempts = 0;
    do {
      road = isShowcase ? showcaseRoad : randChoice(roads);
      const maxLane = ROAD_WIDTH / 2 - width / 2 - 0.3;
      laneOffset = randFloat(-maxLane, maxLane);
      if (road.type === 'h') {
        dir = randChoice([1, -1]);
        const showcaseX = -39 + (ASSETS.CAR_TYPES.length > 1 ? i * 78 / (ASSETS.CAR_TYPES.length - 1) : 0);
        x = isShowcase ? showcaseX + randFloat(-2, 2) : randFloat(-CITY_EXTENT / 2 + 10, CITY_EXTENT / 2 - 10);
        z = road.y + laneOffset;
        rotation = dir === 1 ? 0 : Math.PI; roadType = 'h'; roadCoord = road.y;
      } else {
        dir = randChoice([1, -1]);
        z = randFloat(-CITY_EXTENT / 2 + 10, CITY_EXTENT / 2 - 10);
        x = road.x + laneOffset;
        rotation = dir === 1 ? -Math.PI/2 : Math.PI/2; roadType = 'v'; roadCoord = road.x;
      }
      attempts++;
    } while (carIntersectsPlot(x, z, width / 2, length / 2) && attempts < 10);
    if (carIntersectsPlot(x, z, width / 2, length / 2)) continue; // safety: never spawn inside plot
    const speed = randFloat(4, 14);

    if (!carsByShape.has(shape.id)) carsByShape.set(shape.id, []);
    carsByShape.get(shape.id).push({ length, width, height, bodyHeight, cabinHeight, cabinWidth, cabinLength, x, z, rotation, dir, roadType, roadCoord, laneOffset, speed, bodyColor, shape: shape.id, wheelRadius: shape.wheelRadius, wheelWidth: shape.wheelWidth });
    assetCounts.carTypes[shape.id]++;
  }

  const carGroup = new THREE.Group();
  const dummy = new THREE.Object3D();
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xffffee });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff3333 });
  // Car glass: standard transparent material — transmission > 0 would add these
  // windows to the (full-screen re-render) transmission pass for no visible gain.
  const windowMat = new THREE.MeshStandardMaterial({ color: 0x223344, metalness: 0.1, roughness: 0.15, transparent: true, opacity: 0.6 });

  for (const [shapeName, cars] of carsByShape) {
    const count = cars.length;
    if (count === 0) continue;

    // Use first car's dimensions as base for geometry (approximate)
    // Actually we need per-instance scaling, so use unit cube and scale via matrix
    // But different shapes have different proportions... Use 5 separate InstancedMeshes per shape
    // Each with merged body+windows geometry, scaled per instance

    // Build a representative geometry for this shape type (using average dims)
    const avgL = cars.reduce((s, c) => s + c.length, 0) / count;
    const avgW = cars.reduce((s, c) => s + c.width, 0) / count;
    const avgH = cars.reduce((s, c) => s + c.height, 0) / count;
    const avgBodyH = cars.reduce((s, c) => s + c.bodyHeight, 0) / count;
    const avgCabinH = cars.reduce((s, c) => s + c.cabinHeight, 0) / count;
    const avgCabinW = cars.reduce((s, c) => s + c.cabinWidth, 0) / count;
    const avgCabinL = cars.reduce((s, c) => s + c.cabinLength, 0) / count;

    const bodyGeo = new THREE.BoxGeometry(avgW, avgBodyH, avgL); bodyGeo.translate(0, avgBodyH/2, 0);
    let cabinGeo;
    if (shapeName === 'suv' || shapeName === 'van' || shapeName === 'small_truck') {
      cabinGeo = new THREE.BoxGeometry(avgCabinW, avgCabinH, avgCabinL); cabinGeo.translate(0, avgBodyH + avgCabinH/2, -avgL * 0.05);
    } else if (shapeName === 'coupe') {
      cabinGeo = new THREE.BoxGeometry(avgCabinW * 0.9, avgCabinH * 0.9, avgCabinL * 0.9); cabinGeo.translate(0, avgBodyH + avgCabinH/2, -avgL * 0.1);
    } else {
      cabinGeo = new THREE.BoxGeometry(avgCabinW, avgCabinH, avgCabinL); cabinGeo.translate(0, avgBodyH + avgCabinH/2, -avgL * 0.05);
    }
    const windowGeo = new THREE.BoxGeometry(avgCabinW * 0.9, avgCabinH * 0.75, avgCabinL * 0.9); windowGeo.translate(0, avgBodyH + avgCabinH/2, -avgL * 0.05);
    // Wheel size from the asset registry (average of this group)
    const wheelRadius = cars.reduce((s, c) => s + c.wheelRadius, 0) / count;
    const wheelWidth = cars.reduce((s, c) => s + c.wheelWidth, 0) / count;
    const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 12);
    const wheelPositions = [[-avgW/2 - 0.05, wheelRadius, avgL/2 - 0.6], [avgW/2 + 0.05, wheelRadius, avgL/2 - 0.6], [-avgW/2 - 0.05, wheelRadius, -avgL/2 + 0.6], [avgW/2 + 0.05, wheelRadius, -avgL/2 + 0.6]];
    const wheelGeos = wheelPositions.map(([wx, wy, wz]) => { const g = wheelGeo.clone(); g.translate(wx, wy, wz); g.rotateZ(Math.PI/2); return g; });
    const wheelsMerged = BufferGeometryUtils.mergeBufferGeometries(wheelGeos, false);

    const lightGeo = new THREE.BoxGeometry(1, 1, 1);
    const hlGeo = lightGeo.clone(); hlGeo.scale(0.22, 0.12, 0.1); hlGeo.translate(-avgW/2 - 0.01, avgH * 0.4, avgL/2);
    const hlGeo2 = lightGeo.clone(); hlGeo2.scale(0.22, 0.12, 0.1); hlGeo2.translate(avgW/2 + 0.01, avgH * 0.4, avgL/2);
    const tlGeo = lightGeo.clone(); tlGeo.scale(0.3, 0.18, 0.05); tlGeo.translate(-avgW/2 - 0.01, avgH * 0.4, -avgL/2);
    const tlGeo2 = lightGeo.clone(); tlGeo2.scale(0.3, 0.18, 0.05); tlGeo2.translate(avgW/2 + 0.01, avgH * 0.4, -avgL/2);
    const headlightsMerged = BufferGeometryUtils.mergeBufferGeometries([hlGeo, hlGeo2], false);
    const taillightsMerged = BufferGeometryUtils.mergeBufferGeometries([tlGeo, tlGeo2], false);

    // Materials - use single body material with vertex colors? No, use per-instance color via instanceColor
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.7, clearcoat: 0.5, clearcoatRoughness: 0.1 });
    const typeDetails = [];
    if (shapeName === 'taxi') {
      const signGeo = new THREE.BoxGeometry(0.55, 0.18, 0.24);
      signGeo.translate(0, avgH + 0.09, -avgL * 0.05);
      typeDetails.push(signGeo);
    } else if (shapeName === 'small_truck') {
      const cargoGeo = new THREE.BoxGeometry(avgW * 0.95, avgH * 0.52, avgL * 0.5);
      cargoGeo.translate(0, avgBodyH + avgH * 0.26, -avgL * 0.23);
      typeDetails.push(cargoGeo);
    }
    const bodyGeoMerged = BufferGeometryUtils.mergeBufferGeometries([bodyGeo, cabinGeo, ...typeDetails], false);
    bodyGeoMerged.computeBoundingSphere();
    bodyGeoMerged.computeBoundingBox();
    const bodyMesh = new THREE.InstancedMesh(bodyGeoMerged, bodyMat, count);
    bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bodyMesh.receiveShadow = true;
    // Moving objects do not cast shadows: the shadow map is rendered once (static),
    // so a moving caster would leave a frozen shadow behind.
    bodyMesh.castShadow = false;
    carGroup.add(bodyMesh);

    // Windows + wheels + lights merged into ONE InstancedMesh with 4 material groups:
    // one instanceMatrix to update per car (instead of 4), and 4 fewer draw calls per shape.
    windowGeo.computeBoundingSphere(); windowGeo.computeBoundingBox();
    wheelsMerged.computeBoundingSphere(); wheelsMerged.computeBoundingBox();
    headlightsMerged.computeBoundingSphere(); headlightsMerged.computeBoundingBox();
    taillightsMerged.computeBoundingSphere(); taillightsMerged.computeBoundingBox();
    const partsGeoMerged = BufferGeometryUtils.mergeBufferGeometries(
      [windowGeo, wheelsMerged, headlightsMerged, taillightsMerged], true);
    partsGeoMerged.computeBoundingSphere(); partsGeoMerged.computeBoundingBox();
    const partsMesh = new THREE.InstancedMesh(partsGeoMerged, [windowMat, wheelMat, headlightMat, taillightMat], count);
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
      // Scale from average to actual
      const sx = c.width / avgW;
      const sy = c.height / avgH;
      const sz = c.length / avgL;

      dummy.position.set(c.x, 0.4, c.z);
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
function createPedestrians(cityData) {
  const { sidewalks } = cityData.userData;
  const numPeds = randInt(48, 64);
  personCount = numPeds;

  const pedGroup = new THREE.Group();
  const dummy = new THREE.Object3D();

  // Pedestrian archetypes from the ASSETS registry
  const pedTypes = ASSETS.PEDESTRIAN_TYPES;

  // Group by type. The first four pedestrians are one of each registry type
  // on a visible sidewalk ahead of the tower, so the scale variations read in
  // the high-rise view instead of being lost in a distant random crowd.
  const showcaseSidewalk = sidewalks.find((sw) => sw.type === 'h' && sw.y >= OUR_BUILDING_PLOT.maxZ + 45) || randChoice(sidewalks);
  const pedsByType = new Map();
  for (let i = 0; i < numPeds; i++) {
    const isShowcase = i < pedTypes.length;
    const type = isShowcase ? pedTypes[i] : randChoice(pedTypes);
    const variation = randChoice(type.variations);
    const height = type.height * randFloat(0.9, 1.1) * type.scale;
    const bodyHeight = height * type.bodyRatio;
    const legLength = height * (1 - type.bodyRatio);
    const bodyWidth = 0.4 * (height / 1.75);
    const bodyDepth = 0.25 * (height / 1.75);
    const headRadius = 0.11 * (height / 1.75);

    // Variation-tinted clothing colors
    let clothingColor;
    if (variation === 'construction') clothingColor = new THREE.Color().setHSL(0.08, 0.9, 0.55); // hi-vis orange
    else if (variation === 'business') clothingColor = new THREE.Color().setHSL(randFloat(0.55, 0.75), randFloat(0.1, 0.3), randFloat(0.15, 0.3));
    else if (variation === 'winter') clothingColor = new THREE.Color().setHSL(randFloat(0.5, 0.9), randFloat(0.05, 0.2), randFloat(0.2, 0.4));
    else if (variation === 'delivery' || variation === 'maintenance') clothingColor = new THREE.Color().setHSL(0.6, 0.5, 0.4);
    else clothingColor = new THREE.Color().setHSL(rand(), randFloat(0.2, 0.7), randFloat(0.15, 0.55));
    const skinColor = new THREE.Color().setHSL(randFloat(0.02, 0.12), randFloat(0.3, 0.7), randFloat(0.35, 0.75));

    const sw = isShowcase ? showcaseSidewalk : randChoice(sidewalks);
    let x, z, walkDirX, walkDirZ;
    if (sw.type === 'h') {
      const showcaseX = pedTypes.length > 1 ? -18 + i * 36 / (pedTypes.length - 1) : 0;
      x = isShowcase ? showcaseX + randFloat(-1.5, 1.5) : randFloat(-CITY_EXTENT/2, CITY_EXTENT/2);
      z = sw.y; walkDirX = randChoice([-1, 1]); walkDirZ = 0;
    } else {
      x = sw.x; z = randFloat(-CITY_EXTENT/2, CITY_EXTENT/2); walkDirX = 0; walkDirZ = randChoice([-1, 1]);
    }

    // Keep pedestrians out of our building plot (sidewalks never enter the plot, but double-check)
    if (x > OUR_BUILDING_PLOT.minX - 1 && x < OUR_BUILDING_PLOT.maxX + 1 && z > OUR_BUILDING_PLOT.minZ - 1 && z < OUR_BUILDING_PLOT.maxZ + 1) continue;

    if (!pedsByType.has(type.id)) pedsByType.set(type.id, []);
    pedsByType.get(type.id).push({
      height, bodyHeight, bodyWidth, bodyDepth, headRadius, legLength,
      clothingColor, skinColor, x, z, walkDirX, walkDirZ, variation, type: type.id,
      speed: randFloat(...type.speed), phase: rand() * Math.PI * 2, legPhaseOffset: rand() * Math.PI * 2
    });
    assetCounts.pedestrianTypes[type.id]++;
  }

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });

  for (const [typeName, peds] of pedsByType) {
    const count = peds.length; if (count === 0) continue;

    // Representative geometry (average adult)
    const avgH = peds.reduce((s, p) => s + p.height, 0) / count;
    const avgBodyH = peds.reduce((s, p) => s + p.bodyHeight, 0) / count;
    const avgLegL = peds.reduce((s, p) => s + p.legLength, 0) / count;
    const avgBodyW = peds.reduce((s, p) => s + p.bodyWidth, 0) / count;
    const avgBodyD = peds.reduce((s, p) => s + p.bodyDepth, 0) / count;
    const avgHeadR = peds.reduce((s, p) => s + p.headRadius, 0) / count;

    // Clothing: torso + hips + legs + arms
    const torsoGeo = new THREE.BoxGeometry(avgBodyW, avgBodyH * 0.6, avgBodyD); torsoGeo.translate(0, avgLegL + avgBodyH * 0.3, 0);
    const hipsGeo = new THREE.BoxGeometry(avgBodyW * 1.1, avgBodyH * 0.15, avgBodyD * 0.9); hipsGeo.translate(0, avgLegL + avgBodyH * 0.68, 0);
    const legGeo = new THREE.BoxGeometry(avgBodyW * 0.35, avgLegL, avgBodyD * 0.35);
    const legGeos = [[-avgBodyW * 0.25, avgLegL/2, 0], [avgBodyW * 0.25, avgLegL/2, 0]].map(([lx, ly, lz]) => { const g = legGeo.clone(); g.translate(lx, ly, lz); return g; });
    const armGeo = new THREE.BoxGeometry(avgBodyW * 0.2, avgBodyH * 0.5, avgBodyD * 0.2);
    const armGeos = [[-avgBodyW * 0.65, avgLegL + avgBodyH * 0.7, 0], [avgBodyW * 0.65, avgLegL + avgBodyH * 0.7, 0]].map(([ax, ay, az]) => { const g = armGeo.clone(); g.translate(ax, ay, az); return g; });
    const clothingMerged = BufferGeometryUtils.mergeBufferGeometries([torsoGeo, hipsGeo, ...legGeos, ...armGeos], false);
    clothingMerged.computeBoundingSphere();
    clothingMerged.computeBoundingBox();

    // Skin: head
    const headGeo = new THREE.SphereGeometry(avgHeadR, 12, 12); headGeo.translate(0, avgLegL + avgBodyH + avgHeadR * 0.5, 0);
    headGeo.computeBoundingSphere();
    headGeo.computeBoundingBox();

    // Hair
    const hairGeo = new THREE.SphereGeometry(avgHeadR * 1.15, 10, 10); hairGeo.translate(0, avgLegL + avgBodyH + avgHeadR * 1.3, 0);
    hairGeo.computeBoundingSphere();
    hairGeo.computeBoundingBox();

    // Shoes
    const shoeGeo = new THREE.BoxGeometry(avgBodyW * 0.4, 0.05, avgBodyD * 0.5);
    const shoeGeos = [[-avgBodyW * 0.25, 0.025, avgBodyD * 0.15], [avgBodyW * 0.25, 0.025, avgBodyD * 0.15]].map(([sx, sy, sz]) => { const g = shoeGeo.clone(); g.translate(sx, sy, sz); return g; });
    const shoesMerged = BufferGeometryUtils.mergeBufferGeometries(shoeGeos, false);
    shoesMerged.computeBoundingSphere();
    shoesMerged.computeBoundingBox();

    const clothingMesh = new THREE.InstancedMesh(clothingMerged, bodyMat, count);
    clothingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); clothingMesh.castShadow = false; pedGroup.add(clothingMesh);
    const skinMesh = new THREE.InstancedMesh(headGeo, skinMat, count);
    skinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); skinMesh.castShadow = false; pedGroup.add(skinMesh);
    const hairMesh = new THREE.InstancedMesh(hairGeo, hairMat, count);
    hairMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); hairMesh.castShadow = false; pedGroup.add(hairMesh);
    const shoesMesh = new THREE.InstancedMesh(shoesMerged, shoeMat, count);
    shoesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shoesMesh.castShadow = false; pedGroup.add(shoesMesh);

    // Instance colors
    const clothingColorArray = new Float32Array(count * 3);
    const skinColorArray = new Float32Array(count * 3);
    const hairColorArray = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const c = peds[i].clothingColor; const s = peds[i].skinColor;
      const h = new THREE.Color().setHSL(randFloat(0.02, 0.12), randFloat(0.2, 0.6), randFloat(0.1, 0.3));
      clothingColorArray[i*3]=c.r; clothingColorArray[i*3+1]=c.g; clothingColorArray[i*3+2]=c.b;
      skinColorArray[i*3]=s.r; skinColorArray[i*3+1]=s.g; skinColorArray[i*3+2]=s.b;
      hairColorArray[i*3]=h.r; hairColorArray[i*3+1]=h.g; hairColorArray[i*3+2]=h.b;
    }
    clothingMesh.instanceColor = new THREE.InstancedBufferAttribute(clothingColorArray, 3);
    skinMesh.instanceColor = new THREE.InstancedBufferAttribute(skinColorArray, 3);
    hairMesh.instanceColor = new THREE.InstancedBufferAttribute(hairColorArray, 3);

    // Set initial matrices
    for (let i = 0; i < count; i++) {
      const p = peds[i];
      const sx = p.bodyWidth / avgBodyW;
      const sy = p.height / avgH;
      const sz = p.bodyDepth / avgBodyD;

      dummy.position.set(p.x, 0, p.z);
      dummy.rotation.set(0, Math.atan2(p.walkDirX, p.walkDirZ), 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();

      clothingMesh.setMatrixAt(i, dummy.matrix);
      skinMesh.setMatrixAt(i, dummy.matrix);
      hairMesh.setMatrixAt(i, dummy.matrix);
      shoesMesh.setMatrixAt(i, dummy.matrix);

      pedAnimData.push({ clothingMesh, skinMesh, hairMesh, shoesMesh, index: i, ...p, scaleX: sx, scaleY: sy, scaleZ: sz });
    }

    clothingMesh.instanceMatrix.needsUpdate = true;
    skinMesh.instanceMatrix.needsUpdate = true;
    hairMesh.instanceMatrix.needsUpdate = true;
    shoesMesh.instanceMatrix.needsUpdate = true;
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
    // Lane clamping at spawn guarantees this; this assert catches any regression cheaply.
    if (carIntersectsPlot(car.x, car.z, car.width / 2, car.length / 2)) {
      console.error('COLLISION: car entered our building plot!', { x: car.x, z: car.z, shape: car.shape });
    }
    dummy.position.set(car.x, 0.4, car.z);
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

    ped.phase += delta * 10;
    const walkCycle = ped.phase;
    const bob = Math.sin(walkCycle * 2) * 0.025;

    dummy.position.set(ped.x, bob, ped.z);
    dummy.rotation.set(Math.cos(walkCycle) * 0.01, Math.atan2(ped.walkDirX, ped.walkDirZ), Math.sin(walkCycle) * 0.015);
    dummy.scale.set(ped.scaleX, ped.scaleY, ped.scaleZ);
    dummy.updateMatrix();

    ped.clothingMesh.setMatrixAt(ped.index, dummy.matrix);
    ped.skinMesh.setMatrixAt(ped.index, dummy.matrix);
    ped.hairMesh.setMatrixAt(ped.index, dummy.matrix);
    ped.shoesMesh.setMatrixAt(ped.index, dummy.matrix);

    ped.clothingMesh.instanceMatrix.needsUpdate = true;
    ped.skinMesh.instanceMatrix.needsUpdate = true;
    ped.hairMesh.instanceMatrix.needsUpdate = true;
    ped.shoesMesh.instanceMatrix.needsUpdate = true;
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
  // Brighter dusk gradient: less dark zenith, warmer horizon
  grad.addColorStop(0.0, '#1a2d5a'); grad.addColorStop(0.3, '#2a4a7a');
  grad.addColorStop(0.5, '#4a4a6a'); grad.addColorStop(0.6, '#a06a4a');
  grad.addColorStop(0.7, '#d89050'); grad.addColorStop(0.8, '#f0b860'); grad.addColorStop(1.0, '#ffe8a0');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1024, 512);
  ctx.globalAlpha = 0.12;
  for (let i = 0; i < 15; i++) {
    const y = randFloat(100, 300), h = randFloat(5, 20);
    const cgrad = ctx.createLinearGradient(0, y, 0, y + h);
    cgrad.addColorStop(0, 'rgba(255,255,255,0)'); cgrad.addColorStop(0.5, 'rgba(255,245,220,0.3)'); cgrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cgrad; ctx.fillRect(0, y, 1024, h);
  }
  ctx.globalAlpha = 1;
  const skyTex = new THREE.CanvasTexture(skyCanvas); skyTex.colorSpace = THREE.SRGBColorSpace; skyTex.wrapS = THREE.RepeatWrapping; skyTex.wrapT = THREE.ClampToEdgeWrapping;
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false });
  const sky = new THREE.Mesh(skyGeo, skyMat); sky.rotation.y = Math.PI; skyGroup.add(sky);

  // Cloud planes
  const cloudGeo = new THREE.PlaneGeometry(80, 30);
  const cloudCanvas = document.createElement('canvas'); cloudCanvas.width = 512; cloudCanvas.height = 128;
  const cctx = cloudCanvas.getContext('2d');
  const cgrad = cctx.createRadialGradient(256, 64, 0, 256, 64, 200);
  cgrad.addColorStop(0, 'rgba(255,250,240,0.6)'); cgrad.addColorStop(0.5, 'rgba(255,245,230,0.3)'); cgrad.addColorStop(1, 'rgba(255,255,255,0)');
  cctx.fillStyle = cgrad; cctx.fillRect(0, 0, 512, 128);
  const cloudTex = new THREE.CanvasTexture(cloudCanvas); cloudTex.colorSpace = THREE.SRGBColorSpace;
  const cloudMat = new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide });

  for (let i = 0; i < 6; i++) {
    const cloud = new THREE.Mesh(cloudGeo, cloudMat);
    cloud.position.set(randFloat(-300, 300), randFloat(80, 150), randFloat(-300, 300));
    cloud.rotation.x = -Math.PI / 2; cloud.rotation.y = rand() * Math.PI * 2;
    cloud.userData = { driftSpeed: randFloat(0.2, 0.6) }; skyGroup.add(cloud);
  }

  // Sun disk
  const sunGeo = new THREE.PlaneGeometry(60, 60);
  const sunCanvas = document.createElement('canvas'); sunCanvas.width = 256; sunCanvas.height = 256;
  const sctx = sunCanvas.getContext('2d');
  const sgrad = sctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  sgrad.addColorStop(0, 'rgba(255,230,180,1)'); sgrad.addColorStop(0.3, 'rgba(255,180,80,0.8)'); sgrad.addColorStop(0.6, 'rgba(255,120,40,0.4)'); sgrad.addColorStop(1, 'rgba(255,100,30,0)');
  sctx.fillStyle = sgrad; sctx.fillRect(0, 0, 256, 256);
  const sunTex = new THREE.CanvasTexture(sunCanvas); sunTex.colorSpace = THREE.SRGBColorSpace;
  const sunMat = new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const sun = new THREE.Mesh(sunGeo, sunMat); sun.position.set(-400, 80, -160); sun.lookAt(0, 20, 0); skyGroup.add(sun);

  skyGroup.userData = { sun, clouds: skyGroup.children.filter(c => c.userData.driftSpeed) };
  return skyGroup;
}

function updateSky(delta, skyGroup) {
  if (!skyGroup) return;
  for (const child of skyGroup.children) if (child.userData.driftSpeed) { child.position.x += child.userData.driftSpeed * delta; if (child.position.x > 500) child.position.x = -500; }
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
  // Fog tuned for the high-rise viewpoint: from ~90 m up, the far edge of the city
  // is ~400+ m away, so push the fog out to keep the whole grid readable.
  scene.fog = new THREE.Fog(0x2a3d6e, 80, 550);

  const canvas = document.getElementById('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Static shadow map: the sun and every shadow-casting object are static, so render
  // the 2048² shadow map ONCE instead of re-rendering all casters into it every frame.
  // (Moving cars/pedestrians have castShadow=false so they don't freeze shadows.)
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.6;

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

  // Lighting - Dusk (brighter for visibility from altitude; no point lights added)
  const hemiLight = new THREE.HemisphereLight(0x6a7ab8, 0x7a6a4a, 0.95); scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight(0xffe8c0, 2.4);
  sunLight.position.set(-100, 80, -40).normalize(); sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048; sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 1; sunLight.shadow.camera.far = 500;
  sunLight.shadow.camera.left = -220; sunLight.shadow.camera.right = 220; sunLight.shadow.camera.top = 220; sunLight.shadow.camera.bottom = -220;
  sunLight.shadow.bias = -0.0003; sunLight.shadow.normalBias = 0.02; scene.add(sunLight);
  const ambient = new THREE.AmbientLight(0x8a8ab8, 0.5); scene.add(ambient);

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
    pl.position.set(lp.x, 5.65, lp.z); scene.add(pl);
  }

  // Ground plane
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(CITY_EXTENT, CITY_EXTENT), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 1.0, map: roadTexture }));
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

  window.__scene = { seed: SEED, buildingCount, carCount, personCount, drawCalls: 0, clearanceM: KEEP_OUT_DISTANCE, fov: CAMERA_FOV, cameraDistanceToWindow: CAMERA_DISTANCE_FROM_WINDOW, cameraHeight: CAMERA_HEIGHT, highriseFloor: HIGHRISE_FLOOR, ourPlot: OUR_BUILDING_PLOT, assetCounts, camera: { getYaw: () => currentYaw, getPitch: () => currentPitch }, carPositions: () => carAnimData.map(c => ({x: c.x, z: c.z})), pedPositions: () => pedAnimData.map(p => ({x: p.x, z: p.z})), carIntersectsPlot: (x, z, hw, hl) => carIntersectsPlot(x, z, hw, hl) };
  window.__carAnimData = carAnimData;
  window.__pedAnimData = pedAnimData;
  window.__scene.scene = scene; window.__scene.renderer = renderer; window.__scene.THREE = THREE; window.__scene.cam = camera;
  window.__stats = () => ({ seed: SEED, buildingCount, carCount, personCount, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, points: renderer.info.render.points, lines: renderer.info.render.lines, cameraHeight: CAMERA_HEIGHT, highriseFloor: HIGHRISE_FLOOR, cameraYaw: currentYaw, cameraPitch: currentPitch, assetCounts });
  window.__ready = true;

  document.getElementById('seed-value').textContent = SEED;
  document.getElementById('building-count').textContent = buildingCount;
  document.getElementById('car-count').textContent = carCount;
  document.getElementById('person-count').textContent = personCount;

  console.log('Window City View initialized'); console.log('Seed:', SEED); console.log('Buildings:', buildingCount, 'Cars:', carCount, 'People:', personCount);
}

function onResize() { camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight); }

init();
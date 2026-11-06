import * as THREE from 'three';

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

// ============================================================================
// Global scene state for debug hook
// ============================================================================
let scene, camera, renderer;
let buildingMeshes = [], carMeshes = [], pedestrianMeshes = [];
let buildingCount = 0, carCount = 0, personCount = 0;
const CITY_EXTENT = 400;
const BLOCK_SIZE_MIN = 24;
const BLOCK_SIZE_MAX = 40;
const ROAD_WIDTH = 9;
const SIDEWALK_WIDTH = 3;

// InstancedMesh refs for animation
const carInstances = [];
const pedInstances = [];

// ============================================================================
// Facade texture generation (shared canvas textures)
// ============================================================================
const facadeTextures = [];
const FACADE_TEXTURE_VARIANTS = 6;
const TEXTURE_SIZE = 512;

function generateFacadeTexture(variant) {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const ctx = canvas.getContext('2d');

  const hue = randFloat(0, 60);
  const saturation = randFloat(10, 30);
  const lightness = randFloat(40, 70);
  const baseColor = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);

  const windowRows = randInt(8, 20);
  const windowCols = randInt(4, 10);
  const windowWidth = TEXTURE_SIZE / windowCols * 0.6;
  const windowHeight = TEXTURE_SIZE / windowRows * 0.7;
  const gapX = (TEXTURE_SIZE - windowWidth * windowCols) / (windowCols + 1);
  const gapY = (TEXTURE_SIZE - windowHeight * windowRows) / (windowRows + 1);

  for (let row = 0; row < windowRows; row++) {
    for (let col = 0; col < windowCols; col++) {
      const lit = rand() < 0.3;
      if (lit) {
        const warmth = randFloat(40, 60);
        const brightness = randFloat(70, 95);
        ctx.fillStyle = `hsl(${warmth}, 80%, ${brightness}%)`;
      } else {
        const darkness = randFloat(5, 20);
        ctx.fillStyle = `hsl(220, 20%, ${darkness}%)`;
      }
      const x = gapX + col * (windowWidth + gapX);
      const y = gapY + row * (windowHeight + gapY);
      ctx.fillRect(x, y, windowWidth, windowHeight);
    }
  }

  for (let i = 0; i < 200; i++) {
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
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1000; i++) {
    ctx.fillStyle = `rgba(255,255,255,${randFloat(0.01, 0.03)})`;
    ctx.fillRect(rand() * 512, rand() * 512, 1, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const roadTexture = generateRoadTexture();

// Sidewalk texture
function generateSidewalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a0a0a0';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(0,0,0,${randFloat(0.02, 0.06)})`;
    ctx.fillRect(rand() * 512, rand() * 512, randInt(1, 8), randInt(1, 8));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 20);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sidewalkTexture = generateSidewalkTexture();

// Lane marking texture
function generateLaneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(0, 0, 512, 32);
  ctx.fillStyle = '#ffffff';
  const dashLength = 32;
  const gapLength = 24;
  for (let x = 0; x < 512; x += dashLength + gapLength) {
    ctx.fillRect(x, 14, dashLength, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(20, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const laneTexture = generateLaneTexture();

// ============================================================================
// Room Interior (regular meshes, low count)
// ============================================================================
// Room dimensions and window parameters (shared with city generation for keep-out)
const ROOM_WIDTH = 8;
const ROOM_DEPTH = 6;
const ROOM_HEIGHT = 3.5;
const WALL_THICKNESS = 0.3;
const WINDOW_WIDTH = 4;
const WINDOW_HEIGHT = 2.2;
const WINDOW_BOTTOM = 0.8;
const WINDOW_TOP = WINDOW_BOTTOM + WINDOW_HEIGHT;
const FRAME_DEPTH = 0.15;
const FRAME_WIDTH = 0.12;
// Window plane is at front wall + half thickness + frame depth + glass offset
const WINDOW_PLANE_Z = ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH + 0.01;
// Keep-out zone: no buildings within this distance from window plane
const KEEP_OUT_DISTANCE = 25; // meters from window plane
const KEEP_OUT_BOX = {
  minX: -ROOM_WIDTH / 2 - 5,
  maxX: ROOM_WIDTH / 2 + 5,
  minZ: ROOM_DEPTH / 2 + WALL_THICKNESS / 2, // room front face
  maxZ: WINDOW_PLANE_Z + KEEP_OUT_DISTANCE
};

function createRoom() {
  const roomGroup = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe8e0d8, roughness: 0.9 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x8b7355, roughness: 0.8 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e8, roughness: 0.95 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3d2b1f, roughness: 0.7 });
  // Clear glass: very low opacity, no tint, minimal reflection
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0,
    transmission: 0.98,
    thickness: 0.01,
    transparent: true,
    opacity: 0.05,
    side: THREE.DoubleSide
  });

  // Floor
  const floorGeo = new THREE.BoxGeometry(ROOM_WIDTH, WALL_THICKNESS, ROOM_DEPTH);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.set(0, -WALL_THICKNESS / 2, 0);
  floor.receiveShadow = true;
  roomGroup.add(floor);

  // Ceiling
  const ceilingGeo = new THREE.BoxGeometry(ROOM_WIDTH, WALL_THICKNESS, ROOM_DEPTH);
  const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceiling.position.set(0, ROOM_HEIGHT + WALL_THICKNESS / 2, 0);
  roomGroup.add(ceiling);

  // Back wall
  const backWallGeo = new THREE.BoxGeometry(ROOM_WIDTH, ROOM_HEIGHT, WALL_THICKNESS);
  const backWall = new THREE.Mesh(backWallGeo, wallMat);
  backWall.position.set(0, ROOM_HEIGHT / 2, -ROOM_DEPTH / 2);
  backWall.receiveShadow = true;
  roomGroup.add(backWall);

  // Side walls
  const sideWallGeo = new THREE.BoxGeometry(WALL_THICKNESS, ROOM_HEIGHT, ROOM_DEPTH);
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-ROOM_WIDTH / 2, ROOM_HEIGHT / 2, 0);
  leftWall.receiveShadow = true;
  roomGroup.add(leftWall);
  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(ROOM_WIDTH / 2, ROOM_HEIGHT / 2, 0);
  rightWall.receiveShadow = true;
  roomGroup.add(rightWall);

  // Front wall with window opening
  if (WINDOW_BOTTOM > 0) {
    const geo = new THREE.BoxGeometry(ROOM_WIDTH, WINDOW_BOTTOM, WALL_THICKNESS);
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.set(0, WINDOW_BOTTOM / 2, ROOM_DEPTH / 2);
    mesh.receiveShadow = true;
    roomGroup.add(mesh);
  }
  const topWallHeight = ROOM_HEIGHT - WINDOW_TOP;
  if (topWallHeight > 0) {
    const geo = new THREE.BoxGeometry(ROOM_WIDTH, topWallHeight, WALL_THICKNESS);
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.set(0, WINDOW_TOP + topWallHeight / 2, ROOM_DEPTH / 2);
    mesh.receiveShadow = true;
    roomGroup.add(mesh);
  }
  const leftSegWidth = (ROOM_WIDTH - WINDOW_WIDTH) / 2;
  if (leftSegWidth > 0) {
    const geo = new THREE.BoxGeometry(leftSegWidth, WINDOW_HEIGHT, WALL_THICKNESS);
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.set(-ROOM_WIDTH / 2 + leftSegWidth / 2, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2);
    mesh.receiveShadow = true;
    roomGroup.add(mesh);
  }
  if (leftSegWidth > 0) {
    const geo = new THREE.BoxGeometry(leftSegWidth, WINDOW_HEIGHT, WALL_THICKNESS);
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.set(ROOM_WIDTH / 2 - leftSegWidth / 2, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2);
    mesh.receiveShadow = true;
    roomGroup.add(mesh);
  }

  // Window frame
  const frameBottomGeo = new THREE.BoxGeometry(WINDOW_WIDTH + FRAME_WIDTH * 2, FRAME_WIDTH, FRAME_DEPTH);
  const frameBottom = new THREE.Mesh(frameBottomGeo, frameMat);
  frameBottom.position.set(0, WINDOW_BOTTOM - FRAME_WIDTH / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2);
  frameBottom.castShadow = true;
  roomGroup.add(frameBottom);
  const frameTop = new THREE.Mesh(frameBottomGeo, frameMat);
  frameTop.position.set(0, WINDOW_TOP + FRAME_WIDTH / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2);
  frameTop.castShadow = true;
  roomGroup.add(frameTop);
  const frameSideGeo = new THREE.BoxGeometry(FRAME_WIDTH, WINDOW_HEIGHT + FRAME_WIDTH * 2, FRAME_DEPTH);
  const frameLeft = new THREE.Mesh(frameSideGeo, frameMat);
  frameLeft.position.set(-WINDOW_WIDTH / 2 - FRAME_WIDTH / 2, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2);
  frameLeft.castShadow = true;
  roomGroup.add(frameLeft);
  const frameRight = new THREE.Mesh(frameSideGeo, frameMat);
  frameRight.position.set(WINDOW_WIDTH / 2 + FRAME_WIDTH / 2, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH / 2);
  frameRight.castShadow = true;
  roomGroup.add(frameRight);

  // Window glass (clear, no muntins)
  const glassGeo = new THREE.PlaneGeometry(WINDOW_WIDTH, WINDOW_HEIGHT);
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.set(0, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH + 0.01);
  glass.renderOrder = 1;
  roomGroup.add(glass);

  // Window sill (interior)
  const sillGeo = new THREE.BoxGeometry(WINDOW_WIDTH + FRAME_WIDTH * 2 + 0.2, 0.08, 0.25);
  const sill = new THREE.Mesh(sillGeo, frameMat);
  sill.position.set(0, WINDOW_BOTTOM - 0.04, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 - 0.05);
  sill.castShadow = true;
  roomGroup.add(sill);

  // Window sill (exterior)
  const extSillGeo = new THREE.BoxGeometry(WINDOW_WIDTH + FRAME_WIDTH * 2 + 0.3, 0.1, 0.35);
  const extSill = new THREE.Mesh(extSillGeo, frameMat);
  extSill.position.set(0, WINDOW_BOTTOM - 0.05, ROOM_DEPTH / 2 + WALL_THICKNESS / 2 + FRAME_DEPTH + 0.15);
  extSill.castShadow = true;
  roomGroup.add(extSill);

  return roomGroup;
}

// ============================================================================
// City Generation - Returns road/sidewalk data and creates InstancedMeshes for buildings
// ============================================================================
function createCity() {
  const cityGroup = new THREE.Group();
  const roads = [];
  const sidewalks = [];
  const laneMarkings = [];

  // Generate street grid
  const gridLines = [];
  let pos = -CITY_EXTENT / 2;
  while (pos < CITY_EXTENT / 2) {
    gridLines.push(pos);
    pos += randInt(BLOCK_SIZE_MIN, BLOCK_SIZE_MAX) + ROAD_WIDTH + SIDEWALK_WIDTH * 2;
  }
  if (gridLines[gridLines.length - 1] < CITY_EXTENT / 2 - 50) {
    gridLines.push(CITY_EXTENT / 2);
  }

  const roadThickness = 0.1;
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.9, color: 0x333333 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTexture, roughness: 0.95, color: 0x999999 });
  const laneMat = new THREE.MeshStandardMaterial({ map: laneTexture, transparent: true, opacity: 0.9, depthWrite: false });

  // Horizontal roads
  for (const y of gridLines) {
    const roadGeo = new THREE.PlaneGeometry(CITY_EXTENT, ROAD_WIDTH);
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, roadThickness, y);
    road.receiveShadow = true;
    cityGroup.add(road);
    roads.push({ type: 'h', y, x1: -CITY_EXTENT/2, x2: CITY_EXTENT/2 });

    for (const side of [-1, 1]) {
      const swGeo = new THREE.PlaneGeometry(CITY_EXTENT, SIDEWALK_WIDTH);
      const sw = new THREE.Mesh(swGeo, sidewalkMat);
      sw.rotation.x = -Math.PI / 2;
      sw.position.set(0, roadThickness + 0.01, y + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2));
      sw.receiveShadow = true;
      cityGroup.add(sw);
      sidewalks.push({ type: 'h', y: y + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), side });
    }

    const laneGeo = new THREE.PlaneGeometry(CITY_EXTENT, 0.3);
    const lane = new THREE.Mesh(laneGeo, laneMat);
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(0, roadThickness + 0.02, y);
    cityGroup.add(lane);
    laneMarkings.push({ type: 'h', y, dir: 1 });
  }

  // Vertical roads
  for (const x of gridLines) {
    const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, CITY_EXTENT);
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, roadThickness, 0);
    road.receiveShadow = true;
    cityGroup.add(road);
    roads.push({ type: 'v', x, z1: -CITY_EXTENT/2, z2: CITY_EXTENT/2 });

    for (const side of [-1, 1]) {
      const swGeo = new THREE.PlaneGeometry(SIDEWALK_WIDTH, CITY_EXTENT);
      const sw = new THREE.Mesh(swGeo, sidewalkMat);
      sw.rotation.x = -Math.PI / 2;
      sw.position.set(x + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), roadThickness + 0.01, 0);
      sw.receiveShadow = true;
      cityGroup.add(sw);
      sidewalks.push({ type: 'v', x: x + side * (ROAD_WIDTH / 2 + SIDEWALK_WIDTH / 2), side });
    }

    const laneGeo = new THREE.PlaneGeometry(0.3, CITY_EXTENT);
    const lane = new THREE.Mesh(laneGeo, laneMat);
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(x, roadThickness + 0.02, 0);
    cityGroup.add(lane);
    laneMarkings.push({ type: 'v', x, dir: 1 });
  }

  // Buildings - collect per texture variant for InstancedMesh
  const buildingsByVariant = new Map(); // variantIndex -> { positions: [], scales: [], heights: [], roofDetails: [] }

  // Helper: check if building AABB intersects keep-out zone
  function buildingIntersectsKeepOut(bx, bz, bw, bd) {
    const bMinX = bx - bw / 2;
    const bMaxX = bx + bw / 2;
    const bMinZ = bz - bd / 2;
    const bMaxZ = bz + bd / 2;
    return !(bMaxX <= KEEP_OUT_BOX.minX || bMinX >= KEEP_OUT_BOX.maxX ||
             bMaxZ <= KEEP_OUT_BOX.minZ || bMinZ >= KEEP_OUT_BOX.maxZ);
  }

  for (let i = 0; i < gridLines.length - 1; i++) {
    for (let j = 0; j < gridLines.length - 1; j++) {
      const x1 = gridLines[i] + ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
      const x2 = gridLines[i + 1] - ROAD_WIDTH / 2 - SIDEWALK_WIDTH;
      const z1 = gridLines[j] + ROAD_WIDTH / 2 + SIDEWALK_WIDTH;
      const z2 = gridLines[j + 1] - ROAD_WIDTH / 2 - SIDEWALK_WIDTH;

      const blockWidth = x2 - x1;
      const blockDepth = z2 - z1;

      if (blockWidth < 10 || blockDepth < 10) continue;

      const numBuildings = randInt(1, 4);
      for (let b = 0; b < numBuildings; b++) {
        const bw = randFloat(12, Math.min(40, blockWidth * 0.8));
        const bd = randFloat(12, Math.min(40, blockDepth * 0.8));
        const bh = randFloat(10, 90);
        const bx = randFloat(x1 + bw/2, x2 - bw/2);
        const bz = randFloat(z1 + bd/2, z2 - bd/2);
        
        // Enforce keep-out zone: skip if building would intersect
        if (buildingIntersectsKeepOut(bx, bz, bw, bd)) {
          continue;
        }

        const variant = randInt(0, FACADE_TEXTURE_VARIANTS - 1);
        const hasRoofDetail = rand() < 0.3;
        const roofDetailW = hasRoofDetail ? randFloat(2, bw * 0.6) : 0;
        const roofDetailD = hasRoofDetail ? randFloat(2, bd * 0.6) : 0;
        const roofDetailH = hasRoofDetail ? randFloat(1, 4) : 0;
        const roofDetailX = hasRoofDetail ? randFloat(-bw/3, bw/3) : 0;
        const roofDetailZ = hasRoofDetail ? randFloat(-bd/3, bd/3) : 0;

        if (!buildingsByVariant.has(variant)) {
          buildingsByVariant.set(variant, { positions: [], scales: [], heights: [], roofDetails: [] });
        }
        const arr = buildingsByVariant.get(variant);
        arr.positions.push(bx, bh/2, bz);
        arr.scales.push(bw, bh, bd);
        arr.heights.push(bh);
        arr.roofDetails.push(hasRoofDetail ? 1 : 0, roofDetailW, roofDetailH, roofDetailD, roofDetailX, roofDetailZ);
        buildingCount++;
      }
    }
  }

  // Verification: assert no building AABB intersects keep-out zone (expanded room AABB)
  // This runs after all buildings are placed
  for (const [variant, data] of buildingsByVariant) {
    const count = data.positions.length / 3;
    for (let i = 0; i < count; i++) {
      const x = data.positions[i * 3];
      const z = data.positions[i * 3 + 2];
      const sx = data.scales[i * 3];
      const sz = data.scales[i * 3 + 2];
      if (buildingIntersectsKeepOut(x, z, sx, sz)) {
        console.error('ASSERTION FAILED: Building intersects keep-out zone!', { x, z, sx, sz });
      }
    }
  }

  // Create InstancedMesh for each building variant
  const buildingInstancedMeshes = [];
  const dummy = new THREE.Object3D();

  for (const [variant, data] of buildingsByVariant) {
    const count = data.positions.length / 3;
    if (count === 0) continue;

    // Main building geometry (unit cube, scaled per instance)
    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    const facadeTex = facadeTextures[variant].clone();
    facadeTex.needsUpdate = true;
    const buildingMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      roughness: 0.6,
      metalness: 0.1,
      color: 0xffffff
    });

    const buildingMesh = new THREE.InstancedMesh(buildingGeo, buildingMat, count);
    buildingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    buildingMesh.castShadow = true;
    buildingMesh.receiveShadow = true;
    buildingMesh.count = count;
    cityGroup.add(buildingMesh);

    // Roof geometry (separate InstancedMesh for different material)
    const roofGeo = new THREE.BoxGeometry(1.05, 0.5, 1.05); // slightly larger
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.9 });
    const roofMesh = new THREE.InstancedMesh(roofGeo, roofMat, count);
    roofMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    roofMesh.castShadow = true;
    cityGroup.add(roofMesh);

    // Roof details (only for those that have them)
    const detailCount = data.roofDetails.filter((_, i) => i % 6 === 0 && data.roofDetails[i] === 1).length;
    let detailMesh = null;
    if (detailCount > 0) {
      const detailGeo = new THREE.BoxGeometry(1, 1, 1);
      const detailMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.8 });
      detailMesh = new THREE.InstancedMesh(detailGeo, detailMat, detailCount);
      detailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      detailMesh.castShadow = true;
      cityGroup.add(detailMesh);
    }

    // Set matrices
    let detailIdx = 0;
    for (let i = 0; i < count; i++) {
      const x = data.positions[i * 3];
      const y = data.positions[i * 3 + 1];
      const z = data.positions[i * 3 + 2];
      const sx = data.scales[i * 3];
      const sy = data.scales[i * 3 + 1];
      const sz = data.scales[i * 3 + 2];
      const h = data.heights[i];

      // Building
      dummy.position.set(x, y, z);
      dummy.scale.set(sx, sy, sz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      buildingMesh.setMatrixAt(i, dummy.matrix);

      // Roof
      dummy.position.set(x, h + 0.25, z);
      dummy.scale.set(sx * 1.05, 0.5, sz * 1.05);
      dummy.updateMatrix();
      roofMesh.setMatrixAt(i, dummy.matrix);

      // Roof detail
      const rd = data.roofDetails.slice(i * 6, i * 6 + 6);
      if (rd[0] === 1) {
        dummy.position.set(x + rd[4], h + 2.5 + rd[2]/2, z + rd[5]);
        dummy.scale.set(rd[1], rd[2], rd[3]);
        dummy.updateMatrix();
        detailMesh.setMatrixAt(detailIdx, dummy.matrix);
        detailIdx++;
      }
    }

    buildingMesh.instanceMatrix.needsUpdate = true;
    roofMesh.instanceMatrix.needsUpdate = true;
    if (detailMesh) detailMesh.instanceMatrix.needsUpdate = true;

    buildingInstancedMeshes.push({ buildingMesh, roofMesh, detailMesh });
  }

  cityGroup.userData = { roads, sidewalks, laneMarkings, gridLines, buildingInstancedMeshes };

  return cityGroup;
}

// ============================================================================
// Traffic - Cars (InstancedMesh)
// ============================================================================
function createCars(cityData) {
  const { roads } = cityData.userData;
  const numCars = randInt(25, 40);
  carCount = numCars;

  // Car geometry parts (simplified to reduce parts)
  // We'll use 3 InstancedMeshes: body, cabin, wheels (all 4 wheels as one)
  // Lights as separate small meshes or merged

  const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
  const cabinGeo = new THREE.BoxGeometry(1, 1, 1);
  const wheelGeo = new THREE.CylinderGeometry(1, 1, 1, 12); // 4 wheels merged

  // Materials
  const bodyMats = [];
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x1a1a2e, roughness: 0.2, metalness: 0.5 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xffffee });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xff3333 });

  // Pre-generate car data
  const carData = [];
  for (let i = 0; i < numCars; i++) {
    const length = randFloat(3.5, 5);
    const width = randFloat(1.6, 2);
    const height = randFloat(1.2, 1.6);
    const cabinHeight = height * 0.6;
    const bodyHeight = height - cabinHeight;
    const cabinWidth = width * 0.85;
    const cabinLength = length * 0.6;

    const bodyColor = new THREE.Color().setHSL(rand(), randFloat(0.4, 0.8), randFloat(0.25, 0.45));
    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.4,
      metalness: 0.6
    });
    bodyMats.push(bodyMat);

    const road = randChoice(roads);
    let x, z, rotation, dir, roadType, roadCoord, laneOffset;

    if (road.type === 'h') {
      dir = randChoice([1, -1]);
      x = dir === 1 ? -CITY_EXTENT/2 - 10 : CITY_EXTENT/2 + 10;
      z = road.y + randFloat(-ROAD_WIDTH/2 + 1.5, ROAD_WIDTH/2 - 1.5);
      rotation = dir === 1 ? 0 : Math.PI;
      roadType = 'h';
      roadCoord = road.y;
    } else {
      dir = randChoice([1, -1]);
      z = dir === 1 ? -CITY_EXTENT/2 - 10 : CITY_EXTENT/2 + 10;
      x = road.x + randFloat(-ROAD_WIDTH/2 + 1.5, ROAD_WIDTH/2 - 1.5);
      rotation = dir === 1 ? -Math.PI/2 : Math.PI/2;
      roadType = 'v';
      roadCoord = road.x;
    }
    laneOffset = randFloat(-1.5, 1.5);
    const speed = randFloat(3, 12);

    carData.push({
      length, width, height, bodyHeight, cabinHeight, cabinWidth, cabinLength,
      x, z, rotation, dir, roadType, roadCoord, laneOffset, speed,
      bodyMatIndex: i
    });
  }

  // Create InstancedMeshes - one per unique body material (or group by material)
  // For simplicity, use one InstancedMesh for bodies with per-instance color via instanceColor
  // But three.js InstancedMesh with instanceColor requires attribute. Let's use separate meshes per material group.
  // Actually, let's just use a single InstancedMesh for bodies and use a single material with vertex colors
  // Or better: group cars by similar colors (quantize to ~8 colors) and use 8 InstancedMeshes.

  // Simpler approach: use regular meshes but merged per car (each car = 1 mesh for body+cabin, 1 for wheels, 1 for lights)
  // That's 3 meshes per car * 40 = 120 draw calls vs 8*40=320. Good improvement.

  const carGroup = new THREE.Group();
  const dummy = new THREE.Object3D();

  for (const cd of carData) {
    const car = new THREE.Group();

    // Body + cabin as merged geometry
    const mergedGeo = new THREE.BufferGeometry();
    const bodyGeo2 = new THREE.BoxGeometry(cd.width, cd.bodyHeight, cd.length);
    const cabinGeo2 = new THREE.BoxGeometry(cd.cabinWidth, cd.cabinHeight, cd.cabinLength);
    cabinGeo2.translate(0, cd.bodyHeight + cd.cabinHeight/2, -cd.length * 0.05);
    const merged = BufferGeometryUtils.mergeBufferGeometries([bodyGeo2, cabinGeo2], false);
    const bodyMesh = new THREE.Mesh(merged, cd.bodyMats ? cd.bodyMats : bodyMats[cd.bodyMatIndex]);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    car.add(bodyMesh);

    // Wheels (4 cylinders merged)
    const wheelRadius = 0.35;
    const wheelWidth = 0.2;
    const wheelGeo2 = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 12);
    const wheelPositions = [
      [-cd.width/2 - 0.05, wheelRadius, cd.length/2 - 0.5],
      [cd.width/2 + 0.05, wheelRadius, cd.length/2 - 0.5],
      [-cd.width/2 - 0.05, wheelRadius, -cd.length/2 + 0.5],
      [cd.width/2 + 0.05, wheelRadius, -cd.length/2 + 0.5],
    ];
    const wheelGeos = wheelPositions.map(([wx, wy, wz]) => {
      const g = wheelGeo2.clone();
      g.translate(wx, wy, wz);
      g.rotateZ(Math.PI/2);
      return g;
    });
    const wheelsMerged = BufferGeometryUtils.mergeBufferGeometries(wheelGeos, false);
    const wheelsMesh = new THREE.Mesh(wheelsMerged, wheelMat);
    wheelsMesh.castShadow = true;
    car.add(wheelsMesh);

    // Lights (headlights + taillights merged)
    const lightGeo = new THREE.BoxGeometry(1, 1, 1);
    const hlGeo = lightGeo.clone(); hlGeo.scale(0.2, 0.1, 0.1); hlGeo.translate(-cd.width/2 - 0.01, cd.height * 0.4, cd.length/2);
    const hlGeo2 = lightGeo.clone(); hlGeo2.scale(0.2, 0.1, 0.1); hlGeo2.translate(cd.width/2 + 0.01, cd.height * 0.4, cd.length/2);
    const tlGeo = lightGeo.clone(); tlGeo.scale(0.25, 0.15, 0.05); tlGeo.translate(-cd.width/2 - 0.01, cd.height * 0.4, -cd.length/2);
    const tlGeo2 = lightGeo.clone(); tlGeo2.scale(0.25, 0.15, 0.05); tlGeo2.translate(cd.width/2 + 0.01, cd.height * 0.4, -cd.length/2);
    const headlightsMerged = BufferGeometryUtils.mergeBufferGeometries([hlGeo, hlGeo2], false);
    const taillightsMerged = BufferGeometryUtils.mergeBufferGeometries([tlGeo, tlGeo2], false);
    const headlightsMesh = new THREE.Mesh(headlightsMerged, headlightMat);
    const taillightsMesh = new THREE.Mesh(taillightsMerged, taillightMat);
    car.add(headlightsMesh);
    car.add(taillightsMesh);

    car.position.set(cd.x, 0.4, cd.z);
    car.rotation.y = cd.rotation;
    car.userData = cd;
    carGroup.add(car);
    carMeshes.push(car);
  }

  return carGroup;
}

// ============================================================================
// Pedestrians (merged per person)
// ============================================================================
function createPedestrians(cityData) {
  const { sidewalks } = cityData.userData;
  const numPeds = randInt(30, 60);
  personCount = numPeds;

  const pedGroup = new THREE.Group();
  const dummy = new THREE.Object3D();

  for (let i = 0; i < numPeds; i++) {
    const height = randFloat(1.5, 1.9);
    const bodyHeight = height * 0.65;
    const bodyWidth = randFloat(0.35, 0.5);
    const bodyDepth = randFloat(0.2, 0.35);
    const headRadius = 0.12;

    const clothingColor = new THREE.Color().setHSL(rand(), randFloat(0.3, 0.7), randFloat(0.2, 0.5));
    const skinColor = new THREE.Color().setHSL(randFloat(0.02, 0.1), randFloat(0.3, 0.6), randFloat(0.4, 0.7));

    const bodyMat = new THREE.MeshStandardMaterial({ color: clothingColor, roughness: 0.8 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.9 });

    const ped = new THREE.Group();

    // Body + legs + arms merged (clothing)
    const bodyGeo = new THREE.BoxGeometry(bodyWidth, bodyHeight, bodyDepth);
    const legGeo = new THREE.BoxGeometry(0.1, bodyHeight * 0.5, 0.1);
    const armGeo = new THREE.BoxGeometry(0.08, bodyHeight * 0.45, 0.08);

    const clothingGeos = [
      bodyGeo.clone().translate(0, bodyHeight/2, 0),
      legGeo.clone().translate(-bodyWidth * 0.3, bodyHeight * 0.25, 0),
      legGeo.clone().translate(bodyWidth * 0.3, bodyHeight * 0.25, 0),
      armGeo.clone().translate(-bodyWidth * 0.6, bodyHeight * 0.7, 0),
      armGeo.clone().translate(bodyWidth * 0.6, bodyHeight * 0.7, 0),
    ];
    const clothingMerged = BufferGeometryUtils.mergeBufferGeometries(clothingGeos, false);
    const clothingMesh = new THREE.Mesh(clothingMerged, bodyMat);
    clothingMesh.castShadow = true;
    ped.add(clothingMesh);

    // Head + arms (skin) merged
    const headGeo = new THREE.SphereGeometry(headRadius, 12, 12);
    const armGeo2 = new THREE.BoxGeometry(0.08, bodyHeight * 0.45, 0.08);
    const skinGeos = [
      headGeo.clone().translate(0, bodyHeight + headRadius * 0.8, 0),
      armGeo2.clone().translate(-bodyWidth * 0.6, bodyHeight * 0.7, 0),
      armGeo2.clone().translate(bodyWidth * 0.6, bodyHeight * 0.7, 0),
    ];
    const skinMerged = BufferGeometryUtils.mergeBufferGeometries(skinGeos, false);
    const skinMesh = new THREE.Mesh(skinMerged, skinMat);
    skinMesh.castShadow = true;
    ped.add(skinMesh);

    // Store references for animation
    ped.userData = {
      speed: randFloat(0.8, 1.6),
      phase: rand() * Math.PI * 2,
      bodyHeight,
      clothingMesh,
      skinMesh,
      legIndices: [1, 2], // indices in clothingMerged for legs (but we can't easily animate merged geometry)
      // For animation, we'll use a simpler approach: just bob the whole mesh
      walkDir: new THREE.Vector2(randFloat(-1, 1), randFloat(-1, 1)).normalize()
    };

    // Place on sidewalk
    const sw = randChoice(sidewalks);
    let x, z;
    if (sw.type === 'h') {
      x = randFloat(-CITY_EXTENT/2, CITY_EXTENT/2);
      z = sw.y;
      ped.userData.walkDir.set(randChoice([-1, 1]), 0);
    } else {
      x = sw.x;
      z = randFloat(-CITY_EXTENT/2, CITY_EXTENT/2);
      ped.userData.walkDir.set(0, randChoice([-1, 1]));
    }

    ped.position.set(x, 0, z);
    ped.rotation.y = Math.atan2(ped.userData.walkDir.x, ped.userData.walkDir.z);
    pedGroup.add(ped);
    pedestrianMeshes.push(ped);
  }

  return pedGroup;
}

// ============================================================================
// Animation update functions
// ============================================================================
function updateCars(delta) {
  const bounds = CITY_EXTENT / 2 + 20;
  for (const car of carMeshes) {
    const ud = car.userData;
    const speed = ud.speed * delta;

    if (ud.roadType === 'h') {
      car.position.x += ud.dir * speed;
      if (ud.dir === 1 && car.position.x > bounds) car.position.x = -bounds;
      else if (ud.dir === -1 && car.position.x < -bounds) car.position.x = bounds;
      car.position.z = ud.roadCoord + ud.laneOffset;
    } else {
      car.position.z += ud.dir * speed;
      if (ud.dir === 1 && car.position.z > bounds) car.position.z = -bounds;
      else if (ud.dir === -1 && car.position.z < -bounds) car.position.z = bounds;
      car.position.x = ud.roadCoord + ud.laneOffset;
    }
  }
}

function updatePedestrians(delta) {
  const bounds = CITY_EXTENT / 2 + 10;
  for (const ped of pedestrianMeshes) {
    const ud = ped.userData;
    const speed = ud.speed * delta;

    ped.position.x += ud.walkDir.x * speed;
    ped.position.z += ud.walkDir.y * speed;

    if (ped.position.x > bounds) ped.position.x = -bounds;
    if (ped.position.x < -bounds) ped.position.x = bounds;
    if (ped.position.z > bounds) ped.position.z = -bounds;
    if (ped.position.z < -bounds) ped.position.z = bounds;

    // Simple bob animation on whole mesh
    ud.phase += delta * 8;
    const bob = Math.sin(ud.phase) * 0.05;
    ped.position.y = Math.abs(bob) * 0.5;
    // Slight rotation for gait feel
    ped.rotation.x = Math.sin(ud.phase) * 0.02;
  }
}

// ============================================================================
// Main initialization
// ============================================================================
function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 50, 300);

  const canvas = document.getElementById('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const aspect = window.innerWidth / window.innerHeight;
  camera = new THREE.PerspectiveCamera(65, aspect, 0.1, 500);
  camera.position.set(0, 1.6, -1);
  camera.lookAt(0, 1.4, 10);

  const room = createRoom();
  scene.add(room);

  const city = createCity();
  scene.add(city);

  const carGroup = createCars(city);
  scene.add(carGroup);

  const pedGroup = createPedestrians(city);
  scene.add(pedGroup);

  const hemiLight = new THREE.HemisphereLight(0xffffee, 0x444466, 0.8);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffffee, 2.5);
  sunLight.position.set(100, 150, 50);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 400;
  sunLight.shadow.camera.left = -200;
  sunLight.shadow.camera.right = 200;
  sunLight.shadow.camera.top = 200;
  sunLight.shadow.camera.bottom = -200;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);

  const ambient = new THREE.AmbientLight(0x6688aa, 0.3);
  scene.add(ambient);

  // Ground plane covering room footprint and extending outward (prevents void under room)
  const groundGeo = new THREE.PlaneGeometry(CITY_EXTENT, CITY_EXTENT);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x444444, roughness: 1.0 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01; // just below room floor
  ground.receiveShadow = true;
  scene.add(ground);

  window.addEventListener('resize', onResize);

  // Camera parameters for smooth motion
  const CAMERA_DISTANCE_FROM_WINDOW = 1.3; // meters from window plane
  const CAMERA_HEIGHT = 0.7; // slightly below sill height (0.8)
  const CAMERA_FOV = 68;
  const cameraBaseZ = WINDOW_PLANE_Z - CAMERA_DISTANCE_FROM_WINDOW;
  
  // Target point for camera to look at (center of window, slightly outward)
  const lookTarget = new THREE.Vector3(0, WINDOW_BOTTOM + WINDOW_HEIGHT / 2, WINDOW_PLANE_Z + 50);
  
  // Camera motion parameters
  const PAN_AMPLITUDE = THREE.MathUtils.degToRad(3); // ±3 degrees
  const TILT_AMPLITUDE = THREE.MathUtils.degToRad(2); // ±2 degrees
  const PAN_PERIOD = 12.0; // seconds
  const TILT_PERIOD = 9.0; // seconds
  const DRIFT_AMPLITUDE = 0.08; // meters
  const DRIFT_PERIOD_X = 15.0;
  const DRIFT_PERIOD_Y = 11.0;
  const DRIFT_PERIOD_Z = 13.0;

  const aspect = window.innerWidth / window.innerHeight;
  camera = new THREE.PerspectiveCamera(CAMERA_FOV, aspect, 0.1, 500);
  camera.position.set(0, CAMERA_HEIGHT, cameraBaseZ);
  camera.lookAt(lookTarget);

  const room = createRoom();
  scene.add(room);

  const city = createCity();
  scene.add(city);

  const carGroup = createCars(city);
  scene.add(carGroup);

  const pedGroup = createPedestrians(city);
  scene.add(pedGroup);

  const hemiLight = new THREE.HemisphereLight(0xffffee, 0x444466, 0.8);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffffee, 2.5);
  sunLight.position.set(100, 150, 50);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 400;
  sunLight.shadow.camera.left = -200;
  sunLight.shadow.camera.right = 200;
  sunLight.shadow.camera.top = 200;
  sunLight.shadow.camera.bottom = -200;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);

  let lastTime = performance.now();
  function animate(time) {
    const delta = (time - lastTime) / 1000;
    lastTime = time;

    updateCars(delta);
    updatePedestrians(delta);

    // Smooth camera motion: sinusoidal look-around + slight positional drift
    const t = time * 0.001; // seconds
    
    // Pan (yaw) and tilt (pitch) oscillations
    const panAngle = Math.sin(t * (2 * Math.PI / PAN_PERIOD)) * PAN_AMPLITUDE;
    const tiltAngle = Math.cos(t * (2 * Math.PI / TILT_PERIOD)) * TILT_AMPLITUDE;
    
    // Positional drift
    const driftX = Math.sin(t * (2 * Math.PI / DRIFT_PERIOD_X)) * DRIFT_AMPLITUDE;
    const driftY = Math.cos(t * (2 * Math.PI / DRIFT_PERIOD_Y)) * DRIFT_AMPLITUDE * 0.5;
    const driftZ = Math.sin(t * (2 * Math.PI / DRIFT_PERIOD_Z)) * DRIFT_AMPLITUDE * 0.3;
    
    // Update camera position with drift
    camera.position.x = driftX;
    camera.position.y = CAMERA_HEIGHT + driftY;
    camera.position.z = cameraBaseZ + driftZ;
    
    // Compute look-at target with pan/tilt
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), panAngle);
    forward.applyAxisAngle(new THREE.Vector3(1, 0, 0), -tiltAngle);
    const target = new THREE.Vector3().copy(camera.position).add(forward.multiplyScalar(100));
    target.y += tiltAngle * 50; // slight vertical offset for tilt feel
    camera.lookAt(target);

    renderer.render(scene, camera);

    if (window.__scene) {
      window.__scene.drawCalls = renderer.info.render.calls;
    }

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);

  window.__scene = {
    seed: SEED,
    buildingCount,
    carCount,
    personCount,
    drawCalls: 0,
    clearanceM: KEEP_OUT_DISTANCE,
    fov: CAMERA_FOV,
    cameraDistanceToWindow: CAMERA_DISTANCE_FROM_WINDOW
  };
  window.__stats = () => ({
    seed: SEED,
    buildingCount,
    carCount,
    personCount,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    points: renderer.info.render.points,
    lines: renderer.info.render.lines
  });
  window.__ready = true;

  document.getElementById('seed-value').textContent = SEED;
  document.getElementById('building-count').textContent = buildingCount;
  document.getElementById('car-count').textContent = carCount;
  document.getElementById('person-count').textContent = personCount;

  console.log('Window City View initialized');
  console.log('Seed:', SEED);
  console.log('Buildings:', buildingCount, 'Cars:', carCount, 'People:', personCount);
}

function onResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

init();
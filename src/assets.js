// ============================================================================
// ASSETS REGISTRY — Pre-created asset definitions, shared by main.js and
// assets.html. All randomness in the app flows from the seeded RNG in main.js;
// this module is pure data + pure builder functions (no RNG of its own, so
// asset shapes are fully deterministic per type id). Texture builders accept an
// optional rng so the scene can keep its seeded reproducibility while the
// gallery stays deterministic.
// ============================================================================
import * as THREE from 'three';

export const ASSETS = {
  CAR_TYPES: [
    {
      id: 'sedan', name: 'Sedan', length: [4.2, 4.8], width: [1.7, 1.9], height: [1.3, 1.5],
      cabinRatio: 0.55, cabinHeightRatio: 0.6, wheelRadius: 0.32, wheelWidth: 0.22,
      bodyStyle: 'sedan', roofRatio: 0.62, roofOffset: -0.03, hoodRatio: 0.28, trunkRatio: 0.2,
      mirrors: true, colorPalettes: ['monochrome', 'warm', 'dark', 'vivid']
    },
    {
      id: 'suv', name: 'SUV', length: [4.5, 5.0], width: [1.8, 2.0], height: [1.5, 1.8],
      cabinRatio: 0.6, cabinHeightRatio: 0.7, wheelRadius: 0.37, wheelWidth: 0.25,
      bodyStyle: 'suv', roofRatio: 0.84, roofOffset: -0.02, hoodRatio: 0.26, trunkRatio: 0.08,
      mirrors: true, roofRack: true, colorPalettes: ['monochrome', 'warm', 'dark', 'vivid']
    },
    {
      id: 'hatchback', name: 'Hatchback', length: [3.8, 4.3], width: [1.6, 1.8], height: [1.35, 1.5],
      cabinRatio: 0.5, cabinHeightRatio: 0.65, wheelRadius: 0.31, wheelWidth: 0.2,
      bodyStyle: 'hatchback', roofRatio: 0.8, roofOffset: -0.04, hoodRatio: 0.25, trunkRatio: 0.02,
      mirrors: true, colorPalettes: ['monochrome', 'warm', 'dark', 'vivid']
    },
    {
      id: 'coupe', name: 'Coupe', length: [4.0, 4.6], width: [1.7, 1.9], height: [1.2, 1.4],
      cabinRatio: 0.45, cabinHeightRatio: 0.55, wheelRadius: 0.32, wheelWidth: 0.22,
      bodyStyle: 'coupe', roofRatio: 0.5, roofOffset: -0.09, hoodRatio: 0.33, trunkRatio: 0.22,
      mirrors: true, spoiler: true, colorPalettes: ['monochrome', 'warm', 'dark', 'vivid']
    },
    {
      id: 'van', name: 'Van', length: [4.8, 5.5], width: [1.9, 2.1], height: [1.8, 2.1],
      cabinRatio: 0.7, cabinHeightRatio: 0.75, wheelRadius: 0.37, wheelWidth: 0.25,
      bodyStyle: 'van', roofRatio: 0.94, roofOffset: 0.02, hoodRatio: 0.2, trunkRatio: 0.02,
      mirrors: true, colorPalettes: ['monochrome', 'warm', 'dark', 'vivid']
    },
    {
      id: 'taxi', name: 'Taxi', length: [4.2, 4.8], width: [1.7, 1.9], height: [1.3, 1.5],
      cabinRatio: 0.55, cabinHeightRatio: 0.6, wheelRadius: 0.32, wheelWidth: 0.22,
      bodyStyle: 'sedan', roofRatio: 0.62, roofOffset: -0.03, hoodRatio: 0.28, trunkRatio: 0.2,
      mirrors: true, taxiSign: true, colorPalettes: ['taxi']
    },
    {
      id: 'small_truck', name: 'Small Truck', length: [5.0, 5.8], width: [2.0, 2.2], height: [2.0, 2.4],
      cabinRatio: 0.4, cabinHeightRatio: 0.6, wheelRadius: 0.4, wheelWidth: 0.3,
      bodyStyle: 'truck', roofRatio: 0.9, roofOffset: 0.0, hoodRatio: 0.24, trunkRatio: 0.02,
      mirrors: true, cargo: true, colorPalettes: ['commercial']
    }
  ],
  PEDESTRIAN_TYPES: [
    {
      id: 'adult', name: 'Adult', height: 1.75, bodyRatio: 0.65, speed: [0.9, 1.5], scale: 1.0,
      accessory: 'bag', accessoryColor: 0x6b4a2f, bulk: 1.0, posture: 0,
      variations: ['business', 'casual', 'winter']
    },
    {
      id: 'child', name: 'Child', height: 1.25, bodyRatio: 0.55, speed: [0.6, 1.1], scale: 0.7,
      accessory: 'backpack', accessoryColor: 0x3a6ea8, bulk: 0.96, posture: 0,
      variations: ['casual', 'school']
    },
    {
      id: 'elderly', name: 'Elderly', height: 1.65, bodyRatio: 0.6, speed: [0.5, 0.9], scale: 0.95,
      accessory: 'cane', accessoryColor: 0x5a3a22, bulk: 1.04, posture: 0.1,
      variations: ['casual', 'walker']
    },
    {
      id: 'worker', name: 'Worker', height: 1.8, bodyRatio: 0.62, speed: [1.0, 1.4], scale: 1.05,
      accessory: 'vest', accessoryColor: 0xff7a1a, bulk: 1.03, posture: 0,
      variations: ['construction', 'delivery', 'maintenance']
    }
  ],
  BUILDING_STYLES: [
    {
      id: 'residential', name: 'Residential', facadeVariants: [0, 4],
      heightRange: [12, 60], roofDetailProb: 0.55, roofDetailType: 1,
      tintHueRange: [8, 40], tintSatRange: [0.04, 0.14],
      baseBand: 'residential', baseHeight: 3.4, balconies: true, glass: false
    },
    {
      id: 'office_tower', name: 'Office Tower', facadeVariants: [1, 2, 7],
      heightRange: [50, 120], roofDetailProb: 0.92, roofDetailType: 4,
      tintHueRange: [190, 230], tintSatRange: [0.02, 0.1],
      baseBand: 'office', baseHeight: 5.0, crown: true, glass: true
    },
    {
      id: 'shopfront', name: 'Shopfront', facadeVariants: [5],
      heightRange: [8, 20], roofDetailProb: 0.6, roofDetailType: 3,
      tintHueRange: [18, 55], tintSatRange: [0.08, 0.2],
      baseBand: 'shopfront', baseHeight: 4.2, awnings: true, glass: false
    },
    {
      id: 'mixed_use', name: 'Mixed Use', facadeVariants: [3, 6],
      heightRange: [20, 80], roofDetailProb: 0.68, roofDetailType: 5,
      tintHueRange: [0, 360], tintSatRange: [0.03, 0.14],
      baseBand: 'mixed', baseHeight: 4.5, awnings: true, glass: false
    }
  ],
  STREET_FURNITURE: [
    { id: 'bench', name: 'Bench', type: 'bench', height: 0.45, width: 1.5, depth: 0.5, color: 0x5a4a3a },
    { id: 'trash_bin', name: 'Trash Bin', type: 'cylinder', height: 1.0, radius: 0.25, color: 0x3a3a3a },
    { id: 'street_tree', name: 'Street Tree', type: 'tree', trunkHeight: 2.5, trunkRadius: 0.15, canopyRadius: 1.8, canopyHeight: 3, trunkColor: 0x5a4a3a, canopyColor: 0x2d5a27 },
    { id: 'planter', name: 'Planter', type: 'box', height: 0.8, width: 1.2, depth: 1.2, color: 0x8b7355 },
    { id: 'bike_rack', name: 'Bike Rack', type: 'rack', height: 0.8, width: 2.0, depth: 0.4, color: 0x3a3a3a },
    { id: 'newsstand', name: 'Newsstand', type: 'box', height: 2.2, width: 1.5, depth: 0.8, color: 0x6b4423 },
    { id: 'mailbox', name: 'Mailbox', type: 'box', height: 1.1, width: 0.4, depth: 0.35, color: 0x0033aa }
  ]
};

export const FACADE_TEXTURE_VARIANTS = 8;
export const FACADE_TILE_WIDTH = 256;
export const FACADE_TILE_HEIGHT = 320;
// World-space size covered by one facade tile (2 window bays × 2 floors).
export const FACADE_TILE_WORLD_W = 6.0;
export const FACADE_TILE_WORLD_H = 6.4;

// ---------------------------------------------------------------------------
// Small deterministic helpers
// ---------------------------------------------------------------------------
function rngValue(rng) { return rng ? rng() : Math.random(); }
function rngRange(rng, min, max) { return min + rngValue(rng) * (max - min); }
function rngInt(rng, min, max) { return Math.floor(rngValue(rng) * (max - min + 1)) + min; }
function pick(rng, arr) { return arr[rngInt(rng, 0, arr.length - 1)]; }

// ---------------------------------------------------------------------------
// Geometry merge (position + normal + uv + optional color, indexed)
// With useGroups, each input geometry becomes exactly one material group
// (materialIndex = input index), so callers can map groups to a material list.
// ---------------------------------------------------------------------------
export function mergeGeometries(geometries, useGroups = false) {
  const usable = geometries.filter((g) => g && g.attributes && g.attributes.position);
  if (usable.length === 0) return new THREE.BufferGeometry();
  if (usable.length === 1 && !useGroups) return usable[0];

  const hasColor = usable.some((g) => g.attributes.color);
  const attributeNames = ['position', 'normal', 'uv'];
  if (hasColor) attributeNames.push('color');
  const allIndexed = usable.every((g) => g.index !== null);
  const merged = new THREE.BufferGeometry();
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of usable) {
    totalVerts += g.attributes.position.count;
    if (allIndexed) totalIndices += g.index.count;
  }

  for (const name of attributeNames) {
    const template = usable.find((g) => g.attributes[name]);
    const itemSize = template ? template.attributes[name].itemSize : (name === 'uv' ? 2 : 3);
    const array = new Float32Array(totalVerts * itemSize);
    let vertexOffset = 0;
    for (const g of usable) {
      const attr = g.attributes[name];
      if (attr) array.set(attr.array, vertexOffset * itemSize);
      vertexOffset += g.attributes.position.count;
    }
    merged.setAttribute(name, new THREE.BufferAttribute(array, itemSize));
  }

  if (allIndexed) {
    const indices = [];
    let vertexOffset = 0;
    for (const g of usable) {
      for (const i of g.index.array) indices.push(i + vertexOffset);
      vertexOffset += g.attributes.position.count;
    }
    merged.setIndex(indices.length > 65535
      ? new THREE.Uint32BufferAttribute(indices, 1)
      : new THREE.Uint16BufferAttribute(indices, 1));
  }

  if (useGroups) {
    let start = 0;
    for (let i = 0; i < usable.length; i++) {
      const g = usable[i];
      const count = allIndexed ? g.index.count : g.attributes.position.count;
      merged.addGroup(start, count, i);
      start += count;
    }
  }

  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

function addVertexColor(geometry, color) {
  const c = color instanceof THREE.Color ? color : new THREE.Color(color);
  const count = geometry.attributes.position.count;
  const array = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    array[i * 3] = c.r;
    array[i * 3 + 1] = c.g;
    array[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(array, 3));
  return geometry;
}

// A box whose top face is narrower/shorter than its bottom face. Used for car
// greenhouses so windshields and rear windows actually slope.
function trapezoidPrism(bottomW, bottomL, topW, topL, height, topOffsetZ = 0) {
  const bw = bottomW / 2, bl = bottomL / 2, tw = topW / 2, tl = topL / 2;
  const positions = new Float32Array([
    -bw, 0, -bl, bw, 0, -bl, bw, 0, bl, -bw, 0, bl,
    -tw, height, -tl + topOffsetZ, tw, height, -tl + topOffsetZ,
    tw, height, tl + topOffsetZ, -tw, height, tl + topOffsetZ
  ]);
  const indices = [
    0, 1, 2, 0, 2, 3,       // bottom
    4, 6, 5, 4, 7, 6,       // top
    3, 2, 6, 3, 6, 7,       // front (+Z)
    1, 0, 4, 1, 4, 5,       // back (-Z)
    2, 1, 5, 2, 5, 6,       // right (+X)
    0, 3, 7, 0, 7, 4        // left (-X)
  ];
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1
  ]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// ---------------------------------------------------------------------------
// Canvas texture helpers
// ---------------------------------------------------------------------------
function canvas2d(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

function finishTexture(canvas, { repeat = true, anisotropy = 4 } = {}) {
  const texture = new THREE.CanvasTexture(canvas);
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
  }
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

// A soft radial blob used as a contact shadow under vehicles/pedestrians.
let shadowTextureCache = null;
export function getShadowTexture() {
  if (shadowTextureCache) return shadowTextureCache;
  const { canvas, ctx } = canvas2d(128, 128);
  const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(0,0,0,0.72)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  shadowTextureCache = finishTexture(canvas, { repeat: false });
  return shadowTextureCache;
}

// ---------------------------------------------------------------------------
// Facade textures. Eight architectural families, each drawn as a 2×2 tile of
// 256×320 cells so window rhythm, masonry and lit-window variation repeat at a
// believable scale instead of one giant window per building.
// ---------------------------------------------------------------------------
const FACADE_PALETTES = [
  { wall: '#8a5a44', wall2: '#7a4e3a', trim: '#c8b8a0', glass: '#1b2733', style: 'brick' },
  { wall: '#8d8f8c', wall2: '#7c7e7b', trim: '#b8bab6', glass: '#1a2730', style: 'concrete' },
  { wall: '#2c4352', wall2: '#243a48', trim: '#a9c0cc', glass: '#182833', style: 'glass' },
  { wall: '#b08a64', wall2: '#9a7654', trim: '#e0cfb4', glass: '#1c2630', style: 'stone' },
  { wall: '#6e4a3a', wall2: '#5e3e30', trim: '#c0a88c', glass: '#1a222c', style: 'brownstone' },
  { wall: '#9a6a4a', wall2: '#87593d', trim: '#e2c9a4', glass: '#1b2630', style: 'shopfront' },
  { wall: '#6a7378', wall2: '#5b6469', trim: '#c4ccce', glass: '#1b2a35', style: 'modern' },
  { wall: '#c2b49a', wall2: '#ae9f84', trim: '#f0e6d0', glass: '#1c2832', style: 'deco' }
];

const LIT_WINDOW_COLORS = [
  ['#d9b57c', '#bf965e'],
  ['#e8cfa4', '#c9a06a'],
  ['#b9cfe2', '#8aa4c0'],
  ['#d4c2a2', '#b09874']
];

function drawBrickCourses(ctx, x, y, w, h, palette, rng) {
  ctx.strokeStyle = 'rgba(40,24,18,0.28)';
  ctx.lineWidth = 1.4;
  for (let course = 0; course <= h; course += 16) {
    ctx.beginPath();
    ctx.moveTo(x, y + course);
    ctx.lineTo(x + w, y + course);
    ctx.stroke();
    const offset = (course / 16) % 2 ? 0 : 18;
    for (let joint = offset; joint < w; joint += 36) {
      ctx.beginPath();
      ctx.moveTo(x + joint, y + course - 16);
      ctx.lineTo(x + joint, y + course);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(${rngInt(rng, 30, 90)},${rngInt(rng, 18, 50)},${rngInt(rng, 12, 40)},${rngRange(rng, 0.02, 0.08)})`;
    ctx.fillRect(x + rngValue(rng) * w, y + rngValue(rng) * h, rngInt(rng, 2, 10), rngInt(rng, 1, 4));
  }
}

function drawStoneBlocks(ctx, x, y, w, h, palette, rng) {
  ctx.strokeStyle = 'rgba(60,48,34,0.24)';
  ctx.lineWidth = 1.5;
  for (let course = 0; course <= h; course += 24) {
    ctx.beginPath();
    ctx.moveTo(x, y + course);
    ctx.lineTo(x + w, y + course);
    ctx.stroke();
    const offset = (course / 24) % 2 ? 0 : 32;
    for (let joint = offset; joint < w; joint += 64) {
      ctx.beginPath();
      ctx.moveTo(x + joint, y + course - 24);
      ctx.lineTo(x + joint, y + course);
      ctx.stroke();
    }
  }
}

function drawWindow(ctx, ectx, x, y, w, h, rng, opts = {}) {
  const { lit = rngValue(rng) < 0.22, glassColor = '#182630', frameColor = 'rgba(12,17,20,0.78)', sill = true } = opts;
  const litSet = pick(rng, LIT_WINDOW_COLORS);
  const glass = ctx.createLinearGradient(x, y, x + w, y + h);
  if (lit) {
    glass.addColorStop(0, litSet[1]);
    glass.addColorStop(0.45, litSet[0]);
    glass.addColorStop(1, litSet[1]);
  } else {
    glass.addColorStop(0, '#0d151c');
    glass.addColorStop(0.5, glassColor);
    glass.addColorStop(1, '#25343b');
  }
  ctx.fillStyle = frameColor;
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = glass;
  ctx.fillRect(x, y, w, h);
  // Glass sheen
  ctx.fillStyle = lit ? 'rgba(255,255,255,0.14)' : 'rgba(190,210,220,0.1)';
  ctx.fillRect(x + w * 0.1, y, Math.max(2, w * 0.06), h);
  // A few windows show blinds or curtains
  if (!lit && rngValue(rng) < 0.25) {
    ctx.fillStyle = 'rgba(210,200,180,0.18)';
    ctx.fillRect(x + 2, y + 2, w - 4, h * rngRange(rng, 0.18, 0.55));
  }
  if (sill) {
    ctx.fillStyle = 'rgba(196,182,158,0.75)';
    ctx.fillRect(x - 5, y + h + 3, w + 10, 4);
  }
  if (lit) {
    ectx.fillStyle = litSet[0];
    ectx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ectx.fillStyle = litSet[1];
    ectx.fillRect(x + w * 0.14, y + 2, Math.max(2, w * 0.05), h - 4);
  }
}

export function makeFacadeTexture(variant, rng = null) {
  const style = ((variant % FACADE_TEXTURE_VARIANTS) + FACADE_TEXTURE_VARIANTS) % FACADE_TEXTURE_VARIANTS;
  const palette = FACADE_PALETTES[style];
  const { canvas, ctx } = canvas2d(FACADE_TILE_WIDTH * 2, FACADE_TILE_HEIGHT * 2);
  const { canvas: ecanvas, ctx: ectx } = canvas2d(FACADE_TILE_WIDTH * 2, FACADE_TILE_HEIGHT * 2);
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, ecanvas.width, ecanvas.height);

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const x = col * FACADE_TILE_WIDTH;
      const y = row * FACADE_TILE_HEIGHT;
      const shade = rngRange(rng, -7, 7);
      ctx.fillStyle = palette.wall;
      ctx.fillRect(x, y, FACADE_TILE_WIDTH, FACADE_TILE_HEIGHT);
      ctx.fillStyle = `rgba(0,0,0,${rngRange(rng, 0.02, 0.08)})`;
      ctx.fillRect(x, y, FACADE_TILE_WIDTH, FACADE_TILE_HEIGHT);

      if (palette.style === 'brick' || palette.style === 'brownstone' || palette.style === 'shopfront') {
        drawBrickCourses(ctx, x, y, FACADE_TILE_WIDTH, FACADE_TILE_HEIGHT, palette, rng);
      } else if (palette.style === 'stone' || palette.style === 'deco') {
        drawStoneBlocks(ctx, x, y, FACADE_TILE_WIDTH, FACADE_TILE_HEIGHT, palette, rng);
      } else if (palette.style === 'concrete') {
        ctx.strokeStyle = 'rgba(45,52,56,0.24)';
        ctx.lineWidth = 2;
        for (let px = 0; px <= FACADE_TILE_WIDTH; px += 64) {
          ctx.beginPath(); ctx.moveTo(x + px, y); ctx.lineTo(x + px, y + FACADE_TILE_HEIGHT); ctx.stroke();
        }
        for (let py = 0; py <= FACADE_TILE_HEIGHT; py += 80) {
          ctx.beginPath(); ctx.moveTo(x, y + py); ctx.lineTo(x + FACADE_TILE_WIDTH, y + py); ctx.stroke();
        }
      } else if (palette.style === 'glass') {
        const sheen = ctx.createLinearGradient(x, y, x + FACADE_TILE_WIDTH, y + FACADE_TILE_HEIGHT);
        sheen.addColorStop(0, 'rgba(120,160,185,0.18)');
        sheen.addColorStop(0.5, 'rgba(35,58,72,0.12)');
        sheen.addColorStop(1, 'rgba(150,185,205,0.16)');
        ctx.fillStyle = sheen;
        ctx.fillRect(x, y, FACADE_TILE_WIDTH, FACADE_TILE_HEIGHT);
      } else if (palette.style === 'modern') {
        ctx.fillStyle = 'rgba(30,38,42,0.2)';
        ctx.fillRect(x, y, FACADE_TILE_WIDTH, 26);
        ctx.fillRect(x, y + FACADE_TILE_HEIGHT - 26, FACADE_TILE_WIDTH, 26);
        ctx.fillStyle = 'rgba(210,220,222,0.1)';
        ctx.fillRect(x + 18, y, 10, FACADE_TILE_HEIGHT);
        ctx.fillRect(x + FACADE_TILE_WIDTH - 28, y, 10, FACADE_TILE_HEIGHT);
      }

      if (palette.style === 'glass') {
        // Curtain wall: a dense grid of glazed cells with thin mullions.
        const cellW = 54, cellH = 68, gap = 8;
        for (let gy = 10; gy < FACADE_TILE_HEIGHT - 10; gy += cellH + gap) {
          for (let gx = 10; gx < FACADE_TILE_WIDTH - 10; gx += cellW + gap) {
            drawWindow(ctx, ectx, x + gx, y + gy, cellW, cellH, rng, {
              glassColor: palette.glass, frameColor: 'rgba(120,145,158,0.55)', sill: false
            });
          }
        }
        ctx.fillStyle = 'rgba(190,212,220,0.42)';
        for (let px = 0; px <= FACADE_TILE_WIDTH; px += 62) ctx.fillRect(x + px, y, 3, FACADE_TILE_HEIGHT);
        for (let py = 0; py <= FACADE_TILE_HEIGHT; py += 76) ctx.fillRect(x, y + py, FACADE_TILE_WIDTH, 3);
      } else if (palette.style === 'concrete' || palette.style === 'modern') {
        // Ribbon windows: one wide glazed band per floor with mullions.
        for (const bandY of [28, 174]) {
          const bandX = 22, bandW = FACADE_TILE_WIDTH - 44, bandH = 82;
          drawWindow(ctx, ectx, x + bandX, y + bandY, bandW, bandH, rng, {
            glassColor: palette.glass, frameColor: 'rgba(40,48,52,0.8)', sill: false
          });
          ctx.fillStyle = 'rgba(210,218,220,0.5)';
          for (let mx = bandX + 54; mx < bandX + bandW; mx += 54) {
            ctx.fillRect(x + mx, y + bandY, 3, bandH);
          }
        }
        ctx.fillStyle = 'rgba(220,222,218,0.16)';
        ctx.fillRect(x, y + 124, FACADE_TILE_WIDTH, 6);
        ctx.fillRect(x, y + 270, FACADE_TILE_WIDTH, 6);
      } else if (palette.style === 'deco') {
        // Vertical fins with narrow paired windows.
        ctx.fillStyle = 'rgba(245,236,216,0.4)';
        for (let px = 16; px < FACADE_TILE_WIDTH; px += 64) ctx.fillRect(x + px, y, 8, FACADE_TILE_HEIGHT);
        for (let gy = 22; gy < FACADE_TILE_HEIGHT - 20; gy += 74) {
          for (let gx = 30; gx < FACADE_TILE_WIDTH - 40; gx += 64) {
            drawWindow(ctx, ectx, x + gx, y + gy, 36, 54, rng, {
              glassColor: palette.glass, frameColor: 'rgba(90,78,58,0.7)', sill: false
            });
          }
        }
      } else {
        // Punched windows: two bays × two floors per tile.
        const bays = [30, 156];
        const floors = [26, 172];
        for (const wy of floors) {
          const winH = palette.style === 'shopfront' ? 80 : 92;
          for (const wx of bays) {
            const w = palette.style === 'shopfront' ? 64 : 70;
            drawWindow(ctx, ectx, x + wx, y + wy, w, winH, rng, { glassColor: palette.glass });
            // Lintel / keystone
            ctx.fillStyle = palette.trim;
            ctx.fillRect(x + wx - 7, y + wy - 10, w + 14, 5);
          }
          // Floor band
          ctx.fillStyle = 'rgba(0,0,0,0.1)';
          ctx.fillRect(x, y + wy + winH + 14, FACADE_TILE_WIDTH, 4);
        }
        if (palette.style === 'shopfront') {
          ctx.fillStyle = 'rgba(255,224,160,0.85)';
          ctx.fillRect(x + 18, y + 292, FACADE_TILE_WIDTH - 36, 12);
          ctx.fillStyle = 'rgba(120,40,30,0.9)';
          ctx.fillRect(x + 18, y + 306, FACADE_TILE_WIDTH - 36, 6);
        }
        if (palette.style === 'brownstone') {
          // Fire-escape hint between the bays.
          ctx.strokeStyle = 'rgba(30,24,20,0.5)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 126, y + 50, 12, 220);
          for (let sy = 60; sy < 270; sy += 32) {
            ctx.beginPath(); ctx.moveTo(x + 118, y + sy); ctx.lineTo(x + 146, y + sy); ctx.stroke();
          }
        }
      }

      // Ground-level shadow line at the bottom of each tile keeps repeats grounded.
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, y + FACADE_TILE_HEIGHT - 10, FACADE_TILE_WIDTH, 10);
      // Slight per-tile tone shift so adjacent tiles are not identical.
      ctx.fillStyle = `rgba(255,255,255,${Math.max(0, shade) / 300})`;
      ctx.fillRect(x, y, FACADE_TILE_WIDTH, FACADE_TILE_HEIGHT);
    }
  }

  // Fine grain over the whole atlas.
  for (let i = 0; i < 2600; i++) {
    const shade = rngValue(rng) > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${rngRange(rng, 0.012, 0.045)})`;
    ctx.fillRect(rngValue(rng) * canvas.width, rngValue(rng) * canvas.height, 1, 1);
  }

  return { map: finishTexture(canvas), emissiveMap: finishTexture(ecanvas) };
}

// ---------------------------------------------------------------------------
// Ground-floor band textures: storefronts, lobbies and stoops. These are
// mapped to a separate instanced band around each building base so the street
// level reads as occupied rather than as another slice of facade.
// ---------------------------------------------------------------------------
const BASE_PALETTES = {
  shopfront: { stone: '#4a3a30', trim: '#c9a06a', light: '#ffcf87', accent: '#8a2f26', door: '#2a1c16' },
  mixed: { stone: '#4e4a44', trim: '#b9b09e', light: '#ffd79a', accent: '#5a4a3a', door: '#241e1a' },
  office: { stone: '#3c4144', trim: '#9fa8aa', light: '#dfe9f0', accent: '#4a555a', door: '#1c2428' },
  residential: { stone: '#4a3c32', trim: '#b8a288', light: '#ffd6a0', accent: '#6a4a38', door: '#241812' }
};

export function makeBaseBandTexture(kind, rng = null) {
  const palette = BASE_PALETTES[kind] || BASE_PALETTES.mixed;
  const { canvas, ctx } = canvas2d(512, 128);
  const { canvas: ecanvas, ctx: ectx } = canvas2d(512, 128);
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = palette.stone;
  ctx.fillRect(0, 0, 512, 128);
  // Stone courses
  ctx.strokeStyle = 'rgba(0,0,0,0.24)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y < 128; y += 22) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    for (let x = (y / 22) % 2 ? 0 : 28; x < 512; x += 56) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 22); ctx.stroke();
    }
  }
  // Storefront bays
  const bays = kind === 'shopfront' ? [18, 140, 262, 384] : [24, 152, 280, 408];
  for (let i = 0; i < bays.length; i++) {
    const x = bays[i];
    const w = i === 1 ? 96 : 78;
    const y = 26;
    const h = 74;
    const glow = ctx.createLinearGradient(x, y, x, y + h);
    glow.addColorStop(0, palette.light);
    glow.addColorStop(0.55, '#d8a86a');
    glow.addColorStop(1, '#7a5a3a');
    ctx.fillStyle = 'rgba(16,12,10,0.9)';
    ctx.fillRect(x - 5, y - 6, w + 10, h + 10);
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, w, h);
    // Interior silhouettes: counters, shelves, a figure or two.
    ctx.fillStyle = 'rgba(50,30,20,0.55)';
    ctx.fillRect(x + 4, y + h - 18, w - 8, 14);
    for (let s = 0; s < 3; s++) {
      ctx.fillStyle = 'rgba(60,38,26,0.45)';
      ctx.fillRect(x + 8 + s * (w / 3), y + 12, 6, h - 34);
    }
    if (rngValue(rng) < 0.55) {
      ctx.fillStyle = 'rgba(30,22,18,0.7)';
      const px = x + rngRange(rng, 12, w - 22);
      ctx.fillRect(px, y + h - 38, 8, 26);
      ctx.beginPath(); ctx.arc(px + 4, y + h - 42, 5, 0, Math.PI * 2); ctx.fill();
    }
    // Mullion
    ctx.fillStyle = 'rgba(20,16,14,0.8)';
    ctx.fillRect(x + w / 2 - 2, y, 4, h);
    // Emissive interior
    ectx.fillStyle = palette.light;
    ectx.fillRect(x + 2, y + 2, w - 4, h - 6);
    ectx.fillStyle = 'rgba(255,244,214,0.8)';
    ectx.fillRect(x + 8, y + 6, Math.max(4, w * 0.08), h - 16);
    // Awning stripe above the bay
    ctx.fillStyle = i % 2 ? palette.accent : palette.trim;
    ctx.fillRect(x - 4, 12, w + 8, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x - 4, 20, w + 8, 3);
  }
  // Doors between bays
  for (const dx of [112, 240, 368]) {
    ctx.fillStyle = palette.door;
    ctx.fillRect(dx, 38, 22, 74);
    ctx.fillStyle = 'rgba(255,210,150,0.35)';
    ctx.fillRect(dx + 4, 44, 14, 12);
  }
  // Sign band
  ctx.fillStyle = 'rgba(18,14,12,0.65)';
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillStyle = palette.trim;
  ctx.fillRect(0, 0, 512, 3);
  return { map: finishTexture(canvas), emissiveMap: finishTexture(ecanvas) };
}

// Distant skyline windows: tiny warm dots on a dark silhouette.
export function makeSkylineTexture(rng = null) {
  const { canvas, ctx } = canvas2d(128, 256);
  ctx.fillStyle = '#1a2430';
  ctx.fillRect(0, 0, 128, 256);
  for (let y = 6; y < 250; y += 10) {
    for (let x = 6; x < 122; x += 12) {
      if (rngValue(rng) < 0.3) {
        ctx.fillStyle = rngValue(rng) < 0.7 ? 'rgba(255,206,140,0.85)' : 'rgba(200,224,255,0.7)';
        ctx.fillRect(x, y, 4, 5);
      }
    }
  }
  return finishTexture(canvas, { repeat: false });
}

// ---------------------------------------------------------------------------
// Car geometry. Shared by the scene and the gallery so a "taxi" looks the same
// in both places. Returns body and parts geometries plus the material keys that
// the parts groups expect, in order.
// ---------------------------------------------------------------------------
export function createCarMaterials() {
  return {
    body: new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.36, metalness: 0.32,
      clearcoat: 0.8, clearcoatRoughness: 0.14
    }),
    window: new THREE.MeshStandardMaterial({
      color: 0x152531, roughness: 0.14, metalness: 0.55
    }),
    wheel: new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.86 }),
    headlight: new THREE.MeshBasicMaterial({ color: 0xfff1c4 }),
    taillight: new THREE.MeshBasicMaterial({ color: 0xff2a1a }),
    shadow: new THREE.MeshBasicMaterial({
      map: getShadowTexture(), transparent: true, opacity: 0.55, depthWrite: false, color: 0xffffff
    }),
    cargo: new THREE.MeshStandardMaterial({ color: 0xd8d8d2, roughness: 0.66, metalness: 0.08 })
  };
}

function carBaseDims(typeDef) {
  return {
    L: (typeDef.length[0] + typeDef.length[1]) / 2,
    W: (typeDef.width[0] + typeDef.width[1]) / 2,
    H: (typeDef.height[0] + typeDef.height[1]) / 2
  };
}

export function buildCarGeometry(typeDef) {
  const { L, W, H } = carBaseDims(typeDef);
  const wheelR = typeDef.wheelRadius;
  const wheelW = typeDef.wheelWidth;
  const cabinH = H * typeDef.cabinHeightRatio;
  const bodyH = H - cabinH;
  const cabinL = L * typeDef.cabinRatio;
  const cabinW = W * 0.84;
  const cabinZ = -L * 0.04;
  const bodyY = wheelR;

  const bodyParts = [];
  const baseBody = new THREE.BoxGeometry(W, bodyH, L);
  baseBody.translate(0, bodyY + bodyH / 2, 0);
  bodyParts.push(baseBody);

  if (typeDef.bodyStyle === 'truck') {
    // Low chassis + forward cab; the cargo box is a separate parts group.
    const chassis = new THREE.BoxGeometry(W * 0.94, 0.42, L);
    chassis.translate(0, bodyY + 0.34, 0);
    bodyParts.push(chassis);
    const cab = new THREE.BoxGeometry(W * 0.96, H * 0.62, L * 0.34);
    cab.translate(0, bodyY + 0.5 + H * 0.31, L / 2 - L * 0.17);
    bodyParts.push(cab);
  } else {
    // Hood and trunk steps give each body style a distinct silhouette.
    const hoodL = L * (typeDef.hoodRatio || 0.25);
    if (hoodL > 0.2) {
      const hood = new THREE.BoxGeometry(W * 0.96, bodyH * 0.38, hoodL);
      hood.translate(0, bodyY + bodyH * 0.72, L / 2 - hoodL / 2);
      bodyParts.push(hood);
    }
    const trunkL = L * (typeDef.trunkRatio || 0.1);
    if (trunkL > 0.2) {
      const trunk = new THREE.BoxGeometry(W * 0.95, bodyH * 0.42, trunkL);
      trunk.translate(0, bodyY + bodyH * 0.7, -L / 2 + trunkL / 2);
      bodyParts.push(trunk);
    }
  }

  // Greenhouse: sloped glass prism with body-coloured roof and pillars.
  const topRatio = typeDef.roofRatio ?? 0.65;
  const roofOffset = (typeDef.roofOffset ?? 0) * L;
  const greenhouse = trapezoidPrism(cabinW, cabinL, cabinW * 0.9, cabinL * topRatio, cabinH, roofOffset);
  greenhouse.translate(0, bodyY + bodyH, cabinZ);
  const roofPanel = new THREE.BoxGeometry(cabinW * 0.92, 0.07, cabinL * topRatio * 0.94);
  roofPanel.translate(0, bodyY + bodyH + cabinH + 0.02, cabinZ + roofOffset);
  const pillarW = 0.07;
  const pillarL = 0.09;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pillar = new THREE.BoxGeometry(pillarW, cabinH, pillarL);
      pillar.translate(sx * (cabinW / 2 - pillarW / 2), bodyY + bodyH + cabinH / 2, cabinZ + sz * (cabinL / 2 - pillarL / 2) + (sz > 0 ? roofOffset * 0.5 : 0));
      bodyParts.push(pillar);
    }
  }
  if (typeDef.mirrors) {
    for (const sx of [-1, 1]) {
      const mirror = new THREE.BoxGeometry(0.1, 0.1, 0.16);
      mirror.translate(sx * (cabinW / 2 + 0.06), bodyY + bodyH + cabinH * 0.42, cabinZ + cabinL * 0.32);
      bodyParts.push(mirror);
    }
  }
  if (typeDef.roofRack) {
    for (const sx of [-1, 1]) {
      const rail = new THREE.BoxGeometry(0.06, 0.05, cabinL * 0.7);
      rail.translate(sx * (cabinW * 0.34), bodyY + bodyH + cabinH + 0.07, cabinZ + roofOffset);
      bodyParts.push(rail);
    }
  }
  if (typeDef.spoiler) {
    const spoiler = new THREE.BoxGeometry(cabinW * 0.9, 0.05, 0.24);
    spoiler.translate(0, bodyY + bodyH + cabinH * 0.55, cabinZ - cabinL * 0.52);
    bodyParts.push(spoiler);
  }

  const bodyGeo = mergeGeometries(bodyParts, false);

  // ---- Parts: glass greenhouse, wheels, lights, shadow, cargo, taxi sign ----
  const partGeos = [];
  const partKeys = [];
  partGeos.push(greenhouse); partKeys.push('window');

  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelXs = [-W / 2 + wheelW * 0.15, W / 2 - wheelW * 0.15];
  const wheelZs = [L / 2 - wheelR * 1.35, -L / 2 + wheelR * 1.35];
  const wheels = [];
  for (const wx of wheelXs) {
    for (const wz of wheelZs) {
      const w = wheelGeo.clone();
      w.translate(wx, wheelR, wz);
      wheels.push(w);
    }
  }
  partGeos.push(mergeGeometries(wheels, false)); partKeys.push('wheel');

  const headlights = [];
  for (const sx of [-1, 1]) {
    const hl = new THREE.BoxGeometry(0.34, 0.13, 0.06);
    hl.translate(sx * W * 0.33, wheelR + bodyH * 0.58, L / 2 + 0.01);
    headlights.push(hl);
  }
  if (typeDef.taxiSign) {
    const sign = new THREE.BoxGeometry(0.5, 0.16, 0.24);
    sign.translate(0, wheelR + bodyH + cabinH + 0.12, cabinZ + roofOffset);
    headlights.push(sign);
  }
  partGeos.push(mergeGeometries(headlights, false)); partKeys.push('headlight');

  const taillights = [];
  for (const sx of [-1, 1]) {
    const tl = new THREE.BoxGeometry(0.38, 0.15, 0.05);
    tl.translate(sx * W * 0.33, wheelR + bodyH * 0.58, -L / 2 - 0.01);
    taillights.push(tl);
  }
  partGeos.push(mergeGeometries(taillights, false)); partKeys.push('taillight');

  const shadow = new THREE.PlaneGeometry(W + 0.55, L + 0.75);
  shadow.rotateX(-Math.PI / 2);
  shadow.translate(0, 0.02, 0);
  partGeos.push(shadow); partKeys.push('shadow');

  if (typeDef.cargo) {
    const cargo = new THREE.BoxGeometry(W * 0.98, H * 0.68, L * 0.56);
    cargo.translate(0, wheelR + 0.55 + H * 0.34, -L / 2 + L * 0.3);
    partGeos.push(cargo); partKeys.push('cargo');
  }

  const partsGeo = mergeGeometries(partGeos, true);
  return { bodyGeo, partsGeo, partKeys, baseDims: { L, W, H } };
}

// ---------------------------------------------------------------------------
// Pedestrian geometry. Legs are separate pivoted geometries so the scene can
// swing them; the torso/arms/head/accessory ride on the body matrix.
// ---------------------------------------------------------------------------
export function createPedestrianMaterials() {
  return {
    clothing: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
    hair: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }),
    leg: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, vertexColors: true }),
    accessory: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, vertexColors: true }),
    shadow: new THREE.MeshBasicMaterial({
      map: getShadowTexture(), transparent: true, opacity: 0.4, depthWrite: false
    })
  };
}

export function buildPedestrianGeometry(typeDef) {
  const height = typeDef.height * typeDef.scale;
  const bodyH = height * typeDef.bodyRatio;
  const legL = height * (1 - typeDef.bodyRatio);
  const bodyW = 0.4 * (height / 1.75);
  const bodyD = 0.25 * (height / 1.75);
  const headR = 0.11 * (height / 1.75);

  const torso = new THREE.BoxGeometry(bodyW, bodyH * 0.55, bodyD);
  torso.translate(0, legL + bodyH * 0.31, 0);
  const hips = new THREE.BoxGeometry(bodyW * 1.08, bodyH * 0.16, bodyD * 0.92);
  hips.translate(0, legL + bodyH * 0.6, 0);
  const armGeo = new THREE.BoxGeometry(bodyW * 0.2, bodyH * 0.48, bodyD * 0.22);
  const arms = [];
  for (const sx of [-1, 1]) {
    const arm = armGeo.clone();
    arm.translate(sx * bodyW * 0.63, legL + bodyH * 0.68, 0);
    arms.push(arm);
  }
  const clothingGeo = mergeGeometries([torso, hips, ...arms], false);

  const headGeo = new THREE.SphereGeometry(headR, 14, 12);
  headGeo.translate(0, legL + bodyH + headR * 0.6, 0);
  const hairGeo = new THREE.SphereGeometry(headR * 1.14, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
  hairGeo.translate(0, legL + bodyH + headR * 0.82, 0);

  // Pivoted legs: hip at the origin, shoe at the bottom. Vertex colours make
  // the shoe dark while the trouser area keeps the instance clothing colour.
  const legW = bodyW * 0.34;
  const legD = bodyD * 0.36;
  const shoeColor = new THREE.Color(0x151515);
  function buildLeg(sx) {
    const leg = new THREE.BoxGeometry(legW, legL, legD);
    leg.translate(0, -legL / 2, 0);
    addVertexColor(leg, 0xffffff);
    const shoe = new THREE.BoxGeometry(legW * 1.15, 0.07, legD * 1.8);
    shoe.translate(0, -legL + 0.035, legD * 0.18);
    addVertexColor(shoe, shoeColor);
    const merged = mergeGeometries([leg, shoe], false);
    merged.translate(sx * bodyW * 0.24, 0, 0);
    return merged;
  }
  const leftLegGeo = buildLeg(-1);
  const rightLegGeo = buildLeg(1);

  // Accessories, vertex-coloured so one material covers vest/hat/bag/cane.
  let accessoryGeo = null;
  if (typeDef.accessory === 'vest') {
    const vest = new THREE.BoxGeometry(bodyW * 1.06, bodyH * 0.4, bodyD * 1.08);
    vest.translate(0, legL + bodyH * 0.4, 0);
    addVertexColor(vest, typeDef.accessoryColor);
    const helmet = new THREE.CylinderGeometry(headR * 1.12, headR * 1.16, headR * 0.7, 12);
    helmet.translate(0, legL + bodyH + headR * 1.22, 0);
    addVertexColor(helmet, 0xffc83a);
    const stripe = new THREE.BoxGeometry(bodyW * 1.08, 0.04, bodyD * 1.1);
    stripe.translate(0, legL + bodyH * 0.42, 0);
    addVertexColor(stripe, 0xf2f2e8);
    accessoryGeo = mergeGeometries([vest, helmet, stripe], false);
  } else if (typeDef.accessory === 'backpack') {
    const pack = new THREE.BoxGeometry(bodyW * 0.72, bodyH * 0.42, bodyD * 0.52);
    pack.translate(0, legL + bodyH * 0.42, -bodyD * 0.72);
    addVertexColor(pack, typeDef.accessoryColor);
    const strap = new THREE.BoxGeometry(bodyW * 0.08, bodyH * 0.36, 0.03);
    strap.translate(-bodyW * 0.24, legL + bodyH * 0.46, -bodyD * 0.52);
    addVertexColor(strap, 0x2a2a2a);
    const strap2 = strap.clone();
    strap2.translate(bodyW * 0.48, 0, 0);
    addVertexColor(strap2, 0x2a2a2a);
    accessoryGeo = mergeGeometries([pack, strap, strap2], false);
  } else if (typeDef.accessory === 'cane') {
    const cane = new THREE.CylinderGeometry(0.018, 0.018, legL * 0.92, 6);
    cane.translate(bodyW * 0.72, legL * 0.46, bodyD * 0.28);
    addVertexColor(cane, typeDef.accessoryColor);
    const handle = new THREE.BoxGeometry(0.1, 0.04, 0.04);
    handle.translate(bodyW * 0.66, legL * 0.92, bodyD * 0.28);
    addVertexColor(handle, typeDef.accessoryColor);
    accessoryGeo = mergeGeometries([cane, handle], false);
  } else {
    const bag = new THREE.BoxGeometry(bodyW * 0.3, bodyH * 0.32, bodyD * 0.5);
    bag.translate(bodyW * 0.66, legL + bodyH * 0.34, bodyD * 0.12);
    addVertexColor(bag, typeDef.accessoryColor);
    const strap = new THREE.BoxGeometry(0.03, bodyH * 0.42, 0.03);
    strap.translate(bodyW * 0.5, legL + bodyH * 0.56, bodyD * 0.12);
    addVertexColor(strap, 0x2a2a2a);
    accessoryGeo = mergeGeometries([bag, strap], false);
  }

  const shadow = new THREE.PlaneGeometry(bodyW * 1.8, bodyD * 2.6);
  shadow.rotateX(-Math.PI / 2);
  shadow.translate(0, 0.015, 0);

  return {
    clothingGeo, skinGeo: headGeo, hairGeo, leftLegGeo, rightLegGeo, accessoryGeo, shadowGeo: shadow,
    base: { height, bodyH, legL, bodyW, bodyD, headR }
  };
}

// ---------------------------------------------------------------------------
// Building detail geometry (base band, awning, balcony, crown, penthouse,
// water tower, parapet). Shared by the scene's instanced detail layers and the
// gallery's building previews.
// ---------------------------------------------------------------------------
export function buildBaseBandGeometry(baseHeight) {
  const geo = new THREE.BoxGeometry(1, baseHeight, 1);
  geo.translate(0, baseHeight / 2, 0);
  return geo;
}

export function buildAwningGeometry(baseHeight, width = 1, depth = 1) {
  const parts = [];
  const protrude = 1.15;
  const thickness = 0.14;
  const drop = 0.32;
  for (const side of [-1, 1]) {
    const front = new THREE.BoxGeometry(width + 0.3, thickness, protrude);
    front.rotateX(side * -0.22);
    front.translate(0, baseHeight - drop, side * (depth / 2 + protrude / 2 - 0.06));
    parts.push(front);
    const back = new THREE.BoxGeometry(width + 0.3, thickness, protrude);
    back.rotateX(side * 0.22);
    back.translate(0, baseHeight - drop, -side * (depth / 2 + protrude / 2 - 0.06));
    parts.push(back);
  }
  for (const side of [-1, 1]) {
    const sideAwning = new THREE.BoxGeometry(protrude, thickness, depth + 0.3);
    sideAwning.rotateZ(side * 0.22);
    sideAwning.translate(side * (width / 2 + protrude / 2 - 0.06), baseHeight - drop, 0);
    parts.push(sideAwning);
  }
  return mergeGeometries(parts, false);
}

export function buildBalconyBandGeometry() {
  const slab = new THREE.BoxGeometry(1, 0.12, 1.1);
  slab.translate(0, 0, 0.55);
  const rail = new THREE.BoxGeometry(1, 0.04, 0.04);
  rail.translate(0, 0.5, 1.08);
  const posts = [];
  for (let i = 0; i < 5; i++) {
    const post = new THREE.BoxGeometry(0.035, 0.5, 0.035);
    post.translate(-0.4 + i * 0.2, 0.25, 1.08);
    posts.push(post);
  }
  return mergeGeometries([slab, rail, ...posts], false);
}

export function buildCrownGeometry() {
  const cap = new THREE.BoxGeometry(1, 1, 1);
  cap.translate(0, 0.5, 0);
  const base = new THREE.BoxGeometry(1.12, 0.22, 1.12);
  base.translate(0, 0.11, 0);
  const antenna = new THREE.CylinderGeometry(0.02, 0.035, 2.4, 6);
  antenna.translate(0.18, 1.2, 0.18);
  return mergeGeometries([cap, base, antenna], false);
}

export function buildPenthouseGeometry() {
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  const rail = new THREE.BoxGeometry(1.04, 0.06, 1.04);
  rail.translate(0, 0.53, 0);
  return mergeGeometries([box, rail], false);
}

export function buildWaterTowerGeometry() {
  const tank = new THREE.CylinderGeometry(0.42, 0.46, 0.72, 10);
  tank.translate(0, 0.62, 0);
  const roof = new THREE.ConeGeometry(0.5, 0.24, 10);
  roof.translate(0, 1.1, 0);
  const legs = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.CylinderGeometry(0.03, 0.03, 0.42, 5);
      leg.translate(sx * 0.26, 0.21, sz * 0.26);
      legs.push(leg);
    }
  }
  return mergeGeometries([tank, roof, ...legs], false);
}

export function buildParapetGeometry() {
  const wall = 0.02;
  return mergeGeometries([
    new THREE.BoxGeometry(1, 1, wall).translate(0, 0, 0.5 - wall / 2),
    new THREE.BoxGeometry(1, 1, wall).translate(0, 0, -0.5 + wall / 2),
    new THREE.BoxGeometry(wall, 1, 1).translate(0.5 - wall / 2, 0, 0),
    new THREE.BoxGeometry(wall, 1, 1).translate(-0.5 + wall / 2, 0, 0)
  ], false);
}

// ---------------------------------------------------------------------------
// Street furniture geometry. Shared by the merged scene mesh and the gallery.
// ---------------------------------------------------------------------------
export function buildFurnitureGeometry(f) {
  const parts = [];
  if (f.type === 'bench') {
    const seat = new THREE.BoxGeometry(f.width, 0.08, f.depth); seat.translate(0, f.height, 0); parts.push(seat);
    const back = new THREE.BoxGeometry(f.width, f.height, 0.08); back.translate(0, f.height + f.height / 2, -f.depth / 2 + 0.04); parts.push(back);
    for (const lx of [-f.width / 2 + 0.1, f.width / 2 - 0.1]) {
      const leg = new THREE.BoxGeometry(0.08, f.height, f.depth - 0.1); leg.translate(lx, f.height / 2, 0); parts.push(leg);
    }
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.BoxGeometry(f.width * 0.9, 0.03, 0.06);
      slat.translate(0, f.height + 0.12 + i * 0.1, -f.depth / 2 + 0.08);
      parts.push(slat);
    }
  } else if (f.type === 'cylinder') {
    const c = new THREE.CylinderGeometry(f.radius, f.radius * 0.9, f.height, 10); c.translate(0, f.height / 2, 0); parts.push(c);
    const lid = new THREE.CylinderGeometry(f.radius * 1.05, f.radius * 1.05, 0.06, 10); lid.translate(0, f.height + 0.03, 0); parts.push(lid);
  } else if (f.type === 'tree') {
    const trunk = new THREE.CylinderGeometry(f.trunkRadius, f.trunkRadius * 1.25, f.trunkHeight, 8); trunk.translate(0, f.trunkHeight / 2, 0);
    addVertexColor(trunk, f.trunkColor);
    parts.push(trunk);
    const canopy = new THREE.SphereGeometry(f.canopyRadius, 10, 8); canopy.translate(0, f.trunkHeight + f.canopyRadius * 0.55, 0);
    addVertexColor(canopy, f.canopyColor);
    parts.push(canopy);
    const canopy2 = new THREE.SphereGeometry(f.canopyRadius * 0.68, 9, 7); canopy2.translate(f.canopyRadius * 0.45, f.trunkHeight + f.canopyRadius * 0.9, f.canopyRadius * 0.2);
    addVertexColor(canopy2, f.canopyColor);
    parts.push(canopy2);
  } else if (f.type === 'box') {
    const b = new THREE.BoxGeometry(f.width, f.height, f.depth); b.translate(0, f.height / 2, 0); parts.push(b);
    if (f.id === 'newsstand') {
      const roof = new THREE.BoxGeometry(f.width * 1.12, 0.08, f.depth * 1.12); roof.translate(0, f.height + 0.04, 0); parts.push(roof);
      const counter = new THREE.BoxGeometry(f.width * 0.9, 0.06, f.depth * 0.5); counter.translate(0, f.height * 0.55, f.depth * 0.32); parts.push(counter);
    }
    if (f.id === 'mailbox') {
      const slot = new THREE.BoxGeometry(f.width * 0.6, 0.05, 0.02); slot.translate(0, f.height * 0.78, f.depth / 2 + 0.01); parts.push(slot);
    }
  } else if (f.type === 'rack') {
    for (let r = 0; r < 3; r++) {
      const bar = new THREE.CylinderGeometry(0.03, 0.03, f.width, 6); bar.rotateZ(Math.PI / 2); bar.translate(0, f.height * (0.5 + r * 0.25), 0); parts.push(bar);
    }
    for (const lx of [-f.width / 2 + 0.1, f.width / 2 - 0.1]) {
      const post = new THREE.BoxGeometry(0.06, f.height, 0.06); post.translate(lx, f.height / 2, 0); parts.push(post);
    }
  }
  if (parts.length === 0) return new THREE.BufferGeometry();
  return mergeGeometries(parts, false);
}

// ---------------------------------------------------------------------------
// Preview builders (used by assets.html). Each returns a THREE.Group centered
// at origin, base on y=0, so the preview page can drop them into a grid.
// ---------------------------------------------------------------------------
export function buildCarPreview(typeDef, bodyColorHex = 0x8899bb) {
  const group = new THREE.Group();
  const materials = createCarMaterials();
  const { bodyGeo, partsGeo, partKeys } = buildCarGeometry(typeDef);
  const body = new THREE.Mesh(bodyGeo, materials.body.clone());
  body.material.color = new THREE.Color(bodyColorHex);
  body.castShadow = true;
  group.add(body);
  const parts = new THREE.Mesh(partsGeo, partKeys.map((k) => materials[k]));
  parts.castShadow = true;
  group.add(parts);
  return group;
}

export function buildPedestrianPreview(typeDef, variation = 'casual', clothingHex = null, skinHex = 0xd9a066, hairHex = 0x2a1a0a) {
  const group = new THREE.Group();
  const materials = createPedestrianMaterials();
  const { clothingGeo, skinGeo, hairGeo, leftLegGeo, rightLegGeo, accessoryGeo, shadowGeo, base } = buildPedestrianGeometry(typeDef);
  let cloth = clothingHex;
  if (cloth === null) {
    if (variation === 'construction') cloth = 0xff7f1a;
    else if (variation === 'business') cloth = 0x2a3550;
    else if (variation === 'winter') cloth = 0x4a4a6a;
    else if (variation === 'delivery' || variation === 'maintenance') cloth = 0x3a6a8a;
    else if (variation === 'school') cloth = 0x3a6ea8;
    else if (variation === 'walker') cloth = 0x5a5a62;
    else cloth = 0x8a4a3a;
  }
  const clothing = new THREE.Mesh(clothingGeo, materials.clothing.clone());
  clothing.material.color = new THREE.Color(cloth);
  clothing.castShadow = true;
  group.add(clothing);
  const skin = new THREE.Mesh(skinGeo, materials.skin.clone());
  skin.material.color = new THREE.Color(skinHex);
  skin.castShadow = true;
  group.add(skin);
  const hair = new THREE.Mesh(hairGeo, materials.hair.clone());
  hair.material.color = new THREE.Color(hairHex);
  hair.castShadow = true;
  group.add(hair);
  const leftLeg = new THREE.Mesh(leftLegGeo, materials.leg.clone());
  leftLeg.material.color = new THREE.Color(cloth);
  leftLeg.position.y = base.legL;
  leftLeg.castShadow = true;
  group.add(leftLeg);
  const rightLeg = new THREE.Mesh(rightLegGeo, materials.leg.clone());
  rightLeg.material.color = new THREE.Color(cloth);
  rightLeg.position.y = base.legL;
  rightLeg.castShadow = true;
  group.add(rightLeg);
  if (accessoryGeo) {
    const accessory = new THREE.Mesh(accessoryGeo, materials.accessory);
    accessory.castShadow = true;
    group.add(accessory);
  }
  const shadow = new THREE.Mesh(shadowGeo, materials.shadow);
  group.add(shadow);
  return group;
}

export function buildBuildingPreview(styleDef, seedVariant = 0) {
  const group = new THREE.Group();
  const localRng = seededRng(0x51ed + seedVariant * 977 + styleDef.id.length * 131);
  const variant = styleDef.facadeVariants[seedVariant % styleDef.facadeVariants.length];
  const facade = makeFacadeTexture(variant, localRng);
  const h = (styleDef.heightRange[0] + styleDef.heightRange[1]) / 2;
  const w = 18, d = 14;
  const mat = new THREE.MeshStandardMaterial({
    map: facade.map, emissiveMap: facade.emissiveMap, emissive: 0xffc78b,
    emissiveIntensity: 1.2, roughness: styleDef.glass ? 0.35 : 0.8,
    metalness: styleDef.glass ? 0.22 : 0.04
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  body.position.y = h / 2;
  body.castShadow = true;
  group.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.015, 0.16, d * 1.015), new THREE.MeshStandardMaterial({ color: 0x383b3d, roughness: 0.88 }));
  roof.position.y = h + 0.08;
  group.add(roof);

  const baseTex = makeBaseBandTexture(styleDef.baseBand, localRng);
  const baseMat = new THREE.MeshStandardMaterial({
    map: baseTex.map, emissiveMap: baseTex.emissiveMap, emissive: 0xffc78b,
    emissiveIntensity: 1.1, roughness: 0.75
  });
  const base = new THREE.Mesh(buildBaseBandGeometry(styleDef.baseHeight), baseMat);
  base.scale.set(w + 0.12, 1, d + 0.12);
  base.position.y = 0;
  group.add(base);
  if (styleDef.awnings) {
    const awning = new THREE.Mesh(
      buildAwningGeometry(styleDef.baseHeight, w + 0.12, d + 0.12),
      new THREE.MeshStandardMaterial({ color: 0x5a2a24, roughness: 0.8 })
    );
    group.add(awning);
  }
  if (styleDef.balconies) {
    const balconyMat = new THREE.MeshStandardMaterial({ color: 0x8f8578, roughness: 0.9 });
    for (let i = 0; i < 3; i++) {
      const band = new THREE.Mesh(buildBalconyBandGeometry(), balconyMat);
      band.scale.set(w * 0.72, 1, 1);
      band.position.set(0, h * (0.38 + i * 0.19), -d / 2);
      band.rotation.y = Math.PI;
      group.add(band);
    }
  }
  if (styleDef.crown) {
    const crown = new THREE.Mesh(buildCrownGeometry(), new THREE.MeshStandardMaterial({ color: 0x4a5054, roughness: 0.7, metalness: 0.2 }));
    crown.scale.set(w * 0.55, 4, d * 0.55);
    crown.position.set(0, h + 0.16, 0);
    group.add(crown);
  } else if (styleDef.roofDetailType === 1) {
    const tank = new THREE.Mesh(buildWaterTowerGeometry(), new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.9 }));
    tank.scale.set(6, 6, 6);
    tank.position.set(-w * 0.2, h + 0.16, -d * 0.15);
    group.add(tank);
  } else if (styleDef.roofDetailType === 5) {
    const penthouse = new THREE.Mesh(buildPenthouseGeometry(), new THREE.MeshStandardMaterial({ color: 0x4a5054, roughness: 0.8 }));
    penthouse.scale.set(w * 0.5, 3.4, d * 0.5);
    penthouse.position.set(0, h + 0.16, 0);
    group.add(penthouse);
  }
  if (styleDef.roofDetailType === 3) {
    const parapet = new THREE.Mesh(buildParapetGeometry(), new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.9 }));
    parapet.scale.set(w * 0.94, 1.2, d * 0.94);
    parapet.position.y = h + 0.6;
    group.add(parapet);
  }
  return group;
}

export function buildFurniturePreview(f) {
  const group = new THREE.Group();
  const geo = buildFurnitureGeometry(f);
  const hasVertexColors = !!geo.attributes.color;
  const mat = new THREE.MeshStandardMaterial({
    color: hasVertexColors ? 0xffffff : (f.color ?? f.canopyColor ?? 0x6a5a4a),
    vertexColors: hasVertexColors,
    roughness: 0.8
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  group.add(mesh);
  return group;
}

// Text label sprite for the preview grid
export function makeLabelSprite(text, { width = 256, height = 64, font = 'bold 24px monospace', scale = [3, 0.75, 1] } = {}) {
  const { canvas, ctx } = canvas2d(width, height);
  ctx.fillStyle = 'rgba(10,12,20,0.78)'; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.strokeRect(1, 1, width - 2, height - 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = font;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 + 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale[0], scale[1], scale[2]);
  sprite.renderOrder = 10;
  return sprite;
}

// Small deterministic RNG for preview textures.
export function seededRng(seed) {
  let a = seed >>> 0;
  return function () {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

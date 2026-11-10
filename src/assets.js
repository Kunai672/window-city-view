// ============================================================================
// ASSETS REGISTRY — Pre-created asset definitions, shared by main.js and
// assets.html. All randomness in the app flows from the seeded RNG in main.js;
// this module is pure data + pure builder functions (no RNG of its own, so
// asset shapes are fully deterministic per type id).
// ============================================================================
import * as THREE from 'three';

export const ASSETS = {
  CAR_TYPES: [
    { id: 'sedan', name: 'Sedan', length: [4.2, 4.8], width: [1.7, 1.9], height: [1.3, 1.5], cabinRatio: 0.55, cabinHeightRatio: 0.6, wheelRadius: 0.32, wheelWidth: 0.22, colorPalettes: ['monochrome', 'warm', 'dark', 'vivid'] },
    { id: 'suv', name: 'SUV', length: [4.5, 5.0], width: [1.8, 2.0], height: [1.5, 1.8], cabinRatio: 0.6, cabinHeightRatio: 0.7, wheelRadius: 0.37, wheelWidth: 0.25, colorPalettes: ['monochrome', 'warm', 'dark', 'vivid'] },
    { id: 'hatchback', name: 'Hatchback', length: [3.8, 4.3], width: [1.6, 1.8], height: [1.35, 1.5], cabinRatio: 0.5, cabinHeightRatio: 0.65, wheelRadius: 0.31, wheelWidth: 0.2, colorPalettes: ['monochrome', 'warm', 'dark', 'vivid'] },
    { id: 'coupe', name: 'Coupe', length: [4.0, 4.6], width: [1.7, 1.9], height: [1.2, 1.4], cabinRatio: 0.45, cabinHeightRatio: 0.55, wheelRadius: 0.32, wheelWidth: 0.22, colorPalettes: ['monochrome', 'warm', 'dark', 'vivid'] },
    { id: 'van', name: 'Van', length: [4.8, 5.5], width: [1.9, 2.1], height: [1.8, 2.1], cabinRatio: 0.7, cabinHeightRatio: 0.75, wheelRadius: 0.37, wheelWidth: 0.25, colorPalettes: ['monochrome', 'warm', 'dark', 'vivid'] },
    { id: 'taxi', name: 'Taxi', length: [4.2, 4.8], width: [1.7, 1.9], height: [1.3, 1.5], cabinRatio: 0.55, cabinHeightRatio: 0.6, wheelRadius: 0.32, wheelWidth: 0.22, colorPalettes: ['taxi'] },
    { id: 'small_truck', name: 'Small Truck', length: [5.0, 5.8], width: [2.0, 2.2], height: [2.0, 2.4], cabinRatio: 0.4, cabinHeightRatio: 0.6, wheelRadius: 0.4, wheelWidth: 0.3, colorPalettes: ['commercial'] }
  ],
  PEDESTRIAN_TYPES: [
    { id: 'adult', name: 'Adult', height: 1.75, bodyRatio: 0.65, speed: [0.9, 1.5], scale: 1.0, variations: ['business', 'casual', 'winter'] },
    { id: 'child', name: 'Child', height: 1.25, bodyRatio: 0.55, speed: [0.6, 1.1], scale: 0.7, variations: ['casual', 'school'] },
    { id: 'elderly', name: 'Elderly', height: 1.65, bodyRatio: 0.6, speed: [0.5, 0.9], scale: 0.95, variations: ['casual', 'walker'] },
    { id: 'worker', name: 'Worker', height: 1.8, bodyRatio: 0.62, speed: [1.0, 1.4], scale: 1.05, variations: ['construction', 'delivery', 'maintenance'] }
  ],
  BUILDING_STYLES: [
    { id: 'residential', name: 'Residential', facadeStyles: [0, 3], heightRange: [12, 60], roofDetailProb: 0.3, tintHueRange: [0, 60], tintSatRange: [0.05, 0.15] },
    { id: 'office_tower', name: 'Office Tower', facadeStyles: [1, 2], heightRange: [50, 120], roofDetailProb: 0.6, tintHueRange: [190, 230], tintSatRange: [0.02, 0.1] },
    { id: 'shopfront', name: 'Shopfront', facadeStyles: [0, 3], heightRange: [8, 20], roofDetailProb: 0.2, tintHueRange: [20, 80], tintSatRange: [0.1, 0.25] },
    { id: 'mixed_use', name: 'Mixed Use', facadeStyles: [0, 1, 3], heightRange: [20, 80], roofDetailProb: 0.4, tintHueRange: [0, 360], tintSatRange: [0.05, 0.2] }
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

// ---------------------------------------------------------------------------
// Deterministic pick helpers (take an rng function so main.js's seeded RNG drives them)
// ---------------------------------------------------------------------------
export function pickCarType(rng, randChoice) { return randChoice(ASSETS.CAR_TYPES); }

// ---------------------------------------------------------------------------
// Preview builders (used by assets.html). Each returns a THREE.Group centered at
// origin, base on y=0, so the preview page can drop them into a grid directly.
// ---------------------------------------------------------------------------

function mergeGeos(geos) {
  // minimal local merge (position+normal+uv, indexed) — mirrors the inlined
  // BufferGeometryUtils.mergeBufferGeometries in main.js without importing it
  let vertexOffset = 0;
  const indexArrays = [];
  let totalVerts = 0;
  for (const g of geos) {
    const idx = g.index ? Array.from(g.index.array).map(i => i + vertexOffset) : null;
    if (idx) indexArrays.push(idx); else indexArrays.push(null);
    vertexOffset += g.attributes.position.count;
    totalVerts += g.attributes.position.count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  let vo = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, vo * 3);
    norm.set(g.attributes.normal.array, vo * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, vo * 2);
    vo += g.attributes.position.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  let allIndexed = indexArrays.every(a => a !== null);
  if (allIndexed) {
    const flat = [];
    for (const a of indexArrays) for (const i of a) flat.push(i);
    merged.setIndex(flat);
  }
  return merged;
}

export function buildCarPreview(typeDef, bodyColorHex = 0x8899bb) {
  const g = new THREE.Group();
  const L = (typeDef.length[0] + typeDef.length[1]) / 2;
  const W = (typeDef.width[0] + typeDef.width[1]) / 2;
  const H = (typeDef.height[0] + typeDef.height[1]) / 2;
  const cabinL = L * typeDef.cabinRatio;
  const cabinH = H * typeDef.cabinHeightRatio;
  const bodyH = H - cabinH;
  const cabinW = W * 0.85;

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColorHex, roughness: 0.35, metalness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.65 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffee });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3333 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, L), bodyMat);
  body.position.y = bodyH / 2 + typeDef.wheelRadius;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabinW, cabinH, cabinL), bodyMat);
  const cabinZ = typeDef.id === 'coupe' ? -L * 0.1 : -L * 0.05;
  cabin.position.set(0, bodyH + typeDef.wheelRadius + cabinH / 2, cabinZ);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.92, cabinH * 0.75, cabinL * 0.9), glassMat);
  glass.position.set(0, bodyH + typeDef.wheelRadius + cabinH / 2 + 0.01, cabinZ);
  g.add(body, cabin, glass);

  const wheelGeo = new THREE.CylinderGeometry(typeDef.wheelRadius, typeDef.wheelRadius, typeDef.wheelWidth, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelXs = [-W / 2 - typeDef.wheelWidth / 2, W / 2 + typeDef.wheelWidth / 2];
  const wheelZs = [L / 2 - 0.6, -L / 2 + 0.6];
  for (const wx of wheelXs) for (const wz of wheelZs) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, typeDef.wheelRadius, wz);
    g.add(w);
  }
  // headlights / taillights
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), lightMat);
  hl.position.set(-W / 2 + 0.03, bodyH * 0.55 + typeDef.wheelRadius, L / 2 + 0.01);
  const hr = hl.clone(); hr.position.x = W / 2 - 0.03;
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.05), tailMat);
  tl.position.set(-W / 2 + 0.03, bodyH * 0.55 + typeDef.wheelRadius, -L / 2 - 0.01);
  const tr = tl.clone(); tr.position.x = W / 2 - 0.03;
  g.add(hl, hr, tl, tr);
  // taxi sign
  if (typeDef.id === 'taxi') {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.2), new THREE.MeshBasicMaterial({ color: 0x222222 }));
    sign.position.set(0, bodyH + typeDef.wheelRadius + cabinH + 0.15, cabinZ);
    g.add(sign);
  }
  // truck cargo box
  if (typeDef.id === 'small_truck') {
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(W * 0.95, H * 0.55, L * 0.55), new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.7 }));
    cargo.position.set(0, bodyH + typeDef.wheelRadius + H * 0.275, L * 0.22);
    g.add(cargo);
  }
  return g;
}

export function buildPedestrianPreview(typeDef, variation = 'casual', clothingHex = null, skinHex = 0xd9a066, hairHex = 0x2a1a0a) {
  const g = new THREE.Group();
  const height = typeDef.height * typeDef.scale;
  const bodyH = height * typeDef.bodyRatio;
  const legL = height * (1 - typeDef.bodyRatio);
  const bodyW = 0.4 * (height / 1.75);
  const bodyD = 0.25 * (height / 1.75);
  const headR = 0.11 * (height / 1.75);

  let cloth = clothingHex;
  if (cloth === null) {
    if (variation === 'construction') cloth = 0xff7f1a;
    else if (variation === 'business') cloth = 0x2a3550;
    else if (variation === 'winter') cloth = 0x4a4a6a;
    else if (variation === 'delivery' || variation === 'maintenance') cloth = 0x3a6a8a;
    else cloth = 0x8a4a3a;
  }
  const clothMat = new THREE.MeshStandardMaterial({ color: cloth, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.9 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH * 0.6, bodyD), clothMat);
  torso.position.y = legL + bodyH * 0.3;
  const hips = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 1.1, bodyH * 0.15, bodyD * 0.9), clothMat);
  hips.position.y = legL + bodyH * 0.68;
  const legGeo = new THREE.BoxGeometry(bodyW * 0.35, legL, bodyD * 0.35);
  const legL_mesh = new THREE.Mesh(legGeo, clothMat); legL_mesh.position.set(-bodyW * 0.25, legL / 2, 0);
  const legR = new THREE.Mesh(legGeo, clothMat); legR.position.set(bodyW * 0.25, legL / 2, 0);
  const armGeo = new THREE.BoxGeometry(bodyW * 0.2, bodyH * 0.5, bodyD * 0.2);
  const armL = new THREE.Mesh(armGeo, clothMat); armL.position.set(-bodyW * 0.65, legL + bodyH * 0.7, 0);
  const armR = new THREE.Mesh(armGeo, clothMat); armR.position.set(bodyW * 0.65, legL + bodyH * 0.7, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 14, 12), skinMat);
  head.position.y = legL + bodyH + headR * 0.5;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = legL + bodyH + headR * 0.75;
  const shoeGeo = new THREE.BoxGeometry(bodyW * 0.4, 0.06, bodyD * 0.6);
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat); shoeL.position.set(-bodyW * 0.25, 0.03, bodyD * 0.1);
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat); shoeR.position.set(bodyW * 0.25, 0.03, bodyD * 0.1);
  g.add(torso, hips, legL_mesh, legR, armL, armR, head, hair, shoeL, shoeR);
  // worker hi-vis vest
  if (variation === 'construction' || variation === 'delivery' || variation === 'maintenance') {
    const vest = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 1.05, bodyH * 0.45, bodyD * 1.05), new THREE.MeshStandardMaterial({ color: 0xffaa00, roughness: 0.6 }));
    vest.position.y = legL + bodyH * 0.45;
    g.add(vest);
  }
  return g;
}

export function buildBuildingPreview(styleDef, seedVariant = 0) {
  const g = new THREE.Group();
  const h = (styleDef.heightRange[0] + styleDef.heightRange[1]) / 2;
  const w = 18, d = 14;
  // simple facade: colored box + window grid texture from canvas
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const hueBase = styleDef.tintHueRange[0] + (seedVariant % 3) * ((styleDef.tintHueRange[1] - styleDef.tintHueRange[0]) / 3 || 10);
  ctx.fillStyle = `hsl(${hueBase}, ${Math.round((styleDef.tintSatRange[0] + styleDef.tintSatRange[1]) / 2 * 100)}%, 55%)`;
  ctx.fillRect(0, 0, 128, 256);
  const rows = Math.max(4, Math.round(h / 3));
  const cols = 6;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = ((r * 7 + c * 13 + seedVariant) % 10) < 7;
      ctx.fillStyle = lit ? `hsl(45, 85%, ${70 + (r * c + seedVariant) % 20}%)` : '#1a2438';
      ctx.fillRect(8 + c * 20, 8 + r * (256 / rows) * 0.9, 12, (256 / rows) * 0.6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  body.position.y = h / 2;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, 0.6, d * 1.04), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 }));
  roof.position.y = h + 0.3;
  g.add(body, roof);
  // awning/signage for shopfront
  if (styleDef.id === 'shopfront') {
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 0.15, 2.5), new THREE.MeshStandardMaterial({ color: 0xaa3333, roughness: 0.8 }));
    awning.position.set(0, 3.2, d / 2 + 1.2);
    awning.rotation.x = -0.25;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 1.0, 0.3), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
    sign.position.set(0, 4.4, d / 2 + 1.35);
    g.add(awning, sign);
  }
  // roof clutter for office towers
  if (styleDef.id === 'office_tower') {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 3), new THREE.MeshStandardMaterial({ color: 0x3a3a3a }));
    ac.position.set(-w / 4, h + 1.2, -d / 4);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 9, 6), new THREE.MeshStandardMaterial({ color: 0x555555 }));
    ant.position.set(w / 4, h + 5, d / 4);
    g.add(ac, ant);
  }
  return g;
}

export function buildFurniturePreview(f) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: f.color ?? 0x6a5a4a, roughness: 0.8 });
  if (f.type === 'bench') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(f.width, 0.08, f.depth), mat); seat.position.y = f.height;
    const back = new THREE.Mesh(new THREE.BoxGeometry(f.width, f.height, 0.08), mat); back.position.set(0, f.height + f.height / 2, -f.depth / 2 + 0.04);
    const legGeo = new THREE.BoxGeometry(0.08, f.height, f.depth - 0.1);
    const l1 = new THREE.Mesh(legGeo, mat); l1.position.set(-f.width / 2 + 0.1, f.height / 2, 0);
    const l2 = new THREE.Mesh(legGeo, mat); l2.position.set(f.width / 2 - 0.1, f.height / 2, 0);
    g.add(seat, back, l1, l2);
  } else if (f.type === 'cylinder') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(f.radius, f.radius * 0.9, f.height, 12), mat);
    c.position.y = f.height / 2; g.add(c);
  } else if (f.type === 'tree') {
    const trunkMat = new THREE.MeshStandardMaterial({ color: f.trunkColor, roughness: 0.9 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: f.canopyColor, roughness: 0.9 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(f.trunkRadius, f.trunkRadius * 1.2, f.trunkHeight, 8), trunkMat);
    trunk.position.y = f.trunkHeight / 2;
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(f.canopyRadius, 12, 10), canopyMat);
    canopy.position.y = f.trunkHeight + f.canopyRadius * 0.6;
    g.add(trunk, canopy);
  } else if (f.type === 'box') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(f.width, f.height, f.depth), mat);
    b.position.y = f.height / 2; g.add(b);
  } else if (f.type === 'rack') {
    for (let r = 0; r < 3; r++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, f.width, 6), mat);
      bar.rotation.z = Math.PI / 2; bar.position.y = f.height * (0.5 + r * 0.25);
      g.add(bar);
    }
  }
  return g;
}

// Text label sprite for the preview grid
export function makeLabelSprite(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(10,12,20,0.75)'; ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.strokeRect(1, 1, 254, 62);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3, 0.75, 1);
  sprite.renderOrder = 10;
  return sprite;
}
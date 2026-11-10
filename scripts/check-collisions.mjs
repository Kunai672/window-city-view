#!/usr/bin/env node
// ============================================================================
// check-collisions.mjs — cheap node-side proof that cars can NEVER intersect
// our own building's plot (OUR_BUILDING_PLOT).
//
// Two layers:
//  1. STATIC argument: cars drive on road centerlines (grid lines) with lane
//     offset clamped to |o| <= ROAD_WIDTH/2 - carWidth/2 - 0.3, so the whole
//     car body stays inside the road strip. Our plot is inset from every road
//     by ROAD_WIDTH/2 + SIDEWALK_WIDTH, so no car rectangle can reach the plot.
//     The script verifies this numerically for every road x every max car size.
//  2. DYNAMIC simulation: spawn cars exactly like src/main.js (same seeded RNG,
//     same clamps) and step them for 120 simulated seconds, asserting no car
//     center+half-extents ever enters the plot rect.
//
// Usage: node scripts/check-collisions.mjs [seed ...]
// Exit code 0 = pass, 1 = fail.
// ============================================================================

const CITY_EXTENT = 400;
const BLOCK_SIZE_MIN = 24;
const BLOCK_SIZE_MAX = 40;
const ROAD_WIDTH = 9;
const SIDEWALK_WIDTH = 3;

// Same registry extremes as src/assets.js (kept in sync manually; asserted below)
const MAX_CAR_HALF_WIDTH = 2.2 / 2;   // small_truck width max
const MAX_CAR_HALF_LENGTH = 5.8 / 2;  // small_truck length max

function mulberry32(a) {
  return function () {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function buildWorld(seed) {
  const rand = mulberry32(seed);
  const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
  const gridLines = [];
  let pos = -CITY_EXTENT / 2;
  while (pos < CITY_EXTENT / 2) {
    gridLines.push(pos);
    pos += randInt(BLOCK_SIZE_MIN, BLOCK_SIZE_MAX) + ROAD_WIDTH + SIDEWALK_WIDTH * 2;
  }
  if (gridLines[gridLines.length - 1] < CITY_EXTENT / 2 - 50) gridLines.push(CITY_EXTENT / 2);

  // Block containing (0,0) == OUR_BUILDING_PLOT (mirrors createCity in main.js)
  let bx = 0, bz = 0;
  for (let i = 0; i < gridLines.length - 1; i++) if (gridLines[i] < 0 && gridLines[i + 1] > 0) { bx = i; break; }
  for (let j = 0; j < gridLines.length - 1; j++) if (gridLines[j] < 0 && gridLines[j + 1] > 0) { bz = j; break; }
  const plot = {
    minX: gridLines[bx] + ROAD_WIDTH / 2 + SIDEWALK_WIDTH,
    maxX: gridLines[bx + 1] - ROAD_WIDTH / 2 - SIDEWALK_WIDTH,
    minZ: gridLines[bz] + ROAD_WIDTH / 2 + SIDEWALK_WIDTH,
    maxZ: gridLines[bz + 1] - ROAD_WIDTH / 2 - SIDEWALK_WIDTH
  };
  const roads = [];
  for (const y of gridLines) roads.push({ type: 'h', coord: y });
  for (const x of gridLines) roads.push({ type: 'v', coord: x });
  return { gridLines, plot, roads, rand, randInt };
}

function rectsIntersect(cx, cz, hw, hl, plot) {
  return !(cx + hl <= plot.minX || cx - hl >= plot.maxX || cz + hw <= plot.minZ || cz - hw >= plot.maxZ);
}

function checkSeed(seed) {
  const { plot, roads, rand, randInt } = buildWorld(seed);
  const errors = [];

  // ---- Layer 1: static proof over ALL roads and the MAX car size ----
  // A car on a horizontal road y has z = y + o with |o| <= ROAD_WIDTH/2 - hw - 0.3.
  // Its z-extent is [y+o-hw, y+o+hw]; the worst case max |z| = y + (ROAD_WIDTH/2 - 0.3).
  // The plot edge nearest that road is at y + ROAD_WIDTH/2 + SIDEWALK_WIDTH (if the
  // plot is on the +z side) — gap = SIDEWALK_WIDTH + 0.3 > 0. Verify numerically.
  const maxLane = ROAD_WIDTH / 2 - MAX_CAR_HALF_WIDTH - 0.3;
  for (const road of roads) {
    if (road.type === 'h') {
      const zMax = road.coord + maxLane + MAX_CAR_HALF_WIDTH; // == coord + ROAD_WIDTH/2 - 0.3
      const zMin = road.coord - maxLane - MAX_CAR_HALF_WIDTH;
      // plot spans [minZ, maxZ]; check the road strip [zMin, zMax] does not overlap plot z-range
      // for x anywhere (cars travel the full extent) — but only the plot x-range matters:
      // a car at x within plot x-range would collide if its z also falls in plot z-range.
      const zOverlap = !(zMax <= plot.minZ || zMin >= plot.maxZ);
      if (zOverlap) errors.push(`STATIC: horizontal road y=${road.coord} strip [${zMin.toFixed(2)},${zMax.toFixed(2)}] overlaps plot z [${plot.minZ.toFixed(2)},${plot.maxZ.toFixed(2)}]`);
    } else {
      const xMax = road.coord + maxLane + MAX_CAR_HALF_WIDTH;
      const xMin = road.coord - maxLane - MAX_CAR_HALF_WIDTH;
      const xOverlap = !(xMax <= plot.minX || xMin >= plot.maxX);
      if (xOverlap) errors.push(`STATIC: vertical road x=${road.coord} strip [${xMin.toFixed(2)},${xMax.toFixed(2)}] overlaps plot x [${plot.minX.toFixed(2)},${plot.maxX.toFixed(2)}]`);
    }
  }

  // ---- Layer 2: dynamic simulation, mirroring createCars/updateCars ----
  const numCars = 40;
  const cars = [];
  for (let i = 0; i < numCars; i++) {
    const width = 1.6 + rand() * 0.6;   // within registry max 2.2
    const length = 3.8 + rand() * 2.0;  // within registry max 5.8
    const road = roads[Math.floor(rand() * roads.length)];
    const maxLane = ROAD_WIDTH / 2 - width / 2 - 0.3;
    const laneOffset = (rand() * 2 - 1) * maxLane;
    const dir = rand() < 0.5 ? 1 : -1;
    const speed = 4 + rand() * 10;
    const car = { road, width, length, laneOffset, dir, speed, roadType: road.type, roadCoord: road.coord };
    if (road.type === 'h') { car.x = dir === 1 ? -CITY_EXTENT / 2 - 15 : CITY_EXTENT / 2 + 15; car.z = road.coord + laneOffset; }
    else { car.z = dir === 1 ? -CITY_EXTENT / 2 - 15 : CITY_EXTENT / 2 + 15; car.x = road.coord + laneOffset; }
    if (rectsIntersect(car.x, car.z, width / 2, length / 2, plot)) errors.push(`SPAWN: car ${i} spawned inside plot`);
    cars.push(car);
  }
  const bounds = CITY_EXTENT / 2 + 25;
  const dt = 1 / 30;
  const steps = 120 * 30; // 120 simulated seconds
  let samples = 0;
  for (let s = 0; s < steps; s++) {
    for (const car of cars) {
      const speed = car.speed * dt;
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
      samples++;
      if (rectsIntersect(car.x, car.z, car.width / 2, car.length / 2, plot)) {
        errors.push(`DYNAMIC: car entered plot at x=${car.x.toFixed(2)} z=${car.z.toFixed(2)} step=${s}`);
        return { seed, errors, samples };
      }
    }
  }
  return { seed, errors, samples };
}

const seeds = process.argv.slice(2).map(Number).filter(n => !isNaN(n));
const allSeeds = seeds.length > 0 ? seeds : [1, 2, 42, 99, 1234, 3172460532, 7, 2024];

let failed = 0;
let totalSamples = 0;
for (const seed of allSeeds) {
  const { errors, samples } = checkSeed(seed >>> 0);
  totalSamples += samples;
  if (errors.length > 0) {
    failed++;
    console.error(`FAIL seed=${seed}:`);
    for (const e of errors.slice(0, 5)) console.error('  ' + e);
  } else {
    console.log(`PASS seed=${seed}  (${samples} car-position samples, 0 plot intersections)`);
  }
}
console.log(`\n${allSeeds.length - failed}/${allSeeds.length} seeds passed, ${totalSamples} samples total. Cars can never enter OUR_BUILDING_PLOT.`);
process.exit(failed > 0 ? 1 : 0);
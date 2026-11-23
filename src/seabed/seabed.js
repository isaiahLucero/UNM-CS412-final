// seabed.js: the sea floor. A big grid of points whose heights rise and fall in gentle dunes, with
// pockmarks dug into it (round pits, like the ones gas and water leave when they seep up through a real sea floor).
// Renderer-agnostic like the submarine and the sea life: forEachDrawable hands out (meshKey, worldMatrix, material)
// and the scene's renderer draws it. heightAt(x, z) tells everything else where the floor is.
//
//   const seabed = createSeabed({ floorY: 0 });
//   renderer.addMesh(SEABED_MESH, seabed.mesh);      // once
//   seabed.forEachDrawable((mesh, matrix, material) => renderer.drawMesh(mesh, matrix, material));
//   seabed.heightAt(x, z)                             // how high the floor is at any spot

import { identity } from '../math/transforms.js';

// The key the scene registers the mesh under, and the key forEachDrawable asks the renderer to draw
export const SEABED_MESH = 'seabed';

// Same material format as the submarine and sea life, same sand color the flat floor had
const SAND = { color: [0.55, 0.50, 0.38], diffuse: 0.9, specular: 0.05, shininess: 8, emissive: [0, 0, 0] };

// Small random number generator that gives the same "random" numbers every time for the same seed,
// so the pits land in the same places on every load (mulberry32).
function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Dunes: three layers added together, each smaller and tighter than the last.
// sin(a·x + b·z) makes a wave that runs along the direction (a, b); bigger a and b = shorter waves.
//   swells:  long, gentle rises and dips, about 110 m apart
//   mounds:  two waves multiplied, which makes a patchwork of separate bumps instead of long stripes, about 30 m across
//   ripples: small sand ripples about 5 m apart, the kind currents leave behind
// What you see is mostly the slope (it decides how the light hits), so the short ripples show up more than the tall swells.
// Everything peaking together reaches about 0.8 m above floorY, and the deepest troughs about 0.8 m below.
function dunes(x, z) {
  const swells = 0.35 * Math.sin(0.05 * x + 0.03 * z);
  const mounds = 0.30 * Math.sin(0.21 * x - 0.13 * z + 1.7) * Math.sin(0.17 * z + 0.11 * x);
  const ripples = 0.15 * Math.sin(1.1 * x + 0.45 * z);
  return swells + mounds + ripples;
}

// One pit's shape. d = distance from its center as a fraction of its radius (0 = center, 1 = edge).
// Bowl: (1 - d²)² is 1 at the center and 0 at the edge, and flattens out at both ends, so the pit has a
// rounded bottom and blends into the sand without a sharp crease.
// Rim: a little sand pushed up around the edge. exp(-(...)²) is a bump that peaks at d = 1 and dies off within
// about a quarter radius on each side.
function pitShape(d, depth) {
  const bowl = d < 1 ? -depth * (1 - d * d) ** 2 : 0;
  const rim = 0.1 * depth * Math.exp(-(((d - 1) / 0.25) ** 2));
  return bowl + rim;
}

// Scatters `count` pits across the floor. Each one stays inside the floor, clear of keepClear zones ({ x, z, r })
// and at least 2 m away from the other pits. Gives up after count × 50 tries so it can't freeze the page.
function makePits(count, size, keepClear, rand) {
  const pits = [];
  for (let tries = 0; pits.length < count && tries < count * 50; tries++) {
    const r = 4 + rand() * 6;                 // 4 to 10 m wide (radius)
    const depth = 1.5 + rand() * 2;           // 1.5 to 3.5 m deep
    const x = (rand() - 0.5) * (size - 3 * r);  // keep the whole pit and its rim on the floor
    const z = (rand() - 0.5) * (size - 3 * r);
    const clear = [...keepClear, ...pits].every(p => Math.hypot(x - p.x, z - p.z) > r + p.r + 2);
    if (clear) pits.push({ x, z, r, depth });
  }
  return pits;
}

// Converts the plain arrays into the typed arrays the GPU needs (same format as the shared primitives).
function packMesh(positions, normals, tangents, texCoords, indices) {
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    tangents: new Float32Array(tangents),
    texCoords: new Float32Array(texCoords),
    indices: new Uint16Array(indices)
  };
}

// Builds the floor mesh: a square grid `size` metres across with `segments` squares per side, each point
// lifted to heightAt. tile = how many metres one copy of a texture covers.
function buildMesh(heightAt, size, segments, tile) {
  const row = segments + 1;  // points per side
  // Indices are 16-bit (Uint16Array), so a mesh can have at most 65536 points (256 × 256)
  if (row * row > 65536) throw new Error(`seabed: ${segments} segments is too many, use 255 or fewer`);

  const positions = [], normals = [], tangents = [], texCoords = [], indices = [];
  const step = size / segments, half = size / 2;
  const e = step / 2;  // how far to each side to look when measuring the slope

  for (let i = 0; i < row; i++) {
    for (let j = 0; j < row; j++) {
      const x = -half + j * step, z = -half + i * step;
      positions.push(x, heightAt(x, z), z);

      // Slope: how much the height changes per metre going along x, and along z.
      // Rise over run, measured half a step to each side of the point.
      const sx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
      const sz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);

      // Normal: the surface runs along (1, sx, 0) in x and (0, sz, 1) in z; their cross product is (-sx, 1, -sz),
      // which points straight up on flat sand and tips away from the uphill side on a slope. Then shrink to length 1.
      const n = Math.hypot(sx, 1, sz);
      normals.push(-sx / n, 1 / n, -sz / n);

      // Tangent: the surface's direction along +x, length 1. Only needed if a texture uses normal or bump maps.
      const t = Math.hypot(1, sx);
      tangents.push(1 / t, sx / t, 0);

      // Texture coordinates: 1 unit per `tile` metres, so a small sand image repeats across the whole floor
      texCoords.push(x / tile, z / tile);
    }
  }

  // Two triangles per grid square. a and b are on one row of points, c and d right below them on the next.
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * row + j, b = a + 1, c = a + row, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  return packMesh(positions, normals, tangents, texCoords, indices);
}

// Makes the seabed. Settings:
//   floorY     the average floor height (dunes go a little above and below it, pits go down from it)
//   size       how many metres across (square, centered on x = 0, z = 0)
//   segments   grid squares per side: more = smoother bumps but more triangles (240 = one point per metre)
//   pitCount   how many pits to dig
//   keepClear  zones ({ x, z, r }) where no pit should go: under rocks, the player's start, ...
//   tile       metres per copy of a texture, for when a sand image gets added
//   seed       change it to get a different layout of pits
export function createSeabed({ floorY = 0, size = 240, segments = 240, pitCount = 18,
                               keepClear = [], tile = 4, seed = 2024 } = {}) {
  const pits = makePits(pitCount, size, keepClear, seededRandom(seed));

  // Floor height at any (x, z): the dunes, plus every pit close enough to matter.
  // Past 2 radii a pit's rim has faded to nothing, so farther pits are skipped.
  const heightAt = (x, z) => {
    let h = floorY + dunes(x, z);
    for (const p of pits) {
      const d = Math.hypot(x - p.x, z - p.z) / p.r;
      if (d < 2) h += pitShape(d, p.depth);
    }
    return h;
  };

  const mesh = buildMesh(heightAt, size, segments, tile);
  const model = identity();  // the mesh is already built in world coordinates, so no extra transform

  return {
    heightAt,
    pits,     // [{ x, z, r, depth }], also usable as keepClear zones so nothing gets placed in a pit
    mesh,
    // Hands the floor to draw(meshKey, worldMatrix, material), same as sub.forEachDrawable
    forEachDrawable(draw) {
      draw(SEABED_MESH, model, SAND);
    }
  };
}
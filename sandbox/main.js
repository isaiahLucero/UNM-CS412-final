// Sandbox entry: wires the submarine module to a throwaway renderer, camera
// and test scene. Nothing in src/ imports from here.

import { Submarine, KeyboardControls } from '../src/submarine/index.js';
import { compose, translate, scale, rotateX, add } from '../src/math/transforms.js';
import { createRenderer, MOON_OFFSET } from './renderer.js';
import { FollowCamera } from './follow-camera.js';
import { buildTestScene, FLOOR_Y } from './test-objects.js';
import { initShadingUI } from './shaderUI.js';
import { cylinderObstacle } from '../src/creatures/creatures.js';
import { createSpawner, scatterScenery } from '../src/creatures/spawner.js';
import { createSeaLife } from '../src/creatures/sea-life.js';
import { SEA_MESHES } from '../src/creatures/sea-shapes.js';
import { createSeabed, SEABED_MESH, SAND_TEXTURE, SAND_IMAGE } from '../src/seabed/seabed.js';

import '../src/underwater-world/ocean-math.js';
import '../src/underwater-world/ocean-shapes.js';
import '../src/underwater-world/ocean-objects.js';
import '../src/underwater-world/ocean-layout.js';
import '../src/underwater-world/ocean-spawn.js';

const canvas = document.getElementById('glcanvas');
const fatal = document.getElementById('fatal');

let renderer;
try {
  renderer = createRenderer(canvas);
} catch (err) {
  fatal.style.display = 'grid';
  fatal.textContent = err.message;
  throw err;
}

const sub = new Submarine({
  position: [0, 40, 0],
  bounds: { minY: FLOOR_Y + 1.9, maxY: 40 }   // keep the stowed arm off the sandbox floor
});
const controls = new KeyboardControls();
const camera = new FollowCamera(canvas, { floorY: FLOOR_Y });

// Press C to switch between first-person and third-person.
window.addEventListener('keydown', e => {
  if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
    camera.toggleView();
  }
});

let flashlightOn = false;
window.addEventListener('keydown', e => {
  if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
    flashlightOn = !flashlightOn;
  }
});

const scene = buildTestScene();


// Keep-out zones for the rocks in test-objects.js, so no pit gets dug under them, fish don't swim
// through them and no coral lands on top of them. [x, z, radius, top]
const propZones = [
  [-8, -14, 2.2, 2.1], [10, -22, 3.0, 2.9], [-16, 6, 2.6, 2.5], [14, 10, 1.6, 1.5], [3, -40, 4.0, 3.8]
].map(([x, z, r, top]) => cylinderObstacle(x, z, r, FLOOR_Y + top));


// ---------- Seabed: an endless floor of dunes and pits (src/seabed) ----------
const seabed = createSeabed({
  floorY: FLOOR_Y,
  // no pits under the rocks, or around the sub's start and the coral and vents placed in front of it
  keepClear: [...propZones, { x: 0, z: -6, r: 18 }]
});
renderer.addMesh(SEABED_MESH, seabed.mesh);
renderer.addTexture(SAND_TEXTURE, SAND_IMAGE);   // the sand image; plain sand color shows until it loads
// ---------- end of seabed setup ----------

renderer.addTexture('sky', '../assets/sky/night-sky.png')


// ---------- Sea life: fish, schools, jellyfish, coral and vents (src/creatures) ----------
// Register the sea life's extra shape (the tapered vent) so the renderer can draw it
for (const [key, data] of Object.entries(SEA_MESHES)) renderer.addMesh(key, data);

const seaLife = createSeaLife();

// A few pieces right in front of the starting spot, then more scattered across one seabed tile.
// The scenery repeats along with the floor tiles, so there's coral and vents wherever you go.
// Each one sits on the seabed (heightAt). scatterScenery keeps clear of the props, the pits,
// these pieces and the sub's start (0, 6).
seaLife.addCoral(-4, -5, seabed.heightAt(-4, -5));
seaLife.addCoral(5, -9, seabed.heightAt(5, -9), 1.2);
seaLife.addVent(-12, -18, seabed.heightAt(-12, -18), 1.3);
seaLife.addVent(12, -4, seabed.heightAt(12, -4));
scatterScenery(seaLife, {
  corals: 40, vents: 10, floorY: FLOOR_Y, groundAt: seabed.heightAt,
  bounds: [-120, 120, -120, 120], wrap: seabed.size,  // one 240 m tile, keeping spacing across its edges
  keepClear: [...propZones, ...seabed.pits, ...seaLife.obstacles, { x: 0, z: 6, r: 4 }]
});

// Keep-out zones the fish swerve around: the coral and vents in the tiles around the sub (they repeat
// with the floor), plus the rocks. Rebuilt only when the sub moves into a new tile.
let obstacles = [], obstaclesTile = '';
function updateObstacles(pos) {
  const tile = seabed.tileIndex(pos).join();
  if (tile === obstaclesTile) return;
  obstaclesTile = tile;
  obstacles = [...propZones, ...seabed.tilesAround(pos).flatMap(([dx, dz]) =>
    seaLife.obstacles.map(o => ({ ...o, x: o.x + dx, z: o.z + dz })))];
}
updateObstacles(sub.getPosition());

// The crowd of fish, schools and jellyfish that lives around the sub and gets recycled as you explore
const spawner = createSpawner(seaLife, {
  center: () => sub.getPosition(),
  floorY: FLOOR_Y,
  ceilingY: 36,                                       // same as the sub's maxY, the top of the water here
  obstacles                                           // no bounds: the floor never ends
});

// The sub, in the shape creatures swerve around (anything with pos and size). pos is refreshed every frame.
const subForFish = { pos: sub.getPosition(), size: 2.5 };
// ---------- end of sea life setup ----------

// Add custom underwater shapes
const shapes = window.UnderwaterWorld.geometry;
renderer.addMesh('triangle', shapes.createTriangle());
renderer.addMesh('crystal', shapes.createCrystal());

// Create and place ocean floor objects
const ocean = window.UnderwaterWorld.createOceanObjects();
window.UnderwaterWorld.placeOceanFloor(ocean, FLOOR_Y);

// Create and position fish and squid
const oceanSpawn = window.UnderwaterWorld.createOceanSpawner(ocean, FLOOR_Y);
oceanSpawn.update(sub.getPosition());

const debugToggle = document.getElementById('showDebug');
const markerMat = (emissive) => ({ color: [0, 0, 0], diffuse: 0, specular: 0, shininess: 1, emissive });
const CLAW_TIP_MAT = markerMat([0.2, 1.0, 0.9]);
const BEAM_MAT = markerMat([1.0, 0.9, 0.5]);

initShadingUI();

const hud = {
  speed: document.getElementById('hudSpeed'),
  depth: document.getElementById('hudDepth'),
  heading: document.getElementById('hudHeading'),
  prop: document.getElementById('hudProp'),
  joints: document.getElementById('hudJoints'),
  tip: document.getElementById('hudTip'),
  camera: document.getElementById('hudCamera')
};
const fmt = (x, d = 1) => (x >= 0 ? '+' : '') + x.toFixed(d);
const PAD = 7;

function updateHud() {
  const pos = sub.getPosition();
  const f = sub.getForward();
  const deg = ((Math.atan2(-f[0], -f[2]) * 180 / Math.PI) + 360) % 360;
  hud.speed.textContent = `${sub.getSpeed().toFixed(2)} m/s`;
  hud.depth.textContent = `${pos[1].toFixed(1)} m above floor`;
  hud.heading.textContent = `${deg.toFixed(0)}°`;
  hud.camera.textContent = camera.mode === 'first' ? 'First-person' : 'Third-person';
  hud.prop.textContent = `${sub.propRate.toFixed(1)} rad/s`;
  const j = sub.arm.getJointAngles();
  hud.joints.textContent =
    `yaw   ${fmt(j.yaw).padStart(PAD)}°\npitch ${fmt(j.pitch).padStart(PAD)}°\n` +
    `elbow ${fmt(j.elbow).padStart(PAD)}°\nroll  ${fmt(j.roll).padStart(PAD)}°\nclaw  ${fmt(j.claw).padStart(PAD)}°`;
  hud.tip.textContent = sub.arm.getClawTipPosition().map(v => v.toFixed(2)).join(', ');
}

let last = 0, hudTimer = 0;
function frame(ms) {
  const t = ms / 1000;
  const dt = Math.min(0.05, last ? t - last : 0);
  last = t;

  const input = controls.getInput();
  sub.update(dt, input);
  oceanSpawn.update(sub.getPosition());
  const view = camera.update(dt, sub);

  // Sea life: recycle creatures that fell far behind, then move them all (they swerve around the sub too)
  subForFish.pos = sub.getPosition();
  updateObstacles(subForFish.pos);
  spawner.update(dt, { obstacles, others: [subForFish] });

  // Sandbox lights ride along with the sub so it's always readable.
  const p = sub.getPosition();
  const forward = sub.getForward();
  renderer.beginFrame(view, [
    { position: add(p, [6, 10, 5]), color: [1.0, 0.92, 0.8] },
    { position: add(p, [-8, 4, -7]), color: [0.35, 0.6, 0.9] },
    { position: add([p[0], 0, p[2]], MOON_OFFSET), color: [0.2, 0.3, 0.45] }
  ], {position: p, direction: forward, on: flashlightOn}, camera.eye, t);

  // sky box render
  const skyMatrix = compose(translate(p[0], 40, p[2]), scale(300, 300, 300)); 
  renderer.drawSky(skyMatrix, 'sky');

  const moonMat = { color: [0, 0, 0], 
    diffuse: 0.0, specular: 0.0, shininess: 1, emissive: [0.9, 0.92, 0.85] };
  const moonMatrix = compose(translate(...add([p[0], 0, p[2]], MOON_OFFSET)), scale(9, 9, 9));
  renderer.drawMesh('sphere', moonMatrix, moonMat);

    // snapping x and z pos to closet segment for planes
    const planeLength = 600;
    const sideSeg = Math.ceil(Math.sqrt(60000));
    const step = planeLength / sideSeg;

    const snapX = Math.floor(p[0] / step) * step;
    const snapZ = Math.floor(p[2] / step) * step;

    const seaMatrix = translate(snapX, 40, snapZ);


  seabed.forEachDrawable((mesh, matrix, material) => renderer.drawMesh(mesh, matrix, material), p);  // seabed tiles around the sub
  for (const item of scene) {
    if(item.mesh == 'plane'){
      renderer.drawWater(item.mesh, seaMatrix, item.material, t, camera.eye);
    }
    else renderer.drawMesh(item.mesh, item.matrix, item.material);
  }
  sub.forEachDrawable((mesh, matrix, material) => renderer.drawMesh(mesh, matrix, material));
  seaLife.forEachDrawable(t, (mesh, matrix, material) => renderer.drawMesh(mesh, matrix, material),
                          { offsets: seabed.tilesAround(p), center: p });  // sea life, scenery repeated with the floor

  renderer.drawSnow(t);

  // Draw underwater objects
  ocean.forEachDrawable(t, (mesh, matrix, mat) => {
    const material = {
      color: mat.color,
      diffuse: 0.85,
      specular: 0.2,
      shininess: 16,
      emissive: mat.emission
        ? mat.color.map(c => c * mat.emission)
        : [0, 0, 0]
    };

    renderer.drawMesh(mesh, matrix, material);
  });

  if (debugToggle.checked && camera.mode === 'third') {
    // Claw grab point and light-mount beam axis, drawn from the public API only.
    const tip = sub.arm.getClawTipPosition();
    renderer.drawMesh('sphere', compose(translate(...tip), scale(0.045, 0.045, 0.045)), CLAW_TIP_MAT);
    renderer.drawMesh('cylinder',
      compose(sub.getLightMountWorldMatrix(), translate(0, 0, -1.5), rotateX(Math.PI / 2), scale(0.012, 1.5, 0.012)),
      BEAM_MAT);
  }

  hudTimer -= dt;
  if (hudTimer <= 0) { updateHud(); hudTimer = 0.1; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Let teammates poke at it from the console: window.sub.getForward(), etc.
window.sub = sub;
window.sea = { spawner, seaLife, seabed, obstacles: () => obstacles };
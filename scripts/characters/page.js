/* global document, fetch, location, setTimeout */
// Runs inside headless Edge (see render.mjs): poses each 3D model and draws its dances.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { createDragon, DRAGONS } from './dragons.js';

// Layout shared with DanceSheet.cs: one picture per dance, 224 px cells, 12 across, two rows (slow dances four), feet on y = 208
const CELL = 224;
const COLS = 12;
const GROUND = 208;
const SS = 2; // drawn at twice the size, then scaled down
const TAU = Math.PI * 2;
const rad = (d) => (d * Math.PI) / 180;
const pos = (x) => Math.max(0, x);

// Slow dances last twice as long, so they get twice the frames to move just as smoothly
const framesOf = (dance) => (dance.startsWith('slow') ? 48 : 24);
// How long one loop takes when drawn, for the swing of hair and skirts: slow dances last four beats, the rest two
const DANCES = { slowA: 2, slowB: 2, danceA: 1, danceB: 1, danceC: 1, fastA: 0.8, fastB: 0.8 };

/* ---------- people: one set of moves for everyone, in T-pose axes (facing +Z, left hand on +X) ---------- */

const MOVES = {
  // Slow sway: weight drifts from foot to foot, arms float low
  slowA(r, u) {
    const s = Math.sin(TAU * u);
    const late = Math.sin(TAU * u - 0.8);
    r('hips', 0, 6 * s, 5 * s);
    r('spine', 2, -5 * s, -7 * s);
    r('chest', 0, 0, -4 * late);
    r('head', 7, 6 * s, 11 * late);
    r('leftUpperArm', -14, -10, -46 + 16 * late);
    r('rightUpperArm', -14, 10, 46 + 16 * late);
    r('leftLowerArm', 0, -30 - 8 * s, 12 + 12 * late);
    r('rightLowerArm', 0, 30 - 8 * s, -12 + 12 * late);
    r('leftUpperLeg', -5 - 8 * pos(-s), 0, 3 - 5 * s);
    r('rightUpperLeg', -5 - 8 * pos(s), 0, -3 - 5 * s);
    r('leftLowerLeg', 10 + 18 * pos(-s), 0, 0);
    r('rightLowerLeg', 10 + 18 * pos(s), 0, 0);
    return { yaw: 14 + 6 * s, shift: 0.035 * s, happy: 0.5 };
  },
  // Slow wave: one arm waves overhead like a light at a concert, the other hand rests on the chest
  slowB(r, u) {
    const s = Math.sin(TAU * u);
    const late = Math.sin(TAU * u - 0.6);
    r('hips', 0, 4 * s, 4 * s);
    r('spine', 0, 0, -8 * s);
    r('head', -6, 10, -9 * s);
    r('leftUpperArm', 0, -8, 66 - 20 * s);
    r('leftLowerArm', 0, 0, 12 - 24 * late);
    r('rightUpperArm', -34, 20, 58);
    r('rightLowerArm', 0, 112, 0);
    r('leftUpperLeg', -5 - 6 * pos(-s), 0, 4 - 4 * s);
    r('rightUpperLeg', -5 - 6 * pos(s), 0, -4 - 4 * s);
    r('leftLowerLeg', 10 + 14 * pos(-s), 0, 0);
    r('rightLowerLeg', 10 + 14 * pos(s), 0, 0);
    return { yaw: 8, shift: 0.03 * s, happy: 0.6 };
  },
  // Jump: off the floor on every beat, arms thrown up, turning a little each time
  fastA(r, u) {
    const side = u < 0.5 ? 1 : -1;
    const v = (u * 2) % 1;
    const jump = pos(Math.sin(TAU * v));
    const crouch = pos(-Math.sin(TAU * v));
    r('leftUpperArm', 0, 0, 62 - 74 * crouch);
    r('rightUpperArm', 0, 0, -62 + 74 * crouch);
    r('leftLowerArm', 0, -40 * crouch, 14);
    r('rightLowerArm', 0, 40 * crouch, -14);
    r('spine', 12 * crouch - 6 * jump, 0, 0);
    r('head', 8 * crouch - 12 * jump, 0, 0);
    r('leftUpperLeg', -44 * crouch - (side > 0 ? 46 : 0) * jump, 0, 10 * jump);
    r('rightUpperLeg', -44 * crouch - (side < 0 ? 46 : 0) * jump, 0, -10 * jump);
    r('leftLowerLeg', 78 * crouch + (side > 0 ? 88 : 12) * jump, 0, 0);
    r('rightLowerLeg', 78 * crouch + (side < 0 ? 88 : 12) * jump, 0, 0);
    return { yaw: 14 + 22 * side * jump, lift: jump * 0.11, happy: 1 };
  },
  // Rock out: wide stance, air guitar, the head going with every beat
  fastB(r, u) {
    const nod = (1 + Math.cos(2 * TAU * u)) / 2;
    const strum = Math.sin(4 * TAU * u);
    const s = Math.sin(TAU * u);
    r('hips', 0, 10 * s, 0);
    r('spine', 4 + 13 * nod, 6 * s, 5 * s);
    r('head', -14 + 44 * nod, 0, 10 * s);
    r('leftUpperArm', -30, -34, -30 + 8 * s);
    r('leftLowerArm', 0, -52, 26 + 6 * nod);
    r('rightUpperArm', -14, 14, 58);
    r('rightLowerArm', 0, 84 + 6 * strum, 24 * strum);
    r('leftUpperLeg', -26 - 16 * nod, 0, 22);
    r('rightUpperLeg', -18 - 14 * nod, 0, -22);
    r('leftLowerLeg', 34 + 26 * nod, 0, 0);
    r('rightLowerLeg', 30 + 24 * nod, 0, 0);
    return { yaw: 24 + 6 * s, happy: 0.8 };
  },
  // Wave it: hips swing from side to side, arms sway overhead
  danceA(r, u) {
    const s = Math.sin(TAU * u);
    const dip = (1 + Math.cos(2 * TAU * u)) / 2;
    r('hips', 0, 14 * s, 9 * s);
    r('spine', 0, -10 * s, -13 * s);
    r('chest', 0, -8 * s, -6 * s);
    r('head', 4 * dip, 8 * s, 12 * s);
    r('leftUpperArm', 0, -12, 38 + 22 * s);
    r('rightUpperArm', 0, 12, -38 + 22 * s);
    r('leftLowerArm', 0, -8, 34 + 26 * Math.sin(TAU * u - 0.7));
    r('rightLowerArm', 0, 8, -34 + 26 * Math.sin(TAU * u - 0.7));
    r('leftUpperLeg', -14 * dip - 16 * pos(-s), 0, 5 - 9 * s);
    r('rightUpperLeg', -14 * dip - 16 * pos(s), 0, -5 - 9 * s);
    r('leftLowerLeg', 28 * dip + 34 * pos(-s), 0, 0);
    r('rightLowerLeg', 28 * dip + 34 * pos(s), 0, 0);
    return { yaw: 10 + 8 * s, shift: 0.05 * s, happy: 0.7 };
  },
  // Shuffle: running on the spot with pumping arms
  danceB(r, u) {
    const s = Math.sin(TAU * u);
    const hop = Math.abs(s);
    r('leftUpperLeg', -72 * pos(s) + 16 * pos(-s), 0, 3);
    r('rightUpperLeg', -72 * pos(-s) + 16 * pos(s), 0, -3);
    r('leftLowerLeg', 84 * pos(s) + 10, 0, 0);
    r('rightLowerLeg', 84 * pos(-s) + 10, 0, 0);
    r('hips', 4, -10 * s, 0);
    r('spine', 7, 18 * s, 0);
    r('head', -4 + 8 * hop, -8 * s, 0);
    r('leftUpperArm', 50 * s - 10, 0, -58);
    r('rightUpperArm', -50 * s - 10, 0, 58);
    r('leftLowerArm', 0, -88, 0);
    r('rightLowerArm', 0, 88, 0);
    return { yaw: 30, lift: hop * 0.035, happy: 0.7 };
  },
  // Star: point to the sky with one hand, then the other, with a hip pop on the beat
  danceC(r, u) {
    const s = Math.sin(TAU * u);
    const snap = Math.sign(s) * Math.pow(Math.abs(s), 0.45);
    const l = (1 + snap) / 2;
    const q = 1 - l;
    r('hips', 0, 18 * snap, -8 * snap);
    r('spine', 0, -8 * snap, 10 * snap);
    r('head', -8, 12 * snap, -8 * snap);
    r('leftUpperArm', -20 * q, -20 * q, -62 * q + 62 * l);
    r('rightUpperArm', -20 * l, 20 * l, 62 * l - 62 * q);
    r('leftLowerArm', 0, -100 * q, 10 * l);
    r('rightLowerArm', 0, 100 * l, -10 * q);
    r('leftUpperLeg', -6 - 22 * q, 0, 10);
    r('rightUpperLeg', -6 - 22 * l, 0, -10);
    r('leftLowerLeg', 12 + 44 * q, 0, 0);
    r('rightLowerLeg', 12 + 44 * l, 0, 0);
    return { yaw: 12 - 16 * snap, shift: -0.035 * snap, happy: 1 };
  },
  // Sword dance: a big cut down on one beat, back up on the next
  slash(r, u) {
    const s = Math.sin(TAU * u);
    const cut = Math.sign(s) * Math.pow(Math.abs(s), 0.5);
    r('hips', 0, -26 * cut, 0);
    r('spine', 6, -22 * cut, 0);
    r('head', 0, 34 * cut, 0);
    r('rightUpperArm', -30 - 20 * cut, 62 + 30 * cut, 26 + 14 * cut - 60 * pos(-cut));
    r('rightLowerArm', 0, 22 + 30 * pos(-cut), 0);
    r('leftUpperArm', 24, 0, -38 + 14 * cut);
    r('leftLowerArm', 0, -46, 0);
    r('leftUpperLeg', -44 + 10 * cut, 0, 14);
    r('rightUpperLeg', 14 + 10 * cut, 0, -16);
    r('leftLowerLeg', 46, 0, 0);
    r('rightLowerLeg', 24, 0, 0);
    return { yaw: 26, slash: cut };
  },
  // Archery: draw on the first beat, let go on the second
  bow(r, u) {
    const draw = u < 0.55 ? Math.min(1, u / 0.38) : Math.max(0, 1 - (u - 0.55) / 0.06);
    const k = draw * draw * (3 - 2 * draw);
    r('hips', 0, -14, 0);
    r('spine', 0, -8, 3 * k);
    r('head', 0, 62, 0);
    r('leftUpperArm', 0, -4, 4);
    r('leftLowerArm', 0, 0, 0);
    r('rightUpperArm', 0, 48 - 40 * k, 6);
    r('rightLowerArm', 0, 118 + 24 * k, 0);
    r('leftUpperLeg', -26, 0, 14);
    r('rightUpperLeg', 6, 0, -14);
    r('leftLowerLeg', 30, 0, 0);
    r('rightLowerLeg', 14, 0, 0);
    return { yaw: 8, draw: k, flight: u >= 0.55 ? (u - 0.55) / 0.45 : null, shift: -0.12 };
  },
};

/* ---------- the cast ---------- */

// Filters recolour a model's own pictures; parts are matched by VRoid's material names
const CAST = {
  nova: { file: 'Vita.vrm', height: 164 },
  blade: {
    file: 'Vita.vrm', height: 164, props: ['katana'], moves: { danceC: 'slash' }, blade: '#c77dff',
    look: { clothes: 'sepia(1) hue-rotate(232deg) saturate(2.6) brightness(.82) contrast(1.15)', hair: 'brightness(.62) sepia(1) hue-rotate(225deg) saturate(3.2)', skin: 'none' },
  },
  luna: { file: 'Darkness_Shibu.vrm', height: 164 },
  melody: { file: 'Victoria_Rubin.vrm', height: 164 },
  archer: {
    file: 'Victoria_Rubin.vrm', height: 162, props: ['bow', 'ears'], moves: { danceC: 'bow' },
    look: { clothes: 'sepia(.55) hue-rotate(62deg) saturate(2.1) brightness(.68)', hair: 'sepia(.7) saturate(1.7) brightness(.92)', skin: 'none' },
  },
  clover: { file: 'Vivi.vrm', height: 158 },
  ren: { file: 'Sakurada_Fumiriya.vrm', height: 168 },
  ninja: {
    file: 'Sakurada_Fumiriya.vrm', height: 166, props: ['katana', 'mask', 'scarf'], moves: { danceC: 'slash' }, blade: '#6fd8ff',
    look: { clothes: 'grayscale(1) brightness(.55) sepia(.6) hue-rotate(190deg)', hair: 'grayscale(1) brightness(.42) sepia(.4) hue-rotate(190deg)', skin: 'grayscale(1) brightness(.3) sepia(.6) hue-rotate(190deg)' },
  },
  ...Object.fromEntries(Object.keys(DRAGONS).map((name) => [name, { dragon: true }])),
};

/* ---------- drawing ---------- */

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(CELL * SS, CELL * SS);
const camera = new THREE.OrthographicCamera(-CELL / 2, CELL / 2, GROUND, GROUND - CELL, 1, 4000);
camera.position.set(0, 0, 1000); // 1 unit = 1 px, the ground at y = 0

function stage(person) {
  const scene = new THREE.Scene();
  if (person) {
    // Anime shading has its own light and shade; more light only washes it out
    const sun = new THREE.DirectionalLight(0xffffff, Math.PI * 0.86);
    sun.position.set(0.5, 0.9, 1.6);
    scene.add(sun, new THREE.AmbientLight(0xffffff, 0.35));
    return scene;
  }
  const key = new THREE.DirectionalLight(0xfff4e4, 3.4);
  key.position.set(1, 2, 3);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 2.4);
  rim.position.set(-2, 1.5, -2);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404870, 1.5), key, rim);
  return scene;
}

const HEAT = {
  fire: ['255,250,214', '255,206,84', '255,122,30', '205,38,22'],
  ice: ['255,255,255', '176,240,255', '70,184,255', '40,84,230'],
  void: ['255,236,255', '236,142,255', '164,64,255', '72,24,190'],
};
const noise = (n) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };

function puff(ctx, x, y, size, color, alpha) {
  if (size < 0.4 || alpha <= 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, size);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(0.45, `rgba(${color},${alpha * 0.55})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - size, y - size, size * 2, size * 2);
}

/** A roaring stream; every particle lives a whole number of times per loop, so it repeats without a seam. */
function breathe(ctx, x, y, u, power, kind, angle) {
  const heat = HEAT[kind];
  for (const pass of [0, 1]) {
    ctx.globalCompositeOperation = pass ? 'lighter' : 'source-over';
    for (let i = 0; i < 130; i++) {
      const life = (u * 2 + noise(i)) % 1;
      const spread = (noise(i + 200) - 0.5) * (0.35 + 0.5 * life);
      const reach = 112 * power * Math.pow(life, 0.8);
      const px = x + Math.cos(angle + spread) * reach;
      const py = y + Math.sin(angle + spread) * reach - life * life * 16 * noise(i + 90);
      const size = (3 + 15 * life) * power * (0.55 + noise(i + 50) * 0.7) * (pass ? 0.6 : 1);
      puff(ctx, px, py, size, heat[Math.min(3, Math.floor(life * 3.6 + (pass ? 0 : 0.8)))], (1 - life) ** 1.2 * (pass ? 0.5 : 0.6) * Math.min(1, Math.max(0, (CELL - px - size * 0.6) / 26)));
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Sparks drifting up around a dragon. */
function embers(ctx, u, kind) {
  for (let i = 0; i < 16; i++) {
    const life = (u + noise(i + 7)) % 1;
    const x = CELL * (0.1 + 0.8 * noise(i + 31)) + Math.sin(TAU * (life + noise(i))) * 6;
    const y = GROUND - 10 - noise(i + 61) * 110 - life * 60;
    puff(ctx, x, y, 1.6 + 2 * noise(i + 5), HEAT[kind][1], Math.sin(Math.PI * life) * 0.9);
  }
}

async function load(file) {
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  return loader.loadAsync(`/models/${file}`);
}

const mesh = (g, color, extra = {}) => new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.5, side: THREE.DoubleSide, ...extra }));

/** What they carry and wear, in metres, on the model's own bones. */
function dress(vrm, def) {
  const parts = {};
  const on = (bone, object) => {
    // Bones of these models are turned round; the holder looks the way the character does
    const node = vrm.humanoid.getRawBoneNode(bone);
    const holder = new THREE.Group();
    holder.quaternion.copy(node.getWorldQuaternion(new THREE.Quaternion())).invert();
    holder.add(object);
    node.add(holder);
    return object;
  };
  const has = (p) => def.props?.includes(p);
  if (has('katana')) {
    const forge = () => {
    const sword = new THREE.Group();
    const blade = mesh(new THREE.BoxGeometry(0.012, 0.86, 0.034), '#f4fbff', { emissive: def.blade, emissiveIntensity: 0.9, metalness: 0.3 });
    blade.position.y = 0.55;
    const grip = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24), '#15151f');
    const guard = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 20), '#d8b25a', { metalness: 0.6 });
    guard.position.y = 0.12;
    sword.add(blade, grip, guard);
    return sword;
    };
    const sword = forge();
    parts.sheathed = forge();
    parts.sheathed.position.set(-0.17, 0.2, -0.13);
    parts.sheathed.rotation.z = -2.35 + Math.PI * 2;
    parts.sheathed.scale.setScalar(0.92);
    on('chest', parts.sheathed);
    sword.position.set(-0.07, -0.02, 0.02);
    sword.rotation.set(1.2, 0, 0.95);
    parts.sword = on('rightHand', sword);
    parts.tip = new THREE.Object3D();
    parts.tip.position.y = 0.95;
    sword.add(parts.tip);
  }
  if (has('mask')) {
    const cloth = mesh(new THREE.SphereGeometry(0.1, 24, 12, 0, TAU, Math.PI * 0.5, Math.PI * 0.42), '#10131f');
    cloth.scale.set(0.8, 1.12, 0.98);
    cloth.position.set(0, 0.062, 0.03);
    const band = mesh(new THREE.CylinderGeometry(0.103, 0.103, 0.03, 28, 1, true), '#1a2036');
    band.scale.set(0.92, 1, 1.02);
    band.position.set(0, 0.155, 0.01);
    const plate = mesh(new THREE.BoxGeometry(0.075, 0.026, 0.01), '#cfd8e6', { metalness: 0.7, roughness: 0.25 });
    plate.position.set(0, 0.155, 0.114);
    const face = new THREE.Group();
    face.add(cloth, band, plate);
    on('head', face);
  }
  if (has('scarf')) {
    const wrap = mesh(new THREE.TorusGeometry(0.068, 0.034, 10, 24), '#c3142d');
    wrap.rotation.x = Math.PI / 2 - 0.2;
    wrap.scale.set(1.12, 1, 1);
    wrap.position.y = 0.035;
    const scarf = new THREE.Group();
    parts.tails = [0, 1].map(() => {
      const g = new THREE.PlaneGeometry(1, 1, 16, 1);
      const m = mesh(g, '#c3142d', { emissive: '#4a0410', emissiveIntensity: 0.6 });
      scarf.add(m);
      return g;
    });
    scarf.add(wrap);
    on('neck', scarf);
  }
  if (has('ears')) for (const side of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.02, 0.15, 10), '#ffe3d3', { emissive: '#ffd9c6', emissiveIntensity: 0.35 });
    ear.scale.z = 0.45;
    ear.position.set(side * 0.13, 0.085, -0.01);
    ear.rotation.z = side * -1.2;
    on('head', ear);
  }
  if (has('bow')) {
    const bow = new THREE.Group();
    const limb = new THREE.CatmullRomCurve3([[-0.2, 0.56], [-0.13, 0.5], [0.02, 0.28], [0.045, 0], [0.02, -0.28], [-0.13, -0.5], [-0.2, -0.56]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    bow.add(mesh(new THREE.TubeGeometry(limb, 40, 0.014, 8), '#d9a441', { emissive: '#6b3d00', emissiveIntensity: 0.4, metalness: 0.4 }));
    bow.position.set(0.05, -0.01, 0.03);
    parts.bow = on('leftHand', bow);
  }
  return parts;
}

function recolour(model, look) {
  const done = new Map();
  model.traverse((o) => {
    for (const m of o.isMesh ? [o.material].flat() : []) {
      const name = m.name;
      const kind = /HAIR/i.test(name) && !/HairBack.*SKIN/i.test(name) ? 'hair' : /CLOTH|Tops|Bottoms|Shoes|Onepiece|Accessory/i.test(name) ? 'clothes' : /Body.*SKIN|Body_00/i.test(name) ? 'skin' : null;
      if (!kind || look[kind] === 'none' || done.has(m)) continue;
      done.set(m, true);
      for (const slot of ['map', 'shadeMultiplyTexture', 'emissiveMap']) {
        const t = m[slot];
        if (!t?.image) continue;
        const c = document.createElement('canvas');
        c.width = t.image.width;
        c.height = t.image.height;
        const g = c.getContext('2d');
        g.filter = look[kind];
        g.drawImage(t.image, 0, 0);
        const copy = t.clone();
        copy.image = c;
        copy.needsUpdate = true;
        m[slot] = copy;
      }
      m.needsUpdate = true;
    }
  });
}

/** An anime character: every bone turns from its T-pose, and hair and skirts swing by themselves. */
async function person(def) {
  const gltf = await load(def.file);
  const vrm = gltf.userData.vrm;
  const model = gltf.scene;
  VRMUtils.rotateVRM0(vrm);
  model.traverse((o) => { o.frustumCulled = false; });
  model.updateMatrixWorld(true);
  if (def.look) recolour(model, def.look);
  const parts = dress(vrm, def);

  const turned = new THREE.Group(); // 1 unit = 1 px, feet on the ground
  const tall = new THREE.Box3().setFromObject(gltf.scene).max.y;
  turned.scale.setScalar(def.height / Math.min(tall, 1.95));
  turned.add(model);
  const flip = vrm.meta?.metaVersion === '0' ? -1 : 1;
  const turn = (name, x, y, z) => vrm.humanoid.getNormalizedBoneNode(name)?.rotation.set(rad(x) * flip, rad(y), rad(z) * flip);
  const at = (name) => vrm.humanoid.getRawBoneNode(name).getWorldPosition(new THREE.Vector3());
  const restAnkle = Math.min(at('leftFoot').y, at('rightFoot').y);
  let trail = [];

  return {
    model: turned,
    person: true,
    pose(row, u, dt) {
      turned.position.set(0, 0, 0);
      vrm.humanoid.resetNormalizedPose();
      const how = MOVES[def.moves?.[row] ?? row](turn, u);
      const face = vrm.expressionManager;
      face?.setValue('blink', row === 'slowA' ? 0.75 : u > 0.86 && u < 0.94 ? 1 : 0);
      face?.setValue('happy', def.props?.includes('mask') ? 0 : (how.happy ?? 0) * 0.6);
      if (parts.sword) {
        parts.sword.visible = how.slash !== undefined;
        parts.sheathed.visible = !parts.sword.visible;
      }
      for (const [n, g] of (parts.tails ?? []).entries()) {
        const p = g.attributes.position;
        for (let i = 0; i <= 16; i++) for (let j = 0; j < 2; j++) {
          const k = i / 16;
          const w = Math.sin(TAU * (u - k * 0.9) + n * 1.4);
          p.setXYZ(j * 17 + i, (n ? 0.05 : -0.05) - k * 0.32 + w * 0.05 * k, 0.03 - k * 0.2 + w * 0.09 * k + (j - 0.5) * (0.07 + 0.05 * k), -0.07 - k * 0.42);
        }
        p.needsUpdate = true;
        g.computeVertexNormals();
      }
      turned.rotation.y = rad(how.yaw);
      turned.updateMatrixWorld(true);
      vrm.update(dt);
      turned.updateMatrixWorld(true);
      const feet = Math.min(at('leftFoot').y, at('rightFoot').y) - restAnkle;
      const low = feet;
      turned.position.set((how.shift ?? 0) * def.height, (how.lift ?? 0) * def.height - low, 0);
      turned.updateMatrixWorld(true);

      const fx = {};
      if (parts.tip && how.slash !== undefined) {
        trail.push(parts.tip.getWorldPosition(new THREE.Vector3()));
        trail = trail.slice(-6);
        fx.trail = trail;
        fx.color = def.blade;
      } else trail = [];
      if (parts.bow && how.draw !== undefined) {
        fx.bow = [new THREE.Vector3(-0.2, 0.56, 0), new THREE.Vector3(-0.2, -0.56, 0)].map((v) => parts.bow.localToWorld(v));
        fx.hand = at('rightHand');
        fx.grip = at('leftHand');
        fx.draw = how.draw;
        fx.flight = how.flight;
      }
      return fx;
    },
    warmUp: 2,
  };
}

function extras(ctx, fx, u) {
  const X = (p) => CELL / 2 + p.x;
  const Y = (p) => GROUND - p.y;
  if (fx.embers) embers(ctx, u, fx.embers);
  if (fx.fire) breathe(ctx, X(fx.fire), Y(fx.fire), u, fx.power * (0.72 + 0.28 * Math.sin(TAU * u)), fx.kind, fx.angle);
  if (fx.trail) {
    ctx.lineCap = 'butt';
    const arc = fx.trail.length > 1 ? new THREE.CatmullRomCurve3(fx.trail).getPoints(30) : [];
    for (let i = 1; i < arc.length; i++) {
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = (i / arc.length) ** 2 * 0.6;
      ctx.lineWidth = 1 + 4 * (i / arc.length);
      ctx.beginPath();
      ctx.moveTo(X(arc[i - 1]), Y(arc[i - 1]));
      ctx.lineTo(X(arc[i]), Y(arc[i]));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (fx.bow) {
    const [a, b] = fx.bow;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const nock = { x: mid.x + (fx.hand.x - mid.x) * fx.draw, y: mid.y + (fx.hand.y - mid.y) * fx.draw };
    ctx.strokeStyle = 'rgba(235,255,240,.9)';
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(X(a), Y(a)); ctx.lineTo(X(nock), Y(nock)); ctx.lineTo(X(b), Y(b)); ctx.stroke();
    const arrow = (x, y, alpha) => {
      const g = ctx.createLinearGradient(x, 0, x + 62, 0);
      g.addColorStop(0, 'rgba(120,255,170,0)');
      g.addColorStop(1, `rgba(214,255,224,${alpha})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 62, y); ctx.stroke();
      puff(ctx, x + 62, y, 7, '170,255,196', alpha);
    };
    if (fx.flight === null) { if (fx.draw > 0.15) arrow(X(nock), Y(nock), fx.draw); }
    else if (fx.flight < 0.5) arrow(X(fx.grip) - 40 + fx.flight * 230, Y(fx.grip), 1 - fx.flight * 2);
  }
}

async function send(name, canvas) {
  const body = canvas.toDataURL('image/png').split(',')[1];
  // Headless Edge drops a request now and then during a long run; sending again is enough
  for (let left = 5; ; left--) {
    try {
      return await fetch(`/save?${name}`, { method: 'POST', body });
    } catch (error) {
      if (!left) throw error;
      await new Promise((again) => setTimeout(again, 500));
    }
  }
}

// One character per page load, so each starts with fresh memory
const [name, only] = (await (await fetch(`/next?${Object.keys(CAST)}`)).text()).split(':');
if (name) {
  const def = CAST[name];
  const actor = def.dragon ? createDragon(name) : await person(def);
  const scene = stage(actor.person);
  scene.add(actor.model);

  const sheet = document.createElement('canvas');
  sheet.width = CELL * COLS;
  const ctx = sheet.getContext('2d');
  const cell = document.createElement('canvas');
  cell.width = cell.height = CELL;
  const c2 = cell.getContext('2d');
  c2.imageSmoothingQuality = 'high';

  for (const [dance, seconds] of Object.entries(DANCES)) {
    if (only && !only.split(',').includes(dance)) continue;
    const FRAMES = framesOf(dance);
    sheet.height = (CELL * FRAMES) / COLS; // also clears it
    // Hair and skirts swing: run the loop a few times so the last frame flows into the first
    for (let i = -FRAMES * actor.warmUp; i < FRAMES; i++) {
      const u = (((i % FRAMES) + FRAMES) % FRAMES) / FRAMES;
      const fx = actor.pose(dance, u, seconds / FRAMES);
      if (i < 0) continue;
      renderer.render(scene, camera);
      c2.clearRect(0, 0, CELL, CELL);
      // A thin light edge keeps dark outfits readable on a dark screen; dragons glow
      c2.filter = fx.glow ? `drop-shadow(0 0 5px ${fx.glow}90)` : 'drop-shadow(0 0 1px rgba(255,255,255,.55))';
      c2.drawImage(renderer.domElement, 0, 0, CELL, CELL);
      c2.filter = 'none';
      extras(c2, fx, u);
      ctx.drawImage(cell, (i % COLS) * CELL, Math.floor(i / COLS) * CELL);
    }
    await send(`${name}/${dance}`, sheet);
  }
  await fetch(`/log?drew ${name}`);
  location.reload();
} else await fetch('/done');

/* global document */
// Original dragons, sculpted in code: a scaled body swept along a moving spine, with a horned head, mane, whiskers,
// claws and (for two of them) bat wings. 1 unit = 1 px, the ground at y = 0, facing right.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const pos = (x) => Math.max(0, x);

export const DRAGONS = {
  azure: { body: '#1668d8', deep: '#07174f', belly: '#d8f6ff', mane: '#a9ecff', horn: '#f2fbff', glow: '#37c8ff', eye: '#eaffff', breath: 'ice', shape: 'serpent', antlers: true },
  jade: { body: '#0f9d6c', deep: '#063a35', belly: '#fff3cf', mane: '#fbfff2', horn: '#ffcf5a', glow: '#66ffb8', eye: '#ffe45c', breath: 'fire', shape: 'serpent', antlers: true },
  inferno: { body: '#a5121c', deep: '#1c0508', belly: '#ff9a3d', mane: '#ff5a1f', horn: '#2a1414', glow: '#ff5a1c', eye: '#ffe066', breath: 'fire', shape: 'winged', wing: '#7d0d16', web: '#ff6a26' },
  shadow: { body: '#35207a', deep: '#0a0620', belly: '#b18cff', mane: '#9a5cff', horn: '#d9ccff', glow: '#a04bff', eye: '#ff6bf2', breath: 'void', shape: 'winged', wing: '#1d1148', web: '#7a37e8' },
};

// Spines from head to tail
const SPINES = {
  serpent: [V(56, 142, 24), V(38, 158, 16), V(8, 156, -4), V(-9, 132, -10), V(6, 106, 6), V(36, 88, 18), V(44, 58, 8), V(16, 36, -10), V(-24, 42, -16), V(-52, 66, -8), V(-66, 98, 4), V(-88, 116, 8)],
  winged: [V(58, 138, 14), V(44, 146, 10), V(28, 134, 4), V(20, 112, 0), V(8, 90, 0), V(-10, 76, 0), V(-32, 66, 0), V(-54, 48, 4), V(-72, 26, 10), V(-88, 20, 12), V(-98, 34, 8)],
};
const GIRTH = {
  serpent: [[0, 7.5], [0.08, 7.5], [0.25, 11], [0.5, 11.5], [0.75, 8], [0.92, 3.4], [1, 0.8]],
  winged: [[0, 7], [0.1, 7.5], [0.24, 11], [0.38, 19], [0.5, 17], [0.62, 10], [0.8, 5.5], [1, 0.8]],
};

function lookup(table, t) {
  for (let i = 1; i < table.length; i++) {
    const [a, va] = table[i - 1];
    const [b, vb] = table[i];
    if (t <= b) { const k = (t - a) / (b - a); return va + (vb - va) * k * k * (3 - 2 * k); }
  }
  return table[table.length - 1][1];
}

function scales() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#5a5a5a';
  g.fillRect(0, 0, 128, 128);
  for (let y = 5; y >= -1; y--) for (let x = -1; x < 5; x++) {
    const cx = x * 32 + (y % 2 ? 16 : 0) + 16, cy = y * 25.6 + 12;
    const f = g.createRadialGradient(cx, cy - 4, 2, cx, cy, 21);
    f.addColorStop(0, '#ffffff'); f.addColorStop(0.65, '#cfcfcf'); f.addColorStop(0.92, '#6a6a6a'); f.addColorStop(1, '#2c2c2c');
    g.fillStyle = f;
    g.beginPath(); g.ellipse(cx, cy, 17, 21, 0, 0, TAU); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Standard shading plus a coloured glow along the silhouette. */
function glowing(params, glow, power = 1.2, sharp = 2.2) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide, ...params });
  m.onBeforeCompile = (s) => {
    s.uniforms.gnGlow = { value: new THREE.Color(glow).multiplyScalar(power) };
    s.fragmentShader = `uniform vec3 gnGlow;\n${s.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += gnGlow * pow(1. - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0., 1.), ${sharp.toFixed(2)});`
    );
  };
  return m;
}

const cone = (length, radius, material, sides = 5) => {
  const g = new THREE.ConeGeometry(radius, length, sides);
  g.translate(0, length / 2, 0);
  return new THREE.Mesh(g, material);
};

const tube = (points, radius, material, taper = 0.15) => {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, 20, radius, 6);
  const p = g.attributes.position;
  for (let i = 0; i <= 20; i++) {
    const c = curve.getPointAt(i / 20);
    const k = 1 - (1 - taper) * (i / 20);
    for (let j = 0; j <= 6; j++) {
      const n = i * 7 + j;
      p.setXYZ(n, c.x + (p.getX(n) - c.x) * k, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k);
    }
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
};

/** Head at the origin, looking along +X, about 40 long. */
function buildHead(d, mats) {
  const head = new THREE.Group();
  const blob = (x, y, z, sx, sy, sz, m, parent = head) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), m);
    b.position.set(x, y, z);
    b.scale.set(sx, sy, sz);
    parent.add(b);
    return b;
  };
  blob(2, 1, 0, 11, 9, 9, mats.skin);
  blob(13, 0.5, 0, 12, 5.6, 6.2, mats.skin);
  blob(23, 1.4, 0, 6, 4.6, 5.4, mats.skin);
  for (const z of [-1, 1]) {
    blob(27, 4.2, z * 2.6, 2.2, 1.8, 1.6, mats.skin);
    const brow = blob(8, 7, z * 5, 7, 2.2, 2.6, mats.dark);
    brow.rotation.z = -0.3;
    const eye = blob(10, 4, z * 6.2, 3, 1.7, 1.4, mats.eye);
    eye.rotation.z = -0.25;
    eye.name = 'eye';
    // Cheek spikes sweep back
    for (let i = 0; i < 4; i++) {
      const s = cone(13 - i * 1.6, 2.1, i % 2 ? mats.mane : mats.horn);
      s.position.set(-2 - i * 1.4, 3 - i * 3.4, z * 7);
      s.rotation.set(z * 0.5, 0, 1.75 + i * 0.16);
      head.add(s);
    }
    if (d.antlers) {
      head.add(tube([V(0, 7, z * 4), V(-9, 16, z * 7), V(-20, 22, z * 9), V(-29, 33, z * 10)], 2.1, mats.horn));
      head.add(tube([V(-12, 18, z * 7.5), V(-12, 26, z * 10), V(-8, 32, z * 12)], 1.5, mats.horn));
      head.add(tube([V(-20, 22, z * 9), V(-30, 23, z * 12), V(-37, 27, z * 13)], 1.3, mats.horn));
    } else {
      head.add(tube([V(0, 7, z * 5), V(-11, 13, z * 9), V(-24, 14, z * 11), V(-37, 22, z * 9)], 3.2, mats.horn, 0.08));
      head.add(tube([V(-3, 3, z * 7), V(-12, 5, z * 11), V(-22, 3, z * 12)], 2, mats.horn, 0.08));
    }
    for (let i = 0; i < 5; i++) {
      const tooth = cone(i === 0 ? 5 : 3, 0.9, mats.tooth, 4);
      tooth.position.set(25 - i * 3.6, -2.2, z * (3.4 + i * 0.4));
      tooth.rotation.z = Math.PI;
      head.add(tooth);
    }
  }
  const crest = cone(12, 2, mats.mane);
  crest.position.set(-2, 8, 0);
  crest.rotation.z = 1.1;
  head.add(crest);

  const jaw = new THREE.Group();
  jaw.position.set(2, -3, 0);
  blob(11, -2.5, 0, 13, 2.7, 5, mats.dark, jaw);
  blob(11, -1.2, 0, 11.5, 1.8, 3.8, mats.mouth, jaw);
  for (const z of [-1, 1]) for (let i = 0; i < 4; i++) {
    const tooth = cone(i === 0 ? 4 : 2.6, 0.8, mats.tooth, 4);
    tooth.position.set(20 - i * 3.6, -1, z * (2.8 + i * 0.5));
    jaw.add(tooth);
  }
  for (let i = 0; i < 4; i++) {
    const beard = cone(11 - i * 1.5, 1.6, mats.mane);
    beard.position.set(13 - i * 5, -4, 0);
    beard.rotation.z = 2.5;
    jaw.add(beard);
  }
  head.add(jaw);
  return { head, jaw };
}

function buildWing(d, mats) {
  const wing = new THREE.Group();
  const shoulder = V(0, 0), elbow = V(-10, 30), wrist = V(2, 54);
  const tips = [V(-34, 84), V(-64, 62), V(-72, 32), V(-56, 4)];
  const outline = [shoulder, elbow, wrist];
  const pts = [];
  // The skin hangs in curves between the finger tips
  const edge = [...tips, V(-16, -10)];
  for (let i = 0; i < edge.length - 1; i++) {
    const mid = edge[i].clone().add(edge[i + 1]).multiplyScalar(0.5).lerp(wrist, 0.24);
    pts.push(...new THREE.QuadraticBezierCurve3(edge[i], mid, edge[i + 1]).getPoints(7).slice(0, i === edge.length - 2 ? undefined : -1));
  }
  const loop = [...outline, ...pts];
  const flat = THREE.ShapeUtils.triangulateShape(loop.map((p) => new THREE.Vector2(p.x, p.y)), []);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(loop.flatMap((p) => [p.x, p.y, 0]), 3));
  const far = new THREE.Color(d.web), near = new THREE.Color(d.wing);
  g.setAttribute('color', new THREE.Float32BufferAttribute(loop.flatMap((p) => near.clone().lerp(far, Math.min(1, p.distanceTo(wrist) / 75) ** 1.5).toArray()), 3));
  g.setIndex(flat.flat());
  g.computeVertexNormals();
  wing.add(new THREE.Mesh(g, mats.web));
  wing.add(tube([shoulder, elbow, wrist], 3.4, mats.skin, 0.6));
  for (const tip of tips) wing.add(tube([wrist, wrist.clone().lerp(tip, 0.5).add(V(-2, 4)), tip], 1.7, mats.skin, 0.2));
  const claw = cone(9, 1.7, mats.horn);
  claw.position.copy(wrist);
  claw.rotation.z = -0.4;
  wing.add(claw);
  return wing;
}

function buildLeg(mats, size) {
  const leg = new THREE.Group();
  const part = (x, y, rx, ry, rz) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mats.skin);
    m.position.set(x, y, 0);
    m.scale.set(rx, ry, 4.4);
    m.rotation.z = rz;
    leg.add(m);
  };
  part(-3, -7, 5.4, 10, -0.45);
  part(-3, -18, 3.4, 8, 0.6);
  part(2, -25, 5, 2.8, 0);
  for (const z of [-3, 0, 3]) {
    const c = cone(7, 1.4, mats.horn);
    c.position.set(5, -25, z);
    c.rotation.z = -2.1;
    leg.add(c);
  }
  leg.scale.setScalar(size);
  return leg;
}

const RINGS = 150;
const SIDES = 18;

export function createDragon(name) {
  const d = DRAGONS[name];
  const winged = d.shape === 'winged';
  const map = scales();
  map.repeat.set(1, 1);
  const mats = {
    body: glowing({ vertexColors: true, map, bumpMap: map, bumpScale: 2.4 }, d.glow, 1.1),
    skin: glowing({ color: d.body }, d.glow, 1.1),
    dark: glowing({ color: d.deep }, d.glow, 0.9),
    mane: glowing({ color: d.mane, emissive: d.mane, emissiveIntensity: 0.3 }, d.glow, 0.7),
    horn: glowing({ color: d.horn, roughness: 0.3 }, d.glow, 0.5),
    web: glowing({ vertexColors: true, roughness: 0.7, emissive: d.web, emissiveIntensity: 0.16 }, d.glow, 0.35),
    tooth: new THREE.MeshStandardMaterial({ color: '#fff8ea', roughness: 0.3 }),
    mouth: new THREE.MeshBasicMaterial({ color: d.breath === 'ice' ? '#7fe9ff' : d.breath === 'void' ? '#d56bff' : '#ff8a2a' }),
    eye: new THREE.MeshBasicMaterial({ color: d.eye }),
  };
  const model = new THREE.Group();
  const turned = new THREE.Group();
  turned.add(model);

  // Body skin: rewritten every frame
  const geo = new THREE.BufferGeometry();
  const count = (RINGS + 1) * (SIDES + 1);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const uv = new Float32Array(count * 2);
  const index = [];
  const back = new THREE.Color(d.deep), flank = new THREE.Color(d.body), belly = new THREE.Color(d.belly);
  const mix = new THREE.Color();
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SIDES; j++) {
    const n = i * (SIDES + 1) + j;
    uv[n * 2] = (j / SIDES) * 3;
    uv[n * 2 + 1] = (i / RINGS) * 17;
    const up = Math.cos((j / SIDES) * TAU); // 1 on the back, -1 on the belly
    if (up > 0) mix.copy(flank).lerp(back, up ** 1.6 * 0.85);
    else mix.copy(flank).lerp(belly, Math.min(1, Math.max(0, -up - 0.35) * 2.4));
    geo.attributes.color.setXYZ(n, mix.r, mix.g, mix.b);
    if (i < RINGS && j < SIDES) index.push(n, n + SIDES + 1, n + 1, n + 1, n + SIDES + 1, n + SIDES + 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  const skin = new THREE.Mesh(geo, mats.body);
  model.add(skin);

  const { head, jaw } = buildHead(d, mats);
  head.scale.setScalar(winged ? 0.98 : 1.06);
  model.add(head);

  const fins = [];
  for (let i = 0; i < 38; i++) {
    const t = 0.05 + (i / 38) * 0.9;
    const f = cone(1, 1, i % 2 && !winged ? mats.mane : winged ? mats.horn : mats.mane, 4);
    f.userData = { t, size: (winged ? 9 : 13) * (1 - t * 0.6) * (i % 2 ? 0.75 : 1) };
    model.add(f);
    fins.push(f);
  }
  const plume = [];
  for (let i = 0; i < 7; i++) {
    const f = cone(1, 1, i % 2 ? mats.horn : mats.mane, 4);
    f.userData = { a: (i - 3) * 0.24, size: 22 - Math.abs(i - 3) * 3 };
    model.add(f);
    plume.push(f);
  }
  const legs = (winged ? [[0.36, 0.95, 0.4], [0.56, 1.05, -0.2]] : [[0.27, 0.8, 0.5], [0.6, 0.72, 0.2]]).flatMap(([t, size, lean]) =>
    [-1, 1].map((side) => {
      const leg = buildLeg(mats, size);
      leg.userData = { t, side, lean };
      model.add(leg);
      return leg;
    })
  );
  const wings = winged ? [-1, 1].map((side) => { const w = buildWing(d, mats); w.userData = { side }; model.add(w); return w; }) : [];
  let threads = [];

  const basis = new THREE.Matrix4();
  const lengthwise = (points) => new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const frame = (curve, t) => {
    const p = curve.getPointAt(Math.min(1, Math.max(0, t)));
    const fwd = curve.getTangentAt(Math.min(1, Math.max(0, t))).negate();
    const flatUp = new THREE.Vector3(0, 0, 1).cross(fwd).normalize();
    return { p, fwd, flatUp, side: fwd.clone().cross(flatUp).normalize() };
  };

  const ROWS = {
    slowA: { wave: 0.7, sway: 10, bob: 3 },
    slowB: { wave: 0.8, sway: 34, bob: 5 },
    danceA: { wave: 1.7, sway: 16, bob: 9, nod: 0.3 },
    danceB: { wave: 0.9, breath: 1.1, bob: 4 },
    danceC: { wave: 1.2, spin: true, bob: 6 },
    fastA: { wave: 1.7, sway: 22, bob: 12, nod: 0.35, cycles: 2 },
    fastB: { wave: 1.1, loop: true, cycles: 2 },
  };

  return {
    model: turned,
    glow: d.glow,
    pose(row, whole) {
      const how = ROWS[row];
      const u = (whole * (how.cycles ?? 1)) % 1; // fast dances beat their wings twice per loop
      const s = Math.sin(TAU * u);
      const base = SPINES[d.shape];
      // Waves run from the head to the tail, and end where they began
      const points = base.map((b, i) => {
        const k = i / (base.length - 1);
        const amp = (winged ? 3 + 9 * k * k : 6 + 4 * k) * how.wave * (i === 0 ? 0.7 : 1);
        const phase = TAU * (u - k * (winged ? 0.8 : 1.3));
        return V(b.x + Math.cos(phase) * amp * 0.45, b.y + Math.sin(phase) * amp, b.z + Math.cos(phase + 1) * amp * 0.8);
      });
      const curve = lengthwise(points);
      curve.arcLengthDivisions = 300;
      const girth = GIRTH[d.shape];
      const up3 = new THREE.Vector3(0, 1, 0);
      const at = (t) => frame(curve, t);
      const P = geo.attributes.position;
      for (let i = 0; i <= RINGS; i++) {
        const t = i / RINGS;
        const f = at(t);
        const r = lookup(girth, t);
        for (let j = 0; j <= SIDES; j++) {
          const a = (j / SIDES) * TAU;
          const cu = Math.cos(a) * r, cs = Math.sin(a) * r * 0.88;
          P.setXYZ(i * (SIDES + 1) + j, f.p.x + f.flatUp.x * cu + f.side.x * cs, f.p.y + f.flatUp.y * cu + f.side.y * cs, f.p.z + f.flatUp.z * cu + f.side.z * cs);
        }
      }
      P.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();

      const h = at(0);
      // The head looks ahead rather than strictly along the neck
      const look = h.fwd.clone().lerp(V(1, -0.12, 0.38), 0.75).normalize();
      if (how.nod) look.y += Math.cos(2 * TAU * u) * how.nod;
      if (how.breath) look.y += 0.06 * s;
      look.normalize();
      const hSide = look.clone().cross(up3).normalize();
      const hUp = hSide.clone().cross(look).normalize();
      basis.makeBasis(look, hUp, hSide);
      head.quaternion.setFromRotationMatrix(basis);
      head.position.copy(h.p);
      const open = how.breath ? 0.5 + 0.14 * s : row === 'danceA' ? 0.12 + 0.25 * pos(Math.cos(2 * TAU * u)) : 0.12;
      jaw.rotation.z = -open;
      head.traverse((o) => { if (o.name === 'eye') o.scale.y = 1.7; });

      const plant = (m, p, dir, size, width) => {
        m.position.copy(p);
        m.quaternion.setFromUnitVectors(up3, dir.normalize());
        m.scale.set(width, size, width);
      };
      for (const f of fins) {
        const o = at(f.userData.t);
        const flutter = 0.18 * Math.sin(TAU * (u - f.userData.t * 2));
        plant(f, o.p.clone().addScaledVector(o.flatUp, lookup(girth, f.userData.t) * 0.8), o.flatUp.clone().addScaledVector(o.fwd, -0.95 + flutter), f.userData.size, winged ? 2.1 : 2.5);
      }
      const neck = at(0.03);
      for (const f of plume) {
        const flutter = 0.2 * Math.sin(TAU * u + f.userData.a * 5);
        plant(f, neck.p.clone(), neck.fwd.clone().negate().addScaledVector(neck.flatUp, 0.75 + flutter).addScaledVector(neck.side, f.userData.a * 2.4), f.userData.size, 3);
      }
      for (const leg of legs) {
        const { t, side, lean } = leg.userData;
        const o = at(t);
        leg.position.copy(o.p).addScaledVector(o.side, side * lookup(girth, t) * 0.75).addScaledVector(o.flatUp, -3);
        leg.rotation.set(side * -0.25, 0, lean + 0.28 * Math.sin(TAU * u + side + t * 9));
      }
      for (const w of wings) {
        const o = at(0.33);
        const beat = Math.sin(TAU * u - 0.4);
        w.position.copy(o.p).add(V(-2, 9, w.userData.side * 9));
        w.rotation.set(w.userData.side * (0.62 + 0.62 * beat), w.userData.side * -0.3, 0.1 - 0.14 * beat);
      }

      // Whiskers and the tail's tuft trail behind
      for (const t of threads) { model.remove(t); t.geometry.dispose(); }
      threads = [];
      head.updateMatrixWorld(true);
      for (const z of [-1, 1]) {
        const start = V(26, 2, z * 4);
        const sway = (k) => Math.sin(TAU * (u - k * 0.8) + z) * 9 * k;
        const w = tube([start, V(34, -4 + sway(0.3), z * 10), V(26, -16 + sway(0.6), z * 16), V(4, -25 + sway(1), z * 20), V(-14, -20 + sway(1.4), z * 22)], winged ? 0.7 : 1.1, mats.mane, 0.2);
        w.position.copy(head.position);
        w.quaternion.copy(head.quaternion);
        threads.push(w);
      }
      const end = at(1);
      for (let i = -2; i <= 2; i++) {
        const dir = end.fwd.clone().negate().addScaledVector(end.flatUp, i * 0.42);
        const f = cone(winged ? 13 : 20 - Math.abs(i) * 3, 2.3, mats.mane, 4);
        f.position.copy(end.p);
        f.quaternion.setFromUnitVectors(up3, dir.normalize());
        threads.push(f);
      }
      for (const t of threads) model.add(t);

      const turn = (how.spin ? TAU * whole : 0) + (((how.sway ?? 0) * Math.PI) / 180) * s;
      // A turning dragon needs its middle on the axis; a breathing one needs room in front
      const size = how.breath ? 0.8 : winged ? 0.9 : 0.96;
      model.position.set(how.breath ? -40 : winged ? 12 : 4, 0, 0);
      turned.scale.setScalar(size);
      turned.rotation.set(0, turn, 0);
      turned.position.set(0, (how.breath ? 22 : 6) + (how.bob ?? 2) * Math.sin(TAU * u + 1), 0);
      if (how.loop) {
        // A somersault around its own middle
        const a = -TAU * whole;
        const mid = 88 * 0.78;
        turned.scale.setScalar(0.78);
        turned.rotation.set(0, 0, a);
        turned.position.set(Math.sin(a) * mid, 96 - Math.cos(a) * mid, 0);
      }
      turned.updateMatrixWorld(true);
      if (!how.breath) return { embers: d.breath, glow: d.glow };
      const mouth = head.localToWorld(V(24, -4, 0));
      const aim = head.localToWorld(V(60, -10, 0)).sub(mouth);
      return { fire: mouth, angle: Math.atan2(-aim.y, aim.x), power: how.breath, kind: d.breath, embers: d.breath, glow: d.glow };
    },
    warmUp: 0,
  };
}

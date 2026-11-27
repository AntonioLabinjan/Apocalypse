
import * as THREE from 'three';

const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
const addM = (c, k, o = {}) => new THREE.MeshBasicMaterial({ color: hot(c, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, ...o });
let seed = 7; const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = (a, b) => a + rng() * (b - a);

/* Boss arenas: a ruined cathedral and the devastated Valley of Armageddon. Each is a hidden group swapped in with set(). */
export function buildArenas(scene, world) {
  const dummy = new THREE.Object3D();
  const mk = () => { const g = new THREE.Group(); g.visible = false; scene.add(g); return g; };
  const inst = (g, geo, mat, n, fn) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); const c = fn(dummy, i); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (c) m.setColorAt(i, c); }
    m.castShadow = m.receiveShadow = true; g.add(m); return m;
  };
  const add = (g, geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const flat = g => g.rotateX(-Math.PI / 2);

  // ================= CATHEDRAL =================
  const cat = mk(), catC = [];
  const stone = new THREE.MeshStandardMaterial({ color: 0x2a2228, roughness: 0.8 });
  add(cat, flat(new THREE.CircleGeometry(52, 64)), new THREE.MeshStandardMaterial({ color: 0x17110f, roughness: 0.3, metalness: 0.4 }), 0, 0, 0).castShadow = false;
  for (const [a, b] of [[9.7, 10], [19.7, 20], [33.7, 34]]) add(cat, flat(new THREE.RingGeometry(a, b, 64)), addM(0xffc060, 1.8), 0, 0.05, 0);
  add(cat, new THREE.BoxGeometry(0.6, 0.06, 34), addM(0xffc060, 1.8), 0, 0.06, 0); add(cat, new THREE.BoxGeometry(15, 0.06, 0.6), addM(0xffc060, 1.8), 0, 0.06, -9); // inverted cross
  const rows = [-36, -24, -12, 0, 12, 24, 36];
  inst(cat, new THREE.CylinderGeometry(1.5, 1.9, 1, 14), stone, rows.length * 2, (d, i) => {
    const x = i % 2 ? 16 : -16, z = rows[i >> 1], h = 30; catC.push({ x, z, r: 2.3 }); d.position.set(x, h / 2, z); d.scale.set(1, h, 1);
  });
  inst(cat, new THREE.TorusGeometry(16, 0.9, 6, 20, Math.PI), stone, rows.length, (d, i) => { d.position.set(0, 30, rows[i]); d.rotation.y = Math.PI / 2 * 0 ; });
  const wall = add(cat, new THREE.CylinderGeometry(54, 54, 80, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x1c161a, roughness: 0.9, side: THREE.DoubleSide }), 0, 40, 0); wall.castShadow = false;
  const wcol = [0xffc060, 0xff3a28, 0x5a9aff];
  const win = inst(cat, new THREE.PlaneGeometry(4, 20), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), 28, (d, i) => {
    const a = i / 28 * Math.PI * 2; d.position.set(Math.cos(a) * 53.4, 24, Math.sin(a) * 53.4); d.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); return hot(wcol[i % 3], 2.2);
  }); win.castShadow = win.receiveShadow = false;
  for (const [r0, r1, c] of [[3, 3.4, 0xff3a28], [6, 6.4, 0xffc060], [9, 9.5, 0xffc060]]) add(cat, new THREE.RingGeometry(r0, r1, 48), addM(c, 2.2), 0, 34, 51, Math.PI);
  for (let i = 0; i < 12; i++) { const m = add(cat, new THREE.BoxGeometry(0.25, 9, 0.2), addM(0xffc060, 2), 0, 34, 50.9); m.rotation.z = i / 12 * Math.PI * 2; }
  for (let i = 0; i < 4; i++) add(cat, new THREE.BoxGeometry(14 - i * 3, 0.8, 8 - i), stone, 0, 0.4 + i * 0.8, 44 - i * 0.5);
  catC.push({ x: 0, z: 44, r: 6 });
  for (const [x, z] of [[-8, 4], [9, -20], [-24, -10], [26, 20]]) add(cat, new THREE.CylinderGeometry(1.4, 1.6, 22, 12), stone, x, 1.6, z).rotation.set(0.1, rng() * 3, Math.PI / 2 - 0.15), catC.push({ x, z, r: 2.4 });
  const shaftM = addM(0xffd890, 1, { opacity: 0.1 });
  for (const [x, z] of [[-8, -14], [10, 6], [-6, 26], [24, -26], [-26, 8]]) add(cat, new THREE.CylinderGeometry(2, 6, 70, 16, 1, true), shaftM, x, 35, z).castShadow = false;
  for (const [c, i, d, x, y, z] of [[0xffc070, 420, 100, 0, 26, 30], [0xff3a20, 220, 80, 0, 10, -22], [0x8844ff, 160, 80, 0, 12, 8]]) { const l = new THREE.PointLight(c, i, d, 2); l.position.set(x, y, z); cat.add(l); }

  // ================= ARMAGEDDON =================
  const arm = mk(), armC = [];
  add(arm, flat(new THREE.CircleGeometry(280, 64)), new THREE.MeshStandardMaterial({ color: 0x1a0c09, roughness: 1 }), 0, 0, 0).castShadow = false;
  const lava = new THREE.MeshBasicMaterial({ color: hot(0xff4a10, 3), fog: false });
  inst(arm, new THREE.BoxGeometry(1, 0.1, 1), lava, 90, (d) => { const a = rng() * 6.28, r = pick(24, 130); d.position.set(Math.cos(a) * r, 0.06, Math.sin(a) * r); d.rotation.y = rng() * 3; d.scale.set(pick(0.7, 1.8), 1, pick(6, 24)); });
  for (let i = 0; i < 8; i++) { const a = rng() * 6.28, r = pick(40, 110); add(arm, flat(new THREE.CircleGeometry(pick(4, 10), 24)), lava, Math.cos(a) * r, 0.05, Math.sin(a) * r).castShadow = false; }
  inst(arm, new THREE.ConeGeometry(1, 1, 5), new THREE.MeshStandardMaterial({ color: 0x050202, emissive: 0x4a0c04, roughness: 0.5, metalness: 0.6 }), 44, (d) => { const a = rng() * 6.28, r = pick(95, 190), h = pick(20, 70); d.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r); d.scale.set(pick(4, 10), h, pick(4, 10)); });
  inst(arm, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 1 }), 14, (d) => { const a = rng() * 6.28, r = pick(80, 140), h = pick(10, 24); d.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); d.rotation.set(rng() * 0.3 - 0.15, rng() * 3, rng() * 0.3 - 0.15); d.scale.set(pick(4, 8), h, pick(4, 8)); });
  inst(arm, new THREE.DodecahedronGeometry(1), new THREE.MeshStandardMaterial({ color: 0x241714, roughness: 1, flatShading: true }), 28, (d) => {
    const a = rng() * 6.28, r = pick(16, 62), s = pick(1.5, 4); armC.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: s * 0.85 }); d.position.set(Math.cos(a) * r, s * 0.3, Math.sin(a) * r); d.scale.set(s, s * 0.7, s); d.rotation.set(rng() * 3, rng() * 3, 0);
  });
  inst(arm, new THREE.ConeGeometry(1, 1, 6), new THREE.MeshBasicMaterial({ color: 0x100303, fog: false }), 20, (d) => { const a = rng() * 6.28, h = pick(70, 150); d.position.set(Math.cos(a) * 250, h / 2 - 5, Math.sin(a) * 250); d.scale.set(pick(60, 110), h, pick(60, 110)); });
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.4, r = pick(130, 190); add(arm, new THREE.CylinderGeometry(4, 9, 300, 20, 1, true), addM(0xfff0c0, 1.2, { opacity: 0.3 }), Math.cos(a) * r, 150, Math.sin(a) * r).castShadow = false; }
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28, r = 160; add(arm, new THREE.CylinderGeometry(3, 7, 300, 20, 1, true), addM(0xff3010, 1.4, { opacity: 0.3 }), Math.cos(a) * r, 150, Math.sin(a) * r).castShadow = false; }
  for (const [c, i, d, x, y, z] of [[0xff5a20, 500, 150, 0, 18, 0], [0xffd890, 200, 150, 0, 60, -40]]) { const l = new THREE.PointLight(c, i, d, 2); l.position.set(x, y, z); arm.add(l); }

  const T = { city: null, cathedral: { circles: catC, limit: 42, fog: [0x1b0c1c, 0.011] }, armageddon: { circles: armC, limit: 70, fog: [0x3a0c06, 0.0055] } };
  return {
    set(name) {
      world.city.visible = name === 'city'; cat.visible = name === 'cathedral'; arm.visible = name === 'armageddon';
      const a = T[name]; world.useArena(a); world.setMood(...(a ? a.fog : [0x4a1408, 0.0075]));
    }
  };
}
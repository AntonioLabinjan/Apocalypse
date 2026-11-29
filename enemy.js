import * as THREE from 'three';
import { glowTexture } from './effects.js';
import { sfx } from './audio.js';

const geo = {
  box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 12, 10), cone: new THREE.ConeGeometry(1, 1, 6),
  plane: new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0)
};
const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
const eyeMat = new THREE.MeshBasicMaterial({ color: hot(0xff1a0a, 3) });
const fireMat = new THREE.MeshBasicMaterial({ color: hot(0xff7a1a, 2.5) });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x0c0807, roughness: 0.6, metalness: 0.5 });
const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: hot(0xff6a1a, 2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
const barBg = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.65, depthTest: false });
const barFg = new THREE.MeshBasicMaterial({ color: 0xd4352a, depthTest: false });
const lerp = THREE.MathUtils.lerp;

// Demonic Soldier: dark armour, glowing red eyes, burning sword
function buildSoldier() {
  const armor = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.45, metalness: 0.7, emissive: 0x000000 });
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g); root.scale.setScalar(1.15);
  const part = (geom, mat, sx, sy, sz, x, y, z, p = g) => { const m = new THREE.Mesh(geom, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
  const legs = [-1, 1].map(s => {
    const p = new THREE.Group(); p.position.set(s * 0.18, 0.95, 0); g.add(p);
    part(geo.box, armor, 0.22, 0.95, 0.24, 0, -0.475, 0, p); part(geo.box, darkMat, 0.26, 0.15, 0.34, 0, -0.9, 0.05, p); return p;
  });
  part(geo.box, armor, 0.72, 0.8, 0.42, 0, 1.4, 0); part(geo.box, fireMat, 0.08, 0.55, 0.02, 0, 1.4, 0.22); part(geo.box, darkMat, 0.55, 0.3, 0.46, 0, 1.0, 0);
  part(geo.sph, armor, 0.2, 0.23, 0.21, 0, 1.97, 0);
  for (const s of [-1, 1]) {
    part(geo.box, eyeMat, 0.06, 0.025, 0.02, s * 0.07, 1.99, 0.19);
    part(geo.cone, darkMat, 0.05, 0.35, 0.05, s * 0.14, 2.2, 0).rotation.z = -s * 0.5;
    part(geo.sph, armor, 0.2, 0.14, 0.22, s * 0.46, 1.78, 0);
    part(geo.cone, darkMat, 0.07, 0.3, 0.07, s * 0.5, 1.95, 0).rotation.z = -s * 0.4;
  }
  const mkArm = s => { const p = new THREE.Group(); p.position.set(s * 0.5, 1.7, 0); g.add(p); part(geo.box, armor, 0.17, 0.75, 0.17, 0, -0.37, 0, p); return p; };
  const armL = mkArm(-1), armR = mkArm(1);
  const sw = new THREE.Group(); sw.position.set(0, -0.78, 0.1); sw.rotation.x = -1.3; armR.add(sw);
  part(geo.box, darkMat, 0.07, 1.4, 0.2, 0, 0.7, 0, sw); part(geo.box, fireMat, 0.03, 1.4, 0.05, 0, 0.7, 0.1, sw);
  const tip = new THREE.Sprite(glowMat); tip.scale.setScalar(1.6); tip.position.y = 1.2; sw.add(tip);
  return { root, armor, legs, armL, armR };
}

// Fallen Angel: the soldier frame with enormous broken wings, hovering
function buildAngel() {
  const m = buildSoldier(), g = m.root.children[0];
  m.armor.color.set(0x2a2030);
  const wing = new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 0.7, emissive: 0x2a0c08 }), edge = new THREE.MeshBasicMaterial({ color: hot(0x8ab8ff, 2.5) });
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const h = new THREE.Group(), L = 2.6 - Math.abs(i - 1.5) * 0.35; h.position.set(s * 0.3, 1.7, -0.3); h.rotation.set(0, s * 0.35, s * (0.5 + i * 0.3)); g.add(h);
    const f = new THREE.Mesh(geo.box, wing); f.scale.set(0.14, L, 0.03); f.position.y = L / 2; h.add(f);
    const ed = new THREE.Mesh(geo.box, edge); ed.scale.set(0.03, L * 0.95, 0.04); ed.position.set(0.07, L / 2, 0); h.add(ed);
  }
  return m;
}

// Hellspawn: huge four-legged brute that paws the ground and charges
function buildHell() {
  const armor = new THREE.MeshStandardMaterial({ color: 0x24100c, roughness: 0.5, metalness: 0.6 });
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g); root.scale.setScalar(1.9);
  const part = (geom, mat, sx, sy, sz, x, y, z, p = g) => { const m = new THREE.Mesh(geom, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
  part(geo.box, armor, 1.5, 1.1, 2.4, 0, 1.3, 0); part(geo.sph, armor, 0.9, 0.7, 1.1, 0, 1.9, -0.3);
  for (let i = 0; i < 5; i++) part(geo.cone, darkMat, 0.14, 0.55, 0.14, 0, 2.45, -1 + i * 0.45);
  for (const x of [-0.4, 0.4]) part(geo.box, fireMat, 0.06, 0.03, 1.6, x, 1.87, 0);
  part(geo.box, armor, 0.85, 0.75, 1.0, 0, 1.55, 1.5); part(geo.box, armor, 0.6, 0.4, 0.6, 0, 1.4, 2.15);
  for (const s of [-1, 1]) { part(geo.box, eyeMat, 0.14, 0.07, 0.05, s * 0.25, 1.7, 2.0); part(geo.cone, darkMat, 0.12, 0.9, 0.12, s * 0.4, 2.1, 1.4).rotation.z = -s * 0.6; }
  const legs = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(s * 0.6, 1.0, -0.9); g.add(p); part(geo.box, armor, 0.35, 1.0, 0.4, 0, -0.5, 0, p); return p; });
  const paw = s => { const p = new THREE.Group(); p.position.set(s * 0.6, 1.1, 1.0); g.add(p); part(geo.box, armor, 0.35, 1.1, 0.35, 0, -0.55, 0, p); part(geo.cone, darkMat, 0.12, 0.4, 0.12, 0, -1.2, 0.2, p).rotation.x = Math.PI / 2; return p; };
  return { root, armor, legs, armL: paw(-1), armR: paw(1) };
}
// Elite Beast's Minion: oversized, blood-red armour, burning halo
function buildElite() {
  const m = buildSoldier(); m.root.scale.setScalar(1.75); m.armor.color.set(0x5a1008); m.armor.metalness = 0.9;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 24), new THREE.MeshBasicMaterial({ color: hot(0xffc060, 3) })); ring.rotation.x = Math.PI / 2; ring.position.y = 2.7; m.root.children[0].add(ring);
  return m;
}
const CFG = { soldier: { hp: 1, sp: 0, dmg: 12, r: 0 }, angel: { hp: 0.8, sp: 1.2, dmg: 12, r: 0 }, hell: { hp: 2.8, sp: 1.0, dmg: 20, r: 0.9 }, elite: { hp: 3.5, sp: 0.5, dmg: 22, r: 0.4 } };

export function createEnemies({ scene, world, fx, ui, camera, pp }) {
  const list = [], SIZES = [4, 6, 8];
  const waves = { n: 0, total: SIZES.length, state: 'off', timer: 0, toSpawn: 0, spawnT: 0 };
  const E = { list, waves, onKill() {} };
  const alive = () => list.reduce((n, e) => n + (e.dead ? 0 : 1), 0);
  const tv = new THREE.Vector3(); let lastText = '';

  function spawn(at, kind) {
    if (!kind) { const r = Math.random(); kind = at ? 'soldier' : waves.n >= 3 && waves.toSpawn === 1 ? 'elite' : waves.n >= 2 && r < 0.25 ? 'hell' : waves.n >= 2 && r < 0.55 ? 'angel' : 'soldier'; }
    const a = Math.random() * Math.PI * 2, r = 28 + Math.random() * 10;
    const p = at ? { x: at.x, z: at.z } : { x: pp.x + Math.cos(a) * r, z: pp.z + Math.sin(a) * r };
    const R = Math.hypot(p.x, p.z); if (R > 135) { p.x *= 135 / R; p.z *= 135 / R; }
    world.collide(p, 0.6);
    const m = { angel: buildAngel, hell: buildHell, elite: buildElite, soldier: buildSoldier }[kind](), c = CFG[kind], ang = kind === 'angel';
    const bar = new THREE.Group(), bg = new THREE.Mesh(geo.plane, barBg), fg = new THREE.Mesh(geo.plane, barFg);
    bg.scale.set(1.4, 0.12, 1); fg.scale.set(1.4, 0.12, 1); bg.position.x = fg.position.x = -0.7; fg.position.z = 0.01; bg.renderOrder = 10; fg.renderOrder = 11;
    bar.add(bg, fg); bar.visible = false; scene.add(m.root, bar);
    const hp = (50 + waves.n * 12) * c.hp;
    const e = { ...m, bar, fg, x: p.x, z: p.z, y: world.groundH(p.x, p.z), yaw: 0, hp, max: hp, speed: 3.2 + Math.random() * 0.8 + c.sp, hover: ang ? 1 : 0, dmg: c.dmg, r: c.r, kind, sc: m.root.scale.x,
      state: 'chase', t: 0, cd: 0.5, kx: 0, kz: 0, flash: 0, phase: Math.random() * 6, w: 0, dead: false, deadT: 0, barT: 0 };
    list.push(e);
    fx.emit(e.x, e.y + 1, e.z, 40, { speed: 5, up: 2, life: 0.8, color: 0xff3a10 });
  }

  // Returns true if the hit killed the enemy
  E.hurt = (e, dmg, dx, dz, kb) => {
    if (e.dead) return false;
    e.hp -= dmg; e.flash = 0.12; e.kx = dx * kb; e.kz = dz * kb; e.barT = 3;
    if (dmg >= 30) { e.state = 'stagger'; e.t = 0; }
    sfx.hit(); ui.float(tv.set(e.x, e.y + 2.6, e.z), Math.round(dmg), 'dmg');
    fx.emit(e.x, e.y + 1.4, e.z, 10, { speed: 4, color: 0xff5a20, life: 0.4 });
    if (e.hp <= 0) {
      e.dead = true; sfx.kill(); e.deadT = 0; e.bar.visible = false;
      fx.emit(e.x, e.y + 1.2, e.z, 70, { speed: 6, up: 3, life: 1.1, color: 0xff6a20, grav: -4, spread: 1 });
      fx.emit(e.x, e.y + 1.2, e.z, 25, { speed: 3, up: 4, life: 1, color: 0xffe0a0, spread: 1 });
      E.onKill(e); return true;
    }
    return false;
  };

  E.alive = alive; E.spawnAt = (x, z, kind) => spawn({ x, z }, kind);
  E.start = () => { waves.n = 0; waves.state = 'wait'; waves.timer = 2.5; ui.setObjective('THE FIRST SEAL — PURGE THE RUINS'); };
  E.clear = () => {
    for (const e of list) { scene.remove(e.root, e.bar); e.armor.dispose(); }
    list.length = 0; waves.state = 'off'; lastText = '';
  };

  E.update = (dt, hitPlayer) => {
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (e.dead) { // disintegrate into embers
        e.deadT += dt; const u = Math.min(e.deadT / 0.7, 1);
        e.root.scale.setScalar(e.sc * (1 - u * u)); e.armor.emissive.setRGB(u * 2, u, u * 0.2);
        if (u >= 1) { scene.remove(e.root, e.bar); e.armor.dispose(); list.splice(i, 1); }
        continue;
      }
      const dx = pp.x - e.x, dz = pp.z - e.z, d = Math.hypot(dx, dz) || 0.001;
      e.x += e.kx * dt; e.z += e.kz * dt; const kd = Math.exp(-8 * dt); e.kx *= kd; e.kz *= kd;
      const yd = Math.atan2(dx, dz) - e.yaw; if (e.state !== 'charge') e.yaw += Math.atan2(Math.sin(yd), Math.cos(yd)) * (1 - Math.exp(-8 * dt));
      e.cd -= dt; e.t += dt;
      let walking = 0;
      if (e.state === 'chase') {
        if (e.kind === 'hell' && e.cd <= 0 && d > 7 && d < 26) { e.state = 'charge0'; e.t = 0; } else if (d > 1.9) { e.x += dx / d * e.speed * dt; e.z += dz / d * e.speed * dt; walking = 1; }
        else if (e.cd <= 0) { e.state = 'wind'; e.t = 0; }
      } else if (e.state === 'wind') { // raise sword, then strike
        e.armR.rotation.x = lerp(0, -2.5, Math.min(e.t / 0.55, 1));
        if (e.t >= 0.55) { if (d < 2.5) hitPlayer(e.dmg); e.state = 'recover'; e.t = 0; }
      } else if (e.state === 'recover') {
        e.armR.rotation.x = lerp(-2.5, 0, Math.min(e.t / 0.3, 1));
        if (e.t > 0.8) { e.state = 'chase'; e.cd = 0.6; }
      } else if (e.state === 'charge0') { // paw the ground; the lane locks when the charge begins
        e.armR.rotation.x = -1.2 + Math.sin(e.t * 25) * 0.4;
        const ux = Math.sin(e.yaw), uz = Math.cos(e.yaw), k = 3 + Math.random() * 14;
        fx.emit(e.x + ux * k, e.y + 0.3, e.z + uz * k, 1, { speed: 0.4, life: 0.3, color: 0xff3a10 });
        if (e.t >= 0.7) { e.state = 'charge'; e.t = 0; e.cx = ux; e.cz = uz; e.hitD = false; e.armR.rotation.x = 0; }
      } else if (e.state === 'charge') {
        e.x += e.cx * 21 * dt; e.z += e.cz * 21 * dt; walking = 1.6;
        if (!e.hitD && d < 2.8) { e.hitD = true; hitPlayer(e.dmg + 6); fx.shake = Math.max(fx.shake, 0.6); }
        if (e.t >= 1.1) { e.state = 'rest'; e.t = 0; e.cd = 3 + Math.random() * 2; }
      } else if (e.state === 'rest') { if (e.t > 1.0) e.state = 'chase';
      } else if (e.t > 0.35) { e.state = 'chase'; e.armR.rotation.x = 0; }
      // separation, collision, ground
      for (const o of list) {
        if (o === e || o.dead) continue;
        const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz);
        if (od < 1.1 && od > 0.001) { e.x += ox / od * (1.1 - od) * 0.5; e.z += oz / od * (1.1 - od) * 0.5; }
      }
      world.collide(e, 0.55); e.y = world.groundH(e.x, e.z);
      // animation
      e.w += (walking - e.w) * (1 - Math.exp(-8 * dt)); e.phase += dt * e.speed * 2.4;
      const s = Math.sin(e.phase) * e.w;
      e.legs[0].rotation.x = s * 0.7; e.legs[1].rotation.x = -s * 0.7;
      if (e.state === 'chase') e.armR.rotation.x = -s * 0.4;
      e.armL.rotation.x = s * 0.4;
      e.root.children[0].position.y = Math.abs(s) * 0.06;
      e.flash -= dt; const f = Math.max(e.flash, 0) / 0.12; e.armor.emissive.setRGB(f * 0.9, f * 0.45, f * 0.25);
      e.root.position.set(e.x, e.y + e.hover + (e.hover ? Math.sin(e.phase * 0.5) * 0.25 : 0), e.z); e.root.rotation.y = e.yaw;
      // health bar (billboard, shown for a few seconds after damage)
      e.barT -= dt; e.bar.visible = e.barT > 0;
      if (e.bar.visible) { e.bar.position.set(e.x, e.y + 1.9 + e.sc * 0.9, e.z); e.bar.quaternion.copy(camera.quaternion); e.fg.scale.x = 1.4 * Math.max(e.hp / e.max, 0); }
    }

    // ---- Waves ----
    const w = waves;
    if (w.state === 'wait') {
      w.timer -= dt;
      if (w.timer <= 0) { w.n++; w.toSpawn = SIZES[w.n - 1]; w.spawnT = 0; w.state = 'spawn'; ui.banner('WAVE ' + w.n); }
    } else if (w.state === 'spawn') {
      w.spawnT -= dt;
      if (w.spawnT <= 0) { spawn(); w.toSpawn--; w.spawnT = 1; if (!w.toSpawn) w.state = 'fight'; }
    } else if (w.state === 'fight' && alive() === 0) {
      if (w.n >= w.total) { w.state = 'done'; ui.banner('THE FIRST SEAL IS BROKEN', 5000); ui.setObjective('THE BEAST STIRS BEYOND THE GATE'); }
      else { w.state = 'wait'; w.timer = 4; ui.banner('THE RUINS STIR', 2000); }
    }
    const txt = w.state === 'done' ? 'The ruins are silent' : w.n ? `Wave ${w.n} of ${w.total} — ${alive() + w.toSpawn} foes` : '';
    if (txt !== lastText) { lastText = txt; ui.setWave(txt); }
  };
  return E;
}

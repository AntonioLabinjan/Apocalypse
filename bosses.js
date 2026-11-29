import * as THREE from 'three';
import { glowTexture } from './effects.js';
import { sfx } from './audio.js';
import { speak } from './narrate.js';

const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
const lerp = THREE.MathUtils.lerp, clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rnd = Math.random;
const addM = (c, k, o = {}) => new THREE.MeshBasicMaterial({ color: hot(c, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, ...o });
const G = { box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 16, 12), cone: new THREE.ConeGeometry(1, 1, 6), cyl: new THREE.CylinderGeometry(1, 1, 1, 12) };
const part = (g, m, sx, sy, sz, x, y, z, p) => { const o = new THREE.Mesh(g, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
const glow = (c, k, op, size, x, y, z, p) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: hot(c, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: op })); s.scale.setScalar(size); s.position.set(x, y, z); p.add(s); return s; };
const baseBoss = (x, z, r, max, extra) => ({ isBoss: true, active: false, hittable: false, dead: false, done: false, x, z, y: 0, r, hp: max, max, white: 0, dyingT: 0, onDeath() {}, ...extra });

// Pooled projectiles (optionally homing)
function pool(scene, n, color, size) {
  const mat = new THREE.SpriteMaterial({ map: glowTexture(), color: hot(color, 3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const a = Array.from({ length: n }, () => { const s = new THREE.Sprite(mat); s.scale.setScalar(size); s.visible = false; scene.add(s); return { s, on: false, vx: 0, vy: 0, vz: 0, life: 0, dmg: 0, home: 0 }; });
  return {
    fire(x, y, z, vx, vy, vz, life, dmg, home = 0) { const b = a.find(o => !o.on); if (!b) return; b.on = true; b.s.visible = true; b.s.position.set(x, y, z); Object.assign(b, { vx, vy, vz, life, dmg, home }); },
    update(dt, pp, fx, gh, hitPlayer, tint) {
      for (const b of a) {
        if (!b.on) continue; const p = b.s.position;
        if (b.home) { const tx = pp.x - p.x, ty = pp.y + 1.2 - p.y, tz = pp.z - p.z, l = Math.hypot(tx, ty, tz) || 1, sp = Math.hypot(b.vx, b.vy, b.vz) || 1, k = Math.min(b.home * dt, 1); b.vx += (tx / l * sp - b.vx) * k; b.vy += (ty / l * sp - b.vy) * k; b.vz += (tz / l * sp - b.vz) * k; }
        p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt; b.life -= dt; fx.emit(p.x, p.y, p.z, 1, { speed: 0.8, life: 0.4, color: tint });
        const hit = Math.hypot(pp.x - p.x, pp.z - p.z) < 1.4 && Math.abs(p.y - (pp.y + 1.2)) < 1.8;
        if (hit) hitPlayer(b.dmg);
        if (hit || b.life <= 0 || p.y < gh(p.x, p.z) + 0.2) { b.on = false; b.s.visible = false; fx.emit(p.x, p.y, p.z, 24, { speed: 6, life: 0.5, color: tint, grav: -4 }); }
      }
    },
    clear() { for (const b of a) { b.on = false; b.s.visible = false; } }
  };
}
// Column of heavenly light from the sky (death sequences)
function column(scene) {
  const cyl = new THREE.CylinderGeometry(1, 1, 220, 32, 1, true).translate(0, 110, 0), g = new THREE.Group(); g.visible = false; scene.add(g);
  const bo = new THREE.Mesh(cyl, addM(0xffd890, 2)), bi = new THREE.Mesh(cyl, addM(0xffffff, 4)); g.add(bo, bi);
  return { set(x, z, k, op = 1, w = 1) { g.visible = op > 0.01 && k > 0; g.position.set(x, 0, z); const p = 1 + 0.12 * Math.sin(performance.now() * 0.04); bo.scale.set((1 + k * 9 * w) * p, 1, (1 + k * 9 * w) * p); bi.scale.set((0.5 + k * 4 * w) * p, 1, (0.5 + k * 4 * w) * p); bo.material.opacity = bi.material.opacity = op; }, off() { g.visible = false; } };
}
// Horizontal beam of judgment from the player
function lance(scene) {
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), g = new THREE.Group(); g.visible = false; scene.add(g);
  const bo = new THREE.Mesh(cyl, addM(0xffd890, 2)), bi = new THREE.Mesh(cyl, addM(0xffffff, 4)); g.add(bo, bi);
  return { set(x, y, z, yaw, k, op = 1) { g.visible = op > 0.01 && k > 0; g.position.set(x, y, z); g.rotation.y = yaw; const p = 1 + 0.1 * Math.sin(performance.now() * 0.05); bo.scale.set(k * 3.5 * p, k * 3.5 * p, 160); bi.scale.set(k * 1.4 * p, k * 1.4 * p, 160); bo.material.opacity = bi.material.opacity = op; }, off() { g.visible = false; } };
}

/* ======================= THE ANTICHRIST ======================= */
export function createAntichrist({ scene, world, fx, ui, E, pp }) {
  const MAXHP = 1800, S = 1.6;
  const B = baseBoss(0, 18, 1.9, MAXHP, { endAt: 6.5, camK: 1.3 });
  const blackM = new THREE.MeshStandardMaterial({ color: 0x0b0910, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide });
  const goldM = new THREE.MeshStandardMaterial({ color: 0xd9a441, emissive: 0x6a3a08, emissiveIntensity: 1, metalness: 0.9, roughness: 0.3 });
  const paleM = new THREE.MeshStandardMaterial({ color: 0xd8d2e0, roughness: 0.5, emissive: 0x2a2838 });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.scale.setScalar(S); root.visible = false; scene.add(root);
  body.add(new THREE.Mesh(new THREE.LatheGeometry([[0.001, 0], [0.9, 0], [0.8, 0.3], [0.55, 1.4], [0.42, 2.4], [0.5, 3.1], [0.36, 3.4], [0.001, 3.5]].map(([x, y]) => new THREE.Vector2(x, y)), 24), blackM));
  part(new THREE.TorusGeometry(0.88, 0.04, 8, 32), goldM, 1, 1, 1, 0, 0.06, 0, body).rotation.x = Math.PI / 2;
  part(new THREE.TorusGeometry(0.46, 0.03, 8, 24), goldM, 1, 1, 1, 0, 1.9, 0, body).rotation.x = Math.PI / 2;
  part(G.box, blackM, 0.95, 0.9, 0.5, 0, 2.95, 0.12, body); part(G.box, goldM, 0.12, 0.9, 0.52, 0, 2.95, 0.13, body);
  for (const s of [-1, 1]) { part(G.sph, goldM, 0.34, 0.2, 0.34, s * 0.62, 3.35, 0, body); part(G.cone, blackM, 0.08, 0.55, 0.08, s * 0.62, 3.75, 0, body); }
  part(G.sph, paleM, 0.22, 0.28, 0.24, 0, 3.9, 0, body); part(G.sph, blackM, 0.25, 0.3, 0.2, 0, 3.92, -0.08, body);
  const eyes = [-1, 1].map(s => glow(0xcfe0ff, 3, 0.9, 0.5, s * 0.09, 3.93, 0.2, body));
  part(new THREE.TorusGeometry(0.27, 0.025, 8, 24), goldM, 1, 1, 1, 0, 4.12, 0, body).rotation.x = Math.PI / 2;
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; part(G.cone, goldM, 0.04, 0.3, 0.04, Math.cos(a) * 0.27, 4.28, Math.sin(a) * 0.27, body); }
  const halo = part(new THREE.TorusGeometry(0.6, 0.02, 8, 48), addM(0xffc860, 2.2), 1, 1, 1, 0, 3.95, -0.35, body); halo.castShadow = false; // inverted, distorted halo
  const halo2 = part(new THREE.TorusGeometry(0.42, 0.015, 8, 48), addM(0x8a2aff, 2.2), 1, 1, 1, 0, 3.95, -0.38, body); halo2.castShadow = false;
  const arms = [-1, 1].map(s => { const sh = new THREE.Group(); sh.position.set(s * 0.6, 3.2, 0); body.add(sh); part(G.box, blackM, 0.2, 1.1, 0.2, 0, -0.55, 0, sh); part(G.box, goldM, 0.24, 0.1, 0.24, 0, -1.1, 0, sh); part(G.sph, paleM, 0.1, 0.12, 0.1, 0, -1.25, 0, sh); glow(0xb040ff, 2.5, 0.8, 0.9, 0, -1.3, 0, sh); return sh; });
  const wingL = [-1, 1].map(s => { const w = new THREE.Group(); w.position.set(s * 0.2, 3.2, -0.3); body.add(w); const Ls = [3.8, 4.2, 4.4, 4.2, 3.6, 3];
    Ls.forEach((L, i) => { const h = new THREE.Group(); h.rotation.z = Math.PI + s * (0.35 + i * 0.22); w.add(h); part(G.box, blackM, 0.16, L, 0.04, 0, L / 2, 0, h); part(G.box, goldM, 0.04, L, 0.05, 0.1, L / 2, 0, h); }); return { w, s }; });
  const orbs = Array.from({ length: 5 }, () => { const g = new THREE.Group(); root.add(g); part(G.sph, blackM, 0.2, 0.2, 0.2, 0, 0, 0, g); glow(0xb040ff, 2.5, 0.9, 1.1, 0, 0, 0, g); return g; });
  const shieldM = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), addM(0x9ac8ff, 1.4, { opacity: 0.25 })); shieldM.position.y = 2.2; shieldM.visible = false; root.add(shieldM);
  const lamp = new THREE.PointLight(0xa060ff, 0, 45, 2); scene.add(lamp);
  const pr = pool(scene, 30, 0xb040ff, 2.0), col = column(scene);

  let st = 'idle', t = 0, yaw = Math.PI, cd = 1.5, flash = 0, hitDone = false, shield = 0, shieldMax = 1, shieldT = 0, shieldCd = 6, summonT = 10, enraged = false, strafe = 1, strafeT = 3, vol = 0, off = 26, orbit = 0, armA = 0;
  const tv = new THREE.Vector3(), set = s => { st = s; t = 0; hitDone = false; vol = 0; }, toMove = c => { set('move'); cd = c; };
  const lim = () => Math.min(world.limit - 6, 36);
  const fan = (n, spread, speed, home, dmg) => {
    const x0 = B.x + Math.sin(yaw) * 1.2, z0 = B.z + Math.cos(yaw) * 1.2, y0 = B.y + off + 3.2, base = Math.atan2(pp.x - x0, pp.z - z0), T = Math.max((Math.hypot(pp.x - x0, pp.z - z0) || 1) / speed, 0.2);
    for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * spread; pr.fire(x0, y0, z0, Math.sin(a) * speed, (pp.y + 1.2 - y0) / T, Math.cos(a) * speed, 4, dmg, home); } sfx.fire();
  };
  const nova = (n, speed, a0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2; pr.fire(B.x, B.y + off + 1.8, B.z, Math.sin(a) * speed, 0, Math.cos(a) * speed, 3.5, 11); } sfx.fire(); fx.shake = Math.max(fx.shake, 0.4); };
  const angels = n => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rnd(); E.spawnAt(clamp(B.x + Math.cos(a) * 8, -lim(), lim()), clamp(B.z + Math.sin(a) * 8, -lim(), lim()), 'angel'); } fx.emit(B.x, B.y + 3, B.z, 60, { speed: 8, life: 0.8, color: 0x8a2aff }); };

  B.start = () => {
    B.clear(); B.active = true; root.visible = true; B.x = 0; B.z = 18; off = 26; yaw = Math.PI; set('enter');
    ui.setBoss(true, 1, 'THE ANTICHRIST'); ui.banner('THE ANTICHRIST DESCENDS', 3200); ui.setObjective('THE SECOND SEAL — UNMASK THE FALSE PROPHET'); sfx.roar(); fx.shake = 1;
  };
  B.clear = () => {
    B.active = B.hittable = B.dead = B.done = false; B.hp = MAXHP; B.white = 0; B.dyingT = 0; root.visible = false; pr.clear(); col.off();
    st = 'idle'; cd = 1.5; shield = 0; shieldCd = 6; summonT = 10; enraged = false; lamp.intensity = 0; shieldM.visible = false; ui.setBoss(false, 1);
  };
  B.collide = p => { if (!B.hittable) return; const dx = p.x - B.x, dz = p.z - B.z, m = 1.8 + 0.6, d2 = dx * dx + dz * dz; if (d2 < m * m) { const d = Math.sqrt(d2) || 0.001; p.x = B.x + dx / d * m; p.z = B.z + dz / d * m; } };
  B.hurt = dmg => {
    if (!B.hittable) return false;
    flash = 0.1; sfx.hit(); ui.float(tv.set(B.x + (rnd() - 0.5) * 2, B.y + off + 6.5, B.z), Math.round(dmg), 'dmg');
    if (shield > 0) { // energy shield soaks damage; breaking it stuns the Antichrist
      shield -= dmg; fx.emit(B.x, B.y + off + 3, B.z, 6, { speed: 5, life: 0.4, color: 0x9ac8ff, spread: 3 });
      if (shield <= 0) { shield = 0; fx.emit(B.x, B.y + off + 3, B.z, 90, { speed: 13, life: 0.8, color: 0x9ac8ff }); fx.shake = Math.max(fx.shake, 0.8); sfx.slam(); ui.banner('SHIELD SHATTERED', 1500); set('stun'); }
      return false;
    }
    if (st === 'stun') dmg *= 1.5;
    B.hp -= dmg; fx.emit(B.x, B.y + off + 3, B.z, 6, { speed: 5, life: 0.4, color: 0xb040ff, spread: 2 }); ui.setBoss(true, Math.max(B.hp, 0) / B.max);
    if (!enraged && B.hp < B.max * 0.5) { enraged = true; ui.banner('THE MASK SLIPS', 2200); speak('The mask slipped, and the light was shown to be darkness.'); }
    if (B.hp <= 0) {
      B.hp = 0; B.hittable = false; B.dead = B.done = true; set('dying'); B.dyingT = 0; shield = 0; shieldM.visible = false; pr.clear(); sfx.roar(); ui.setBoss(false, 0); ui.setObjective('THE SECOND SEAL IS BROKEN'); B.onDeath(); return true;
    }
    return false;
  };

  B.update = (dt, hitPlayer) => {
    if (!B.active) return;
    t += dt; strafeT -= dt; shieldCd -= dt; summonT -= dt; if (strafeT <= 0) { strafe = -strafe; strafeT = 2.5 + rnd() * 2; }
    const now = performance.now(), dx = pp.x - B.x, dz = pp.z - B.z, d = Math.hypot(dx, dz) || 0.001, turn = r => { yaw += wrap(Math.atan2(dx, dz) - yaw) * (1 - Math.exp(-r * dt)); };
    let tgArm = 0;
    switch (st) {
      case 'enter': off = 0.7 + 25 * Math.pow(1 - clamp(t / 3.2), 2); turn(3); fx.shake = Math.max(fx.shake, 0.3); if (rnd() < 0.5) fx.emit(B.x, B.y + off, B.z, 2, { speed: 4, life: 0.8, color: 0xffd890 }); if (t >= 3.2) { B.hittable = true; toMove(1.2); } break;
      case 'move': {
        turn(5); cd -= dt; const rad = d > 16 ? 1 : d < 10 ? -1 : 0, sp = enraged ? 6.5 : 4.5;
        B.x += (-dz / d * strafe * 0.8 + dx / d * rad) * sp * dt; B.z += (dx / d * strafe * 0.8 + dz / d * rad) * sp * dt;
        if (cd <= 0) { if (shieldCd <= 0 && shield <= 0) set('shield'); else if (summonT <= 0 && E.alive() < 3) set('summon'); else { const r = rnd(); set(r < 0.4 ? 'orbs' : r < 0.7 ? 'nova' : 'blink'); } }
        break;
      }
      case 'orbs':
        turn(8); tgArm = -1.2;
        if (t >= 0.7 && !hitDone) { hitDone = true; fan(enraged ? 5 : 3, 0.25, 15, 2.2, 12); }
        if (enraged && t >= 1.2 && vol === 0) { vol = 1; fan(3, 0.3, 15, 2.2, 12); }
        if (t >= (enraged ? 1.7 : 1.3)) toMove(enraged ? 0.9 : 1.6);
        break;
      case 'nova':
        turn(3); tgArm = -1.6;
        if (t >= 0.9 && !hitDone) { hitDone = true; nova(14, 12, 0); }
        if (enraged && t >= 1.5 && vol === 0) { vol = 1; nova(14, 12, Math.PI / 14); }
        if (t >= (enraged ? 2.4 : 1.8)) toMove(enraged ? 0.9 : 1.5);
        break;
      case 'blink': // vanish, reappear near the player, fire a fan
        if (t >= 0.4 && !hitDone) { hitDone = true; B.hittable = false; root.visible = false; fx.emit(B.x, B.y + 3, B.z, 70, { speed: 6, life: 0.8, color: 0x8a2aff }); sfx.dash(); const a = rnd() * Math.PI * 2; B.x = clamp(pp.x + Math.cos(a) * 11, -lim(), lim()); B.z = clamp(pp.z + Math.sin(a) * 11, -lim(), lim()); }
        if (t >= 0.9 && vol === 0) { vol = 1; root.visible = true; B.hittable = true; yaw = Math.atan2(pp.x - B.x, pp.z - B.z); fx.emit(B.x, B.y + 3, B.z, 70, { speed: 6, life: 0.8, color: 0xb040ff }); }
        if (t >= 1.2 && vol === 1) { vol = 2; fan(7, 0.22, 16, 0, 12); }
        if (t >= 1.7) toMove(1.1);
        break;
      case 'shield':
        turn(4); tgArm = -1.6;
        if (t >= 0.8) { shield = shieldMax = enraged ? 260 : 180; shieldT = 7; shieldCd = 14; angels(2); ui.banner('THE FALSE PROPHET RAISES A SHIELD', 2000); set('shielded'); }
        break;
      case 'shielded': {
        turn(4); const sp = 2; B.x += -dz / d * strafe * sp * dt; B.z += dx / d * strafe * sp * dt;
        if (t > (vol + 1) * 1.8) { vol++; fan(1, 0, 12, 3, 10); }
        if (shield <= 0 || t > shieldT) { shield = 0; toMove(1); }
        break;
      }
      case 'stun':
        tgArm = 0.3; if (rnd() < 0.3) fx.emit(B.x, B.y + off + 5, B.z, 2, { speed: 3, life: 0.5, color: 0xffe0a0, spread: 2 }); if (t >= 3) toMove(1.2);
        break;
      case 'summon':
        turn(4); tgArm = -1.4; if (t >= 1.0 && !hitDone) { hitDone = true; summonT = enraged ? 16 : 22; angels(enraged ? 4 : 3); sfx.roar(); }
        if (t >= 1.8) toMove(1.5);
        break;
      case 'dying': {
        B.dyingT += dt; const u = B.dyingT; tgArm = -1.0; off = 0.7 + u * 1.2;
        if (u < 3.4) { body.position.x = (rnd() - 0.5) * 0.15; fx.emit(B.x + (rnd() - 0.5) * 3, B.y + off + rnd() * 5, B.z + (rnd() - 0.5) * 3, 3, { speed: 5, up: 3, life: 0.8, color: rnd() < 0.5 ? 0x8a2aff : 0xffd890, grav: -2 }); }
        if (u >= 2.2) { const k = clamp(u - 2.2); col.set(B.x, B.z, k, 1); lamp.color.set(0xffd890); lamp.intensity = lerp(0, 1200, k); fx.shake = Math.max(fx.shake, 0.3 + 0.9 * k); }
        if (u >= 3.4) {
          if (!hitDone) { hitDone = true; root.visible = false; sfx.judg(); for (let i = 0; i < 4; i++) fx.emit(B.x, B.y + 2 + i * 2, B.z, 200, { speed: 14, up: 5, life: 1.5, color: i % 2 ? 0xffe0a0 : 0xb040ff, grav: -3, spread: 3 }); ui.banner('THE FALSE PROPHET FALLS', 4500); }
          const f = clamp((u - 3.4) / 1.8); B.white = 1 - f; lamp.intensity = lerp(1200, 0, f); col.set(B.x, B.z, 1, 1 - clamp((u - 3.4) / 1.6)); world.setDawn(clamp((u - 3.4) / 3));
        }
        break;
      }
    }
    const r = Math.hypot(B.x, B.z); if (r > lim() && st !== 'enter') { B.x *= lim() / r; B.z *= lim() / r; }
    if (st !== 'enter' && st !== 'dying') off = 0.7 + Math.sin(now * 0.002) * 0.15;
    pr.update(dt, pp, fx, world.groundH, hitPlayer, 0xb040ff);
    armA += (tgArm - armA) * (1 - Math.exp(-8 * dt)); for (const a of arms) a.rotation.x = armA;
    orbit += dt * 1.4; orbs.forEach((g, i) => { const a = orbit + i * Math.PI * 2 / 5; g.position.set(Math.cos(a) * 1.6, 2.4 + Math.sin(a * 2) * 0.3, Math.sin(a) * 1.6); });
    halo.rotation.z += dt * 0.5; halo2.rotation.z -= dt * 0.8; for (const { w, s } of wingL) w.rotation.y = s * Math.sin(now * 0.002) * 0.1;
    shieldM.visible = shield > 0; if (shield > 0) { shieldM.scale.setScalar(2.1 * (1 + 0.03 * Math.sin(now * 0.01))); shieldM.material.opacity = 0.15 + 0.2 * shield / shieldMax; }
    B.y = world.groundH(B.x, B.z); root.position.set(B.x, B.y + off, B.z); root.rotation.y = yaw;
    flash -= dt; const f = Math.max(flash, 0) / 0.1; blackM.emissive.setRGB(f * 0.5, f * 0.3, f * 0.8);
    for (const e of eyes) e.material.opacity = 0.7 + 0.25 * Math.sin(now * 0.01);
    if (st !== 'dying') { lamp.intensity = (enraged ? 170 : 100) + rnd() * 15; lamp.color.set(0xa060ff); }
    lamp.position.set(B.x, B.y + off + 3, B.z);
  };
  return B;
}

/* ======================= SATAN ======================= */
export function createSatan({ scene, world, fx, ui, E, pp }) {
  const MAXHP = 3600, R0 = 6.5, SR = 15, SW = 17;
  const B = baseBoss(0, 40, R0, MAXHP, { endAt: 9.5, camK: 2.4 });
  const obs = new THREE.MeshStandardMaterial({ color: 0x0a0708, roughness: 0.25, metalness: 0.9 });
  const crackM = new THREE.MeshBasicMaterial({ color: hot(0xff4a10, 3) });
  const eyeM = new THREE.MeshBasicMaterial({ color: hot(0xffd890, 6) });
  const wingM = new THREE.MeshStandardMaterial({ color: 0x2a0505, emissive: 0x400800, roughness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.visible = false; scene.add(root);
  const legs = [-1, 1].map(s => {
    const hip = new THREE.Group(); hip.position.set(s * 2.4, 9.5, 0); body.add(hip); part(G.box, obs, 2.2, 5, 2.4, 0, -2.5, 0, hip);
    const knee = new THREE.Group(); knee.position.set(0, -5, -0.2); hip.add(knee); part(G.box, obs, 1.8, 5, 2, 0, -2.5, -0.2, knee); part(G.box, obs, 2.6, 0.9, 3.6, 0, -5.1, 0.9, knee);
    for (const k of [-0.8, 0, 0.8]) part(G.cone, obs, 0.3, 1.2, 0.3, k, -4.9, 2.9, knee).rotation.x = Math.PI / 2; return { hip, knee, s };
  });
  const torso = new THREE.Group(); torso.position.y = 9.5; body.add(torso);
  part(G.box, obs, 5, 2, 3.4, 0, 1, 0, torso); part(G.box, obs, 4, 3, 3, 0, 3.2, 0, torso); part(G.sph, obs, 5.2, 4.6, 3.6, 0, 7, 0.2, torso);
  for (let i = 0; i < 22; i++) { let a, b; do { a = (rnd() - 0.5) * 1.8; b = (rnd() - 0.5) * 1.8; } while (a * a + b * b > 0.8); const c = part(G.box, crackM, 0.16, 0.6 + rnd() * 1.6, 0.14, a * 5.2, 7 + b * 4.6, 0.2 + 3.6 * Math.sqrt(1 - a * a - b * b) + 0.03, torso); c.rotation.z = rnd() * Math.PI; c.castShadow = false; }
  for (let i = 0; i < 6; i++) part(G.cone, obs, 0.7, 2.2, 0.7, 0, 10 - i * 1.1, -3.6, torso).rotation.x = -1.1;
  const arms = [-1, 1].map(s => {
    const sh = new THREE.Group(); sh.position.set(s * 6.8, 10.4, 0); torso.add(sh); part(G.sph, obs, 2.6, 2, 2.6, 0, 0.6, 0, sh);
    for (let k = 0; k < 3; k++) part(G.cone, obs, 0.5, 2.6 - k * 0.5, 0.5, s * (k * 0.9 - 0.2), 2.2 + k * 0.1, 0, sh).rotation.z = -s * k * 0.4;
    part(G.box, obs, 2, 5.5, 2, 0, -2.8, 0, sh); const el = new THREE.Group(); el.position.y = -5.6; sh.add(el);
    part(G.box, obs, 2.2, 5.5, 2.2, 0, -2.8, 0.3, el); part(G.sph, obs, 1.6, 1.6, 1.6, 0, -6, 0.4, el);
    for (const k of [-0.7, 0, 0.7]) part(G.cone, obs, 0.3, 1.8, 0.3, k, -6.8, 1.4, el).rotation.x = Math.PI / 2; return { sh, el, s };
  });
  const head = new THREE.Group(); head.position.set(0, 14, 1.2); torso.add(head);
  part(G.box, obs, 3.2, 3.4, 3.6, 0, 0, 0.3, head); part(G.box, obs, 2.2, 1.5, 2.6, 0, -0.7, 2.6, head);
  const jaw = new THREE.Group(); jaw.position.set(0, -1.4, 1.2); head.add(jaw); part(G.box, obs, 2, 0.6, 3.2, 0, 0, 1.4, jaw);
  for (let k = -2; k <= 2; k++) part(G.cone, obs, 0.18, 0.8, 0.18, k * 0.4, 0.6, 2.8, jaw);
  const eyes = [-1, 1].map(s => { part(G.box, eyeM, 0.9, 0.3, 0.15, s * 1.1, 0.5, 2.1, head).rotation.z = -s * 0.35; return glow(0xffb060, 3, 0.9, 3.4, s * 1.1, 0.5, 2.3, head); });
  glow(0xff5a10, 2.5, 0.7, 4.5, 0, -1, 3, head);
  const horn = (s, bx, by, h, w, ang) => { const m = part(G.cone, obs, w, h, w, s * (bx + Math.sin(ang) * h / 2), by + Math.cos(ang) * h / 2, -0.3, head); m.rotation.z = -s * ang; };
  for (const s of [-1, 1]) { horn(s, 1.3, 1.5, 5, 0.7, 0.6); horn(s, 4.1, 5.8, 5, 0.5, -0.3); horn(s, 1.8, 0.4, 3, 0.4, 1.3); for (let k = 0; k < 2; k++) horn(s, 0.5 + k * 0.5, 1.7, 1.8, 0.25, 0.2 + k * 0.2); }
  const wShape = new THREE.Shape(); [[0, 0.5], [9, 8], [18, 12], [27, 6], [23, 1], [26, -7], [17, -4], [16, -13], [8, -6], [0, -4]].forEach(([x, y], i) => i ? wShape.lineTo(x, y) : wShape.moveTo(x, y));
  const wGeo = new THREE.ShapeGeometry(wShape);
  const wings = [-1, 1].map(s => {
    const w = new THREE.Group(); w.position.set(s * 2.4, 17.5, -2.6); w.scale.x = s; body.add(w); w.add(new THREE.Mesh(wGeo, wingM));
    part(G.cyl, obs, 0.5, 21.4, 0.5, 9, 6.2, 0, w).rotation.z = 0.57 - Math.PI / 2; part(G.cyl, obs, 0.4, 10.8, 0.4, 22.5, 9, 0, w).rotation.z = -0.588 - Math.PI / 2; return { w, s };
  });
  const aura = glow(0xff3a08, 2, 0.45, 26, 0, 7, 2.6, torso), lamp = new THREE.PointLight(0xff4a1a, 0, 150, 2); scene.add(lamp);
  const pr = pool(scene, 18, 0xff5a10, 3.2), col = column(scene), lc = lance(scene);
  const flat = g => g.rotateX(-Math.PI / 2);
  const tring = new THREE.Mesh(flat(new THREE.RingGeometry(0.9, 1, 64)), addM(0xff2a10, 2.5)), shock = new THREE.Mesh(flat(new THREE.RingGeometry(0.8, 1, 64)), addM(0xff8a30, 3));
  const sector = new THREE.Mesh(flat(new THREE.CircleGeometry(1, 24, -Math.PI / 3, 2 * Math.PI / 3)), addM(0xff2a10, 1.6));
  const waveM = new THREE.Mesh(flat(new THREE.RingGeometry(0.96, 1, 96)), addM(0xff6a20, 3.5));
  for (const m of [tring, shock, sector, waveM]) { m.visible = false; scene.add(m); }
  const mets = Array.from({ length: 10 }, () => { const ring = new THREE.Mesh(flat(new THREE.RingGeometry(0.85, 1, 40)), addM(0xff2a10, 2.5)), spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: hot(0xff6a20, 3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); ring.visible = spr.visible = false; spr.scale.setScalar(6); scene.add(ring, spr); return { ring, spr, on: false, x: 0, z: 0, t: 0 }; });

  let st = 'idle', t = 0, yaw = Math.PI, phase = 0, lastSign = 1, cd = 1.5, flash = 0, hitDone = false, vol = 0, ph = 1, tf = 0, sc = 1, off = -30, summonT = 14, novaT = 6, shockT = -1, sx = 0, sz = 0;
  const wave = { on: false, r: 0, hit: false }, cur = { aR: 0, aL: 0, head: 0, jaw: 0.1, lean: 0, leg: 0 }, tv = new THREE.Vector3();
  const set = s => { st = s; t = 0; hitDone = false; vol = 0; if (['swipe', 'stomp', 'summon', 'nova'].includes(s)) sfx.roar(); };
  const toMove = c => { set('move'); cd = c * [1, 1, 0.8, 0.55][ph]; };
  const lim = () => world.limit - 5;
  const army = (nS, nA) => { for (let i = 0; i < nS + nA; i++) { const a = i / (nS + nA) * Math.PI * 2 + rnd(), r = 16 * sc; E.spawnAt(clamp(B.x + Math.cos(a) * r, -lim(), lim()), clamp(B.z + Math.sin(a) * r, -lim(), lim()), i < nS ? (i === 0 && ph === 3 ? 'hell' : 'soldier') : 'angel'); } fx.emit(B.x, B.y + 3, B.z, 120, { speed: 14, up: 3, life: 1, color: 0xff4a10 }); fx.shake = Math.max(fx.shake, 1); };
  const launchMeteors = n => { for (let i = 0; i < n; i++) { const m = mets.find(o => !o.on); if (!m) break; m.on = true; m.x = i === 0 ? pp.x : pp.x + (rnd() - 0.5) * 18; m.z = i === 0 ? pp.z : pp.z + (rnd() - 0.5) * 18; m.t = 1.3 + i * 0.22; } };
  const shoot = (n, spread, home) => {
    const x0 = B.x + Math.sin(yaw) * 4 * sc, z0 = B.z + Math.cos(yaw) * 4 * sc, y0 = B.y + 22 * sc, dist = Math.hypot(pp.x - x0, pp.z - z0) || 1, base = Math.atan2(pp.x - x0, pp.z - z0), T = Math.max(dist / 26, 0.2);
    for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * spread; pr.fire(x0, y0, z0, Math.sin(a) * 26, (pp.y + 1.3 - y0) / T, Math.cos(a) * 26, 4.5, 15, home); }
    fx.emit(x0, y0, z0, 40, { speed: 8, life: 0.6, color: 0xff6a20 }); sfx.fire(); fx.shake = Math.max(fx.shake, 0.4);
  };

  B.start = () => {
    B.clear(); B.active = true; root.visible = true; B.x = 0; B.z = 40; yaw = Math.PI; off = -30; set('enter');
    ui.setBoss(true, 1, 'SATAN, THE ADVERSARY'); ui.banner('SATAN RISES FROM THE PIT', 3600); ui.setObjective('THE FINAL SEAL — CAST DOWN THE DRAGON'); sfx.roar(); fx.shake = 1.5;
  };
  B.clear = () => {
    B.active = B.hittable = B.dead = B.done = false; B.hp = MAXHP; B.white = 0; B.dyingT = 0; root.visible = false; pr.clear(); col.off(); lc.off(); B.r = R0;
    for (const m of mets) { m.on = false; m.ring.visible = m.spr.visible = false; } for (const m of [tring, shock, sector, waveM]) m.visible = false; wave.on = false; shockT = -1;
    st = 'idle'; cd = 1.5; ph = 1; tf = 0; sc = 1; summonT = 14; novaT = 6; lamp.intensity = 0; eyeM.color.copy(hot(0xffd890, 6)); body.position.set(0, 0, 0); ui.setBoss(false, 1);
  };
  B.collide = p => { if (!B.hittable) return; const dx = p.x - B.x, dz = p.z - B.z, m = B.r * 0.6 + 0.6, d2 = dx * dx + dz * dz; if (d2 < m * m) { const d = Math.sqrt(d2) || 0.001; p.x = B.x + dx / d * m; p.z = B.z + dz / d * m; } };
  B.hurt = dmg => {
    if (!B.hittable) return false;
    B.hp -= dmg; flash = 0.1; sfx.hit(); ui.float(tv.set(B.x + (rnd() - 0.5) * 6, B.y + 18 * sc + rnd() * 4, B.z), Math.round(dmg), 'dmg');
    fx.emit(B.x, B.y + 10 * sc, B.z, 8, { speed: 6, life: 0.45, color: 0xff5a20, spread: 8 }); ui.setBoss(true, Math.max(B.hp, 0) / B.max);
    if (B.hp <= 0) {
      B.hp = 0; B.hittable = false; B.dead = B.done = true; set('dying'); B.dyingT = 0; pr.clear(); tring.visible = sector.visible = waveM.visible = false; wave.on = false;
      for (const m of mets) { m.on = false; m.ring.visible = m.spr.visible = false; } sfx.roar(); ui.setBoss(false, 0); ui.setObjective('THE FINAL SEAL IS BROKEN'); B.onDeath(); return true;
    }
    return false;
  };

  B.update = (dt, hitPlayer) => {
    if (!B.active) return;
    t += dt; tring.visible = sector.visible = false;
    const now = performance.now(), dx = pp.x - B.x, dz = pp.z - B.z, d = Math.hypot(dx, dz) || 0.001, turn = r => { yaw += wrap(Math.atan2(dx, dz) - yaw) * (1 - Math.exp(-r * dt)); };
    const tg = { aR: 0, aL: 0, head: 0, jaw: 0.1, lean: 0, leg: 0, rate: 8 }; let walk = 0;
    const cx = B.x + Math.sin(yaw) * SW * 0.4 * sc, cz = B.z + Math.cos(yaw) * SW * 0.4 * sc;
    const bossShock = (x, z) => { shockT = 0; sx = x; sz = z; };
    summonT -= dt; novaT -= dt;
    switch (st) {
      case 'enter': // erupts from the pit
        off = -30 * Math.pow(1 - clamp(t / 4.5), 2); fx.shake = Math.max(fx.shake, 0.5); tg.head = -0.3; turn(1.5);
        fx.emit(B.x + (rnd() - 0.5) * 20, 0.5, B.z + (rnd() - 0.5) * 20, 6, { speed: 8, up: 10, life: 1.1, color: 0xff5a10, grav: -8 });
        if (t >= 4.5) { B.hittable = true; toMove(1.5); }
        break;
      case 'move': {
        turn(3); cd -= dt;
        if (d > 14 * sc) { const sp = [0, 4.2, 5, 6][ph]; B.x += dx / d * sp * dt; B.z += dz / d * sp * dt; walk = sp / 4; }
        if (cd <= 0) {
          if (ph === 1 && B.hp < B.max * 0.66) { ph = 2; B.hittable = false; set('phase2'); break; }
          if (ph === 2 && B.hp < B.max * 0.33) { ph = 3; B.hittable = false; set('phase3'); break; }
          const r = rnd();
          if (ph >= 2 && summonT <= 0 && E.alive() < 3) set('summon');
          else if (ph === 3 && novaT <= 0) set('nova');
          else if (ph >= 2 && r < 0.3) set('meteors');
          else if (d < 18 * sc && r < 0.65) set(rnd() < 0.5 ? 'swipe' : 'stomp');
          else set('fire');
        }
        break;
      }
      case 'swipe': // telegraphed sweeping claw
        if (t < 0.4) turn(4);
        if (t < 1.1) { tg.aR = -2.4; tg.lean = -0.15; tg.rate = 5; sector.visible = true; sector.position.set(B.x, 0.35, B.z); sector.rotation.y = yaw - Math.PI / 2; sector.scale.setScalar(SW * sc); sector.material.opacity = 0.35 + 0.3 * Math.sin(t * 26); }
        else if (t < 1.6) { tg.aR = 0.9; tg.lean = 0.3; tg.rate = 25; }
        if (t >= 1.1 && !hitDone) { hitDone = true; sfx.slam(); fx.shake = Math.max(fx.shake, 1.2); fx.emit(cx, 3, cz, 80, { speed: 12, life: 0.7, color: 0xff7a30, grav: -4 }); if (d < SW * sc && Math.abs(wrap(Math.atan2(dx, dz) - yaw)) < Math.PI / 3) hitPlayer(32); }
        if (t >= 1.9) toMove(1.8);
        break;
      case 'stomp':
        if (t < 1.2) { tg.leg = -0.9; tg.lean = -0.1; tg.rate = 5; tring.visible = true; tring.position.set(B.x, 0.35, B.z); tring.scale.setScalar(SR * sc); tring.material.opacity = 0.4 + 0.35 * Math.sin(t * 24); }
        else if (t < 1.7) { tg.lean = 0.25; tg.rate = 25; }
        if (t >= 1.2 && !hitDone) { hitDone = true; sfx.slam(); fx.shake = Math.max(fx.shake, 1.6); bossShock(B.x, B.z); fx.emit(B.x, 1, B.z, 140, { speed: 16, up: 4, life: 0.9, color: 0xff7a30, grav: -8 }); if (d < SR * sc + 0.5) hitPlayer(30); }
        if (t >= 2.0) toMove(1.8);
        break;
      case 'fire':
        if (t < 0.5) turn(6); tg.head = -0.45; tg.jaw = t < (vol ? 1.5 : 0.9) ? 0.8 : 0.1;
        if (t >= 0.9 && vol === 0) { vol = 1; shoot(ph === 1 ? 3 : 5, 0.22, ph === 3 ? 1.3 : 0); }
        if (ph >= 2 && t >= 1.5 && vol === 1) { vol = 2; shoot(5, 0.2, ph === 3 ? 1.3 : 0); }
        if (t >= (ph >= 2 ? 2.2 : 1.5)) toMove(1.6);
        break;
      case 'meteors': // hellfire rain: telegraphed impact points
        tg.aR = tg.aL = -2.2; tg.head = -0.3; tg.jaw = 0.8; tg.rate = 5;
        if (t >= 0.8 && !hitDone) { hitDone = true; launchMeteors(ph === 3 ? 10 : 6); sfx.fire(); }
        if (t >= 2.2) toMove(1.8);
        break;
      case 'summon':
        tg.aR = tg.aL = -1.4; tg.jaw = 0.8; tg.head = -0.3; tg.rate = 5;
        if (t >= 1.0 && !hitDone) { hitDone = true; summonT = ph === 3 ? 18 : 24; army(ph === 3 ? 5 : 3, ph === 3 ? 3 : 2); }
        if (t >= 2.2) toMove(1.5);
        break;
      case 'nova': // infernal shockwave: dash through it
        tg.lean = 0.35; tg.head = 0.3; tg.rate = 4;
        if (t < 1.4) { tring.visible = true; tring.position.set(B.x, 0.35, B.z); tring.scale.setScalar(4 + t * 6); tring.material.opacity = 0.4 + 0.4 * Math.sin(t * 30); }
        if (t >= 1.4 && !hitDone) { hitDone = true; novaT = 10; wave.on = true; wave.r = 4; wave.hit = false; sfx.slam(); fx.shake = Math.max(fx.shake, 1.5); }
        if (t >= 2.4) toMove(1.2);
        break;
      case 'phase2':
        tg.aR = tg.aL = -1.6; tg.jaw = 0.9; tg.head = -0.4; tg.rate = 4; fx.shake = Math.max(fx.shake, 0.3);
        if (t >= 0.1 && !hitDone) { hitDone = true; ui.banner('THE ARMIES OF HELL', 3000); speak('And the dragon was wroth, and called his armies to war.'); sfx.roar(); }
        if (t >= 1.6 && vol === 0) { vol = 1; army(4, 2); }
        if (t >= 3) { B.hittable = true; toMove(1.5); }
        break;
      case 'phase3': // transformation into the colossal final form
        tg.aR = tg.aL = -1.8; tg.jaw = 0.9; tg.head = -0.5; tg.rate = 3; tf = clamp(t / 3); fx.shake = Math.max(fx.shake, 0.5 + tf * 0.5);
        if (t >= 0.1 && !hitDone) { hitDone = true; ui.banner('THE DRAGON UNLEASHED', 3200); speak('And there was war in heaven.'); sfx.roar(); }
        if (t >= 3 && vol === 0) { vol = 1; sfx.slam(); bossShock(B.x, B.z); fx.shake = 2; fx.emit(B.x, 2, B.z, 200, { speed: 22, up: 6, life: 1.2, color: 0xff7a30, grav: -8 }); if (d < 28) hitPlayer(20); eyeM.color.copy(hot(0xffffff, 8)); }
        if (t >= 3.6) { B.hittable = true; toMove(1.2); }
        break;
      case 'dying': { // kneels as the heavens answer: Christ's judgment beam strikes and the sky tears open
        B.dyingT += dt; const u = B.dyingT; tg.lean = 0.5; tg.head = -0.5; tg.jaw = 0.9; tg.aR = tg.aL = -1.3; tg.rate = 2; tg.leg = 0.5;
        if (u < 4.2) { body.position.set((rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7); fx.emit(B.x + (rnd() - 0.5) * 16 * sc, B.y + rnd() * 24 * sc, B.z + (rnd() - 0.5) * 12 * sc, 6, { speed: 8, up: 5, life: 1, color: 0xff5a20, grav: -3 }); }
        if (u >= 1.2) { const k = clamp(u - 1.2); lc.set(pp.x, pp.y + 1.3, pp.z, Math.atan2(B.x - pp.x, B.z - pp.z), k, 1 - clamp((u - 4.2) / 2)); fx.shake = Math.max(fx.shake, 0.4 + 0.8 * k); }
        if (u >= 2.8) { const k = clamp((u - 2.8) / 1.2); col.set(B.x, B.z, k, 1 - clamp((u - 4.2) / 2), 2.5); lamp.color.set(0xffd890); lamp.intensity = lerp(0, 2600, k); }
        if (u >= 3.0) world.setDawn(clamp((u - 3) / 5.2));
        if (u >= 4.2) {
          if (!hitDone) { hitDone = true; root.visible = false; sfx.judg(); for (let i = 0; i < 6; i++) fx.emit(B.x, B.y + 2 + i * 4 * sc, B.z, 300, { speed: 22, up: 8, life: 1.8, color: i % 2 ? 0xffe0a0 : 0xff6a20, grav: -3, spread: 8 }); ui.banner('SATAN IS CAST INTO THE ABYSS', 5000); }
          B.white = 1 - clamp((u - 4.2) / 2.4); lamp.intensity = lerp(2600, 0, clamp((u - 4.2) / 2.4));
        }
        break;
      }
    }
    if (st !== 'dying') { const r = Math.hypot(B.x, B.z); if (r > lim() && st !== 'enter') { B.x *= lim() / r; B.z *= lim() / r; } }
    if (st !== 'enter' && st !== 'dying') off = 0;
    // ---- shockwaves, nova wave, meteors, projectiles ----
    if (shockT >= 0) { shockT += dt; const q = shockT / 0.6; if (q >= 1) { shockT = -1; shock.visible = false; } else { shock.visible = true; shock.position.set(sx, 0.4, sz); shock.scale.setScalar(2 + q * SR * sc * 1.4); shock.material.opacity = 1 - q; } }
    if (wave.on) {
      wave.r += 22 * dt; waveM.visible = true; waveM.position.set(B.x, 0.4, B.z); waveM.scale.setScalar(wave.r);
      if (!wave.hit && Math.abs(Math.hypot(pp.x - B.x, pp.z - B.z) - wave.r) < 1.8) { wave.hit = true; hitPlayer(35); }
      if (wave.r > 75) { wave.on = false; waveM.visible = false; }
    }
    for (const m of mets) {
      if (!m.on) continue; m.t -= dt; m.ring.visible = true; m.ring.position.set(m.x, 0.35, m.z); m.ring.scale.setScalar(5); m.ring.material.opacity = 0.4 + 0.35 * Math.sin(now * 0.03);
      m.spr.visible = m.t < 0.7 && m.t > 0; m.spr.position.set(m.x, 70 * clamp(m.t / 0.7) + 1, m.z);
      if (m.t <= 0) { m.on = false; m.ring.visible = m.spr.visible = false; fx.emit(m.x, 1, m.z, 70, { speed: 10, up: 6, life: 0.8, color: 0xff6a20, grav: -8 }); fx.shake = Math.max(fx.shake, 0.5); sfx.stomp(); if (Math.hypot(pp.x - m.x, pp.z - m.z) < 5) hitPlayer(26); }
    }
    pr.update(dt, pp, fx, world.groundH, hitPlayer, 0xff6a20);

    // ---- Pose, walk cycle, scale ----
    const k = 1 - Math.exp(-tg.rate * dt);
    for (const n of ['aR', 'aL', 'head', 'jaw', 'lean', 'leg']) cur[n] += (tg[n] - cur[n]) * k;
    sc = lerp(1, 1.45, tf); if (st === 'dying' || ph < 3) tf = ph === 3 ? 1 : 0; B.r = R0 * sc; root.scale.setScalar(sc);
    phase += dt * walk * 4; const s = Math.sin(phase), sg = Math.sign(s) || 1, w = Math.min(walk, 1.5);
    if (walk > 0 && sg !== lastSign) { lastSign = sg; sfx.stomp(); fx.shake = Math.max(fx.shake, 0.4 * clamp(1 - d / 70)); }
    for (const l of legs) { l.hip.rotation.x = s * l.s * 0.5 * w + (l.s < 0 ? cur.leg : 0); l.knee.rotation.x = Math.max(0, -s * l.s) * 0.7 * w + Math.abs(cur.leg) * 0.5; }
    arms[1].sh.rotation.x = cur.aR - s * 0.3 * w; arms[0].sh.rotation.x = cur.aL + s * 0.3 * w; for (const a of arms) a.el.rotation.x = -0.3 + Math.min(a.sh.rotation.x, 0) * 0.15;
    jaw.rotation.x = cur.jaw; head.rotation.x = cur.head; torso.rotation.x = cur.lean;
    const flap = st === 'dying' ? 0.1 : 0.2 + 0.2 * Math.sin(now * 0.002 * (1 + (ph - 1) * 0.5)), spread = 0.35 + tf * 0.3;
    for (const { w: wg, s: ws } of wings) { wg.rotation.z = flap; wg.rotation.y = ws * -spread; }
    if (st !== 'dying') body.position.y = Math.abs(s) * 0.35 * Math.min(w, 1);
    B.y = world.groundH(B.x, B.z); root.position.set(B.x, B.y + off, B.z); root.rotation.y = yaw;
    flash -= dt; const f = Math.max(flash, 0) / 0.1; obs.emissive.setRGB(f * 0.9, f * 0.35, f * 0.1);
    aura.material.opacity = (0.3 + 0.15 * ph) * (0.85 + 0.15 * Math.sin(now * 0.006)); for (const e of eyes) e.material.opacity = 0.7 + 0.25 * Math.sin(now * 0.01);
    if (st !== 'dying') { lamp.intensity = 150 + ph * 60 + rnd() * 25; lamp.color.set(0xff4a1a); }
    lamp.position.set(B.x, B.y + 12 * sc, B.z);
  };
  return B;
}

/* THE BEAST (Revelation 13): towering horned colossus. Attacks: ground slam, fire volleys, charge, summon.
   Below 50% health it enrages. On death the player's heavenly judgment beam falls and the sky turns to dawn. */
export function createBoss({ scene, world, fx, ui, E, pp }) {
  const MAXHP = 2200, R = 4.2, SR = 8.5;
  const B = { isBoss: true, active: false, hittable: false, dead: false, done: false, x: 0, z: 95, y: 0, r: R, hp: MAXHP, max: MAXHP, white: 0, dyingT: 0, onDeath() {} };
  const G = { box: new THREE.BoxGeometry(1, 1, 1), sph: new THREE.SphereGeometry(1, 16, 12), cone: new THREE.ConeGeometry(1, 1, 6) };
  const metal = new THREE.MeshStandardMaterial({ color: 0x1c110d, roughness: 0.45, metalness: 0.8 });
  const hornM = new THREE.MeshStandardMaterial({ color: 0x0a0605, roughness: 0.35, metalness: 0.6 });
  const crackM = new THREE.MeshBasicMaterial({ color: hot(0xff4a10, 3) });
  const eyeM = new THREE.MeshBasicMaterial({ color: hot(0xff1a05, 5) });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.visible = false; scene.add(root);
  const part = (g, m, sx, sy, sz, x, y, z, p = body) => { const o = new THREE.Mesh(g, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const glow = (c, k, op, size, x, y, z, p) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: hot(c, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: op })); s.scale.setScalar(size); s.position.set(x, y, z); p.add(s); return s; };

  // ---- Model ----
  const legs = [-1, 1].map(s => {
    const hip = new THREE.Group(); hip.position.set(s * 1.9, 6.6, 0); body.add(hip);
    part(G.box, metal, 2, 3.5, 2.2, 0, -1.7, 0, hip);
    const knee = new THREE.Group(); knee.position.set(0, -3.4, 0.1); hip.add(knee);
    part(G.box, metal, 1.6, 3.3, 1.8, 0, -1.6, -0.2, knee); part(G.box, hornM, 2.4, 0.8, 3.4, 0, -3.1, 0.6, knee);
    for (const k of [-0.8, 0, 0.8]) part(G.cone, hornM, 0.3, 1, 0.3, k, -3.0, 2.5, knee).rotation.x = Math.PI / 2;
    return { hip, knee, s };
  });
  const torso = new THREE.Group(); torso.position.y = 6.6; body.add(torso);
  part(G.box, metal, 4.4, 1.6, 3.2, 0, 0.6, 0, torso); part(G.sph, metal, 3.0, 2.0, 2.4, 0, 1.9, 0.4, torso);
  part(G.sph, metal, 3.8, 3.4, 2.8, 0, 3.8, 0.2, torso);
  for (let i = 0; i < 16; i++) { // burning cracks across the chest and belly
    let a, b; do { a = (rnd() - 0.5) * 1.7; b = (rnd() - 0.5) * 1.7; } while (a * a + b * b > 0.8);
    const c = part(G.box, crackM, 0.14, 0.5 + rnd() * 1.3, 0.12, a * 3.8, 3.8 + b * 3.4, 0.2 + 2.8 * Math.sqrt(1 - a * a - b * b) + 0.03, torso);
    c.rotation.z = rnd() * Math.PI; c.castShadow = false;
  }
  for (let i = 0; i < 6; i++) part(G.cone, hornM, 0.5, 1.6 + i * 0.12, 0.5, 0, 6.2 - i * 0.8, -2.5, torso).rotation.x = -1.1; // spine spikes
  const arms = [-1, 1].map(s => {
    const sh = new THREE.Group(); sh.position.set(s * 4.1, 5.6, 0); torso.add(sh);
    part(G.sph, hornM, 1.9, 1.5, 1.9, 0, 0.6, 0, sh); part(G.cone, hornM, 0.4, 2.2, 0.4, 0, 2.2, 0, sh);
    part(G.cone, hornM, 0.3, 1.5, 0.3, s * 1.2, 1.7, 0, sh).rotation.z = -s * 0.7;
    part(G.box, metal, 1.5, 3.4, 1.5, 0, -1.4, 0, sh);
    const el = new THREE.Group(); el.position.y = -3.1; sh.add(el);
    part(G.box, metal, 1.7, 3.6, 1.7, 0, -1.7, 0.2, el); part(G.sph, metal, 1.5, 1.5, 1.5, 0, -3.8, 0.3, el);
    for (const k of [-0.6, 0, 0.6]) part(G.cone, hornM, 0.25, 1, 0.25, k, -3.9, 1.5, el).rotation.x = Math.PI / 2;
    return { sh, el, s };
  });
  const head = new THREE.Group(); head.position.set(0, 7.0, 1.5); torso.add(head);
  part(G.box, metal, 2.2, 2.0, 2.6, 0, 0, 0.2, head); part(G.box, metal, 1.5, 1.0, 1.8, 0, -0.3, 1.9, head);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.75, 0.9); head.add(jaw);
  part(G.box, metal, 1.4, 0.4, 2.4, 0, 0, 1.0, jaw);
  for (let k = -2; k <= 2; k++) { part(G.cone, hornM, 0.13, 0.5, 0.13, k * 0.28, 0.35, 2.0, jaw); part(G.cone, hornM, 0.13, 0.5, 0.13, k * 0.28, -0.8, 2.5, head).rotation.x = Math.PI; }
  const eyes = [-1, 1].map(s => { const e = part(G.box, eyeM, 0.55, 0.22, 0.12, s * 0.75, 0.35, 1.52, head); e.rotation.z = -s * 0.3; e.castShadow = false; return glow(0xff2a08, 3, 0.8, 2.4, s * 0.75, 0.35, 1.7, head); });
  glow(0xff5a10, 2.5, 0.7, 3, 0, -0.5, 2.0, head);
  const horn = (s, bx, by, bz, h, w, ang, back) => { const m = part(G.cone, hornM, w, h, w, s * (bx + Math.sin(ang) * h / 2), by + Math.cos(ang) * h / 2, bz, head); m.rotation.z = -s * ang; m.rotation.x = -back; };
  for (const s of [-1, 1]) { horn(s, 0.8, 0.9, -0.2, 4.4, 0.5, 0.8, 0.5); horn(s, 1.1, 0.4, 0.1, 3, 0.4, 1.3, 0.2); horn(s, 0.5, 1.0, 0.6, 2, 0.3, 0.3, -0.3); horn(s, 1.15, -0.2, 0.8, 1.6, 0.3, 1.7, 0); }
  horn(1, 0, 1.0, 0.9, 2.4, 0.35, 0, -0.2);
  const aura = glow(0xff3a08, 2, 0.5, 11, 0, 3.8, 2.4, torso);
  const lamp = new THREE.PointLight(0xff4a1a, 0, 45, 2); scene.add(lamp);

  // ---- Telegraphs, shockwave, fireballs, heavenly beam ----
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2), addM(0xff2a10, 2.5)); ring.visible = false;
  const shock = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 64).rotateX(-Math.PI / 2), addM(0xff8a30, 3)); shock.visible = false;
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), addM(0xff2a10, 1.6)); lane.visible = false;
  scene.add(ring, shock, lane);
  const fbMat = new THREE.SpriteMaterial({ map: glowTexture(), color: hot(0xff5a10, 3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const balls = Array.from({ length: 12 }, () => { const s = new THREE.Sprite(fbMat); s.scale.setScalar(2.6); s.visible = false; scene.add(s); return { s, on: false, vx: 0, vy: 0, vz: 0, life: 0 }; });
  const cyl = new THREE.CylinderGeometry(1, 1, 200, 32, 1, true).translate(0, 100, 0);
  const beam = new THREE.Group(); beam.visible = false; scene.add(beam);
  const bo = new THREE.Mesh(cyl, addM(0xffd890, 2)), bi = new THREE.Mesh(cyl, addM(0xffffff, 4)); beam.add(bo, bi);

  // ---- State ----
  let st = 'idle', t = 0, yaw = Math.PI, phase = 0, lastSign = 1, cd = 1.5, summonT = 12, flash = 0, hitDone = false, enraged = false, needRage = false, shockT = -1, sx = 0, sz = 0, volleys = 0;
  const cur = { arm: 0, jaw: 0.1, head: 0, lean: 0 }, tv = new THREE.Vector3();
  const set = s => { st = s; t = 0; hitDone = false; volleys = 0; if (s === 'summon' || s === 'charge' || s === 'slam') sfx.roar(); };

  function shoot(n, spread) {
    const x0 = B.x + Math.sin(yaw) * 3.8, z0 = B.z + Math.cos(yaw) * 3.8, y0 = B.y + 13.4;
    const dx = pp.x - x0, dz = pp.z - z0, dist = Math.hypot(dx, dz) || 1, base = Math.atan2(dx, dz), T = Math.max(dist / 24, 0.2);
    for (let i = 0; i < n; i++) {
      const b = balls.find(o => !o.on); if (!b) break;
      const a = base + (i - (n - 1) / 2) * spread;
      b.on = true; b.life = 4; b.s.visible = true; b.s.position.set(x0, y0, z0);
      b.vx = Math.sin(a) * 24; b.vz = Math.cos(a) * 24; b.vy = (pp.y + 1.3 - y0) / T;
    }
    fx.emit(x0, y0, z0, 30, { speed: 7, life: 0.5, color: 0xff6a20 }); sfx.fire(); fx.shake = Math.max(fx.shake, 0.3);
  }
  function explode(b) { b.on = false; b.s.visible = false; const p = b.s.position; fx.emit(p.x, p.y, p.z, 30, { speed: 7, life: 0.6, color: 0xff6a20, grav: -4 }); }

  B.start = () => {
    B.clear(); B.active = true; root.visible = true; B.x = 0; B.z = 95; yaw = Math.PI; set('enter');
    ui.setBoss(true, 1, 'THE BEAST'); ui.banner('THE BEAST RISES', 3200); ui.setObjective('THE FIRST SEAL — SLAY THE BEAST'); fx.shake = 1.2;
  };
  B.clear = () => {
    B.active = B.hittable = B.dead = B.done = false; B.hp = MAXHP; B.white = 0; B.dyingT = 0; B.x = 0; B.z = 95; root.visible = false;
    for (const b of balls) { b.on = false; b.s.visible = false; }
    ring.visible = shock.visible = lane.visible = beam.visible = false; shockT = -1;
    st = 'idle'; cd = 1.5; summonT = 12; enraged = needRage = false; lamp.intensity = 0; eyeM.color.copy(hot(0xff1a05, 5)); body.position.set(0, 0, 0);
    ui.setBoss(false, 1);
  };
  B.collide = p => {
    if (!B.hittable) return;
    const dx = p.x - B.x, dz = p.z - B.z, m = R + 0.6, d2 = dx * dx + dz * dz;
    if (d2 < m * m) { const d = Math.sqrt(d2) || 0.001; p.x = B.x + dx / d * m; p.z = B.z + dz / d * m; }
  };
  B.hurt = dmg => {
    if (!B.hittable) return false;
    if (st === 'stun') dmg *= 1.5;
    B.hp -= dmg; flash = 0.1; sfx.hit();
    ui.float(tv.set(B.x + (rnd() - 0.5) * 4, B.y + 10 + rnd() * 3, B.z), Math.round(dmg), 'dmg');
    fx.emit(B.x, B.y + 7, B.z, 8, { speed: 5, life: 0.45, color: 0xff5a20, spread: 5 });
    ui.setBoss(true, Math.max(B.hp, 0) / B.max);
    if (!enraged && B.hp < B.max * 0.5) needRage = true;
    if (B.hp <= 0) {
      B.hp = 0; B.hittable = false; B.dead = true; B.done = true; set('dying'); B.dyingT = 0;
      for (const b of balls) { b.on = false; b.s.visible = false; }
      ring.visible = lane.visible = false; sfx.roar(); ui.setBoss(false, 0); ui.setObjective('THE FIRST SEAL IS BROKEN'); B.onDeath();
      return true;
    }
    return false;
  };

  B.update = (dt, hitPlayer) => {
    if (!B.active) return;
    t += dt; ring.visible = lane.visible = false;
    const dx = pp.x - B.x, dz = pp.z - B.z, d = Math.hypot(dx, dz) || 0.001;
    const turn = rate => { yaw += wrap(Math.atan2(dx, dz) - yaw) * (1 - Math.exp(-rate * dt)); };
    const tg = { arm: 0, jaw: 0.1, head: 0, lean: 0, rate: 8 };
    let walk = 0;
    const toMove = c => { set('move'); cd = c; };

    switch (st) {
      case 'enter':
        turn(2); B.z -= 9 * dt; walk = 1.8;
        if (B.z <= 40) { B.hittable = true; toMove(1.0); }
        break;
      case 'move':
        turn(4); cd -= dt; summonT -= dt;
        if (d > 9) { const sp = enraged ? 7 : 5; B.x += dx / d * sp * dt; B.z += dz / d * sp * dt; walk = sp / 5; }
        if (cd <= 0) {
          if (needRage) { needRage = false; enraged = true; ui.banner('THE BEAST ENRAGES', 2400); eyeM.color.copy(hot(0xff5a10, 8)); set('summon'); break; }
          if (summonT <= 0 && E.alive() < 3) { set('summon'); break; }
          const r = rnd();
          if (d < 14 && r < 0.6) set('slam'); else if (d > 14 && r < 0.5) set('charge'); else set('fire');
        }
        break;
      case 'slam': { // lock on, raise both fists, smash the ground in front of the Beast
        if (t < 0.4) turn(3);
        const cx = B.x + Math.sin(yaw) * 6.5, cz = B.z + Math.cos(yaw) * 6.5;
        if (t < 1.1) { tg.arm = -2.8; tg.rate = 5; ring.visible = true; ring.position.set(cx, world.groundH(cx, cz) + 0.3, cz); ring.scale.setScalar(SR); ring.material.opacity = 0.45 + 0.35 * Math.sin(t * 24); }
        else if (t < 1.7) { tg.arm = 0.4; tg.lean = 0.35; tg.rate = 25; }
        if (t >= 1.1 && !hitDone) {
          hitDone = true; sx = cx; sz = cz; shockT = 0; sfx.slam(); fx.shake = Math.max(fx.shake, 1.5);
          fx.emit(cx, 0.8, cz, 120, { speed: 12, up: 4, life: 0.9, color: 0xff7a30, grav: -8 });
          if (Math.hypot(pp.x - cx, pp.z - cz) < SR + 0.5) hitPlayer(enraged ? 34 : 28);
        }
        if (t >= 2.1) toMove(enraged ? 1.2 : 2);
        break;
      }
      case 'fire': // roar skyward, then spit a fan of fireballs
        if (t < 0.5) turn(6);
        tg.head = -0.45; tg.jaw = t < (volleys ? 1.3 : 0.8) ? 0.8 : 0.1;
        if (t >= 0.8 && volleys === 0) { volleys = 1; shoot(enraged ? 5 : 3, 0.22); }
        if (enraged && t >= 1.3 && volleys === 1) { volleys = 2; shoot(5, 0.2); }
        if (t >= (enraged ? 2 : 1.4)) toMove(enraged ? 1 : 1.8);
        break;
      case 'charge': { // telegraph a lane, then bull-rush down it
        if (t < 0.9) turn(8);
        tg.head = 0.4; tg.lean = t > 0.5 ? 0.3 : 0;
        if (t < 1.2) { lane.visible = true; lane.position.set(B.x, world.groundH(B.x, B.z) + 0.3, B.z); lane.rotation.y = yaw; lane.scale.set(4.6, 1, 42); lane.material.opacity = 0.3 + 0.3 * Math.sin(t * 30); }
        else {
          B.x += Math.sin(yaw) * 32 * dt; B.z += Math.cos(yaw) * 32 * dt; walk = 3; tg.lean = 0.4;
          if (!hitDone && d < R + 1.6) { hitDone = true; hitPlayer(enraged ? 42 : 35); fx.shake = Math.max(fx.shake, 0.9); }
          if (t >= 2.6 || Math.hypot(B.x, B.z) > 50) set('stun');
        }
        break;
      }
      case 'stun': // winded: head bowed, takes +50% damage
        tg.head = 0.7; tg.lean = 0.25; tg.rate = 4;
        if (rnd() < 0.3) fx.emit(B.x, B.y + 14, B.z, 2, { speed: 3, life: 0.5, color: 0xffe0a0, spread: 3 });
        if (t >= 2.2) toMove(1.2);
        break;
      case 'summon':
        tg.arm = -1.3; tg.jaw = 0.8; tg.head = -0.3; tg.rate = 5;
        if (t >= 1.0 && !hitDone) {
          hitDone = true; const n = enraged ? 5 : 3; summonT = enraged ? 14 : 20; fx.shake = Math.max(fx.shake, 0.8);
          for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + rnd(); E.spawnAt(B.x + Math.cos(a) * 9, B.z + Math.sin(a) * 9, i === 0 ? 'elite' : 'soldier'); }
        }
        if (t >= 1.9) toMove(1.5);
        break;
      case 'dying': {
        B.dyingT += dt; const u = B.dyingT;
        tg.head = -0.6; tg.jaw = 0.9; tg.arm = -1.0; tg.lean = -0.2; tg.rate = 3;
        if (u < 3.4) {
          body.position.set((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5);
          fx.emit(B.x + (rnd() - 0.5) * 6, B.y + 4 + rnd() * 10, B.z + (rnd() - 0.5) * 6, 4, { speed: 6, up: 4, life: 0.9, color: 0xff5a20, grav: -3 });
          eyeM.color.copy(hot(0xff1a05, 5 * (1 - u / 3.4)));
        }
        let k = 0;
        if (u >= 2.2) { // the heavens answer: a column of judgment falls on the Beast
          k = clamp((u - 2.2) / 1.0); const pulse = 1 + 0.12 * Math.sin(u * 40);
          beam.visible = true; beam.position.set(B.x, 0, B.z);
          bo.scale.set((1 + k * 9) * pulse, 1, (1 + k * 9) * pulse); bi.scale.set((0.5 + k * 4) * pulse, 1, (0.5 + k * 4) * pulse);
          lamp.color.set(0xffd890); lamp.intensity = lerp(0, 1400, k); fx.shake = Math.max(fx.shake, 0.3 + 0.9 * k);
        }
        if (u >= 3.4) {
          if (!hitDone) {
            hitDone = true; root.visible = false; sfx.judg();
            for (let i = 0; i < 4; i++) fx.emit(B.x, B.y + 4 + i * 3, B.z, 220, { speed: 16, up: 6, life: 1.6, color: i % 2 ? 0xffe0a0 : 0xff6a20, grav: -3, spread: 5 });
            ui.banner('THE BEAST IS CAST DOWN', 4500);
          }
          const f = clamp((u - 3.4) / 1.8); B.white = 1 - f; lamp.intensity = lerp(1400, 0, f);
          bo.material.opacity = bi.material.opacity = 1 - clamp((u - 3.4) / 1.6);
          if (u > 5.2) beam.visible = false;
          world.setDawn(clamp((u - 3.4) / 3));
        }
        break;
      }
    }

    // ---- Shockwave, fireballs ----
    if (shockT >= 0) {
      shockT += dt; const q = shockT / 0.5;
      if (q >= 1) { shockT = -1; shock.visible = false; }
      else { shock.visible = true; shock.position.set(sx, world.groundH(sx, sz) + 0.4, sz); shock.scale.setScalar(2 + q * SR * 1.4); shock.material.opacity = 1 - q; }
    }
    for (const b of balls) {
      if (!b.on) continue;
      const p = b.s.position; p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt; b.life -= dt;
      fx.emit(p.x, p.y, p.z, 1, { speed: 0.8, life: 0.4, color: 0xff7a20 });
      if (Math.hypot(pp.x - p.x, pp.z - p.z) < 1.5 && Math.abs(p.y - (pp.y + 1.2)) < 1.8) { hitPlayer(enraged ? 18 : 14); explode(b); continue; }
      if (b.life <= 0 || p.y < world.groundH(p.x, p.z) + 0.3) explode(b);
    }

    // ---- Pose, walk cycle, placement ----
    const k = 1 - Math.exp(-tg.rate * dt);
    cur.arm += (tg.arm - cur.arm) * k; cur.jaw += (tg.jaw - cur.jaw) * k; cur.head += (tg.head - cur.head) * k; cur.lean += (tg.lean - cur.lean) * k;
    phase += dt * walk * 5; const s = Math.sin(phase), sg = Math.sign(s) || 1, w = Math.min(walk, 1.5);
    if (walk > 0 && sg !== lastSign) { lastSign = sg; sfx.stomp(); fx.shake = Math.max(fx.shake, 0.3 * clamp(1 - d / 45)); }
    for (const l of legs) { l.hip.rotation.x = s * l.s * 0.55 * w; l.knee.rotation.x = Math.max(0, -s * l.s) * 0.8 * w; }
    for (const a of arms) { a.sh.rotation.x = cur.arm - s * a.s * 0.3 * w; a.el.rotation.x = -0.35 + cur.arm * 0.15; }
    jaw.rotation.x = cur.jaw; head.rotation.x = cur.head; torso.rotation.x = cur.lean;
    if (st !== 'dying') body.position.y = Math.abs(s) * 0.25 * Math.min(w, 1);
    B.x = clamp(B.x, -110, 110); B.y = world.groundH(B.x, B.z);
    root.position.set(B.x, B.y, B.z); root.rotation.y = yaw;
    flash -= dt; const f = Math.max(flash, 0) / 0.1; metal.emissive.setRGB(f * 0.9, f * 0.35, f * 0.1);
    aura.material.opacity = (enraged ? 0.75 : 0.5) * (0.85 + 0.15 * Math.sin(performance.now() * 0.006));
    for (const e of eyes) e.material.opacity = 0.6 + 0.3 * Math.sin(performance.now() * 0.01);
    if (st !== 'dying') { lamp.intensity = (enraged ? 220 : 120) + Math.random() * 20; lamp.color.set(0xff4a1a); }
    lamp.position.set(B.x, B.y + 9, B.z);
  };
  return B;
}

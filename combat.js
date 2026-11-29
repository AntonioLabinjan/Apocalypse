import * as THREE from 'three';
import { glowTexture } from './effects.js';
import { sfx } from './audio.js';

const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
const CD = { bolt: 0.32, beam: 4, judg: 8, wrath: 22 }, COST = { beam: 25, judg: 40, wrath: 60 };
const BL = 24; // beam length
const addMat = (c, k, extra = {}) => new THREE.MeshBasicMaterial({ color: hot(c, k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, ...extra });

export function createCombat({ scene, world, fx, player, pp, E, B, ui }) {
  const st = { hp: 100, max: 100, mp: 100, maxMp: 100, dead: false, focus: false };
  const cd = { bolt: 0, beam: 0, judg: 0, wrath: 0 };
  const tv = new THREE.Vector3();
  const light = new THREE.PointLight(0xffd080, 0, 30, 2); scene.add(light); let li = 0;
  const flash = (x, y, z, i) => { light.position.set(x, y, z); li = Math.max(li, i); };
  // Targets: living minions plus the boss when it can be hit (boss has a hit radius r)
  const T = [];
  const targets = () => { T.length = 0; for (const e of E.list) if (!e.dead) T.push(e); if (B.hittable) T.push(B); return T; };
  const hit = (e, dmg, dx, dz, kb) => e.isBoss ? B.hurt(dmg) : E.hurt(e, dmg, dx, dz, kb);
  E.onKill = e => { st.hp = Math.min(st.max, st.hp + (e && e.kind === 'elite' ? 20 : e && e.kind === 'hell' ? 10 : 4)); };

  // Aim: camera heading, snapped to the nearest enemy inside a ~35 degree cone
  function aim(yaw) {
    const cx = Math.sin(yaw), cz = Math.cos(yaw); let dx = cx, dz = cz, best = st.focus ? 9 : 0.82;
    for (const e of targets()) {
      if (e.dead) continue;
      const ex = e.x - pp.x, ez = e.z - pp.z, d = Math.hypot(ex, ez);
      if (d < 0.5 || d - (e.r || 0) > 32) continue;
      const c = (ex * cx + ez * cz) / d;
      if (c > best) { best = c; dx = ex / d; dz = ez / d; }
    }
    return [dx, dz];
  }
  const face = (dx, dz) => { player.group.rotation.y = Math.atan2(dx, dz); player.cast = 1; player.lock = 0.35; };

  // ---- Divine Bolt (pooled projectiles) ----
  const boltMat = new THREE.SpriteMaterial({ map: glowTexture(), color: hot(0xffd070, 2.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const bolts = Array.from({ length: 16 }, () => { const s = new THREE.Sprite(boltMat); s.scale.setScalar(1.3); s.visible = false; scene.add(s); return { s, on: false, vx: 0, vz: 0, life: 0 }; });
  const impact = (b) => { b.on = false; b.s.visible = false; fx.emit(b.s.position.x, b.s.position.y, b.s.position.z, 14, { speed: 5, life: 0.4, color: 0xffd070 }); };

  // ---- Holy Light beam ----
  const beamG = new THREE.Group(); beamG.visible = false; scene.add(beamG);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
  const outer = new THREE.Mesh(cyl, addMat(0xffc060, 2)), inner = new THREE.Mesh(cyl, addMat(0xffffff, 3));
  for (const m of [outer, inner]) { m.rotation.x = Math.PI / 2; m.position.z = BL / 2; m.scale.y = BL; beamG.add(m); }
  let beamT = 0;

  // ---- Divine Judgment: telegraphed pillar that detonates ----
  const jRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 56).rotateX(-Math.PI / 2), addMat(0xffc060, 2));
  const jPillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 80, 28, 1, true).translate(0, 40, 0), addMat(0xfff0c0, 2.5));
  jRing.visible = jPillar.visible = false; scene.add(jRing, jPillar);
  // ---- Heavenly Wrath: pillars of light call down from the sky, telegraphed then detonating in sequence ----
  const R_W = 4.2, WR = Array.from({ length: 7 }, () => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), addMat(0xffc060, 2)), pil = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 80, 24, 1, true).translate(0, 40, 0), addMat(0xfff0c0, 2.5));
    ring.visible = pil.visible = false; scene.add(ring, pil); return { ring, pil, on: false, t: 0, x: 0, z: 0, y: 0, done: false };
  });
  let wrathSfx = false;
  const J = { t: -1, done: false };
  const R_J = 9;

  function hitPlayer(dmg) {
    if (st.dead || player.dash > 0) return; // dash grants invulnerability
    st.hp -= dmg; sfx.hurt(); ui.hurt(); fx.shake = Math.max(fx.shake, 0.35);
    ui.float(tv.set(pp.x, pp.y + 2.2, pp.z), Math.round(dmg), 'hurt');
    if (st.hp <= 0) { st.hp = 0; st.dead = true; ui.death(true); }
  }

  function update(dt, yaw, keys, lmb) {
    for (const k in cd) cd[k] = Math.max(0, cd[k] - dt);
    if (!st.dead) {
      st.mp = Math.min(st.maxMp, st.mp + 7 * dt * (st.focus ? 2.2 : 1));
      if (lmb && cd.bolt <= 0) {
        cd.bolt = CD.bolt * (st.focus ? 0.75 : 1); sfx.bolt(); const [dx, dz] = aim(yaw); face(dx, dz);
        const b = bolts.find(b => !b.on);
        if (b) { b.on = true; b.life = 1.2; b.vx = dx * 38; b.vz = dz * 38; b.s.visible = true; b.s.position.set(pp.x + dx * 0.9, pp.y + 1.35, pp.z + dz * 0.9); }
        flash(pp.x + dx, pp.y + 1.5, pp.z + dz, 30);
      }
      if (keys.has('KeyE') && cd.beam <= 0 && st.mp >= COST.beam) {
        cd.beam = CD.beam; sfx.beam(); st.mp -= COST.beam; const [dx, dz] = aim(yaw); face(dx, dz);
        beamG.position.set(pp.x, pp.y + 1.3, pp.z); beamG.rotation.y = Math.atan2(dx, dz); beamG.visible = true; beamT = 0.4;
        for (const e of targets()) {
          if (e.dead) continue;
          const ex = e.x - pp.x, ez = e.z - pp.z, along = ex * dx + ez * dz, side = Math.abs(ex * dz - ez * dx);
          if (along > -(e.r || 0) && along < BL + (e.r || 0) && side < 1.8 + (e.r || 0)) hit(e, 55, dx, dz, 9);
        }
        for (let s = 1; s < BL; s += 1.5) fx.emit(pp.x + dx * s, pp.y + 1.3, pp.z + dz * s, 3, { speed: 2.5, life: 0.5, color: 0xffe0a0, spread: 0.6 });
        flash(pp.x + dx * 3, pp.y + 1.5, pp.z + dz * 3, 250); fx.shake = Math.max(fx.shake, 0.3);
      }
      if (keys.has('KeyQ') && cd.judg <= 0 && st.mp >= COST.judg) {
        cd.judg = CD.judg; sfx.judgCharge(); st.mp -= COST.judg; const [dx, dz] = aim(yaw); face(dx, dz);
        J.t = 0; J.done = false; J.x = pp.x + dx * 7; J.z = pp.z + dz * 7; J.y = world.groundH(J.x, J.z) + 0.15;
        jRing.position.set(J.x, J.y, J.z); jPillar.position.set(J.x, J.y, J.z);
      }
    }

    if (!st.dead && keys.has('KeyF') && cd.wrath <= 0 && st.mp >= COST.wrath) {
      cd.wrath = CD.wrath; st.mp -= COST.wrath; sfx.judgCharge(); player.cast = 1; player.lock = 0.6; wrathSfx = true;
      const ts = targets().slice();
      WR.forEach((w, i) => {
        const e = ts.length ? ts[i % ts.length] : null, a = Math.random() * 6.28, r = 5 + Math.random() * 9, j = e ? (e.r || 1.5) * 0.8 : 0;
        w.x = e ? e.x + (Math.random() - 0.5) * j : pp.x + Math.cos(a) * r; w.z = e ? e.z + (Math.random() - 0.5) * j : pp.z + Math.sin(a) * r;
        w.y = world.groundH(w.x, w.z) + 0.15; w.on = true; w.done = false; w.t = -i * 0.28;
      });
    }
    // projectiles
    for (const b of bolts) {
      if (!b.on) continue;
      const p = b.s.position; p.x += b.vx * dt; p.z += b.vz * dt; b.life -= dt;
      fx.emit(p.x, p.y, p.z, 1, { speed: 0.6, life: 0.35, color: 0xffb040 });
      tv.set(p.x, 0, p.z); const w = { x: p.x, z: p.z }; world.collide(w, 0.1);
      if (b.life <= 0 || Math.abs(w.x - p.x) + Math.abs(w.z - p.z) > 1e-3) { impact(b); continue; }
      for (const e of targets()) {
        if (e.dead) continue;
        const ex = e.x - p.x, ez = e.z - p.z;
        if (ex * ex + ez * ez < (0.87 + (e.r || 0)) ** 2) {
          const l = Math.hypot(b.vx, b.vz); hit(e, st.focus ? 17 : 12, b.vx / l, b.vz / l, 3); st.mp = Math.min(st.maxMp, st.mp + 2); impact(b); break;
        }
      }
    }
    // beam fade
    if (beamT > 0) {
      beamT -= dt; const u = Math.max(beamT, 0) / 0.4;
      outer.scale.x = outer.scale.z = (0.3 + 0.7 * u) * 1.1; inner.scale.x = inner.scale.z = 0.45 * u;
      outer.material.opacity = inner.material.opacity = u; if (beamT <= 0) beamG.visible = false;
    }
    // judgment
    if (J.t >= 0) {
      J.t += dt;
      if (J.t < 0.5) { jRing.visible = true; jRing.scale.setScalar(R_J); jRing.material.opacity = 0.35 + 0.35 * Math.sin(J.t * 30); }
      else {
        if (!J.done) {
          J.done = true; sfx.judg();
          for (const e of targets()) {
            if (e.dead) continue;
            const ex = e.x - J.x, ez = e.z - J.z, d = Math.max(Math.hypot(ex, ez) - (e.r || 0), 0);
            if (d < R_J + 0.5) hit(e, 90 * (1 - 0.4 * d / R_J), ex / (d || 1), ez / (d || 1), 12);
          }
          fx.emit(J.x, J.y + 0.5, J.z, 160, { speed: 14, up: 5, life: 0.9, color: 0xffd890, grav: -6 });
          fx.emit(J.x, J.y + 0.5, J.z, 60, { speed: 6, up: 14, life: 1.1, color: 0xffffff });
          flash(J.x, J.y + 3, J.z, 500); fx.shake = Math.max(fx.shake, 1.1);
        }
        const u = (J.t - 0.5) / 0.5, sc = 3.2 * (1 - u * 0.6);
        jPillar.visible = u < 1; jPillar.scale.set(sc, 1, sc); jPillar.material.opacity = 1 - u;
        jRing.scale.setScalar(R_J * (1 + u * 0.4)); jRing.material.opacity = 1 - u;
        if (u >= 1) { J.t = -1; jRing.visible = jPillar.visible = false; }
      }
    }
    for (const w of WR) {
      if (!w.on) continue; w.t += dt; if (w.t < 0) continue;
      if (w.t < 0.7) { w.ring.visible = true; w.ring.position.set(w.x, w.y, w.z); w.ring.scale.setScalar(R_W); w.ring.material.opacity = 0.35 + 0.35 * Math.sin(w.t * 30); continue; }
      if (!w.done) {
        w.done = true; if (wrathSfx) { wrathSfx = false; sfx.judg(); } else sfx.stomp();
        for (const e of targets()) { const ex = e.x - w.x, ez = e.z - w.z, dist = Math.hypot(ex, ez) || 1, d = Math.max(dist - (e.r || 0), 0); if (d < R_W) hit(e, 70 * (1 - 0.3 * d / R_W), ex / dist, ez / dist, 8); }
        fx.emit(w.x, w.y + 0.5, w.z, 60, { speed: 9, up: 5, life: 0.8, color: 0xffe0a0, grav: -5 }); fx.shake = Math.max(fx.shake, 0.7);
      }
      const u = (w.t - 0.7) / 0.45, s = 2.6 * (1 - u * 0.5);
      w.pil.visible = u < 1; w.pil.position.set(w.x, w.y, w.z); w.pil.scale.set(s, 1, s); w.pil.material.opacity = w.ring.material.opacity = 1 - u;
      if (u >= 1) { w.on = false; w.ring.visible = w.pil.visible = false; }
    }
    light.intensity = li; li = li < 0.5 ? 0 : li * Math.exp(-7 * dt);
    player.cast = Math.max(0, player.cast - dt * 3); player.lock = Math.max(0, player.lock - dt);
    ui.setCd('bolt', cd.bolt / CD.bolt); ui.setCd('beam', cd.beam / CD.beam); ui.setCd('judg', cd.judg / CD.judg); ui.setCd('wrath', cd.wrath / CD.wrath);
    ui.setVitals(st.hp, st.max, st.mp, st.maxMp);
  }

  function reset() {
    st.hp = st.max; st.mp = st.maxMp; st.dead = false; cd.bolt = cd.beam = cd.judg = cd.wrath = 0; for (const w of WR) { w.on = false; w.ring.visible = w.pil.visible = false; }
    for (const b of bolts) { b.on = false; b.s.visible = false; }
    J.t = -1; jRing.visible = jPillar.visible = false; beamG.visible = false; beamT = 0; ui.death(false);
  }
  return { st, update, hitPlayer, reset };
}

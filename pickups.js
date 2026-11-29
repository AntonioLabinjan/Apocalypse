// Health pickups: holy crosses scattered over the map, plus occasional enemy drops.
import * as THREE from 'three';
import { glowTexture } from './effects.js';
import { sfx } from './audio.js';

const hot = (c, k) => new THREE.Color(c).multiplyScalar(k);
export function createPickups({ scene, world, fx, pp, ui }) {
  const crossM = new THREE.MeshBasicMaterial({ color: hot(0xb8ffc0, 2.5) });
  const glowM = new THREE.SpriteMaterial({ map: glowTexture(), color: hot(0x5aff8a, 2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.8 });
  const bar = new THREE.BoxGeometry(0.3, 1, 0.3), arm = new THREE.BoxGeometry(1, 0.3, 0.3), tv = new THREE.Vector3();
  const list = Array.from({ length: 18 }, () => {
    const g = new THREE.Group(); g.visible = false; g.add(new THREE.Mesh(bar, crossM), new THREE.Mesh(arm, crossM));
    const s = new THREE.Sprite(glowM); s.scale.setScalar(3.6); g.add(s); scene.add(g);
    return { g, on: false, x: 0, z: 0, life: 0, heal: 0, ph: 0 };
  });
  const off = p => { p.on = false; p.g.visible = false; };
  const place = (x, z, heal, life) => {
    const p = list.find(o => !o.on); if (!p) return;
    const q = { x, z }; world.collide(q, 0.8); Object.assign(p, { on: true, x: q.x, z: q.z, heal, life, ph: Math.random() * 6 }); p.g.visible = true;
  };
  return {
    list,
    scatter(n, r0, r1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = r0 + Math.random() * (r1 - r0); place(Math.cos(a) * r, Math.sin(a) * r, 30, Infinity); } },
    drop(x, z) { place(x, z, 18, 25); },
    clear() { list.forEach(off); },
    update(dt, st, t) {
      for (const p of list) {
        if (!p.on) continue; p.life -= dt; if (p.life <= 0) { off(p); continue; }
        const dx = pp.x - p.x, dz = pp.z - p.z, d = Math.hypot(dx, dz) || 1, need = !st.dead && st.hp < st.max;
        if (need && d < 5) { p.x += dx / d * 6 * dt; p.z += dz / d * 6 * dt; } // gentle magnet when you need it
        const y = world.groundH(p.x, p.z) + 1.1 + Math.sin(t * 2.5 + p.ph) * 0.2;
        p.g.position.set(p.x, y, p.z); p.g.rotation.y = t * 1.5 + p.ph; p.g.visible = p.life > 5 || Math.sin(t * 14) > 0; // blink when about to expire
        if (need && d < 1.8) {
          const h = Math.min(p.heal, st.max - st.hp); st.hp += h; ui.float(tv.set(pp.x, pp.y + 2.4, pp.z), '+' + Math.round(h), 'heal');
          fx.emit(p.x, y, p.z, 30, { speed: 5, up: 3, life: 0.7, color: 0x7aff9a, grav: -3 }); sfx.pickup(); off(p);
        }
      }
    }
  };
}

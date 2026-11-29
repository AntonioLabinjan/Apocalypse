import * as THREE from 'three';
import { Particles, glowTexture } from './effects.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });

export function createPlayer() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const ivory = std(0xe9e0c9, { emissive: 0x3a3020, emissiveIntensity: 0.6, side: THREE.DoubleSide });
  const red = std(0x8c0d0a, { emissive: 0x2a0000, side: THREE.DoubleSide, roughness: 0.7 });
  const skin = std(0xd8a47e, { roughness: 0.6, emissive: 0x3a2010 });
  const hairM = std(0x3a2415, { roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb347, emissiveIntensity: 1.5, metalness: 0.8, roughness: 0.3 });
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
  const fadeMats = [ivory, red, skin, hairM, gold, eyeM];

  const add = (geo, mat, x = 0, y = 0, z = 0, parent = body) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
  };

  // Robe: lathe profile, flared at the hem
  const prof = [[0.001, 0.02], [0.46, 0.02], [0.44, 0.15], [0.34, 0.6], [0.26, 1.0], [0.27, 1.3], [0.2, 1.48], [0.001, 1.5]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const robe = add(new THREE.LatheGeometry(prof, 28), ivory);
  const sash = add(new THREE.TorusGeometry(0.285, 0.02, 8, 28), gold, 0, 1.02, 0); sash.rotation.x = Math.PI / 2;

  // Red mantle draped from the shoulders, open at the front
  const mantle = new THREE.Group(); mantle.position.set(0, 1.45, -0.01); body.add(mantle);
  add(new THREE.CylinderGeometry(0.3, 0.55, 1.45, 24, 1, true, Math.PI * 0.25, Math.PI * 1.5), red, 0, -0.72, 0, mantle);
  const cape = add(new THREE.SphereGeometry(0.33, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, 1.4, 0);
  cape.scale.set(1, 0.5, 0.9);

  // Head: neck, face, long hair, beard, glowing eyes
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), skin, 0, 1.54, 0);
  const head = add(new THREE.SphereGeometry(0.12, 24, 18), skin, 0, 1.65, 0); head.scale.set(0.9, 1.15, 1);
  const hairTop = add(new THREE.SphereGeometry(0.135, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), hairM, 0, 1.66, 0); hairTop.scale.set(0.95, 1.15, 1.05);
  const hairBack = add(new THREE.SphereGeometry(0.138, 24, 14, Math.PI * 0.9, Math.PI * 1.2, 0, Math.PI * 0.72), hairM, 0, 1.66, 0); hairBack.scale.set(0.95, 1.15, 1.05);
  const hairLong = add(new THREE.CylinderGeometry(0.12, 0.08, 0.5, 12), hairM, 0, 1.43, -0.09);
  add(new THREE.CylinderGeometry(0.04, 0.03, 0.4, 8), hairM, 0.115, 1.45, -0.01);
  add(new THREE.CylinderGeometry(0.04, 0.03, 0.4, 8), hairM, -0.115, 1.45, -0.01);
  const beard = add(new THREE.ConeGeometry(0.085, 0.26, 14), hairM, 0, 1.52, 0.07); beard.rotation.x = Math.PI; beard.scale.z = 0.8;
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.05, 10, 8), hairM, s * 0.075, 1.6, 0.06);
    add(new THREE.SphereGeometry(0.012, 8, 6), eyeM, s * 0.042, 1.655, 0.112);
  }

  // Arms: shoulder pivot -> sleeve -> elbow pivot -> flared sleeve -> hand
  const arms = [-1, 1].map(side => {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.31, 1.42, 0); body.add(pivot);
    add(new THREE.CylinderGeometry(0.075, 0.095, 0.38, 12), ivory, 0, -0.19, 0, pivot);
    const elbow = new THREE.Group(); elbow.position.y = -0.38; pivot.add(elbow);
    add(new THREE.CylinderGeometry(0.085, 0.11, 0.36, 12), ivory, 0, -0.18, 0, elbow);
    const hand = add(new THREE.SphereGeometry(0.05, 10, 8), skin, 0, -0.39, 0, elbow); hand.scale.set(0.8, 1.2, 0.6);
    pivot.rotation.z = side * 0.3; elbow.rotation.x = -0.6;
    return { pivot, elbow, side };
  });

  // Divine presence: halo, aura sprites, light, drifting motes
  const haloM = new THREE.MeshBasicMaterial({ color: 0xffd27a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const halo = add(new THREE.TorusGeometry(0.26, 0.012, 8, 48), haloM, 0, 1.68, -0.16); halo.castShadow = false;
  const auraMat = (color, opacity) => new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity });
  const aura1 = new THREE.Sprite(auraMat(0xffc060, 0.6)); aura1.scale.setScalar(4.5); aura1.position.y = 1.0; group.add(aura1);
  const aura2 = new THREE.Sprite(auraMat(0xffe0a0, 0.25)); aura2.scale.setScalar(9); aura2.position.y = 1.0; group.add(aura2);
  const light = new THREE.PointLight(0xffc070, 25, 22, 2); light.position.set(0, 1.5, 1.2); group.add(light);

  const motes = new Particles(90, {
    size: 0.07, color: 0xffd890,
    spawn: (i, pos, vel) => {
      const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 0.6, j = i * 3;
      pos[j] = Math.cos(a) * r; pos[j + 1] = Math.random() * 0.4; pos[j + 2] = Math.sin(a) * r;
      vel[j] = -Math.sin(a) * 0.4; vel[j + 1] = 0.3 + Math.random() * 0.5; vel[j + 2] = Math.cos(a) * 0.4;
      return 2.5 + Math.random() * 2;
    }
  });
  group.add(motes.mesh);

  let alpha = 1, mv = 0, phase = 0;
  const api = {
    group, speed: 0, dash: 0, cast: 0, lock: 0,
    setOpacity(a) {
      alpha = a;
      for (const m of fadeMats) { m.transparent = a < 1; m.opacity = a; }
      haloM.opacity = a; light.intensity = 25 * a; motes.mesh.visible = a > 0.2; group.visible = a > 0.001;
    },
    update(t, dt) {
      mv += (api.speed / 9 - mv) * (1 - Math.exp(-10 * dt));
      const run = Math.min(Math.max((mv * 9 - 4.5) / 4.5, 0), 1), dsh = api.dash;
      phase += dt * mv * 9 * 1.5;
      const b = Math.sin(t * 1.7) * (1 - Math.min(mv * 4, 1)), s = Math.sin(phase);
      body.position.y = b * 0.012 + Math.abs(s) * 0.06 * mv;
      body.rotation.x = mv * 0.1 + run * 0.12 + dsh * 0.4;
      robe.scale.set(1 + b * 0.008, 1, 1 + b * 0.008 + s * 0.05 * mv);
      robe.rotation.x = s * 0.1 * mv;
      mantle.rotation.x = 0.06 + Math.sin(t * 1.1) * 0.03 + mv * 0.35 + run * 0.3 + dsh * 0.7;
      mantle.rotation.z = Math.sin(t * 0.8) * 0.02;
      hairLong.rotation.x = Math.sin(t * 1.3) * 0.04 + mv * 0.3 + dsh * 0.4;
      for (const { pivot, elbow, side } of arms) {
        pivot.rotation.z = side * (0.3 - 0.2 * mv + Math.sin(t * 1.3 + side) * 0.03);
        pivot.rotation.x = Math.sin(t * 1.5) * 0.03 - side * s * 0.9 * mv + dsh * 1.3 - api.cast * 1.6;
        elbow.rotation.x = -0.6 + Math.sin(t * 1.7 + 1) * 0.04 - run * 0.6 + api.cast * 0.4;
      }
      halo.scale.setScalar(1 + Math.sin(t * 2.2) * 0.04);
      const p = 0.9 + Math.sin(t * 2.0) * 0.1;
      aura1.material.opacity = 0.6 * alpha * p; aura2.material.opacity = 0.25 * alpha * p;
      motes.update(dt);
    }
  };
  api.setOpacity(1);
  return api;
}

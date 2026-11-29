import * as THREE from 'three';

let _tex;
export function glowTexture() {
  if (_tex) return _tex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _tex = new THREE.CanvasTexture(c);
  _tex.colorSpace = THREE.SRGBColorSpace;
  return _tex;
}

/* Pooled additive particle system. spawn(i, pos, vel) writes slot i and returns its lifetime. */
export class Particles {
  constructor(n, { size, color, spawn, gravity = 0 }) {
    this.n = n; this.spawn = spawn; this.gravity = gravity;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.base = new THREE.Color(color);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mesh = new THREE.Points(g, new THREE.PointsMaterial({
      size, map: glowTexture(), vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    this.mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) { this.max[i] = spawn(i, this.pos, this.vel); this.life[i] = Math.random() * this.max[i]; }
  }
  update(dt) {
    const { n, pos, vel, col, life, max, base } = this;
    for (let i = 0; i < n; i++) {
      life[i] += dt;
      if (life[i] >= max[i]) { max[i] = this.spawn(i, pos, vel); life[i] = 0; }
      const j = i * 3;
      vel[j + 1] += this.gravity * dt;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
      const k = Math.sin(Math.PI * life[i] / max[i]);
      col[j] = base.r * k; col[j + 1] = base.g * k; col[j + 2] = base.b * k;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}

/* Pooled one-shot burst particles: impacts, trails, explosions, disintegration. Also carries the screen-shake value. */
const _c = new THREE.Color();
export class Burst {
  constructor(n = 900) {
    this.n = n; this.i = 0; this.shake = 0;
    const f = k => new Float32Array(n * k);
    this.pos = f(3); this.vel = f(3); this.col = f(3); this.base = f(3);
    this.life = f(1); this.max = f(1); this.g = f(1);
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mesh = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.5, map: glowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.mesh.frustumCulled = false;
  }
  emit(x, y, z, count, { speed = 4, up = 0, life = 0.6, color = 0xffc060, grav = 0, spread = 0 } = {}) {
    _c.set(color);
    for (let k = 0; k < count; k++) {
      const i = this.i, j = i * 3; this.i = (i + 1) % this.n;
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), s = speed * (0.3 + 0.7 * Math.random());
      this.pos[j] = x + (Math.random() - 0.5) * spread; this.pos[j + 1] = y + (Math.random() - 0.5) * spread; this.pos[j + 2] = z + (Math.random() - 0.5) * spread;
      this.vel[j] = Math.sin(ph) * Math.cos(th) * s; this.vel[j + 1] = Math.cos(ph) * s + up; this.vel[j + 2] = Math.sin(ph) * Math.sin(th) * s;
      this.base[j] = _c.r; this.base[j + 1] = _c.g; this.base[j + 2] = _c.b;
      this.max[i] = life * (0.6 + 0.8 * Math.random()); this.life[i] = 0; this.g[i] = grav;
    }
  }
  update(dt) {
    const { n, pos, vel, col, base, life, max, g } = this;
    for (let i = 0; i < n; i++) {
      if (max[i] <= 0) continue;
      const j = i * 3;
      life[i] += dt;
      if (life[i] >= max[i]) { max[i] = 0; col[j] = col[j + 1] = col[j + 2] = 0; pos[j + 1] = -999; continue; }
      vel[j + 1] += g[i] * dt;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
      let k = 1 - life[i] / max[i]; k *= k;
      col[j] = base[j] * k; col[j + 1] = base[j + 1] * k; col[j + 2] = base[j + 2] * k;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}

import * as THREE from 'three';
import { Particles, glowTexture } from './effects.js';

const rng = (s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(1337);
const sm = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const pick = (a, b) => a + rng() * (b - a);
// Flat central plaza, rolling ruined terrain outside it
export const groundH = (x, z) => sm(26, 75, Math.hypot(x, z)) * (Math.sin(x * 0.05) * Math.cos(z * 0.04) * 6 + Math.sin(x * 0.13 + z * 0.11) * 2 + 3);

export function buildWorld(scene) {
  const world = {}, boxes = [], circles = [], focus = new THREE.Vector3();
  const city = new THREE.Group(); scene.add(city); let arenaA = null, fogD = 0.0075; const NONE = [];
  scene.fog = new THREE.FogExp2(0x4a1408, 0.0075);

  // ---- Sky: swirling blood-red storm vortex, lightning flashes ----
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uDawn: { value: 0 }, uFog: { value: scene.fog.color } },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
      varying vec3 vP; uniform float uTime, uFlash, uDawn; uniform vec3 uFog;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0., a = .5; for(int i = 0; i < 5; i++){ v += a*n(p); p *= 2.02; a *= .5; } return v; }
      void main(){
        vec3 d = normalize(vP); float y = max(d.y, 0.);
        vec2 uv = d.xz / (y + .35); float r = length(uv);
        float a = atan(uv.y, uv.x) + uTime*.04 + .6/(r + .5);
        float c = smoothstep(.35, .85, fbm(vec2(cos(a), sin(a))*r*1.2 + uTime*.02));
        vec3 hor = vec3(1., .28, .05), mid = vec3(.35, .04, .03), top = vec3(.02, 0., 0.);
        vec3 col = mix(hor, mid, smoothstep(0., .25, y)); col = mix(col, top, smoothstep(.2, .8, y));
        col = mix(col*.35, col*1.6 + vec3(.15, .03, 0.), c);
        col += vec3(.7, .75, 1.) * uFlash * (.3 + c);
        col = mix(col, mix(vec3(1., .62, .3), vec3(.5, .7, 1.), smoothstep(0., .6, y)) * (.7 + c * .6), uDawn);
        col = mix(uFog, col, smoothstep(0., .14, d.y));
        if(d.y < 0.) col = mix(uFog, vec3(.01, 0., 0.), smoothstep(0., .4, -d.y));
        gl_FragColor = vec4(col, 1.);
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);

  // ---- Lights ----
  const hemi = new THREE.HemisphereLight(0x9a3a1a, 0x1a0806, 0.55); scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xff6a3a, 1.6); dir.position.set(-40, 60, 30);
  dir.castShadow = true; dir.shadow.mapSize.set(2048, 2048);
  Object.assign(dir.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 200 });
  dir.shadow.bias = -0.0004; dir.shadow.normalBias = 0.05;
  scene.add(dir, dir.target);

  // ---- Terrain ----
  const gg = new THREE.PlaneGeometry(700, 700, 160, 160); gg.rotateX(-Math.PI / 2);
  const p = gg.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); p.setY(i, groundH(x, z));
    const c = 0.07 + (0.5 + 0.5 * Math.sin(x * 0.21) * Math.sin(z * 0.17)) * 0.05 + Math.min(Math.hypot(x, z) / 400, 1) * 0.03;
    col[i * 3] = c * 1.25; col[i * 3 + 1] = c * 0.8; col[i * 3 + 2] = c * 0.7;
  }
  gg.setAttribute('color', new THREE.BufferAttribute(col, 3)); gg.computeVertexNormals();
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true; city.add(ground);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(24, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3b322d, roughness: 0.9 }));
  plaza.position.y = 0.03; plaza.receiveShadow = true; city.add(plaza);

  // ---- Instanced ruins ----
  const dummy = new THREE.Object3D();
  function inst(geo, mat, n, fn) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) {
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      const c = fn(dummy, i); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      if (c) m.setColorAt(i, c);
    }
    m.castShadow = m.receiveShadow = true; city.add(m); return m;
  }
  const ring = (r0, r1) => { const a = rng() * Math.PI * 2, r = r0 + Math.pow(rng(), 1.2) * (r1 - r0); return [Math.cos(a) * r, Math.sin(a) * r]; };

  // Collapsed buildings, each with a few burning windows
  const NB = 95, winM = [];
  inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 1 }), NB, (d) => {
    let [x, z] = ring(34, 155);
    if (Math.abs(x) < 22 && z > 25) x += Math.sign(x || 1) * 22; // keep the road to the gate clear
    const w = pick(6, 16), h = pick(10, 40), dp = pick(6, 16);
    d.position.set(x, groundH(x, z) + h / 2 - 1, z); d.rotation.set(0, rng() * Math.PI, rng() < 0.3 ? pick(-0.07, 0.07) : 0); d.scale.set(w, h, dp); boxes.push({ x, z, hw: w / 2, hd: dp / 2, a: d.rotation.y });
    d.updateMatrix();
    for (let k = 0; k < 3; k++) {
      const v = new THREE.Vector3(pick(-0.38, 0.38), pick(-0.4, 0.4), 0.51).applyMatrix4(d.matrix);
      const wd = new THREE.Object3D(); wd.position.copy(v); wd.quaternion.copy(d.quaternion); wd.scale.set(1.4, 2.4, 0.3); wd.updateMatrix(); winM.push(wd.matrix.clone());
    }
    const s = pick(0.1, 0.2); return new THREE.Color(s * 1.2, s * 0.85, s * 0.75);
  });
  const wins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5a1a).multiplyScalar(2.5) }), winM.length);
  winM.forEach((m, i) => wins.setMatrixAt(i, m)); city.add(wins);

  // Broken pillars around the plaza
  inst(new THREE.CylinderGeometry(0.9, 1.1, 1, 10), new THREE.MeshStandardMaterial({ color: 0x4a403a, roughness: 0.9 }), 36, (d) => {
    const [x, z] = ring(18, 42), h = pick(5, 14); circles.push({ x, z, r: 1.2 });
    d.position.set(x, groundH(x, z) + h / 2 - 0.5, z); d.scale.set(1, h, 1); d.rotation.set(rng() < 0.3 ? pick(-0.25, 0.25) : 0, 0, rng() < 0.3 ? pick(-0.25, 0.25) : 0);
  });
  // Rocks
  inst(new THREE.DodecahedronGeometry(1), new THREE.MeshStandardMaterial({ color: 0x2a201c, roughness: 1, flatShading: true }), 70, (d) => {
    const [x, z] = ring(12, 150), s = pick(1, 4); circles.push({ x, z, r: s * 0.85 });
    d.position.set(x, groundH(x, z) + s * 0.3, z); d.scale.set(s, s * 0.7, s * pick(0.8, 1.3)); d.rotation.set(rng() * 3, rng() * 3, rng() * 3);
  });
  // Demonic spires, glowing at the core
  inst(new THREE.ConeGeometry(1, 1, 5), new THREE.MeshStandardMaterial({ color: 0x050202, emissive: 0x7a1208, emissiveIntensity: 0.8, roughness: 0.6 }), 16, (d) => {
    const [x, z] = ring(100, 190), h = pick(70, 150);
    d.position.set(x, groundH(x, z) + h / 2 - 4, z); d.scale.set(pick(6, 12), h, pick(6, 12));
  });
  // Distant mountains (unfogged silhouettes against the horizon glow)
  const mtn = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6), new THREE.MeshBasicMaterial({ color: 0x120403, fog: false }), 26);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rng() * 0.2, r = pick(320, 370), h = pick(70, 150);
    dummy.position.set(Math.cos(a) * r, h / 2 - 15, Math.sin(a) * r); dummy.scale.set(pick(60, 110), h, pick(60, 110)); dummy.rotation.set(0, rng() * 3, 0);
    dummy.updateMatrix(); mtn.setMatrixAt(i, dummy.matrix);
  }
  city.add(mtn);

  // ---- Massive gate ----
  const stone = new THREE.MeshStandardMaterial({ color: 0x2b211d, roughness: 0.95 });
  const gy = groundH(0, 75) - 2, GZ = 75;
  const part = (w, h, d, x, y, geo) => { const m = new THREE.Mesh(geo || new THREE.BoxGeometry(w, h, d), stone); m.position.set(x, gy + y, GZ); m.castShadow = m.receiveShadow = true; city.add(m); return m; };
  part(9, 38, 9, -16, 19); part(9, 38, 9, 16, 19); boxes.push({ x: -16, z: 75, hw: 4.5, hd: 4.5, a: 0 }, { x: 16, z: 75, hw: 4.5, hd: 4.5, a: 0 }); part(44, 6, 9, 0, 29);
  for (const x of [-16, 16]) part(0, 0, 0, x, 46, new THREE.ConeGeometry(4.5, 16, 5));
  const rune = new THREE.Mesh(new THREE.BoxGeometry(30, 0.6, 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3a10).multiplyScalar(3) }));
  rune.position.set(0, gy + 29, GZ - 4.7); city.add(rune);

  // ---- Fires: braziers, lights, flame particles, embers ----
  const fires = [[-14, 14], [15, 18], [-20, -12], [18, -16], [-8, 32], [10, 30]].map(([x, z]) => ({ x, z }));
  fires.forEach(f => circles.push({ x: f.x, z: f.z, r: 0.8 }));
  const bowl = new THREE.CylinderGeometry(0.6, 0.35, 0.6, 10), bowlM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x802000, emissiveIntensity: 1 });
  const fl = fires.map(f => {
    const m = new THREE.Mesh(bowl, bowlM); m.position.set(f.x, 0.3, f.z); m.castShadow = true; city.add(m);
    const l = new THREE.PointLight(0xff6a2a, 220, 50, 2); l.position.set(f.x, 2, f.z); city.add(l); return l;
  });
  const flames = new Particles(fires.length * 28, {
    size: 2.2, color: 0xff7a22,
    spawn: (i, pos, vel) => {
      const f = fires[i % fires.length], j = i * 3;
      pos[j] = f.x + (rng() - 0.5) * 0.8; pos[j + 1] = 0.6; pos[j + 2] = f.z + (rng() - 0.5) * 0.8;
      vel[j] = (rng() - 0.5) * 0.8; vel[j + 1] = 2.5 + rng() * 2.5; vel[j + 2] = (rng() - 0.5) * 0.8;
      return 0.7 + rng() * 0.8;
    }
  });
  const embers = new Particles(350, {
    size: 0.22, color: 0xff9a4a,
    spawn: (i, pos, vel) => {
      const j = i * 3;
      pos[j] = focus.x + (rng() - 0.5) * 160; pos[j + 1] = rng() * 30; pos[j + 2] = focus.z + (rng() - 0.5) * 160;
      vel[j] = 1.5 + rng(); vel[j + 1] = 0.8 + rng() * 1.5; vel[j + 2] = rng() - 0.5;
      return 5 + rng() * 4;
    }
  });
  city.add(flames.mesh); scene.add(embers.mesh);

  // ---- Divine column of light + ground sigil ----
  const colMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 }, uReach: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime, uReach;
      void main(){
        float v = smoothstep(0., .05, vUv.y - (1. - uReach));
        float s = .65 + .35 * sin(vUv.x*80. + uTime*.8) * sin(vUv.x*31. - uTime*.5);
        float g = .5 + 2. * pow(1. - vUv.y, 3.);
        vec3 c = mix(vec3(1., .8, .45), vec3(.85, .92, 1.), vUv.y) * g * s * v;
        gl_FragColor = vec4(c * .5, 1.);
      }`
  });
  const column = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.4, 160, 40, 1, true).translate(0, 80, 0), colMat);
  column.frustumCulled = false; city.add(column);
  const divine = new THREE.PointLight(0xffd9a0, 0, 60, 2); divine.position.set(0, 4, 0); city.add(divine);

  const sigil = new THREE.Group(); sigil.position.y = 0.06; city.add(sigil);
  const sigMats = [];
  const sigPart = (geo, op) => { const m = new THREE.MeshBasicMaterial({ color: 0xffc060, map: geo.map || null, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }); sigMats.push([m, op]); const mesh = new THREE.Mesh(geo.g, m); mesh.rotation.x = -Math.PI / 2; sigil.add(mesh); };
  sigPart({ g: new THREE.RingGeometry(5.2, 5.35, 64) }, 0.9);
  sigPart({ g: new THREE.RingGeometry(7.0, 7.08, 64) }, 0.6);
  sigPart({ g: new THREE.CircleGeometry(8, 48), map: glowTexture() }, 0.35);

  // Push a circle (radius r) at p out of rotated boxes and circles
  function collide(p, r) {
    for (const c of (arenaA ? arenaA.circles : circles)) {
      const dx = p.x - c.x, dz = p.z - c.z, m = r + c.r, d2 = dx * dx + dz * dz;
      if (d2 < m * m) { const d = Math.sqrt(d2) || 0.001; p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
    }
    for (const b of (arenaA ? NONE : boxes)) {
      const dx = p.x - b.x, dz = p.z - b.z;
      if (dx * dx + dz * dz > 400) continue;
      const c = Math.cos(b.a), s = Math.sin(b.a), lx = dx * c - dz * s, lz = dx * s + dz * c;
      const ox = lx - Math.max(-b.hw, Math.min(b.hw, lx)), oz = lz - Math.max(-b.hd, Math.min(b.hd, lz)), d = Math.hypot(ox, oz);
      if (d >= r) continue;
      let px, pz;
      if (d > 1e-4) { px = ox / d * (r - d); pz = oz / d * (r - d); }
      else { const ex = b.hw - Math.abs(lx), ez = b.hd - Math.abs(lz); if (ex < ez) { px = Math.sign(lx || 1) * (ex + r); pz = 0; } else { px = 0; pz = Math.sign(lz || 1) * (ez + r); } }
      p.x += px * c + pz * s; p.z += -px * s + pz * c;
    }
  }
  // ---- API ----
  let nextFlash = 4.5, flash = 0, dawn = 0;
  const fogBase = scene.fog.color.clone(), fogDawn = new THREE.Color(0xd09050), dirBase = dir.color.clone(), dirDawn = new THREE.Color(0xffd9a0);
  Object.assign(world, {
    groundH: (x, z) => arenaA ? 0 : groundH(x, z), dir, hemi, focus, collide, city, limit: 140,
    useArena(a) { arenaA = a; world.limit = a ? a.limit : 140; },
    setMood(hex, d) { fogBase.set(hex); fogD = d; world.setDawn(dawn); },
    setReach(k) { colMat.uniforms.uReach.value = k; divine.intensity = 150 * k; },
    setDawn(k) { dawn = k; skyMat.uniforms.uDawn.value = k; scene.fog.color.lerpColors(fogBase, fogDawn, k); scene.fog.density = fogD * (1 - 0.5 * k); dir.color.lerpColors(dirBase, dirDawn, k); },
    setSigil(a) { for (const [m, op] of sigMats) m.opacity = op * a; },
    update(t, dt, camPos) {
      sky.position.copy(camPos);
      if (t > nextFlash) { flash = 1; nextFlash = t + 4 + rng() * 7; }
      flash = Math.max(0, flash - dt * 2.5);
      const f = flash * (0.6 + 0.4 * Math.sin(t * 60));
      skyMat.uniforms.uTime.value = t; skyMat.uniforms.uFlash.value = f;
      hemi.intensity = 0.55 + dawn * 0.7 + f * 1.8;
      colMat.uniforms.uTime.value = t;
      fl.forEach((l, i) => { l.intensity = 200 + Math.sin(t * 13 + i * 3) * 30 + Math.random() * 25; });
      flames.update(dt); embers.update(dt);
    }
  });
  return world;
}

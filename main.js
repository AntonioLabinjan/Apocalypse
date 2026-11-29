import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildWorld } from './world.js';
import { createPlayer } from './player.js';
import { Particles, Burst } from './effects.js';
import { createUI } from './ui.js';
import { createEnemies } from './enemy.js';
import { createCombat } from './combat.js';
import { initAudio, sfx, toggleMute, isMuted } from './audio.js';
import { createBoss, createAntichrist, createSatan } from './bosses.js';
import { buildArenas } from './arenas.js';
import { createMinimap } from './minimap.js';
import { createPickups } from './pickups.js';
import { speak, stopSpeech } from './narrate.js';

// ---- Renderer + cinematic post-processing ----
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 2000);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.7, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const world = buildWorld(scene);
const player = createPlayer();
scene.add(player.group);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});

// ---- DOM overlay ----
const captions = [
  [0.8, 4.6, 'When the final seal was broken, the heavens fell silent.'],
  [5.0, 6.8, 'The Earth trembled.'],
  [7.0, 8.6, 'The Beast rose.'],
  [8.8, 12.2, 'And humanity waited for salvation.']
];

// ---- Camera rig ----
const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = THREE.MathUtils.lerp;
const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
const DIST = 6;
let state = 'intro', t = 0, tr = 0, vt = 0, paused = false, ended = false, bossWait = 6, started = false, ch = 0, fadeIn = 0;
let yaw = 0, pitch = 0.2;
let orbit = { a: 0, r: 9, h: 2.2 }, from = orbit, aEnd = Math.PI;
let firstCaptionSpoken = false;

function introCam() {
  if (t < 11) { // fly through the ruined gate toward the descending light
    const k = 1 - Math.pow(1 - t / 11, 3);
    camPos.set(0, lerp(22, 2.2, k), lerp(125, 9, k));
    camTgt.set(0, lerp(26, 1.5, k), lerp(-30, 0, k));
    orbit = { a: 0, r: 9, h: 2.2 };
  } else { // slow orbit around the Christ figure
    const u = t - 11;
    orbit = { a: u * 0.12, r: Math.max(5, 9 - u * 0.5), h: Math.max(1.5, 2.2 - u * 0.1) };
    camPos.set(Math.sin(orbit.a) * orbit.r, orbit.h, Math.cos(orbit.a) * orbit.r);
    camTgt.set(0, 1.5, 0);
  }
}

function startGame() {
  state = 'transition'; tr = 0; from = { ...orbit };
  aEnd = from.a + (((Math.PI + yaw - from.a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); // swing round behind him
  prompt.classList.remove('on');
  document.body.classList.add('play');
  renderer.domElement.requestPointerLock?.(); sfx.start();
}

const keys = new Set();
addEventListener('keydown', e => {
  begin(); keys.add(e.code); initAudio();
  if (e.code === 'KeyM') syncMute(toggleMute());
  if (e.code === 'KeyR' && state === 'play' && combat.st.dead) restart(); else if (e.code === 'KeyR' && state === 'victory' && ended && ch === 2) restart(true);
  if (e.code === 'Space') { e.preventDefault(); if (state === 'intro' && started && t > 13) startGame(); else if (state === 'victory' && ended && ch < 2) nextChapter(); else if (state === 'play' && !paused && !e.repeat) tryDash(); }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
let mouseL = false, mouseR = false, zoom = 6;
addEventListener('mousedown', e => { begin(); initAudio(); if (state === 'play' && !paused && document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock?.(); if (e.button === 0) mouseL = true; if (e.button === 2) mouseR = true; });
addEventListener('mouseup', e => { if (e.button === 0) mouseL = false; if (e.button === 2) mouseR = false; });
addEventListener('contextmenu', e => e.preventDefault());
renderer.domElement.addEventListener('click', () => { if (state !== 'intro') renderer.domElement.requestPointerLock?.(); });
let lookX = 0, lookY = 0;
addEventListener('mousemove', e => {
  if (state === 'intro' || paused) return;
  if (document.pointerLockElement !== renderer.domElement && !(e.buttons & 1)) return; // fallback: hold LMB and drag if pointer lock is unavailable
  if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return; // browser delta-spike guard
  lookX += e.movementX; lookY += e.movementY;
});

// ---- Player movement: camera-relative WASD, sprint, dash, collision ----
const pp = player.group.position, vel = new THREE.Vector3(), cf = new THREE.Vector3(), dashDir = new THREE.Vector3();
let dashT = 0, dashCd = 0;
const DASH_TIME = 0.22;
function tryDash() {
  if (dashT > 0 || dashCd > 0 || combat.st.dead) return;
  const f = player.group.rotation.y, moving = vel.lengthSq() > 0.5;
  dashDir.set(moving ? vel.x : Math.sin(f), 0, moving ? vel.z : Math.cos(f)).normalize();
  dashT = DASH_TIME; dashCd = 0.9; sfx.dash();
}
function updatePlay(dt) {
  dashCd = Math.max(0, dashCd - dt);
  const ix = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), iz = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  let wx = sy * iz - cy * ix, wz = cy * iz + sy * ix;
  const len = Math.hypot(wx, wz); if (len > 0) { wx /= len; wz /= len; }
  const top = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 9 : 4.5) * (combat.st.focus ? 0.65 : 1);
  if (dashT > 0) { dashT -= dt; vel.set(dashDir.x * 28, 0, dashDir.z * 28); }
  else { const k = 1 - Math.exp(-12 * dt); vel.x += (wx * top - vel.x) * k; vel.z += (wz * top - vel.z) * k; }
  pp.x += vel.x * dt; pp.z += vel.z * dt;
  world.collide(pp, 0.5); B.collide(pp);
  const R = Math.hypot(pp.x, pp.z); if (R > world.limit) { pp.x *= world.limit / R; pp.z *= world.limit / R; }
  pp.y = world.groundH(pp.x, pp.z);
  const sp = Math.hypot(vel.x, vel.z);
  if (sp > 0.5 && player.lock <= 0) {
    const d = Math.atan2(vel.x, vel.z) - player.group.rotation.y;
    player.group.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-14 * dt));
  }
  player.speed = dashT > 0 ? 0 : sp; player.dash = Math.max(0, dashT) / DASH_TIME;
  cf.lerp(pp, 1 - Math.exp(-12 * dt));
  world.focus.copy(pp);
  world.dir.position.set(pp.x - 40, 60, pp.z + 30); world.dir.target.position.copy(pp);
}
// Golden trail left behind by the divine dash (pooled)
const trail = new Particles(140, {
  size: 1.0, color: 0xffc060,
  spawn: (i, pos, v) => {
    const j = i * 3; v[j] = v[j + 1] = v[j + 2] = 0;
    if (dashT > 0) { pos[j] = pp.x + (Math.random() - 0.5) * 0.5; pos[j + 1] = pp.y + 0.2 + Math.random() * 1.6; pos[j + 2] = pp.z + (Math.random() - 0.5) * 0.5; v[j + 1] = 0.5; return 0.35 + Math.random() * 0.3; }
    pos[j + 1] = -999; return 0.05;
  }
});
scene.add(trail.mesh);

// ---- Combat, enemies, HUD ----
const fx = new Burst(900); scene.add(fx.mesh);
const ui = createUI(camera);
const E = createEnemies({ scene, world, fx, ui, camera, pp });
const bosses = [createBoss({ scene, world, fx, ui, E, pp }), createAntichrist({ scene, world, fx, ui, E, pp }), createSatan({ scene, world, fx, ui, E, pp })];
const B = new Proxy({}, { get: (_, k) => bosses[ch][k] }); // the active chapter's boss (same interface for all three)
const arenas = buildArenas(scene, world);
const combat = createCombat({ scene, world, fx, player, pp, E, B, ui });
bosses.forEach(b => { b.onDeath = () => { state = 'victory'; vt = 0; ended = false; E.clear(); ui.setWave(''); mouseL = false; keys.clear(); speak(CH[ch].dead, true); }; });

const pk = createPickups({ scene, world, fx, pp, ui }), mini = createMinimap();
const killHook = E.onKill; E.onKill = e => { killHook(e); if (Math.random() < (e.kind === 'elite' ? 1 : e.kind === 'hell' ? 0.5 : 0.2)) pk.drop(e.x, e.z); };

// ---- Pause menu, graphics quality, mute ----
const $ = id => document.getElementById(id);
const fade = $('fade'), caption = $('caption'), title = $('title'), prompt = $('prompt');
const muteBtns = [$('mute'), $('bMute')];
function syncMute(m = isMuted()) { if (m) stopSpeech(); muteBtns[0].textContent = m ? 'SOUND OFF' : 'SOUND ON'; muteBtns[1].textContent = m ? 'SOUND: OFF' : 'SOUND: ON'; }
muteBtns.forEach(b => b.addEventListener('click', () => { initAudio(); syncMute(toggleMute()); b.blur(); }));
const QS = ['low', 'medium', 'high']; let qIdx = 2, fpsT = 0, fpsN = 0;
function setQuality(q) {
  qIdx = QS.indexOf(q);
  const Q = { low: { pr: 0.75, sh: 512, bloom: false }, medium: { pr: 1, sh: 1024, bloom: true }, high: { pr: Math.min(devicePixelRatio, 2), sh: 2048, bloom: true } }[q];
  renderer.setPixelRatio(Q.pr); composer.setPixelRatio(Q.pr); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  const sh = world.dir.shadow; sh.mapSize.set(Q.sh, Q.sh); sh.map?.dispose(); sh.map = null; bloom.enabled = Q.bloom;
  document.querySelectorAll('#pause [data-q]').forEach(b => b.classList.toggle('on', b.dataset.q === q));
}
document.querySelectorAll('#pause [data-q]').forEach(b => b.addEventListener('click', () => { setQuality(b.dataset.q); b.blur(); }));
$('bResume').addEventListener('click', () => renderer.domElement.requestPointerLock?.());
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === renderer.domElement) { paused = false; ui.pause(false); }
  else if (state === 'play' && !combat.st.dead) { paused = true; ui.pause(true); mouseL = false; mouseR = false; keys.clear(); }
});
function restart(all) {
  if (all) { ch = 0; arenas.set('city'); stopSpeech(); }
  combat.reset(); E.clear(); bosses.forEach(b => b.clear()); world.setDawn(0); ui.ending(false); state = 'play'; ended = false; bossWait = ch ? 3.5 : 6; fade.style.background = '#000'; fade.style.opacity = 0; player.cast = 0; pp.set(0, 0, CH[ch].start); cf.copy(pp); if (ch) yaw = 0; vel.set(0, 0, 0); dashT = 0; dashCd = 0; ui.setObjective(CH[ch].obj); if (ch === 0) E.start(); scatterPickups();
}

// ---- Chapters: Beast (ruined city) -> Antichrist (cathedral) -> Satan (Armageddon) ----
const CH = [
  { arena: 'city', start: 0, obj: 'THE FIRST SEAL — PURGE THE RUINS', line: 'And I saw a beast rise up out of the sea, with ten horns upon his head.', dead: 'The beast was cast down. The first seal was broken.',
    end: ['THE FIRST SEAL IS BROKEN', 'The Beast is cast down and a pale dawn breaks over the ruins. Yet the trumpets have only begun to sound, and a false prophet waits in the cathedral beyond.', 'Press SPACE to enter the cathedral'] },
  { arena: 'cathedral', start: -16, obj: 'THE SECOND SEAL — THE CATHEDRAL OF LIES', banner: 'THE CATHEDRAL OF LIES', intro: 'The second seal was broken. And there came a false prophet, wearing the face of salvation.',
    line: 'He deceived the nations with signs and wonders. But he could not deceive the Son.', dead: 'The false prophet fell. His mask was broken.',
    end: ['THE SECOND SEAL IS BROKEN', 'The false prophet is unmasked and his cathedral of lies falls silent. Beyond it, the armies of the pit gather in the Valley of Armageddon.', 'Press SPACE to march on Armageddon'] },
  { arena: 'armageddon', start: -34, obj: 'THE FINAL SEAL — ARMAGEDDON', banner: 'THE VALLEY OF ARMAGEDDON', intro: 'Then the dragon, that old serpent, called the Devil and Satan, gathered his armies to the valley of Armageddon.',
    line: 'And the nations waited for the end.', dead: 'And the former things passed away. Behold, I make all things new.',
    end: ['THE FINAL JUDGMENT', 'Satan is cast into the abyss. The skies clear, the dead rise, and a new dawn breaks over a healed earth. It is finished.', 'Press R to begin anew'] }
];
function nextChapter() {
  ch++; ended = false; ui.ending(false); bosses.forEach(b => b.clear()); world.setDawn(0); arenas.set(CH[ch].arena); combat.reset(); E.clear();
  pp.set(0, 0, CH[ch].start); cf.copy(pp); vel.set(0, 0, 0); dashT = 0; dashCd = 0; yaw = 0; player.cast = 0; state = 'play'; bossWait = 3.5;
  fade.style.background = '#000'; fade.style.opacity = 1; fadeIn = 1.6; ui.setObjective(CH[ch].obj); ui.setWave(''); ui.banner(CH[ch].banner, 3500); speak(CH[ch].intro, true); scatterPickups();
}
function scatterPickups() { const c = [[8, 8, 55], [6, 6, 34], [7, 8, 58]][ch]; pk.clear(); pk.scatter(...c); }
function begin() {
  if (started) return;
  started = true; document.getElementById('gate').classList.add('off'); initAudio(); sfx.start();
  firstCaptionSpoken = speak(captions[0][2], true);
}

// ---- Main loop ----
const clock = new THREE.Clock();
let capIdx = -1, titleOn = false, promptOn = false;

function frame() {
  const raw = clock.getDelta(), dt = paused || !started ? 0 : Math.min(raw, 0.05);
  if (state === 'play' && !paused) { // apply mouse look once per frame; auto-lower quality if the frame rate is poor
    yaw -= lookX * 0.0025; pitch = clamp(pitch + lookY * 0.0025, -0.15, 1.1);
    if (raw < 0.5) { fpsT += raw; fpsN++; }
    if (fpsT > 2) { const fps = fpsN / fpsT; fpsT = fpsN = 0; if (fps < 40 && qIdx > 0) { setQuality(QS[qIdx - 1]); ui.banner('GRAPHICS LOWERED FOR SMOOTHER PLAY', 2200); } }
  }
  lookX = lookY = 0;
  t += dt;

  // Cinematic timeline
  if (state === 'intro') {
    introCam();
    fade.style.opacity = 1 - smooth((t - 1.5) / 3);
    const c = captions.findIndex(([a, b]) => t >= a && t < b);
    if (c !== capIdx) { capIdx = c; caption.classList.toggle('on', c >= 0); if (c >= 0) { caption.textContent = captions[c][2]; if (c !== 0 || !firstCaptionSpoken) speak(captions[c][2], true); firstCaptionSpoken = false; } }
    if (!titleOn && t > 13) { titleOn = true; title.classList.add('on'); }
    if (!promptOn && t > 16) { promptOn = true; prompt.classList.add('on'); }
  } else if (state === 'transition') {
    tr += dt;
    const k = smooth(tr / 2.6);
    const a = lerp(from.a, aEnd, k), r = lerp(from.r, DIST * Math.cos(pitch), k), h = lerp(from.h, 1.7 + Math.sin(pitch) * DIST, k);
    camPos.set(Math.sin(a) * r, h, Math.cos(a) * r); camTgt.set(0, 1.5, 0);
    if (tr >= 2.6) { state = 'play'; caption.classList.remove('on'); E.start(); scatterPickups(); }
  } else if (state === 'victory') { // the Beast falls: Christ raises his hands as the heavens answer
    vt += dt; B.update(dt, () => {});
    player.speed = 0; player.dash = 0; player.cast = 1; vel.set(0, 0, 0);
    const bx = B.x - pp.x, bz = B.z - pp.z, bl = Math.hypot(bx, bz) || 1, nx = bx / bl, nz = bz / bl, back = (6 + Math.min(vt, 8) * 0.7) * (B.camK || 1), K = B.camK || 1;
    player.group.rotation.y = Math.atan2(bx, bz);
    camPos.set(pp.x - nx * back + nz * 1.8, pp.y + (2.4 + Math.min(vt, 8) * 0.25) * K, pp.z - nz * back - nx * 1.8);
    camTgt.set(lerp(pp.x, B.x, 0.8), (6 + Math.min(vt, 4)) * K, lerp(pp.z, B.z, 0.8));
    fade.style.background = B.white > 0 ? '#fff' : '#000'; fade.style.opacity = B.white;
    if (!ended && B.dyingT > (B.endAt || 6.5)) { ended = true; ui.ending(true, ...CH[ch].end); player.cast = 0; }
  } else {
    if (fadeIn > 0) { fadeIn = Math.max(0, fadeIn - dt); fade.style.opacity = Math.min(fadeIn, 1); }
    if (!paused) {
      if (combat.st.dead) keys.clear();
      updatePlay(dt);
      combat.st.focus = mouseR && !combat.st.dead && document.pointerLockElement === renderer.domElement; ui.focus(combat.st.focus);
      combat.update(dt, yaw, keys, mouseL && document.pointerLockElement === renderer.domElement);
      E.update(dt, combat.hitPlayer);
      if ((ch > 0 || E.waves.state === 'done') && !B.active && !B.done) { bossWait -= dt; if (bossWait <= 0) { B.start(); speak(CH[ch].line); pk.scatter(4, 6, Math.min(world.limit - 8, 45)); } }
      B.update(dt, combat.hitPlayer); pk.update(dt, combat.st, t);
      ui.setCd('dash', dashCd / 0.9);
    }
    player.group.rotation.z = lerp(player.group.rotation.z, combat.st.dead ? 1.45 : 0, 1 - Math.exp(-6 * dt));
    zoom += ((combat.st.focus ? 3.4 : DIST) - zoom) * (1 - Math.exp(-10 * dt));
    const a = yaw + Math.PI, r = zoom * Math.cos(pitch);
    camPos.set(Math.sin(a) * r, 1.7 + Math.sin(pitch) * zoom, Math.cos(a) * r).add(cf); camTgt.set(0, 1.5, 0).add(cf);
    camPos.y = Math.max(camPos.y, world.groundH(camPos.x, camPos.z) + 0.6);
  }
  if (fx.shake > 0.002) { camPos.x += (Math.random() - 0.5) * fx.shake; camPos.y += (Math.random() - 0.5) * fx.shake; fx.shake *= Math.exp(-7 * dt); }
  camera.position.copy(camPos); camera.lookAt(camTgt);
  camera.fov = lerp(camera.fov, 55 + player.dash * 12 + (player.speed > 6 ? 4 : 0) - (combat.st.focus ? 12 : 0), 1 - Math.exp(-8 * dt)); camera.updateProjectionMatrix();

  // Divine descent: light column lands, then the figure and sigil fade in
  const reach = smooth((t - 5) / 4), arrive = smooth((t - 8) / 3);
  world.setReach(reach); world.setSigil(arrive); player.setOpacity(arrive);

  player.update(t, dt); trail.update(dt); fx.update(dt);
  world.update(t, dt, camera.position);
  mini.show(state === 'play' && !paused && !combat.st.dead);
  if (state === 'play') mini.draw({ pp, yaw, range: Math.min(world.limit + 4, 60), limit: world.limit, enemies: E.list, boss: B, pickups: pk.list, t });
  composer.render();
  requestAnimationFrame(frame);
}
frame();

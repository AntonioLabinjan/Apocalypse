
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
import { createBoss } from './boss.js';
import { initAudio, sfx, toggleMute, isMuted } from './audio.js';
import { speak, stopSpeech } from './narration.js';

// ---- Renderer + cinematic post-processing ----
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  55,
  innerWidth / innerHeight,
  0.1,
  2000
);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloom = new UnrealBloomPass(
  new THREE.Vector2(innerWidth, innerHeight),
  0.7,
  0.7,
  0.9
);

composer.addPass(bloom);
composer.addPass(new OutputPass());

const world = buildWorld(scene);
const player = createPlayer();

scene.add(player.group);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

// ---- Cinematic captions ----
const captions = [
  [0.8, 3.4, 'When the final seal was broken, the heavens fell silent.'],
  [3.6, 5.2, 'The Earth trembled.'],
  [5.4, 6.8, 'The Beast rose.'],
  [7.0, 10.0, 'And humanity waited for salvation.']
];

// ---- Camera rig ----
const clamp = (x, a = 0, b = 1) =>
  Math.min(Math.max(x, a), b);

const smooth = x => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};

const lerp = THREE.MathUtils.lerp;

const camPos = new THREE.Vector3();
const camTgt = new THREE.Vector3();

const DIST = 6;

let state = 'intro';
let t = 0;
let tr = 0;
let vt = 0;
let paused = false;
let ended = false;
let bossWait = 6;

let yaw = 0;
let pitch = 0.2;

let orbit = { a: 0, r: 9, h: 2.2 };
let from = orbit;
let aEnd = Math.PI;

function introCam() {
  if (t < 11) {
    const k = 1 - Math.pow(1 - t / 11, 3);

    camPos.set(
      0,
      lerp(22, 2.2, k),
      lerp(125, 9, k)
    );

    camTgt.set(
      0,
      lerp(26, 1.5, k),
      lerp(-30, 0, k)
    );

    orbit = { a: 0, r: 9, h: 2.2 };
  } else {
    const u = t - 11;

    orbit = {
      a: u * 0.12,
      r: Math.max(5, 9 - u * 0.5),
      h: Math.max(1.5, 2.2 - u * 0.1)
    };

    camPos.set(
      Math.sin(orbit.a) * orbit.r,
      orbit.h,
      Math.cos(orbit.a) * orbit.r
    );

    camTgt.set(0, 1.5, 0);
  }
}

function startGame() {
  state = 'transition';
  tr = 0;

  from = { ...orbit };

  aEnd =
    from.a +
    (((Math.PI + yaw - from.a) % (Math.PI * 2)) +
      Math.PI * 2) %
      (Math.PI * 2);

  prompt.classList.remove('on');

  document.body.classList.add('play');

  renderer.domElement.requestPointerLock?.();

  sfx.start();
}

// ---- Input and gate ----
const keys = new Set();

let gateOpen = true;
let skipFirstNarration = false;

addEventListener('keydown', e => {
  keys.add(e.code);
  initAudio();

  // First keyboard interaction dismisses the opening gate.
  if (gateOpen) {
    e.preventDefault();
    dismissGate();
    return;
  }

  if (e.code === 'KeyM') {
    syncMute(toggleMute());
  }

  if (
    e.code === 'KeyR' &&
    (
      (state === 'play' && combat.st.dead) ||
      (state === 'victory' && ended)
    )
  ) {
    restart();
  }

  if (e.code === 'Space') {
    e.preventDefault();

    if (state === 'intro' && t > 13) {
      startGame();
    } else if (state === 'play' && !paused && !e.repeat) {
      tryDash();
    }
  }
});

addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let mouseL = false;

addEventListener('mousedown', e => {
  initAudio();

  if (e.button === 0) {
    mouseL = true;
  }
});

addEventListener('mouseup', e => {
  if (e.button === 0) {
    mouseL = false;
  }
});

addEventListener('contextmenu', e => e.preventDefault());

renderer.domElement.addEventListener('click', () => {
  if (state !== 'intro') {
    renderer.domElement.requestPointerLock?.();
  }
});

addEventListener('mousemove', e => {
  if (
    document.pointerLockElement !== renderer.domElement ||
    state === 'intro' ||
    paused
  ) {
    return;
  }

  yaw -= e.movementX * 0.0025;

  pitch = clamp(
    pitch + e.movementY * 0.0025,
    -0.15,
    1.1
  );
});

// ---- Player movement ----
const pp = player.group.position;

const vel = new THREE.Vector3();
const cf = new THREE.Vector3();
const dashDir = new THREE.Vector3();

let dashT = 0;
let dashCd = 0;

const DASH_TIME = 0.22;

function tryDash() {
  if (
    dashT > 0 ||
    dashCd > 0 ||
    combat.st.dead
  ) {
    return;
  }

  const f = player.group.rotation.y;
  const moving = vel.lengthSq() > 0.5;

  dashDir
    .set(
      moving ? vel.x : Math.sin(f),
      0,
      moving ? vel.z : Math.cos(f)
    )
    .normalize();

  dashT = DASH_TIME;
  dashCd = 0.9;

  sfx.dash();
}

function updatePlay(dt) {
  dashCd = Math.max(0, dashCd - dt);

  const ix =
    (keys.has('KeyD') ? 1 : 0) -
    (keys.has('KeyA') ? 1 : 0);

  const iz =
    (keys.has('KeyW') ? 1 : 0) -
    (keys.has('KeyS') ? 1 : 0);

  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);

  let wx = sy * iz - cy * ix;
  let wz = cy * iz + sy * ix;

  const len = Math.hypot(wx, wz);

  if (len > 0) {
    wx /= len;
    wz /= len;
  }

  const top =
    keys.has('ShiftLeft') ||
    keys.has('ShiftRight')
      ? 9
      : 4.5;

  if (dashT > 0) {
    dashT -= dt;

    vel.set(
      dashDir.x * 28,
      0,
      dashDir.z * 28
    );
  } else {
    const k = 1 - Math.exp(-12 * dt);

    vel.x += (wx * top - vel.x) * k;
    vel.z += (wz * top - vel.z) * k;
  }

  pp.x += vel.x * dt;
  pp.z += vel.z * dt;

  world.collide(pp, 0.5);
  B.collide(pp);

  const R = Math.hypot(pp.x, pp.z);

  if (R > 140) {
    pp.x *= 140 / R;
    pp.z *= 140 / R;
  }

  pp.y = world.groundH(pp.x, pp.z);

  const sp = Math.hypot(vel.x, vel.z);

  if (sp > 0.5 && player.lock <= 0) {
    const d =
      Math.atan2(vel.x, vel.z) -
      player.group.rotation.y;

    player.group.rotation.y +=
      Math.atan2(Math.sin(d), Math.cos(d)) *
      (1 - Math.exp(-14 * dt));
  }

  player.speed = dashT > 0 ? 0 : sp;
  player.dash = Math.max(0, dashT) / DASH_TIME;

  cf.lerp(pp, 1 - Math.exp(-12 * dt));

  world.focus.copy(pp);

  world.dir.position.set(
    pp.x - 40,
    60,
    pp.z + 30
  );

  world.dir.target.position.copy(pp);
}

// ---- Golden dash trail ----
const trail = new Particles(140, {
  size: 1.0,
  color: 0xffc060,

  spawn: (i, pos, v) => {
    const j = i * 3;

    v[j] = v[j + 1] = v[j + 2] = 0;

    if (dashT > 0) {
      pos[j] =
        pp.x + (Math.random() - 0.5) * 0.5;

      pos[j + 1] =
        pp.y + 0.2 + Math.random() * 1.6;

      pos[j + 2] =
        pp.z + (Math.random() - 0.5) * 0.5;

      v[j + 1] = 0.5;

      return 0.35 + Math.random() * 0.3;
    }

    pos[j + 1] = -999;

    return 0.05;
  }
});

scene.add(trail.mesh);

// ---- Combat, enemies and HUD ----
const fx = new Burst(900);

scene.add(fx.mesh);

const ui = createUI(camera);

const E = createEnemies({
  scene,
  world,
  fx,
  ui,
  camera,
  pp
});

const B = createBoss({
  scene,
  world,
  fx,
  ui,
  E,
  pp
});

const combat = createCombat({
  scene,
  world,
  fx,
  player,
  pp,
  E,
  B,
  ui
});

B.onDeath = () => {
  state = 'victory';
  vt = 0;
  ended = false;

  E.clear();
  ui.setWave('');

  mouseL = false;
  keys.clear();
};

// ---- DOM elements and gate ----
const $ = id => document.getElementById(id);

const fade = $('fade');
const caption = $('caption');
const title = $('title');
const prompt = $('prompt');

const gate = $('gate');

gateOpen = !!gate;

// Called when the player enters the game.
function dismissGate() {
  if (!gateOpen) return;

  gateOpen = false;

  keys.clear();

  t = 0;
  capIdx = -1;
  titleOn = false;
  promptOn = false;

  caption.classList.remove('on');
  title.classList.remove('on');
  prompt.classList.remove('on');

  gate?.classList.add('off');

  // Start narration inside a user interaction.
  speak(captions[0][2], true);

  skipFirstNarration = true;
}

if (gate) {
  gate.addEventListener('pointerdown', () => {
    initAudio();
    dismissGate();
  });
}

// ---- Mute ----
const muteBtns = [
  $('mute'),
  $('bMute')
];

function syncMute(m = isMuted()) {
  muteBtns[0].textContent =
    m ? 'SOUND OFF' : 'SOUND ON';

  muteBtns[1].textContent =
    m ? 'SOUND: OFF' : 'SOUND: ON';

  if (m) {
    stopSpeech();
  }
}

muteBtns.forEach(b => {
  b.addEventListener('click', () => {
    initAudio();

    syncMute(toggleMute());

    b.blur();
  });
});

// ---- Graphics quality ----
function setQuality(q) {
  const Q = {
    low: {
      pr: 0.75,
      sh: 512,
      bloom: false
    },

    medium: {
      pr: 1,
      sh: 1024,
      bloom: true
    },

    high: {
      pr: Math.min(devicePixelRatio, 2),
      sh: 2048,
      bloom: true
    }
  }[q];

  renderer.setPixelRatio(Q.pr);
  composer.setPixelRatio(Q.pr);

  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);

  const sh = world.dir.shadow;

  sh.mapSize.set(Q.sh, Q.sh);
  sh.map?.dispose();
  sh.map = null;

  bloom.enabled = Q.bloom;

  document
    .querySelectorAll('#pause [data-q]')
    .forEach(b => {
      b.classList.toggle(
        'on',
        b.dataset.q === q
      );
    });
}

document
  .querySelectorAll('#pause [data-q]')
  .forEach(b => {
    b.addEventListener('click', () => {
      setQuality(b.dataset.q);
      b.blur();
    });
  });

$('bResume').addEventListener('click', () => {
  renderer.domElement.requestPointerLock?.();
});

document.addEventListener('pointerlockchange', () => {
  if (
    document.pointerLockElement === renderer.domElement
  ) {
    paused = false;
    ui.pause(false);
  } else if (
    state === 'play' &&
    !combat.st.dead
  ) {
    paused = true;
    ui.pause(true);

    mouseL = false;
    keys.clear();
  }
});

// ---- Restart ----
function restart() {
  combat.reset();

  E.clear();
  B.clear();

  world.setDawn(0);
  ui.ending(false);

  state = 'play';
  ended = false;
  bossWait = 6;

  fade.style.background = '#000';
  fade.style.opacity = 0;

  player.cast = 0;

  pp.set(0, 0, 0);
  cf.set(0, 0, 0);
  vel.set(0, 0, 0);

  dashT = 0;
  dashCd = 0;

  E.start();
}

// ---- Main loop ----
const clock = new THREE.Clock();

let capIdx = -1;
let titleOn = false;
let promptOn = false;

function frame() {
  const raw = clock.getDelta();

  const dt =
    (paused || gateOpen)
      ? 0
      : Math.min(raw, 0.05);

  t += dt;

  // ---- Cinematic intro ----
  if (state === 'intro') {
    introCam();

    fade.style.opacity =
      1 - smooth((t - 1.5) / 3);

    const c = captions.findIndex(
      ([a, b]) => t >= a && t < b
    );

    if (c !== capIdx) {
      capIdx = c;

      caption.classList.toggle(
        'on',
        c >= 0
      );

      if (c >= 0) {
        caption.textContent = captions[c][2];

        // First line was already spoken when gate was dismissed.
        if (skipFirstNarration) {
          skipFirstNarration = false;
        } else {
          speak(captions[c][2], true);
        }
      }
    }

    if (!titleOn && t > 13) {
      titleOn = true;
      title.classList.add('on');
    }

    if (!promptOn && t > 16) {
      promptOn = true;
      prompt.classList.add('on');
    }

  } else if (state === 'transition') {
    tr += dt;

    const k = smooth(tr / 2.6);

    const a = lerp(from.a, aEnd, k);
    const r = lerp(
      from.r,
      DIST * Math.cos(pitch),
      k
    );

    const h = lerp(
      from.h,
      1.7 + Math.sin(pitch) * DIST,
      k
    );

    camPos.set(
      Math.sin(a) * r,
      h,
      Math.cos(a) * r
    );

    camTgt.set(0, 1.5, 0);

    if (tr >= 2.6) {
      state = 'play';

      caption.classList.remove('on');

      E.start();
    }

  } else if (state === 'victory') {
    // The Beast falls: Christ raises his hands as the heavens answer.
    vt += dt;

    B.update(dt, () => {});

    player.speed = 0;
    player.dash = 0;
    player.cast = 1;

    vel.set(0, 0, 0);

    const bx = B.x - pp.x;
    const bz = B.z - pp.z;

    const bl = Math.hypot(bx, bz) || 1;

    const nx = bx / bl;
    const nz = bz / bl;

    const back = 6 + Math.min(vt, 8) * 0.7;

    player.group.rotation.y =
      Math.atan2(bx, bz);

    camPos.set(
      pp.x - nx * back + nz * 1.8,
      pp.y + 2.4 + Math.min(vt, 8) * 0.25,
      pp.z - nz * back - nx * 1.8
    );

    camTgt.set(
      lerp(pp.x, B.x, 0.8),
      6 + Math.min(vt, 4),
      lerp(pp.z, B.z, 0.8)
    );

    fade.style.background =
      B.white > 0 ? '#fff' : '#000';

    fade.style.opacity = B.white;

    if (!ended && B.dyingT > 6.5) {
      ended = true;

      ui.ending(true);
      player.cast = 0;
    }

  } else {
    if (!paused) {
      if (combat.st.dead) {
        keys.clear();
      }

      updatePlay(dt);

      combat.update(
        dt,
        yaw,
        keys,
        mouseL &&
        document.pointerLockElement === renderer.domElement
      );

      E.update(dt, combat.hitPlayer);

      if (
        E.waves.state === 'done' &&
        !B.active &&
        !B.done
      ) {
        bossWait -= dt;

        if (bossWait <= 0) {
          B.start();
        }
      }

      B.update(dt, combat.hitPlayer);

      ui.setCd('dash', dashCd / 0.9);
    }

    player.group.rotation.z = lerp(
      player.group.rotation.z,
      combat.st.dead ? 1.45 : 0,
      1 - Math.exp(-6 * dt)
    );

    const a = yaw + Math.PI;
    const r = DIST * Math.cos(pitch);

    camPos.set(
      Math.sin(a) * r,
      1.7 + Math.sin(pitch) * DIST,
      Math.cos(a) * r
    ).add(cf);

    camTgt.set(0, 1.5, 0).add(cf);

    camPos.y = Math.max(
      camPos.y,
      world.groundH(camPos.x, camPos.z) + 0.6
    );
  }

  // ---- Camera shake ----
  if (fx.shake > 0.002) {
    camPos.x +=
      (Math.random() - 0.5) * fx.shake;

    camPos.y +=
      (Math.random() - 0.5) * fx.shake;

    fx.shake *= Math.exp(-7 * dt);
  }

  camera.position.copy(camPos);
  camera.lookAt(camTgt);

  camera.fov = lerp(
    camera.fov,
    55 + player.dash * 12 +
      (player.speed > 6 ? 4 : 0),
    1 - Math.exp(-8 * dt)
  );

  camera.updateProjectionMatrix();

  // ---- Divine descent ----
  const reach = smooth((t - 5) / 4);
  const arrive = smooth((t - 8) / 3);

  world.setReach(reach);
  world.setSigil(arrive);

  player.setOpacity(arrive);

  player.update(t, dt);
  trail.update(dt);
  fx.update(dt);

  world.update(t, dt, camera.position);

  composer.render();

  requestAnimationFrame(frame);
}

frame();

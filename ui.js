import * as THREE from 'three';

export function createUI(camera) {
  const root = document.createElement('div'); root.id = 'hud';
  const abil = [['bolt', 'LMB', 'Bolt'], ['beam', 'E', 'Holy Light'], ['judg', 'Q', 'Judgment'], ['wrath', 'F', 'Wrath'], ['dash', 'SPACE', 'Dash']];
  root.innerHTML = `
    <div id="obj"><b id="objText"></b><span id="waveText"></span></div>
    <div id="vitals"><div class="meter hp"><i></i></div><div class="meter mp"><i></i></div></div>
    <div id="abilities">${abil.map(([id, k, n]) => `<div class="ab" id="ab-${id}"><u></u><em>${k}</em><small>${n}</small></div>`).join('')}</div>
    <div id="boss"><span id="bossName"></span><div class="meter bosshp"><i></i></div></div>
    <div id="xhair"></div><div id="banner"></div><div id="hurt"></div>
    <div id="dead"><h2>You have fallen</h2><p>Press R to rise again</p></div>
    <div id="pause"><h2>PAUSED</h2>
      <button id="bResume">RESUME</button>
      <div class="row"><span>GRAPHICS</span><button data-q="low">LOW</button><button data-q="medium">MEDIUM</button><button data-q="high" class="on">HIGH</button></div>
      <button id="bMute">SOUND: ON</button>
      <small>WASD move · SHIFT sprint · SPACE dash · LMB bolt · RMB focus · E Holy Light · Q Judgment · F Wrath · M mute</small></div>
    <div id="end"><h2></h2><p></p><p></p></div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const hp = $('.hp i'), mp = $('.mp i'), objT = $('#objText'), waveT = $('#waveText'), banner = $('#banner'), hurtEl = $('#hurt'), bossEl = $('#boss'), bossFill = $('.bosshp i'), bossName = $('#bossName');
  const cds = Object.fromEntries(abil.map(([id]) => [id, $(`#ab-${id} u`)]));
  const v = new THREE.Vector3(); let bt = 0;

  return {
    setVitals(h, hm, m, mm) { hp.style.transform = `scaleX(${Math.max(h / hm, 0)})`; mp.style.transform = `scaleX(${Math.max(m / mm, 0)})`; },
    setCd(id, f) { cds[id].style.transform = `scaleY(${Math.min(Math.max(f, 0), 1)})`; },
    setObjective(t) { objT.textContent = t; },
    setWave(t) { waveT.textContent = t; },
    banner(t, ms = 2600) { banner.textContent = t; banner.classList.add('on'); clearTimeout(bt); bt = setTimeout(() => banner.classList.remove('on'), ms); },
    float(pos, text, cls = 'dmg') {
      v.copy(pos).project(camera); if (v.z > 1) return;
      const d = document.createElement('div'); d.className = 'float ' + cls; d.textContent = text;
      d.style.left = (v.x * 0.5 + 0.5) * innerWidth + (Math.random() - 0.5) * 30 + 'px'; d.style.top = (-v.y * 0.5 + 0.5) * innerHeight + 'px';
      root.appendChild(d); setTimeout(() => d.remove(), 900);
    },
    hurt() { hurtEl.style.transition = 'none'; hurtEl.style.opacity = 0.8; void hurtEl.offsetWidth; hurtEl.style.transition = 'opacity .6s'; hurtEl.style.opacity = 0; },
    setBoss(on, f = 1, name) { bossEl.classList.toggle('on', on); bossFill.style.transform = `scaleX(${Math.min(Math.max(f, 0), 1)})`; if (name) bossName.textContent = name; },
    focus(on) { root.classList.toggle('focus', on); },
    pause(on) { root.classList.toggle('paused', on); },
    ending(on, h, p, hint) { if (on) { const e = root.querySelectorAll('#end h2, #end p'); e[0].textContent = h; e[1].textContent = p; e[2].textContent = hint; } root.classList.toggle('ended', on); },
    death(on) { root.classList.toggle('dead', on); }
  };
}

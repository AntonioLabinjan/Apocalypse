// Circular radar minimap (canvas). Rotates with the camera so "up" is where you are looking.
export function createMinimap() {
  const S = 180, R = S / 2, c = document.createElement('canvas'); c.id = 'mini'; c.width = c.height = S; document.body.appendChild(c);
  const g = c.getContext('2d'); let shown = null;
  const dot = (x, y, r, fill, stroke) => { g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); } };
  return {
    show(on) { if (on !== shown) { shown = on; c.style.opacity = on ? 1 : 0; } },
    draw({ pp, yaw, range, limit, enemies, boss, pickups, t }) {
      const s = (R - 8) / range, cy = Math.cos(yaw), sy = Math.sin(yaw);
      const P = (x, z) => { const dx = x - pp.x, dz = z - pp.z; return [R + (-dx * cy + dz * sy) * s, R - (dx * sy + dz * cy) * s]; };
      g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(R, R, R - 1, 0, 6.283); g.clip();
      g.fillStyle = 'rgba(12,3,3,.74)'; g.fillRect(0, 0, S, S);
      const [ox, oy] = P(0, 0); g.strokeStyle = 'rgba(241,213,138,.4)'; g.lineWidth = 1.5; g.beginPath(); g.arc(ox, oy, limit * s, 0, 6.283); g.stroke(); // arena edge
      for (const p of pickups) { if (!p.on) continue; const [x, y] = P(p.x, p.z); g.fillStyle = '#6fe08a'; g.fillRect(x - 1.5, y - 4.5, 3, 9); g.fillRect(x - 4.5, y - 1.5, 9, 3); }
      for (const e of enemies) {
        if (e.dead) continue; const [x, y] = P(e.x, e.z);
        dot(x, y, e.kind === 'hell' ? 4.5 : e.kind === 'elite' ? 4 : 3, e.kind === 'angel' ? '#9ac8ff' : '#ff4a2a', e.kind === 'elite' ? '#ffd27a' : null);
      }
      if (boss.active && !boss.dead) { // boss: pulsing red marker, pinned to the rim when off-range
        let [x, y] = P(boss.x, boss.z); const dx = x - R, dy = y - R, d = Math.hypot(dx, dy), m = R - 9;
        if (d > m) { x = R + dx / d * m; y = R + dy / d * m; }
        const k = 1 + 0.2 * Math.sin(t * 6); dot(x, y, 7 * k, 'rgba(255,40,20,.35)', '#ff5a3a'); dot(x, y, 3.5, '#ff2a10');
      }
      g.translate(R, R); g.fillStyle = '#fff0c4'; g.strokeStyle = '#000'; g.lineWidth = 1; // player arrow
      g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  };
}

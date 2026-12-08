// pitch.js — the sunset stadium: stands, crowd, floodlights and the marked pitch.
// One job: draw everything that never moves (the field itself) plus its dimensions.
export const PITCH = {
  x: 60, y: 96, w: 1160, h: 588,
  goalDepth: 38, goalHalf: 78,
  get cx() { return this.x + this.w / 2; },
  get cy() { return this.y + this.h / 2; },
  get right() { return this.x + this.w; },
  get bottom() { return this.y + this.h; },
};

// Crowd dots are fixed at load so the stands do not shimmer between frames.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const crowdRand = mulberry32(20261207);
const CROWD = [];
for (let i = 0; i < 900; i++) {
  const band = i % 4; // 0 top, 1 bottom, 2 left, 3 right stand
  let x, y;
  if (band === 0) { x = 20 + crowdRand() * 1240; y = 14 + crowdRand() * 62; }
  else if (band === 1) { x = 20 + crowdRand() * 1240; y = 700 + crowdRand() * 12; }
  else if (band === 2) { x = 8 + crowdRand() * 34; y = 100 + crowdRand() * 580; }
  else { x = 1238 + crowdRand() * 34; y = 100 + crowdRand() * 580; }
  CROWD.push({ x, y, c: ['#ffd166', '#f4f1de', '#e07a5f', '#81b29a', '#f2cc8f'][Math.floor(crowdRand() * 5)], r: 2 + crowdRand() * 2.2 });
}

function drawSky(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b1055');
  g.addColorStop(0.35, '#7597de');
  g.addColorStop(0.62, '#ff7e5f');
  g.addColorStop(1, '#feb47b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Low sun sinking behind the west stand.
  const sun = ctx.createRadialGradient(150, 78, 4, 150, 78, 90);
  sun.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
  sun.addColorStop(0.4, 'rgba(255, 170, 90, 0.55)');
  sun.addColorStop(1, 'rgba(255, 140, 60, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(40, 0, 220, 180);
  ctx.fillStyle = '#ffdf8e';
  ctx.beginPath(); ctx.arc(150, 78, 26, 0, Math.PI * 2); ctx.fill();
}

function drawStands(ctx) {
  ctx.fillStyle = 'rgba(20, 12, 40, 0.55)';
  ctx.fillRect(0, 0, 1280, 88);
  ctx.fillRect(0, 692, 1280, 28);
  ctx.fillRect(0, 88, 52, 604);
  ctx.fillRect(1228, 88, 52, 604);
  for (const d of CROWD) {
    ctx.fillStyle = d.c;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
  }
  // Floodlight masts.
  for (const fx of [90, 1190]) {
    ctx.strokeStyle = '#1d1533'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(fx, 96); ctx.lineTo(fx, 30); ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.arc(fx + i * 14, 26, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawGrass(ctx, p) {
  // Mowing stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#379144';
    ctx.fillRect(p.x + (p.w / stripes) * i, p.y, p.w / stripes + 1, p.h);
  }
  // Soft sunset wash from the west touchline.
  const wash = ctx.createLinearGradient(p.x, 0, p.x + p.w, 0);
  wash.addColorStop(0, 'rgba(255, 150, 80, 0.16)');
  wash.addColorStop(0.5, 'rgba(255, 150, 80, 0)');
  wash.addColorStop(1, 'rgba(120, 60, 160, 0.10)');
  ctx.fillStyle = wash;
  ctx.fillRect(p.x, p.y, p.w, p.h);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function drawMarkings(ctx, p) {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(p.x, p.y, p.w, p.h);
  line(ctx, p.cx, p.y, p.cx, p.bottom);
  ctx.beginPath(); ctx.arc(p.cx, p.cy, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(p.cx, p.cy, 4, 0, Math.PI * 2); ctx.fill();
  for (const side of [-1, 1]) {
    const gx = side < 0 ? p.x : p.right;
    const dir = side < 0 ? 1 : -1;
    // Penalty box and six-yard box.
    ctx.strokeRect(side < 0 ? p.x : p.right - 150, p.cy - 150, 150, 300);
    ctx.strokeRect(side < 0 ? p.x : p.right - 62, p.cy - 92, 62, 184);
    // Penalty spot and arc.
    const sx = gx + dir * 108;
    ctx.beginPath(); ctx.arc(sx, p.cy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.arc(sx, p.cy, 84, side < 0 ? -0.93 : Math.PI - 0.93, side < 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [p.y, p.bottom]) {
      ctx.beginPath(); ctx.arc(gx, cy, 14, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

function drawGoals(ctx, p) {
  for (const side of [-1, 1]) {
    const gx = side < 0 ? p.x : p.right;
    const x0 = side < 0 ? gx - p.goalDepth : gx;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(x0, p.cy - p.goalHalf, p.goalDepth, p.goalHalf * 2);
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      line(ctx, x0 + (p.goalDepth / 4) * i, p.cy - p.goalHalf, x0 + (p.goalDepth / 4) * i, p.cy + p.goalHalf);
    }
    for (let i = 0; i <= 8; i++) {
      line(ctx, x0, p.cy - p.goalHalf + (p.goalHalf * 2 / 8) * i, x0 + p.goalDepth, p.cy - p.goalHalf + (p.goalHalf * 2 / 8) * i);
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(x0, p.cy - p.goalHalf, p.goalDepth, p.goalHalf * 2);
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath(); ctx.arc(gx, p.cy - p.goalHalf, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(gx, p.cy + p.goalHalf, 6, 0, Math.PI * 2); ctx.fill();
  }
}

/** Draw the whole stadium and pitch. `t` is seconds, for the crowd sway. */
export function drawPitch(ctx, t) {
  drawSky(ctx, 1280, 720);
  drawStands(ctx);
  // Crowd sway: a few dots bob when the match is loud.
  drawGrass(ctx, PITCH);
  drawMarkings(ctx, PITCH);
  drawGoals(ctx, PITCH);
}

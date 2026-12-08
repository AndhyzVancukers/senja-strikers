// players.js — the footballers: kits, movement, stamina, dribbling and drawing.
// One job: what a player is and how one moves on the pitch.
import { PITCH } from './pitch.js';

export const PLAYER_R = 13;
const BASE_SPEED = 215;
const SPRINT_SPEED = 305;
const ACCEL = 1400;
const STAMINA_MAX = 100;
const SPRINT_DRAIN = 34;   // per second while sprinting
const STAMINA_REGEN = 16;  // per second while not sprinting
const TIRED_BELOW = 18;    // under this, no sprint until recovered past 35

export const TEAMS = {
  home: { name: 'SENJA', short: 'SEN', shirt: '#ff8c1a', trim: '#fff3d6', shorts: '#26243a', attackDir: 1 },
  away: { name: 'BAYU', short: 'BAY', shirt: '#12b5a5', trim: '#e8fffb', shorts: '#10243a', attackDir: -1 },
};

// 5-a-side formation spots, as fractions of the pitch from the team's own goal.
const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5, num: 1 },
  { role: 'DF', x: 0.24, y: 0.26, num: 2 },
  { role: 'DF', x: 0.24, y: 0.74, num: 3 },
  { role: 'MF', x: 0.48, y: 0.5, num: 4 },
  { role: 'FW', x: 0.72, y: 0.5, num: 5 },
];

export function makeTeam(side) {
  const team = TEAMS[side];
  return FORMATION.map((spot, i) => ({
    id: `${side}-${i}`,
    side,
    role: spot.role,
    num: spot.num,
    x: 0, y: 0, vx: 0, vy: 0,
    fx: team.attackDir, fy: 0,   // facing
    speed: BASE_SPEED,
    stamina: STAMINA_MAX,
    tired: false,
    kickCooldown: 0,
    hasBall: false,
    homeX: 0, homeY: 0,          // formation spot, recomputed each kickoff
  }));
}

/** Place a team on its formation spots, mirrored for the away side. */
export function placeTeam(players, side, kickoffSide) {
  const team = TEAMS[side];
  const p = PITCH;
  for (let i = 0; i < players.length; i++) {
    const spot = FORMATION[i];
    // Home attacks right, away attacks left: mirror x for the away side.
    const fx = side === 'home' ? spot.x : 1 - spot.x;
    players[i].x = p.x + p.w * fx;
    players[i].y = p.y + p.h * spot.y;
    players[i].homeX = players[i].x;
    players[i].homeY = players[i].y;
    players[i].vx = 0; players[i].vy = 0;
    players[i].fx = team.attackDir; players[i].fy = 0;
    players[i].stamina = STAMINA_MAX;
    players[i].tired = false;
    players[i].hasBall = false;
    players[i].kickCooldown = 0;
  }
  if (kickoffSide === side) {
    // The kickoff forward starts on the ball at the centre spot.
    const fw = players.find((pl) => pl.role === 'FW');
    fw.x = p.cx - team.attackDir * 26;
    fw.y = p.cy;
    fw.hasBall = true;
  }
}

/**
 * Steer a player toward (tx, ty). `wantSprint` only works while stamina lasts.
 * Returns nothing; mutates the player.
 */
export function movePlayer(pl, tx, ty, dt, wantSprint) {
  const dx = tx - pl.x, dy = ty - pl.y;
  const d = Math.hypot(dx, dy);
  const sprinting = wantSprint && !pl.tired && pl.stamina > 0 && d > 8;
  if (sprinting) {
    pl.stamina = Math.max(0, pl.stamina - SPRINT_DRAIN * dt);
    if (pl.stamina <= 0) pl.tired = true;
  } else {
    pl.stamina = Math.min(STAMINA_MAX, pl.stamina + STAMINA_REGEN * dt);
    if (pl.tired && pl.stamina > 35) pl.tired = false;
  }
  const targetSpeed = sprinting ? SPRINT_SPEED : BASE_SPEED;
  let ax = 0, ay = 0;
  if (d > 4) { ax = (dx / d) * ACCEL; ay = (dy / d) * ACCEL; }
  pl.vx += ax * dt; pl.vy += ay * dt;
  const sp = Math.hypot(pl.vx, pl.vy);
  if (sp > targetSpeed) { pl.vx = (pl.vx / sp) * targetSpeed; pl.vy = (pl.vy / sp) * targetSpeed; }
  else if (d <= 4 && sp < 30) { pl.vx = 0; pl.vy = 0; }
  pl.x += pl.vx * dt;
  pl.y += pl.vy * dt;
  if (sp > 20) { pl.fx = pl.vx / sp; pl.fy = pl.vy / sp; }
  // Keep players on the pitch (goalkeepers may step a little into the goal).
  const margin = pl.role === 'GK' ? PITCH.goalDepth - 6 : 0;
  pl.x = Math.max(PITCH.x - margin + PLAYER_R, Math.min(PITCH.right + margin - PLAYER_R, pl.x));
  pl.y = Math.max(PITCH.y + PLAYER_R, Math.min(PITCH.bottom - PLAYER_R, pl.y));
  if (pl.kickCooldown > 0) pl.kickCooldown -= dt;
}

/** Push two overlapping players apart so the pack never collapses into one dot. */
export function separatePlayers(all) {
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

/** Draw one player: shadow, kit circle, number, facing tick, stamina ring when low. */
export function drawPlayer(ctx, pl, isControlled) {
  const team = TEAMS[pl.side];
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(pl.x, pl.y + 9, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
  if (isControlled) {
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(pl.x, pl.y, PLAYER_R + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.moveTo(pl.x, pl.y - PLAYER_R - 16);
    ctx.lineTo(pl.x - 6, pl.y - PLAYER_R - 8);
    ctx.lineTo(pl.x + 6, pl.y - PLAYER_R - 8);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = team.shirt;
  ctx.beginPath(); ctx.arc(pl.x, pl.y, PLAYER_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick: where the player is looking (and would pass or shoot).
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(pl.x + pl.fx * PLAYER_R, pl.y + pl.fy * PLAYER_R);
  ctx.lineTo(pl.x + pl.fx * (PLAYER_R + 7), pl.y + pl.fy * (PLAYER_R + 7));
  ctx.stroke();
  ctx.fillStyle = team.shorts === '#26243a' ? '#fff' : '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(pl.num), pl.x, pl.y + 0.5);
  // Tired players show a thin stamina arc so the cost of sprinting is visible.
  if (pl.stamina < 45) {
    ctx.strokeStyle = pl.stamina < TIRED_BELOW ? '#ff5a3c' : '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, PLAYER_R + 3, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * pl.stamina) / STAMINA_MAX);
    ctx.stroke();
  }
}

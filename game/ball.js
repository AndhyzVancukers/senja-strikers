// ball.js — the ball: rolling, bouncing, rising shots and goal detection.
// One job: where the ball is, how it moves, and when it crosses the line.
import { PITCH } from './pitch.js';

export const BALL_R = 7;
const GRAVITY = 900;      // px/s^2 pulling a risen ball back down
const ROLL_DRAG = 1.1;    // exponential drag while rolling
const AIR_DRAG = 0.25;    // gentler drag while the ball is in the air
const BOUNCE = 0.62;      // energy kept on a touchline bounce
const CROSSBAR_Z = 62;    // a shot must stay under this to count as a goal

export function makeBall() {
  return {
    x: PITCH.cx, y: PITCH.cy,
    vx: 0, vy: 0,
    z: 0, vz: 0,          // z = height above the grass; vz its vertical speed
    owner: null,          // player currently dribbling, or null when loose
    lastTouch: null,      // team that last touched it (for the goal banner)
    passTarget: null,     // intended receiver of a pass in flight, or null
    spin: 0,
  };
}

/** Kick the ball from (x, y) toward (tx, ty) at `speed`, optionally rising. */
export function kickBall(ball, x, y, tx, ty, speed, rise = 0) {
  const dx = tx - x, dy = ty - y;
  const d = Math.hypot(dx, dy) || 1;
  ball.x = x; ball.y = y;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = rise;
  ball.owner = null;
  ball.spin = (Math.random() - 0.5) * 12;
}

/** Step the ball one frame. Returns 'goal-home' | 'goal-away' | null. */
export function updateBall(ball, dt) {
  if (ball.owner) {
    // Dribbling: glued just ahead of the owner's feet, no physics.
    ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
    return null;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = ball.z > 1 ? AIR_DRAG : ROLL_DRAG;
  const k = Math.exp(-drag * dt);
  ball.vx *= k; ball.vy *= k;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= GRAVITY * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;

  const p = PITCH;
  const inMouth = Math.abs(ball.y - p.cy) < p.goalHalf - 2;
  // Goal line crossings inside the mouth, under the crossbar.
  if (ball.x < p.x - 4 && inMouth && ball.z < CROSSBAR_Z) return 'goal-away';
  if (ball.x > p.right + 4 && inMouth && ball.z < CROSSBAR_Z) return 'goal-home';
  // Touchlines and the goal line outside the mouth: bounce back in.
  if (ball.y < p.y + BALL_R) { ball.y = p.y + BALL_R; ball.vy = Math.abs(ball.vy) * BOUNCE; }
  if (ball.y > p.bottom - BALL_R) { ball.y = p.bottom - BALL_R; ball.vy = -Math.abs(ball.vy) * BOUNCE; }
  if (!inMouth || ball.z >= CROSSBAR_Z) {
    if (ball.x < p.x + BALL_R) { ball.x = p.x + BALL_R; ball.vx = Math.abs(ball.vx) * BOUNCE; }
    if (ball.x > p.right - BALL_R) { ball.x = p.right - BALL_R; ball.vx = -Math.abs(ball.vx) * BOUNCE; }
  } else {
    // Inside the goal mouth the ball may travel into the net, then stop.
    if (ball.x < p.x - p.goalDepth + 6) { ball.x = p.x - p.goalDepth + 6; ball.vx = 0; ball.vy *= 0.5; }
    if (ball.x > p.right + p.goalDepth - 6) { ball.x = p.right + p.goalDepth - 6; ball.vx = 0; ball.vy *= 0.5; }
  }
  // A slow ball near a post stops dead instead of jittering.
  if (Math.hypot(ball.vx, ball.vy) < 12) { ball.vx = 0; ball.vy = 0; }
  return null;
}

/** Draw the ball: shadow on the grass, then the ball itself at its height. */
export function drawBall(ctx, ball) {
  const shadowScale = Math.max(0.35, 1 - ball.z / 260);
  ctx.fillStyle = `rgba(0, 0, 0, ${0.32 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 2, BALL_R * shadowScale + 2, (BALL_R * shadowScale + 2) * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.z;
  ctx.fillStyle = '#f8f8f2';
  ctx.beginPath(); ctx.arc(ball.x, by, BALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#22242e'; ctx.lineWidth = 1.2;
  ctx.stroke();
  // Pentagon patches that spin so the ball reads at speed.
  ctx.fillStyle = '#22242e';
  const a = ball.spin;
  ctx.beginPath(); ctx.arc(ball.x + Math.cos(a) * 3.4, by + Math.sin(a) * 3.4, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x - Math.cos(a + 1.2) * 3.6, by - Math.sin(a + 1.2) * 3.6, 1.8, 0, Math.PI * 2); ctx.fill();
  // A faint motion trail on fast shots.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 420 && ball.z < 40) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, by - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x, by);
    ctx.stroke();
  }
}

// ai.js — the brains: pressing, support runs, goalkeeping and auto-switching.
// One job: decide where every non-controlled player should run, each frame.
import { PITCH } from './pitch.js';
import { TEAMS, PLAYER_R } from './players.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

/**
 * Pick the best pass target for `passer` among `mates`: the most open mate
 * roughly in the direction of (dx, dy), or the most open mate overall.
 * Returns the teammate, or null when nobody is worth passing to.
 */
export function bestPassTarget(passer, mates, dx, dy) {
  let best = null, bestScore = -Infinity;
  for (const m of mates) {
    if (m === passer) continue;
    const mx = m.x - passer.x, my = m.y - passer.y;
    const d = Math.hypot(mx, my);
    if (d < 30) continue;
    const align = (mx * dx + my * dy) / (d * (Math.hypot(dx, dy) || 1));
    const forward = m.x * TEAMS[passer.side].attackDir; // further upfield is better
    const score = align * 1.6 + forward / 900 - d / 1400;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

/** The nearest player of `team` to a point. */
export function nearestTo(team, x, y) {
  let best = null, bd = Infinity;
  for (const pl of team) {
    const d = dist(pl.x, pl.y, x, y);
    if (d < bd) { bd = d; best = pl; }
  }
  return best;
}

/**
 * Decide a target point for an AI-controlled player.
 * `ctx` carries the match: ball, both teams, who has the ball, controlled player.
 */
export function aiTarget(pl, ctx) {
  const { ball, home, away, controlled } = ctx;
  const mine = pl.side === 'home' ? home : away;
  const theirs = pl.side === 'home' ? away : home;
  const team = TEAMS[pl.side];
  const weHaveIt = ball.owner && ball.owner.side === pl.side;
  const loose = !ball.owner;
  const bx = ball.x, by = ball.y;

  // --- Goalkeeper: guard the line, rush a close ball. ---
  if (pl.role === 'GK') {
    const gx = pl.side === 'home' ? PITCH.x + 14 : PITCH.right - 14;
    const ballThreat = (pl.side === 'home' ? bx < PITCH.x + 300 : bx > PITCH.right - 300)
      && Math.abs(by - PITCH.cy) < 220;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    if (ballThreat && ballSpeed > 260 && dist(bx, by, gx, PITCH.cy) < 240) {
      return { x: bx, y: by, sprint: true }; // dive at the shot
    }
    return {
      x: gx,
      y: clamp(PITCH.cy + (by - PITCH.cy) * 0.42, PITCH.cy - 90, PITCH.cy + 90),
      sprint: false,
    };
  }

  // --- Our ball: the owner dribbles upfield, mates spread into space. ---
  if (weHaveIt) {
    if (ball.owner === pl) {
      const goalX = team.attackDir > 0 ? PITCH.right - 60 : PITCH.x + 60;
      return { x: goalX, y: PITCH.cy + (pl.y - PITCH.cy) * 0.4, sprint: false };
    }
    // Support: hold a lane ahead of the ball, off the carrier's shoulder.
    const ahead = clamp(pl.homeX + team.attackDir * 90, PITCH.x + 40, PITCH.right - 40);
    const lane = pl.role === 'FW' ? by : pl.homeY + (by - pl.homeY) * 0.25;
    return { x: ahead, y: clamp(lane, PITCH.y + 40, PITCH.bottom - 40), sprint: false };
  }

  // --- Loose ball: the intended receiver runs to meet a pass; otherwise the
  // nearest player of each side chases it. ---
  if (loose) {
    if (ball.passTarget === pl) {
      return { x: bx + ball.vx * 0.25, y: by + ball.vy * 0.25, sprint: true };
    }
    const nearestMine = nearestTo(mine, bx, by);
    if (nearestMine === pl) return { x: bx, y: by, sprint: true };
    // Others goal-side: between the ball and their own goal.
    const gx = team.attackDir > 0 ? PITCH.x : PITCH.right;
    return {
      x: clamp(pl.homeX + (bx - pl.homeX) * 0.3, PITCH.x + 30, PITCH.right - 30),
      y: clamp(pl.homeY + (by - pl.homeY) * 0.3, PITCH.y + 30, PITCH.bottom - 30),
      sprint: false,
    };
  }

  // --- They have it: press with the nearest, mark with the rest. ---
  const carrier = ball.owner;
  const nearestMine = nearestTo(mine, carrier.x, carrier.y);
  if (nearestMine === pl) {
    // Pressing: run at the carrier, slightly goal-side of the ball.
    const gx = team.attackDir > 0 ? PITCH.x : PITCH.right;
    const pressX = carrier.x + (gx - carrier.x) * 0.08;
    return { x: pressX, y: carrier.y, sprint: dist(pl.x, pl.y, carrier.x, carrier.y) > 120 };
  }
  // Mark the nearest opponent, staying between them and our goal.
  const myMark = nearestTo(theirs, pl.homeX, pl.homeY);
  if (myMark) {
    const gx = team.attackDir > 0 ? PITCH.x : PITCH.right;
    const mx = myMark.x + (gx - myMark.x) * 0.18;
    return { x: clamp(mx, PITCH.x + 30, PITCH.right - 30), y: clamp(myMark.y, PITCH.y + 30, PITCH.bottom - 30), sprint: false };
  }
  return { x: pl.homeX, y: pl.homeY, sprint: false };
}

/**
 * Auto-switch: when the ball changes hands, control passes to the teammate
 * closest to the ball, so the player always defends with someone useful.
 */
export function pickControlled(team, ball, current) {
  if (ball.owner && ball.owner.side === team[0].side) return ball.owner;
  // While a pass is still travelling, keep control with the passer so the
  // AI receiver can run to meet it; control switches on the trap.
  if (ball.passTarget && !ball.owner && Math.hypot(ball.vx, ball.vy) > 150) return current;
  const near = nearestTo(team, ball.x, ball.y);
  // Don't yank control mid-dribble unless the ball is loose or far away.
  if (current && current.hasBall) return current;
  if (current && dist(current.x, current.y, ball.x, ball.y) < 90 && !ball.owner) return current;
  return near;
}

/**
 * AI with the ball: decide when to pass or shoot. Returns 'pass' | 'shoot' | null.
 * Called on a cooldown so the AI plays at a human-ish tempo.
 */
export function aiBallDecision(pl, ctx) {
  const { ball, home, away } = ctx;
  if (ball.owner !== pl || pl.kickCooldown > 0) return null;
  const team = TEAMS[pl.side];
  const goalX = team.attackDir > 0 ? PITCH.right : PITCH.x;
  const dGoal = dist(pl.x, pl.y, goalX, PITCH.cy);
  const nearestFoe = nearestTo(pl.side === 'home' ? away : home, pl.x, pl.y);
  const pressure = nearestFoe ? dist(pl.x, pl.y, nearestFoe.x, nearestFoe.y) : 999;
  // Shoot when close and with a lane.
  if (dGoal < 330 && pressure > 26) return 'shoot';
  // Pass when pressed hard, or when a mate is clearly better placed.
  if (pressure < 42) return 'pass';
  if (dGoal < 520 && Math.random() < 0.12) return 'pass';
  return null;
}

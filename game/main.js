// main.js — the match itself: loop, input, possession, goals and the clock.
// One job: run Senja Strikers from kick-off to full-time.
import { PITCH, drawPitch } from './pitch.js';
import { makeBall, kickBall, updateBall, drawBall, BALL_R } from './ball.js';
import {
  makeTeam, placeTeam, movePlayer, separatePlayers, drawPlayer,
  TEAMS, PLAYER_R,
} from './players.js';
import { aiTarget, aiBallDecision, bestPassTarget, nearestTo, pickControlled } from './ai.js';
import {
  unlockAudio, toggleMute, isMuted, playKick, playPass, playBounce,
  playWhistle, playCheer,
} from './audio.js';
import {
  drawScoreboard, drawHints, drawTitle, drawBanner, drawFullTime, drawPaused,
} from './ui.js';

const MATCH_SECONDS = 180;   // a 3-minute match
const WIN_GOALS = 3;         // ...or first to 3
const GOAL_PAUSE = 2.4;      // seconds the crowd celebrates a goal
const KICKOFF_PAUSE = 1.0;   // seconds before play resumes after a kick-off

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

// ---- match state -----------------------------------------------------------
const home = makeTeam('home');
const away = makeTeam('away');
const ball = makeBall();
const score = { home: 0, away: 0 };
const scorerLog = [];
let state = 'title';         // title | kickoff | play | goal | fulltime
let paused = false;
let clock = MATCH_SECONDS;   // seconds left
let elapsed = 0;             // seconds played
let stateTimer = 0;          // time spent in the current state
let goalScorerSide = null;   // who scored the goal being celebrated
let controlled = home[4];    // the player the human drives
let aiThinkTimer = 0;
let switchTimer = 0;
let ownerHoldTime = 0;
let lastTime = performance.now();

// ---- input -----------------------------------------------------------------
const keys = new Set();
let mouse = { x: 640, y: 390, inside: false, movedAt: 0 };
let pendingPass = null;      // {x, y} from a mouse click, consumed on the next frame
let pendingShoot = null;

function toGameCoords(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * 1280,
    y: ((e.clientY - r.top) / r.height) * 720,
  };
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  unlockAudio();
  if (k === 'enter' || k === ' ') {
    if (state === 'title') startMatch();
    else if (state === 'fulltime') startMatch();
  }
  if (k === 'r' && (state === 'play' || state === 'fulltime' || state === 'goal')) startMatch();
  if (k === 'p' && state === 'play') paused = !paused;
  if (k === 'm') toggleMute();
  if (k === 'x' && state === 'play' && !paused) doPass();
  if (k === ' ' && state === 'play' && !paused) doShoot();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('mousemove', (e) => {
  mouse = { ...toGameCoords(e), inside: true, movedAt: performance.now() };
});
canvas.addEventListener('mousedown', (e) => {
  unlockAudio();
  const p = toGameCoords(e);
  if (state === 'title') { startMatch(); return; }
  if (state === 'fulltime') { startMatch(); return; }
  if (state === 'play' && !paused) pendingPass = p;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---- match flow ------------------------------------------------------------
function resetPositions(kickoffSide) {
  placeTeam(home, 'home', kickoffSide);
  placeTeam(away, 'away', kickoffSide);
  ball.x = PITCH.cx; ball.y = PITCH.cy;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.owner = kickoffSide === 'home' ? home[4] : away[4];
  ball.owner.hasBall = true;
  ball.lastTouch = kickoffSide;
  ownerHoldTime = 0;
  controlled = ball.owner;
}

function startMatch() {
  score.home = 0; score.away = 0;
  scorerLog.length = 0;
  clock = MATCH_SECONDS;
  elapsed = 0;
  resetPositions('home');
  state = 'kickoff';
  stateTimer = 0;
  paused = false;
  statusEl.textContent = 'Kick-off! Senja melawan Bayu.';
  playWhistle(false);
}

function endMatch() {
  state = 'fulltime';
  stateTimer = 0;
  paused = false;
  playWhistle(true);
  playCheer(score.home >= score.away);
  const result = score.home > score.away ? 'Senja menang' : score.away > score.home ? 'Bayu menang' : 'Imbang';
  statusEl.textContent = `Full-time: Senja ${score.home} — ${score.away} Bayu. ${result}.`;
}

function onGoal(scoringSide) {
  score[scoringSide]++;
  goalScorerSide = scoringSide;
  scorerLog.push({ team: TEAMS[scoringSide].short, minute: Math.min(3, Math.floor(elapsed / 60) + 1) });
  state = 'goal';
  stateTimer = 0;
  ball.owner = null;
  playCheer(scoringSide === 'home');
  statusEl.textContent = `Gol! ${TEAMS[scoringSide].name} mencetak gol. Skor ${score.home} — ${score.away}.`;
}

// ---- passing and shooting ---------------------------------------------------
function passTargetFromPoint(p) {
  const mates = controlled.side === 'home' ? home : away;
  let best = null, bd = Infinity;
  for (const m of mates) {
    if (m === controlled) continue;
    const d = Math.hypot(m.x - p.x, m.y - p.y);
    if (d < bd) { bd = d; best = m; }
  }
  if (best && bd < 260) {
    // Lead the receiver so the ball meets their run.
    return { x: best.x + best.vx * 0.3, y: best.y + best.vy * 0.3, mate: best };
  }
  return { x: p.x, y: p.y, mate: null };
}

function doPass(point) {
  if (!ball.owner || ball.owner !== controlled) return;
  const passer = controlled;
  let tx, ty, target = null;
  if (point) {
    const t = passTargetFromPoint(point);
    tx = t.x; ty = t.y; target = t.mate;
  } else {
    const mates = passer.side === 'home' ? home : away;
    target = bestPassTarget(passer, mates, passer.fx, passer.fy);
    if (!target) return;
    tx = target.x + target.vx * 0.3;
    ty = target.y + target.vy * 0.3;
  }
  passer.hasBall = false;
  ball.gracePlayer = passer;
  ball.graceUntil = performance.now() + 350;
  ball.passTarget = target;
  kickBall(ball, passer.x + passer.fx * 18, passer.y + passer.fy * 18, tx, ty, 580, 0);
  ball.lastTouch = passer.side;
  passer.kickCooldown = 0.3;
  playPass();
}

function doShoot() {
  if (!ball.owner || ball.owner !== controlled) return;
  const shooter = controlled;
  const team = TEAMS[shooter.side];
  const goalX = team.attackDir > 0 ? PITCH.right : PITCH.x;
  // Aim at the far post by default; nudge toward the mouse when it is on the pitch.
  let aimY = PITCH.cy + (shooter.y > PITCH.cy ? -44 : 44);
  if (mouse.inside && performance.now() - mouse.movedAt < 4000) {
    aimY = PITCH.cy + Math.max(-58, Math.min(58, (mouse.y - PITCH.cy) * 0.9));
  }
  aimY += (Math.random() - 0.5) * 22;
  const dGoal = Math.hypot(goalX - shooter.x, PITCH.cy - shooter.y);
  const power = dGoal < 170 ? 700 : 830;
  shooter.hasBall = false;
  ball.gracePlayer = shooter;
  ball.graceUntil = performance.now() + 350;
  kickBall(ball, shooter.x + shooter.fx * 18, shooter.y + shooter.fy * 18, goalX, aimY, power, 210 + Math.random() * 90);
  ball.lastTouch = shooter.side;
  shooter.kickCooldown = 0.35;
  playKick(0.9);
}

// ---- possession ------------------------------------------------------------
function tryPickup() {
  if (ball.owner || ball.z > 14) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 560) return;
  const all = [...home, ...away];
  let best = null, bd = Infinity;
  for (const pl of all) {
    if (ball.gracePlayer === pl && performance.now() < (ball.graceUntil || 0)) continue;
    const d = Math.hypot(pl.x - ball.x, pl.y - ball.y);
    if (d < bd) { bd = d; best = pl; }
  }
  if (best && bd < 26) {
    ball.owner = best;
    best.hasBall = true;
    ball.passTarget = null;
    ownerHoldTime = 0;
    if (best.side === 'home') controlled = best;
  }
}

function trySteal(dt) {
  if (!ball.owner) return;
  const owner = ball.owner;
  const foes = owner.side === 'home' ? away : home;
  for (const foe of foes) {
    if (foe.stealCd > 0) { foe.stealCd -= dt; continue; }
    const d = Math.hypot(foe.x - ball.x, foe.y - ball.y);
    if (d < 24 && ball.z < 10) {
      // A pressing tackle wins the ball; the tackler needs a beat to recover.
      owner.hasBall = false;
      ball.owner = foe;
      foe.hasBall = true;
      ownerHoldTime = 0;
      foe.stealCd = 0.8;
      if (foe.side === 'home') controlled = foe;
      playKick(0.35);
      break;
    }
  }
}

// ---- per-frame update -------------------------------------------------------
function update(dt) {
  stateTimer += dt;
  if (state === 'title' || state === 'fulltime') return;
  if (state === 'kickoff' && stateTimer >= KICKOFF_PAUSE) {
    state = 'play';
    stateTimer = 0;
    return;
  }
  if (state === 'goal') {
    if (stateTimer >= GOAL_PAUSE) {
      if (score.home >= WIN_GOALS || score.away >= WIN_GOALS) { endMatch(); return; }
      resetPositions(goalScorerSide === 'home' ? 'away' : 'home');
      state = 'kickoff';
      stateTimer = 0;
    }
    return;
  }
  if (state !== 'play' || paused) return;

  clock -= dt;
  elapsed += dt;
  if (clock <= 0) { clock = 0; endMatch(); return; }

  // Human input: move the controlled player.
  let mx = 0, my = 0;
  if (keys.has('arrowup') || keys.has('w')) my -= 1;
  if (keys.has('arrowdown') || keys.has('s')) my += 1;
  if (keys.has('arrowleft') || keys.has('a')) mx -= 1;
  if (keys.has('arrowright') || keys.has('d')) mx += 1;
  const wantSprint = keys.has('shift');
  if (mx !== 0 || my !== 0) {
    const d = Math.hypot(mx, my);
    movePlayer(controlled, controlled.x + (mx / d) * 60, controlled.y + (my / d) * 60, dt, wantSprint);
  } else {
    movePlayer(controlled, controlled.x, controlled.y, dt, false);
  }
  if (pendingPass) { doPass(pendingPass); pendingPass = null; }
  if (pendingShoot) { doShoot(); pendingShoot = null; }

  // AI for everyone else, plus the goalkeeper's rush is inside aiTarget.
  const ctxAi = { ball, home, away, controlled };
  for (const pl of [...home, ...away]) {
    if (pl === controlled) continue;
    if (pl.hasBall) {
      // AI with the ball: dribble upfield, decide on a pass or a shot.
      const team = TEAMS[pl.side];
      const goalX = team.attackDir > 0 ? PITCH.right - 60 : PITCH.x + 60;
      movePlayer(pl, goalX, PITCH.cy + (pl.y - PITCH.cy) * 0.4, dt, false);
      aiThinkTimer -= dt;
      if (aiThinkTimer <= 0) {
        aiThinkTimer = 0.35;
        const decision = aiBallDecision(pl, ctxAi);
        if (decision === 'pass') aiPass(pl);
        else if (decision === 'shoot') aiShoot(pl);
        else if (pl.role === 'GK' && ownerHoldTime > 1.0) aiPass(pl);
      }
    } else {
      const t = aiTarget(pl, ctxAi);
      movePlayer(pl, t.x, t.y, dt, t.sprint);
    }
  }

  // Dribbling: the ball rides at the owner's feet.
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.fx * 18;
    ball.y = o.y + o.fy * 18;
    ownerHoldTime += dt;
  }
  separatePlayers([...home, ...away]);
  tryPickup();
  trySteal(dt);
  const goalEvent = updateBall(ball, dt);
  if (goalEvent === 'goal-home') onGoal('home');
  else if (goalEvent === 'goal-away') onGoal('away');

  // Auto-switch control to the teammate nearest the loose ball.
  switchTimer -= dt;
  if (switchTimer <= 0) {
    switchTimer = 0.25;
    if (!ball.owner || ball.owner.side === 'home') {
      const next = pickControlled(home, ball, controlled);
      if (next) controlled = next;
    }
  }
}

function aiPass(pl) {
  const mates = pl.side === 'home' ? home : away;
  const target = bestPassTarget(pl, mates, pl.fx, pl.fy);
  if (!target) return;
  pl.hasBall = false;
  ball.gracePlayer = pl;
  ball.graceUntil = performance.now() + 350;
  ball.passTarget = target;
  kickBall(ball, pl.x + pl.fx * 18, pl.y + pl.fy * 18, target.x + target.vx * 0.3, target.y + target.vy * 0.3, 580, 0);
  ball.lastTouch = pl.side;
  pl.kickCooldown = 0.3;
  playPass();
}

function aiShoot(pl) {
  const team = TEAMS[pl.side];
  const goalX = team.attackDir > 0 ? PITCH.right : PITCH.x;
  const aimY = PITCH.cy + (Math.random() - 0.5) * 110;
  pl.hasBall = false;
  ball.gracePlayer = pl;
  ball.graceUntil = performance.now() + 350;
  kickBall(ball, pl.x + pl.fx * 18, pl.y + pl.fy * 18, goalX, aimY, 800, 200 + Math.random() * 80);
  ball.lastTouch = pl.side;
  pl.kickCooldown = 0.35;
  playKick(0.85);
}

// ---- render -----------------------------------------------------------------
function render(t) {
  drawPitch(ctx, t);
  const all = [...home, ...away].sort((a, b) => a.y - b.y);
  for (const pl of all) drawPlayer(ctx, pl, pl === controlled && state === 'play');
  if (state !== 'title') drawBall(ctx, ball);
  const phase = state === 'fulltime' ? 'SELESAI' : `MENIT ${Math.min(3, Math.floor(elapsed / 60) + 1)}`;
  drawScoreboard(ctx, score, clock, phase);
  drawHints(ctx, state, isMuted());
  if (state === 'title') drawTitle(ctx, t);
  else if (state === 'kickoff') drawBanner(ctx, 'KICK-OFF', 'Senja vs Bayu — 3 menit', Math.min(1, stateTimer * 2));
  else if (state === 'goal') {
    drawBanner(ctx, 'GOOOL!', `${TEAMS[goalScorerSide].name} mencetak gol — ${score.home} : ${score.away}`, Math.min(1, 2.4 - stateTimer * 0.8), goalScorerSide === 'home' ? '#ff8c1a' : '#12b5a5');
  } else if (state === 'fulltime') drawFullTime(ctx, score, scorerLog);
  else if (paused) drawPaused(ctx);
}

function frame(now) {
  // Re-arm first: one bad render must never kill the loop.
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  render(now / 1000);
}

// ---- staged shots for screenshots ------------------------------------------
// ?shot=start  title screen        ?shot=play   mid-match, 1-0, ball at feet
// ?shot=goal  goal celebration    ?shot=end    full-time, 3-1
function stageShot() {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot');
  if (!shot) return;
  if (shot === 'start') {
    state = 'title';
  } else if (shot === 'play') {
    score.home = 1; score.away = 0;
    clock = 96; elapsed = 84;
    resetPositions('home');
    const fw = home[4];
    fw.x = PITCH.cx - 120; fw.y = PITCH.cy + 40;
    ball.owner = fw; fw.hasBall = true;
    ball.x = fw.x + 18; ball.y = fw.y;
    controlled = fw;
    // Spread the field into a real attack: push Bayu's press on, Senja wide.
    away[1].x = PITCH.cx - 60; away[1].y = PITCH.cy - 30;
    away[4].x = PITCH.cx + 160; away[4].y = PITCH.cy - 90;
    home[3].x = PITCH.cx - 260; home[3].y = PITCH.cy - 150;
    state = 'play';
    stateTimer = 0;
  } else if (shot === 'goal') {
    score.home = 2; score.away = 0;
    clock = 41; elapsed = 139;
    resetPositions('home');
    ball.owner = null;
    home[4].hasBall = false;
    ball.x = PITCH.right + 26; ball.y = PITCH.cy + 12;
    ball.vx = 0; ball.vy = 0;
    goalScorerSide = 'home';
    scorerLog.push({ team: 'SEN', minute: 1 }, { team: 'SEN', minute: 3 });
    state = 'goal';
    stateTimer = 0.4;
  } else if (shot === 'end') {
    score.home = 3; score.away = 1;
    clock = 0; elapsed = 180;
    scorerLog.push({ team: 'SEN', minute: 1 }, { team: 'BAY', minute: 2 }, { team: 'SEN', minute: 2 }, { team: 'SEN', minute: 3 });
    resetPositions('home');
    state = 'fulltime';
    stateTimer = 0;
  }
}

// ---- debug hooks for playtesting --------------------------------------------
window.__game = {
  state: () => state,
  score: () => ({ ...score }),
  clock: () => clock,
  ball: () => ({ x: ball.x, y: ball.y, z: ball.z, owner: ball.owner ? ball.owner.id : null }),
  controlled: () => controlled.id,
  controlledPos: () => ({ x: controlled.x, y: controlled.y, stamina: controlled.stamina }),
  players: () => [...home, ...away].map((p) => ({ id: p.id, x: p.x, y: p.y, hasBall: p.hasBall })),
  start: () => startMatch(),
  setClock: (s) => { clock = s; },
  forceGoal: (side) => onGoal(side),
  teleportBall: (x, y) => { ball.owner = null; ball.x = x; ball.y = y; ball.vx = 0; ball.vy = 0; ball.z = 0; },
  // Loose-ball kick for testing: drops the ball at (x, y) and kicks it at (tx, ty).
  kickLoose: (x, y, tx, ty, speed) => {
    if (ball.owner) ball.owner.hasBall = false;
    ball.owner = null;
    kickBall(ball, x, y, tx, ty, speed, 0);
  },
  giveBall: (id) => {
    const pl = [...home, ...away].find((p) => p.id === id);
    if (!pl) return;
    if (ball.owner) ball.owner.hasBall = false;
    ball.owner = pl; pl.hasBall = true; controlled = pl;
  },
};

placeTeam(home, 'home', 'home');
placeTeam(away, 'away', 'home');
ball.owner = home[4];
home[4].hasBall = true;
stageShot();
window.__shotReady = true;
requestAnimationFrame(frame);

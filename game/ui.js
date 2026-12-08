// ui.js — everything drawn over the pitch: scoreboard, clock, menus, banners.
// One job: the HUD and the screens between the football.
import { TEAMS } from './players.js';

function fmtClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function pill(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

/** Top-centre scoreboard: SENJA 2 — 0 BAYU, clock, match phase. */
export function drawScoreboard(ctx, score, secondsLeft, phase) {
  const cx = 640;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  pill(ctx, cx - 280, 12, 560, 52, 12, 'rgba(12, 8, 28, 0.82)', 'rgba(255, 255, 255, 0.25)');
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#ff8c1a';
  ctx.fillText('SENJA', cx - 196, 38);
  ctx.fillStyle = '#12b5a5';
  ctx.fillText('BAYU', cx + 196, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${score.home} — ${score.away}`, cx, 38);
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = secondsLeft <= 30 ? '#ff6b5e' : '#ffe066';
  ctx.fillText(fmtClock(secondsLeft), cx - 108, 38);
  ctx.fillStyle = '#cfc8e8';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(phase, cx + 108, 38);
  ctx.restore();
}

/** Bottom hint bar: controls, contextual to the state. */
export function drawHints(ctx, state, muted) {
  const line = state === 'title'
    ? 'WASD / panah gerak · Spasi tembak · X oper · Shift sprint · Klik mouse oper terarah · M suara'
    : 'WASD gerak · Spasi tembak · X oper · Shift sprint · Klik oper · R ulang · P jeda · M suara';
  const text = line + (muted ? ' · (suara mati)' : '');
  ctx.save();
  ctx.font = '600 14px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 28;
  pill(ctx, 640 - w / 2, 692, w, 22, 11, 'rgba(12, 8, 28, 0.72)');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(text, 640, 703);
  ctx.restore();
}

/** Title screen over a dimmed pitch. */
export function drawTitle(ctx, t) {
  ctx.fillStyle = 'rgba(10, 6, 26, 0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bob = Math.sin(t * 1.6) * 6;
  ctx.fillStyle = '#ffb347';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(255, 120, 40, 0.7)';
  ctx.shadowBlur = 34;
  ctx.fillText('SENJA STRIKERS', 640, 250 + bob);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('Sepak bola lima lawan lima di bawah langit senja', 640, 316 + bob);
  ctx.fillStyle = '#ffe066';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('SENJA (oranye) vs BAYU (toska) — 3 menit, atau yang pertama mencetak 3 gol menang', 640, 356);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('WASD / panah — gerak      Spasi — tembak      X — operan', 640, 420);
  ctx.fillText('Shift — sprint (stamina)      Klik mouse — oper ke arah klik', 640, 448);
  const pulse = 0.6 + 0.4 * Math.sin(t * 3);
  ctx.fillStyle = `rgba(255, 224, 102, ${pulse})`;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Tekan ENTER atau klik untuk kick-off', 640, 520);
  ctx.restore();
}

/** Big centre banner, e.g. "GOOOL!" or "KICK-OFF". Fades with `alpha`. */
export function drawBanner(ctx, text, sub, alpha, color = '#ffe066') {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = color;
  ctx.fillText(text, 640, 330);
  ctx.shadowBlur = 0;
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(sub, 640, 388);
  ctx.restore();
}

/** Full-time panel: result, scoreline, and how to play again. */
export function drawFullTime(ctx, score, scorerLog) {
  ctx.fillStyle = 'rgba(10, 6, 26, 0.62)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  pill(ctx, 390, 170, 500, 330, 18, 'rgba(16, 10, 36, 0.94)', 'rgba(255, 255, 255, 0.3)');
  ctx.fillStyle = '#ffe066';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText('FULL-TIME', 640, 218);
  const verdict = score.home > score.away ? 'SENJA MENANG!' : score.away > score.home ? 'BAYU MENANG!' : 'IMBANG!';
  ctx.fillStyle = score.home >= score.away ? '#ff8c1a' : '#12b5a5';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(verdict, 640, 268);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(`${score.home} — ${score.away}`, 640, 330);
  ctx.fillStyle = '#cfc8e8';
  ctx.font = '600 16px system-ui, sans-serif';
  const goals = scorerLog.length
    ? scorerLog.map((g) => `${g.team} ${g.minute}'`).join('   ·   ')
    : 'Tanpa gol — pertahanan terlalu rapat.';
  ctx.fillText('Gol: ' + goals, 640, 384);
  ctx.fillStyle = '#ffe066';
  ctx.font = 'bold 20px system-ui, sans-serif';
  const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 300);
  ctx.fillStyle = `rgba(255, 224, 102, ${pulse})`;
  ctx.fillText('Tekan R atau ENTER untuk main lagi', 640, 448);
  ctx.restore();
}

/** Pause overlay. */
export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10, 6, 26, 0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillText('JEDA', 640, 340);
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Tekan P untuk lanjut', 640, 396);
  ctx.restore();
}

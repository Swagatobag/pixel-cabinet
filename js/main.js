import { audio } from './audio.js';
import { storage } from './storage.js';
import { setupHiDPICanvas, formatScore } from './canvas-utils.js';
import { sdk } from './sdk.js';
import { adManager } from './ads.js';

import { snakeGame } from './games/snake.js';
import { asteroidsGame } from './games/asteroids.js';
import { breakoutGame } from './games/breakout.js';
import { flappyGame } from './games/flappy.js';
import { tetrisGame } from './games/tetris.js';
import { invadersGame } from './games/invaders.js';

const GAMES = [
  snakeGame,
  asteroidsGame,
  breakoutGame,
  flappyGame,
  tetrisGame,
  invadersGame
];

const GAMES_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));

// DOM references
const els = {
  grid: document.getElementById('games-grid'),
  bestList: document.getElementById('best-scores-list'),
  recentList: document.getElementById('recent-runs-list'),
  statTotalScore: document.getElementById('stat-total-score'),
  statTotalPlays: document.getElementById('stat-total-plays'),
  statTopGame: document.getElementById('stat-top-game'),

  btnCrt: document.getElementById('btn-toggle-crt'),
  btnSound: document.getElementById('btn-toggle-sound'),
  iconSoundOn: document.getElementById('icon-sound-on'),
  iconSoundOff: document.getElementById('icon-sound-off'),
  btnPlayRandom: document.getElementById('btn-play-random'),
  btnShareSummary: document.getElementById('btn-share-summary'),
  btnResetScores: document.getElementById('btn-reset-scores'),
  filterBtns: document.querySelectorAll('.filter-chip'),

  modal: document.getElementById('arcade-modal'),
  backdrop: document.getElementById('modal-backdrop'),
  stage: document.getElementById('cabinet-stage'),
  canvas: document.getElementById('game-canvas'),
  modalTitle: document.getElementById('modal-game-title'),
  modalGenre: document.getElementById('modal-game-genre'),
  hudScore: document.getElementById('hud-score'),
  hudBest: document.getElementById('hud-best'),
  hudExtraLabel: document.getElementById('hud-extra-label'),
  hudExtraValue: document.getElementById('hud-extra-value'),

  btnClose: document.getElementById('btn-close-modal'),
  btnPause: document.getElementById('btn-stage-pause'),
  btnRestart: document.getElementById('btn-stage-restart'),
  btnStageSound: document.getElementById('btn-stage-sound'),
  btnFullscreen: document.getElementById('btn-stage-fullscreen'),

  overlayReady: document.getElementById('overlay-ready'),
  readyTitle: document.getElementById('ready-title'),
  readyDesc: document.getElementById('ready-desc'),
  readyModes: document.getElementById('ready-modes'),
  readyControls: document.getElementById('ready-controls'),
  btnStartGame: document.getElementById('btn-start-game'),

  overlayPaused: document.getElementById('overlay-paused'),
  btnResumeGame: document.getElementById('btn-resume-game'),
  btnPausedRestart: document.getElementById('btn-paused-restart'),

  overlayGameOver: document.getElementById('overlay-gameover'),
  gameoverKicker: document.getElementById('gameover-kicker'),
  gameoverScore: document.getElementById('gameover-score'),
  gameoverBest: document.getElementById('gameover-best'),
  gameoverMedal: document.getElementById('gameover-medal'),
  btnRetryGame: document.getElementById('btn-retry-game'),
  btnRewardDouble: document.getElementById('btn-reward-double'),
  btnShareScore: document.getElementById('btn-share-score'),

  controlsHint: document.getElementById('stage-controls-hint'),
  touchBtnMain: document.getElementById('touch-btn-main'),
  touchBtnAlt: document.getElementById('touch-btn-alt'),
  touchPad: document.getElementById('touch-pad'),
  toast: document.getElementById('toast')
};

// Runtime state
let activeFilter = 'all';
let previewEntries = [];
let previewRaf = null;
let toastTimer = null;

let currentGame = null;
let currentMode = null;
let gameInstance = null;
let gameCtx = null;
let gameState = 'idle'; // 'idle' | 'ready' | 'playing' | 'paused' | 'gameover'
let lastScore = 0;
let rewardClaimedThisRun = false;
let gameRaf = null;
let lastFrameTime = 0;

/* --------------------------------------------------------------------------
   Settings & Toasts
   -------------------------------------------------------------------------- */
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

function applySettings() {
  const settings = storage.getSettings();
  document.body.classList.toggle('crt-off', !settings.crt);
  els.btnCrt.setAttribute('aria-pressed', String(settings.crt));

  audio.setMuted(settings.muted);
  els.btnSound.setAttribute('aria-pressed', String(settings.muted));
  els.iconSoundOn.classList.toggle('hidden', settings.muted);
  els.iconSoundOff.classList.toggle('hidden', !settings.muted);
  els.btnStageSound.style.opacity = settings.muted ? '0.45' : '1';
}

function toggleCrt() {
  const next = !storage.getSettings().crt;
  storage.updateSettings({ crt: next });
  applySettings();
  audio.click();
  showToast(next ? 'CRT scanlines enabled' : 'CRT scanlines disabled');
}

function toggleSound() {
  const next = !storage.getSettings().muted;
  storage.updateSettings({ muted: next });
  applySettings();
  if (!next) {
    audio.init();
    audio.click();
  }
  showToast(next ? 'Sound muted' : '8-bit sound enabled');
}

async function copyText(text, okMsg = 'Copied to clipboard') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(okMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(okMsg);
  }
}

/* --------------------------------------------------------------------------
   Hub Rendering & Live Attract-Mode Previews
   -------------------------------------------------------------------------- */
function formatRelativeTime(ts) {
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function renderStatsAndVault() {
  const totalScore = storage.getTotalBestScore();
  const totalPlays = storage.getTotalPlays();
  const bests = storage.getAllBests();

  els.statTotalScore.textContent = formatScore(totalScore);
  els.statTotalPlays.textContent = formatScore(totalPlays);

  let topGame = null;
  let topScore = 0;
  for (const g of GAMES) {
    const s = bests[g.id] || 0;
    if (s > topScore) {
      topScore = s;
      topGame = g;
    }
  }
  els.statTopGame.textContent = topGame ? topGame.title.split(':')[0] : '—';

  // Ranked personal bests table
  const ranked = [...GAMES]
    .map((g) => ({
      game: g,
      best: bests[g.id] || 0,
      plays: storage.getPlayCount(g.id)
    }))
    .sort((a, b) => b.best - a.best);

  els.bestList.innerHTML = '';
  ranked.forEach((entry, idx) => {
    const row = document.createElement('div');
    row.className = 'score-row';
    row.style.cursor = 'pointer';
    row.innerHTML = `
      <span class="score-rank">#${idx + 1}</span>
      <span class="score-name">${entry.game.title}</span>
      <span class="score-plays">${entry.plays} ${entry.plays === 1 ? 'play' : 'plays'}</span>
      <span class="score-num ${entry.best === 0 ? 'zero' : ''}">${formatScore(entry.best)}</span>
    `;
    row.addEventListener('click', () => openCabinet(entry.game.id));
    els.bestList.appendChild(row);
  });

  // Recent runs
  const recents = storage.getRecentScores().slice(0, 8);
  if (recents.length === 0) {
    els.recentList.innerHTML = '<div class="empty-state">No runs yet.<br>Drop into any cabinet above to log your first score.</div>';
  } else {
    els.recentList.innerHTML = recents.map((r) => `
      <div class="recent-item">
        <div>
          <div class="recent-game">${r.gameTitle}</div>
          <div class="recent-time">${formatRelativeTime(r.at)}${r.isNewBest ? ' · NEW BEST' : ''}</div>
        </div>
        <div class="recent-score">${formatScore(r.score)}</div>
      </div>
    `).join('');
  }
}

function renderGameCards() {
  previewEntries = [];
  els.grid.innerHTML = '';
  const visible = activeFilter === 'all'
    ? GAMES
    : GAMES.filter((g) => g.category === activeFilter);

  for (const game of visible) {
    const best = storage.getBest(game.id);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'game-card';
    card.id = `card-${game.id}`;
    card.setAttribute('aria-label', `Play ${game.title}`);

    card.innerHTML = `
      <div class="card-screen">
        <canvas width="320" height="200" data-preview="${game.id}"></canvas>
        <div class="card-scanlines" aria-hidden="true"></div>
        <div class="card-play-overlay" aria-hidden="true">
          <span class="card-play-pill">PLAY</span>
        </div>
      </div>
      <div class="card-body">
        <div class="card-meta-row">
          <span class="card-genre">${game.genre}</span>
          <span class="card-accent-dot" style="background:${game.accent}"></span>
        </div>
        <h3 class="card-title">${game.title}</h3>
        <p class="card-desc">${game.shortDesc}</p>
        <div class="card-footer">
          <span class="card-best-label">BEST SCORE</span>
          <span class="card-best-val ${best === 0 ? 'zero' : ''}">${best > 0 ? formatScore(best) : 'UNPLAYED'}</span>
        </div>
      </div>
    `;

    card.addEventListener('click', () => {
      audio.init();
      audio.coin();
      openCabinet(game.id);
    });

    els.grid.appendChild(card);

    const previewCanvas = card.querySelector('canvas');
    const pCtx = setupHiDPICanvas(previewCanvas, 320, 200);
    previewEntries.push({ game, ctx: pCtx, w: 320, h: 200 });
  }

  startPreviewLoop();
}

function previewTick(now) {
  if (!els.modal.classList.contains('open')) {
    const t = now * 0.001;
    for (const entry of previewEntries) {
      entry.game.drawPreview(entry.ctx, entry.w, entry.h, t);
    }
  }
  previewRaf = requestAnimationFrame(previewTick);
}

function startPreviewLoop() {
  if (previewRaf) cancelAnimationFrame(previewRaf);
  previewRaf = requestAnimationFrame(previewTick);
}

/* --------------------------------------------------------------------------
   Arcade Stage Modal Lifecycle
   -------------------------------------------------------------------------- */
function renderModeButtons(game) {
  els.readyModes.innerHTML = '';
  const modes = game.modes || [];
  currentMode = modes.length ? modes[0].id : null;

  modes.forEach((m, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `mode-btn ${idx === 0 ? 'active' : ''}`;
    btn.textContent = m.label;
    btn.addEventListener('click', () => {
      currentMode = m.id;
      audio.click();
      els.readyModes.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
    els.readyModes.appendChild(btn);
  });
}

function openCabinet(gameId) {
  const game = GAMES_BY_ID[gameId];
  if (!game) return;

  currentGame = game;
  gameState = 'ready';
  lastScore = 0;

  els.modalTitle.textContent = game.title;
  els.modalGenre.textContent = game.genre;
  els.hudScore.textContent = '0';
  els.hudBest.textContent = formatScore(storage.getBest(game.id));
  els.hudExtraLabel.textContent = 'LVL';
  els.hudExtraValue.textContent = '1';

  els.readyTitle.textContent = game.title;
  els.readyDesc.textContent = game.fullDesc;
  els.readyControls.textContent = game.controls.map(([k, v]) => `${k}: ${v}`).join(' · ');
  renderModeButtons(game);

  els.controlsHint.innerHTML = game.controls
    .map(([k, v]) => `<span><kbd>${k}</kbd> ${v}</span>`)
    .join('');

  els.touchBtnMain.textContent = game.touchLabels?.main || 'ACT';
  els.touchBtnAlt.textContent = game.touchLabels?.alt || 'ALT';

  els.overlayReady.classList.remove('hidden');
  els.overlayPaused.classList.add('hidden');
  els.overlayGameOver.classList.add('hidden');

  els.modal.classList.add('open');
  els.modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');

  gameCtx = setupHiDPICanvas(els.canvas, game.width, game.height);
  gameInstance = game.create(gameCtx, {
    audio,
    onScore(val) {
      els.hudScore.textContent = formatScore(val);
      sdk.emit('scoreUpdate', { gameId: game.id, score: Math.floor(Number(val) || 0) });
    },
    onExtra(label, val) {
      els.hudExtraLabel.textContent = label;
      els.hudExtraValue.textContent = String(val);
      sdk.emit('extraUpdate', { gameId: game.id, label, value: val });
    },
    onGameOver(finalScore, meta = {}) {
      handleGameOver(finalScore, meta);
    }
  });

  // Render an initial live frame underneath the ready card
  gameInstance.start(currentMode);
  gameInstance.render();
  sdk.activeGameId = game.id;
  sdk.emit('cabinetOpen', { gameId: game.id, title: game.title });

  if (history.replaceState && !document.body.classList.contains('embed-mode')) {
    history.replaceState(null, '', `#play=${game.id}`);
  }
}

async function startActiveGame({ fromRetry = false } = {}) {
  if (!currentGame || !gameInstance) return;

  if (fromRetry && adManager.shouldShowInterstitial()) {
    await adManager.showInterstitial({ placement: 'retry' });
  }

  audio.init();
  audio.start();
  storage.recordPlay(currentGame.id);

  rewardClaimedThisRun = false;
  gameState = 'playing';
  els.overlayReady.classList.add('hidden');
  els.overlayPaused.classList.add('hidden');
  els.overlayGameOver.classList.add('hidden');
  els.btnRewardDouble?.classList.add('hidden');

  gameInstance.start(currentMode);
  sdk.emit('gameStart', { gameId: currentGame.id, mode: currentMode });
  lastFrameTime = performance.now();
  if (gameRaf) cancelAnimationFrame(gameRaf);
  gameRaf = requestAnimationFrame(gameLoop);
}

function gameLoop(now) {
  if (!gameInstance || gameState === 'idle') return;
  const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
  lastFrameTime = now;

  if (gameState === 'playing') {
    gameInstance.update(dt);
    gameInstance.render();
  } else if (gameState === 'gameover') {
    gameInstance.update(dt);
    gameInstance.render();
  }

  gameRaf = requestAnimationFrame(gameLoop);
}

function handleGameOver(finalScore, meta = {}) {
  gameState = 'gameover';
  lastScore = Math.max(0, Math.floor(Number(finalScore) || 0));

  const res = storage.recordScore(currentGame.id, currentGame.title, lastScore);
  els.hudBest.textContent = formatScore(res.best);

  els.gameoverKicker.textContent = meta.label ? `GAME OVER · ${meta.label}` : 'GAME OVER';
  els.gameoverScore.textContent = formatScore(lastScore);
  els.gameoverBest.textContent = `PERSONAL BEST: ${formatScore(res.best)}`;
  els.gameoverMedal.classList.toggle('hidden', !res.isNewBest);

  const canOfferDouble =
    lastScore > 0 &&
    !rewardClaimedThisRun &&
    !adManager.adsDisabledByEmbed &&
    sdk.config.rules.rewardedEnabled;
  els.btnRewardDouble?.classList.toggle('hidden', !canOfferDouble);
  if (els.btnRewardDouble) {
    els.btnRewardDouble.disabled = false;
    els.btnRewardDouble.textContent = '2× Score · Watch Ad';
  }

  els.overlayGameOver.classList.remove('hidden');

  adManager.onGameOver();
  sdk.emit('gameOver', {
    gameId: currentGame.id,
    score: lastScore,
    best: res.best,
    isNewBest: res.isNewBest
  });
  if (res.isNewBest) {
    sdk.emit('newHighScore', { gameId: currentGame.id, score: lastScore });
  }

  renderStatsAndVault();
  renderGameCards();
}

async function handleDoubleScoreReward() {
  if (!currentGame || rewardClaimedThisRun || lastScore <= 0) return;
  els.btnRewardDouble.disabled = true;
  const result = await adManager.showRewarded({ reason: 'double_score' });
  if (!result.rewarded) {
    els.btnRewardDouble.disabled = false;
    showToast('Watch the ad to unlock 2× score');
    return;
  }

  rewardClaimedThisRun = true;
  lastScore = lastScore * 2;
  const res = storage.recordScore(currentGame.id, `${currentGame.title} (2×)`, lastScore);
  els.hudScore.textContent = formatScore(lastScore);
  els.hudBest.textContent = formatScore(res.best);
  els.gameoverScore.textContent = formatScore(lastScore);
  els.gameoverBest.textContent = `PERSONAL BEST: ${formatScore(res.best)}`;
  els.gameoverMedal.classList.toggle('hidden', !res.isNewBest);
  els.btnRewardDouble.classList.add('hidden');

  audio.bonus();
  showToast(`2× Bonus unlocked! New score: ${formatScore(lastScore)}`);
  renderStatsAndVault();
  renderGameCards();
}

function togglePause() {
  if (!gameInstance) return;
  if (gameState === 'playing') {
    gameState = 'paused';
    els.overlayPaused.classList.remove('hidden');
    audio.click();
    sdk.emit('pause', { gameId: currentGame?.id });
  } else if (gameState === 'paused') {
    gameState = 'playing';
    lastFrameTime = performance.now();
    els.overlayPaused.classList.add('hidden');
    audio.click();
    sdk.emit('resume', { gameId: currentGame?.id });
  }
}

function closeCabinet() {
  const closedId = currentGame?.id;
  if (gameRaf) {
    cancelAnimationFrame(gameRaf);
    gameRaf = null;
  }
  gameState = 'idle';
  gameInstance = null;
  currentGame = null;
  els.modal.classList.remove('open');
  els.modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');

  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  if (history.replaceState && !document.body.classList.contains('embed-mode')) {
    history.replaceState(null, '', window.location.pathname);
  }
  if (closedId) sdk.emit('cabinetClose', { gameId: closedId });
  renderStatsAndVault();
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    els.stage.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

/* --------------------------------------------------------------------------
   Input Wiring (Keyboard, Pointer, Touch Controls)
   -------------------------------------------------------------------------- */
const PREVENT_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'
]);

window.addEventListener('keydown', (e) => {
  if (!els.modal.classList.contains('open')) return;

  if (PREVENT_KEYS.has(e.code)) e.preventDefault();

  if (adManager.adBusy) return;

  if (e.code === 'Escape') {
    if (!document.body.classList.contains('embed-mode')) closeCabinet();
    return;
  }

  if (e.code === 'KeyP') {
    togglePause();
    return;
  }

  if (e.code === 'KeyR' && (gameState === 'playing' || gameState === 'paused' || gameState === 'gameover')) {
    startActiveGame({ fromRetry: gameState === 'gameover' });
    return;
  }

  if (gameState === 'ready' && (e.code === 'Space' || e.code === 'Enter')) {
    startActiveGame();
    return;
  }

  if (gameState === 'gameover' && (e.code === 'Space' || e.code === 'Enter')) {
    startActiveGame({ fromRetry: true });
    return;
  }

  if (gameState === 'playing' && gameInstance) {
    gameInstance.onKeyDown(e.code, e);
  }
});

window.addEventListener('keyup', (e) => {
  if (gameInstance && (gameState === 'playing' || gameState === 'paused')) {
    gameInstance.onKeyUp(e.code, e);
  }
});

function canvasPoint(e) {
  const rect = els.canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * currentGame.width,
    y: ((e.clientY - rect.top) / rect.height) * currentGame.height
  };
}

els.canvas.addEventListener('pointerdown', (e) => {
  if (!currentGame || !gameInstance || gameState !== 'playing' || adManager.adBusy) return;
  audio.init();
  const pt = canvasPoint(e);
  gameInstance.onPointerDown?.(pt.x, pt.y, e);
});

els.canvas.addEventListener('pointermove', (e) => {
  if (!currentGame || !gameInstance || gameState !== 'playing' || adManager.adBusy) return;
  const pt = canvasPoint(e);
  gameInstance.onPointerMove?.(pt.x, pt.y, e);
});

// Touch controls
els.touchPad.querySelectorAll('[data-key]').forEach((btn) => {
  const keyCode = btn.dataset.key;
  const press = (e) => {
    e.preventDefault();
    if (adManager.adBusy) return;
    audio.init();
    btn.classList.add('pressed');
    if (gameState === 'ready') {
      startActiveGame();
      return;
    }
    if (gameState === 'playing' && gameInstance) {
      gameInstance.onKeyDown(keyCode, e);
    }
  };
  const release = (e) => {
    e.preventDefault();
    btn.classList.remove('pressed');
    if (gameInstance) {
      gameInstance.onKeyUp(keyCode, e);
    }
  };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('pointerleave', release);
});

/* --------------------------------------------------------------------------
   UI Button Handlers
   -------------------------------------------------------------------------- */
els.btnCrt.addEventListener('click', toggleCrt);
els.btnSound.addEventListener('click', toggleSound);
els.btnStageSound.addEventListener('click', toggleSound);
els.btnClose.addEventListener('click', closeCabinet);
els.backdrop.addEventListener('click', () => {
  if (!document.body.classList.contains('embed-mode')) closeCabinet();
});
els.btnPause.addEventListener('click', togglePause);
els.btnResumeGame.addEventListener('click', togglePause);
els.btnRestart.addEventListener('click', () => startActiveGame({ fromRetry: false }));
els.btnPausedRestart.addEventListener('click', () => startActiveGame({ fromRetry: false }));
els.btnStartGame.addEventListener('click', () => startActiveGame({ fromRetry: false }));
els.btnRetryGame.addEventListener('click', () => startActiveGame({ fromRetry: true }));
els.btnRewardDouble?.addEventListener('click', handleDoubleScoreReward);
els.btnFullscreen.addEventListener('click', toggleFullscreen);

els.btnPlayRandom.addEventListener('click', () => {
  audio.init();
  audio.coin();
  const pick = GAMES[Math.floor(Math.random() * GAMES.length)];
  openCabinet(pick.id);
});

els.btnShareScore.addEventListener('click', () => {
  if (!currentGame) return;
  const url = `${window.location.origin}${window.location.pathname}#play=${currentGame.id}`;
  const msg = `PIXEL CABINET · ${currentGame.title}: ${formatScore(lastScore)} PTS! Can you beat my run? ${url}`;
  copyText(msg, 'Score challenge copied!');
});

els.btnShareSummary.addEventListener('click', () => {
  const total = storage.getTotalBestScore();
  const lines = [`PIXEL CABINET · Total Score: ${formatScore(total)} PTS`];
  GAMES.forEach((g) => {
    const b = storage.getBest(g.id);
    if (b > 0) lines.push(`${g.title}: ${formatScore(b)}`);
  });
  lines.push(`Play free: ${window.location.origin}${window.location.pathname}`);
  copyText(lines.join('\n'), 'Arcade scorecard copied!');
});

els.btnResetScores.addEventListener('click', () => {
  if (!confirm('Reset all locally saved high scores and play history?')) return;
  storage.resetAll();
  applySettings();
  renderStatsAndVault();
  renderGameCards();
  showToast('High score vault cleared');
});

els.filterBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    activeFilter = btn.dataset.filter;
    audio.click();
    els.filterBtns.forEach((b) => {
      const isActive = b === btn;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-selected', String(isActive));
    });
    renderGameCards();
  });
});

/* --------------------------------------------------------------------------
   Boot (SDK + Ad Manager + Embed Support)
   -------------------------------------------------------------------------- */
const params = new URLSearchParams(window.location.search);
const isEmbed = params.get('embed') === '1';
if (params.get('crt') === '0') {
  storage.updateSettings({ crt: false });
}
if (isEmbed) {
  document.body.classList.add('embed-mode');
}

applySettings();
sdk.init({
  adManager,
  games: GAMES,
  hostController: {
    openCabinet,
    closeCabinet,
    setPaused(wantPaused) {
      if (wantPaused && gameState === 'playing') togglePause();
      else if (!wantPaused && gameState === 'paused') togglePause();
    },
    setMuted(muted) {
      storage.updateSettings({ muted: Boolean(muted) });
      applySettings();
    }
  }
});
adManager.init({ audio });

if (!isEmbed) {
  renderStatsAndVault();
  renderGameCards();
}

// Embed mode (?embed=1&game=snake) or deep link (#play=snake)
const embedGame = params.get('game');
const hashMatch = window.location.hash.match(/^#play=([a-z0-9-]+)$/i);
if (embedGame && GAMES_BY_ID[embedGame]) {
  openCabinet(embedGame);
} else if (isEmbed) {
  openCabinet(GAMES[0].id);
} else if (hashMatch && GAMES_BY_ID[hashMatch[1]]) {
  openCabinet(hashMatch[1]);
}


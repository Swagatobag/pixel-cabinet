import { createEffects } from '../canvas-utils.js';

const W = 640;
const H = 480;
const COLS = 10;
const ROWS = 20;
const CELL = 22;
const BOARD_W = COLS * CELL;
const BOARD_H = ROWS * CELL;
const BOARD_X = (W - BOARD_W) / 2;
const BOARD_Y = (H - BOARD_H) / 2;

const PIECES = {
  I: { color: '#38d4ff', shape: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
  O: { color: '#ffb830', shape: [[1, 1], [1, 1]] },
  T: { color: '#ff8c42', shape: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
  S: { color: '#38ef9b', shape: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
  Z: { color: '#ff5151', shape: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] },
  J: { color: '#58a6ff', shape: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
  L: { color: '#f4efe6', shape: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] }
};
const BAG_KEYS = Object.keys(PIECES);

function rotateMatrix(mat) {
  const n = mat.length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      out[c][n - 1 - r] = mat[r][c];
    }
  }
  return out;
}

export const tetrisGame = {
  id: 'tetris',
  title: 'TETRA STACK: 84',
  genre: 'Puzzle · Strategy',
  category: 'puzzle',
  accent: '#38ef9b',
  shortDesc: 'Classic 10×20 stacker with ghost preview, Hold piece, wall kicks, and hard-drop juice.',
  fullDesc: 'Line up falling tetrominos, stash clutch pieces with Hold (C / Shift), slam them down with Space, and clear 4 lines at once for massive Tetra bonuses.',
  controls: [
    ['← / →', 'Move'],
    ['↑ / W', 'Rotate'],
    ['↓ / S', 'Soft Drop'],
    ['Space', 'Hard Drop'],
    ['C / Shift', 'Hold Piece']
  ],
  touchLabels: { main: 'DROP', alt: 'HOLD' },
  modes: [
    { id: 'marathon', label: 'MARATHON' },
    { id: 'sprint', label: 'FAST START' }
  ],
  width: W,
  height: H,

  drawPreview(ctx, pw, ph, t) {
    ctx.fillStyle = '#0c0e11';
    ctx.fillRect(0, 0, pw, ph);

    const cs = 15;
    const bx = (pw - 10 * cs) / 2;
    const colors = ['#38d4ff', '#ffb830', '#38ef9b', '#ff5151', '#ff8c42'];

    // Stack silhouette
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 10; c++) {
        if (r === 3 || (r === 2 && c !== 4) || (r === 1 && (c < 3 || c > 6))) {
          ctx.fillStyle = colors[(r + c) % colors.length];
          ctx.fillRect(bx + c * cs + 1, ph - (r + 1) * cs + 1, cs - 2, cs - 2);
        }
      }
    }

    // Falling T piece
    const fy = (t * 26) % (ph - 90);
    ctx.fillStyle = '#ff8c42';
    const tx = bx + 4 * cs;
    ctx.fillRect(tx + 1, fy + 1, cs - 2, cs - 2);
    ctx.fillRect(tx - cs + 1, fy + cs + 1, cs - 2, cs - 2);
    ctx.fillRect(tx + 1, fy + cs + 1, cs - 2, cs - 2);
    ctx.fillRect(tx + cs + 1, fy + cs + 1, cs - 2, cs - 2);
  },

  create(ctx, hooks) {
    const fx = createEffects();
    let board = [];
    let bag = [];
    let queue = [];
    let current = null;
    let holdKey = null;
    let holdUsed = false;
    let score = 0;
    let lines = 0;
    let level = 1;
    let combo = 0;
    let dropTimer = 0;
    let lockTimer = 0;
    let softDrop = false;
    let alive = true;
    let flashRows = [];
    let flashTimer = 0;

    function emptyBoard() {
      return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    }

    function nextFromBag() {
      if (bag.length === 0) {
        bag = [...BAG_KEYS];
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
      }
      return bag.pop();
    }

    function collides(mat, px, py) {
      for (let r = 0; r < mat.length; r++) {
        for (let c = 0; c < mat[r].length; c++) {
          if (!mat[r][c]) continue;
          const x = px + c;
          const y = py + r;
          if (x < 0 || x >= COLS || y >= ROWS) return true;
          if (y >= 0 && board[y][x]) return true;
        }
      }
      return false;
    }

    function spawnPiece(keyOverride = null) {
      const key = keyOverride || queue.shift();
      while (queue.length < 3) queue.push(nextFromBag());
      const def = PIECES[key];
      const mat = def.shape.map((row) => [...row]);
      const px = Math.floor((COLS - mat[0].length) / 2);
      const py = key === 'I' ? -1 : 0;
      current = { key, color: def.color, mat, x: px, y: py };
      holdUsed = false;
      lockTimer = 0;

      if (collides(current.mat, current.x, current.y)) {
        alive = false;
        fx.shake(8, 0.25);
        fx.flash('#ff5151', 0.22);
        hooks.audio.gameOver();
        hooks.onGameOver(score, { label: `${lines} LINES` });
      }
    }

    function start(selectedMode = 'marathon') {
      fx.clear();
      board = emptyBoard();
      bag = [];
      queue = [nextFromBag(), nextFromBag(), nextFromBag(), nextFromBag()];
      holdKey = null;
      holdUsed = false;
      score = 0;
      lines = 0;
      level = selectedMode === 'sprint' ? 5 : 1;
      combo = 0;
      dropTimer = 0;
      lockTimer = 0;
      softDrop = false;
      flashRows = [];
      flashTimer = 0;
      alive = true;
      spawnPiece();
      hooks.onScore(0);
      hooks.onExtra('LINES', '0');
    }

    function dropInterval() {
      const base = Math.max(0.085, 0.72 - (level - 1) * 0.068);
      return softDrop ? Math.min(base, 0.048) : base;
    }

    function ghostY() {
      let gy = current.y;
      while (!collides(current.mat, current.x, gy + 1)) gy += 1;
      return gy;
    }

    function lockPiece() {
      for (let r = 0; r < current.mat.length; r++) {
        for (let c = 0; c < current.mat[r].length; c++) {
          if (!current.mat[r][c]) continue;
          const x = current.x + c;
          const y = current.y + r;
          if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
            board[y][x] = current.color;
          }
        }
      }

      const full = [];
      for (let r = ROWS - 1; r >= 0; r--) {
        if (board[r].every(Boolean)) full.push(r);
      }

      if (full.length > 0) {
        combo += 1;
        const ptsTable = [0, 100, 300, 500, 800];
        const pts = (ptsTable[full.length] || 800) * level + (combo > 1 ? combo * 50 : 0);
        score += pts;
        lines += full.length;
        level = Math.max(level, Math.floor(lines / 10) + 1);
        hooks.onScore(score);
        hooks.onExtra('LINES', String(lines));
        hooks.audio.lineClear(full.length);
        flashRows = full;
        flashTimer = 0.14;
        fx.shake(full.length >= 4 ? 8 : 4, 0.16);
        fx.popup(
          BOARD_X + BOARD_W / 2,
          BOARD_Y + full[0] * CELL,
          full.length >= 4 ? `TETRA +${pts}` : `${full.length} LINE +${pts}`,
          full.length >= 4 ? '#ffb830' : '#38ef9b',
          full.length >= 4 ? 15 : 12
        );
        for (const r of full) {
          fx.burst(BOARD_X + BOARD_W / 2, BOARD_Y + r * CELL + CELL / 2, '#38ef9b', 10, 180, 3, 0.38);
        }
      } else {
        combo = 0;
        hooks.audio.hit();
        spawnPiece();
      }
    }

    function commitClearRows() {
      const sorted = [...flashRows].sort((a, b) => b - a);
      for (const r of sorted) {
        board.splice(r, 1);
      }
      while (board.length < ROWS) {
        board.unshift(Array(COLS).fill(null));
      }
      flashRows = [];
      spawnPiece();
    }

    function move(dx) {
      if (!alive || !current || flashTimer > 0) return;
      if (!collides(current.mat, current.x + dx, current.y)) {
        current.x += dx;
        hooks.audio.bounce(0.7);
      }
    }

    function rotate() {
      if (!alive || !current || flashTimer > 0) return;
      const rotated = rotateMatrix(current.mat);
      const kicks = [0, -1, 1, -2, 2];
      for (const k of kicks) {
        if (!collides(rotated, current.x + k, current.y)) {
          current.mat = rotated;
          current.x += k;
          hooks.audio.bounce(1.15);
          return;
        }
      }
    }

    function hardDrop() {
      if (!alive || !current || flashTimer > 0) return;
      let dropped = 0;
      while (!collides(current.mat, current.x, current.y + 1)) {
        current.y += 1;
        dropped += 1;
      }
      score += dropped * 2;
      hooks.onScore(score);
      fx.shake(2.8, 0.08);
      lockPiece();
    }

    function hold() {
      if (!alive || !current || holdUsed || flashTimer > 0) return;
      const prev = holdKey;
      holdKey = current.key;
      holdUsed = true;
      hooks.audio.click();
      spawnPiece(prev || null);
      holdUsed = true;
    }

    function drawMiniPiece(key, cx, cy, cs = 14) {
      if (!key) return;
      const def = PIECES[key];
      const mat = def.shape;
      const rows = mat.length;
      const cols = mat[0].length;
      let minR = rows, maxR = -1, minC = cols, maxC = -1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (mat[r][c]) {
            minR = Math.min(minR, r);
            maxR = Math.max(maxR, r);
            minC = Math.min(minC, c);
            maxC = Math.max(maxC, c);
          }
        }
      }
      const w = (maxC - minC + 1) * cs;
      const h = (maxR - minR + 1) * cs;
      const sx = cx - w / 2;
      const sy = cy - h / 2;
      ctx.fillStyle = def.color;
      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          if (!mat[r][c]) continue;
          ctx.fillRect(sx + (c - minC) * cs + 1, sy + (r - minR) * cs + 1, cs - 2, cs - 2);
        }
      }
    }

    function drawBlock(x, y, color, alpha = 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 2, y + 2, CELL - 4, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 2, y + CELL - 5, CELL - 4, 3);
      ctx.restore();
    }

    return {
      start,
      update(dt) {
        fx.update(dt);
        if (!alive) return;

        if (flashTimer > 0) {
          flashTimer -= dt;
          if (flashTimer <= 0) commitClearRows();
          return;
        }

        const onGround = collides(current.mat, current.x, current.y + 1);
        if (onGround) {
          lockTimer += dt;
          if (lockTimer >= 0.45) {
            lockPiece();
            return;
          }
        } else {
          lockTimer = 0;
        }

        dropTimer += dt;
        const interval = dropInterval();
        if (dropTimer >= interval) {
          dropTimer = 0;
          if (!collides(current.mat, current.x, current.y + 1)) {
            current.y += 1;
            if (softDrop) {
              score += 1;
              hooks.onScore(score);
            }
          }
        }
      },

      render() {
        ctx.save();
        ctx.fillStyle = '#0c0e11';
        ctx.fillRect(0, 0, W, H);
        fx.applyShake(ctx);

        // Side panels
        const drawPanel = (x, y, w, h, title) => {
          ctx.fillStyle = '#14171c';
          ctx.strokeStyle = 'rgba(244,239,230,0.12)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 8);
          ctx.fill();
          ctx.stroke();
          ctx.font = '600 10px "IBM Plex Mono", monospace';
          ctx.fillStyle = '#8e8a80';
          ctx.textAlign = 'center';
          ctx.fillText(title, x + w / 2, y + 18);
        };

        // Hold box
        drawPanel(BOARD_X - 132, BOARD_Y + 12, 112, 92, 'HOLD [C]');
        drawMiniPiece(holdKey, BOARD_X - 76, BOARD_Y + 64, 15);

        // Stats box
        drawPanel(BOARD_X - 132, BOARD_Y + 124, 112, 120, 'TELEMETRY');
        ctx.font = '700 16px "Silkscreen", monospace';
        ctx.fillStyle = '#38ef9b';
        ctx.textAlign = 'center';
        ctx.fillText(`L${level}`, BOARD_X - 76, BOARD_Y + 170);
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#8e8a80';
        ctx.fillText('LEVEL', BOARD_X - 76, BOARD_Y + 186);
        ctx.font = '700 15px "Silkscreen", monospace';
        ctx.fillStyle = '#ffb830';
        ctx.fillText(String(lines), BOARD_X - 76, BOARD_Y + 216);
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#8e8a80';
        ctx.fillText('LINES', BOARD_X - 76, BOARD_Y + 232);

        // Next queue
        drawPanel(BOARD_X + BOARD_W + 20, BOARD_Y + 12, 112, 232, 'NEXT');
        queue.slice(0, 3).forEach((key, idx) => {
          drawMiniPiece(key, BOARD_X + BOARD_W + 76, BOARD_Y + 68 + idx * 66, 14);
        });

        // Main board frame
        ctx.fillStyle = '#111419';
        ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);

        // Grid lines
        ctx.strokeStyle = 'rgba(244,239,230,0.045)';
        ctx.lineWidth = 1;
        for (let c = 1; c < COLS; c++) {
          ctx.beginPath();
          ctx.moveTo(BOARD_X + c * CELL, BOARD_Y);
          ctx.lineTo(BOARD_X + c * CELL, BOARD_Y + BOARD_H);
          ctx.stroke();
        }
        for (let r = 1; r < ROWS; r++) {
          ctx.beginPath();
          ctx.moveTo(BOARD_X, BOARD_Y + r * CELL);
          ctx.lineTo(BOARD_X + BOARD_W, BOARD_Y + r * CELL);
          ctx.stroke();
        }

        // Settled blocks
        for (let r = 0; r < ROWS; r++) {
          const isFlashing = flashRows.includes(r);
          for (let c = 0; c < COLS; c++) {
            const color = board[r][c];
            if (!color) continue;
            drawBlock(BOARD_X + c * CELL, BOARD_Y + r * CELL, isFlashing ? '#ffffff' : color);
          }
        }

        // Ghost & active piece
        if (current && alive && flashTimer <= 0) {
          const gy = ghostY();
          for (let r = 0; r < current.mat.length; r++) {
            for (let c = 0; c < current.mat[r].length; c++) {
              if (!current.mat[r][c]) continue;
              const gx = BOARD_X + (current.x + c) * CELL;
              const py = BOARD_Y + (gy + r) * CELL;
              if (gy + r >= 0) {
                ctx.strokeStyle = current.color;
                ctx.globalAlpha = 0.28;
                ctx.lineWidth = 1.5;
                ctx.strokeRect(gx + 2, py + 2, CELL - 4, CELL - 4);
                ctx.globalAlpha = 1;
              }
            }
          }

          for (let r = 0; r < current.mat.length; r++) {
            for (let c = 0; c < current.mat[r].length; c++) {
              if (!current.mat[r][c]) continue;
              if (current.y + r < 0) continue;
              drawBlock(
                BOARD_X + (current.x + c) * CELL,
                BOARD_Y + (current.y + r) * CELL,
                current.color
              );
            }
          }
        }

        // Board border
        ctx.strokeStyle = 'rgba(244,239,230,0.28)';
        ctx.lineWidth = 2;
        ctx.strokeRect(BOARD_X - 1, BOARD_Y - 1, BOARD_W + 2, BOARD_H + 2);

        fx.drawParticles(ctx);
        fx.drawPopups(ctx);
        fx.drawFlash(ctx, W, H);
        ctx.restore();
      },

      onKeyDown(code) {
        if (code === 'ArrowLeft' || code === 'KeyA') move(-1);
        else if (code === 'ArrowRight' || code === 'KeyD') move(1);
        else if (code === 'ArrowUp' || code === 'KeyW') rotate();
        else if (code === 'ArrowDown' || code === 'KeyS') softDrop = true;
        else if (code === 'Space') hardDrop();
        else if (code === 'KeyC' || code === 'ShiftLeft' || code === 'ShiftRight') hold();
      },

      onKeyUp(code) {
        if (code === 'ArrowDown' || code === 'KeyS') softDrop = false;
      }
    };
  }
};

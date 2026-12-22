import { createEffects, clamp } from '../canvas-utils.js';

const W = 640;
const H = 480;
const GRID_COLS = 28;
const GRID_ROWS = 20;
const CELL = 20;
const OFFSET_X = (W - GRID_COLS * CELL) / 2;
const OFFSET_Y = (H - GRID_ROWS * CELL) / 2 + 6;

const DIRS = {
  ArrowUp: { x: 0, y: -1 },
  KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyD: { x: 1, y: 0 }
};

export const snakeGame = {
  id: 'snake',
  title: 'SNAKE: OVERDRIVE',
  genre: 'Classic · Reflex',
  category: 'action',
  accent: '#38ef9b',
  shortDesc: 'Boost for 2× points, chain golden apples, and bend space with portal walls.',
  fullDesc: 'Guide your phosphor serpent, chain combos before the meter cools, and hold Space or Shift to engage Overdrive boost for double score.',
  controls: [
    ['Arrows / WASD', 'Steer'],
    ['Space / Shift', 'Overdrive Boost (2×)'],
    ['P', 'Pause']
  ],
  touchLabels: { main: 'BOOST', alt: 'WRAP' },
  modes: [
    { id: 'classic', label: 'CLASSIC' },
    { id: 'portal', label: 'PORTAL WALLS' },
    { id: 'turbo', label: 'TURBO' }
  ],
  width: W,
  height: H,

  drawPreview(ctx, pw, ph, t) {
    ctx.fillStyle = '#0c0e11';
    ctx.fillRect(0, 0, pw, ph);

    const cols = 16;
    const rows = 10;
    const cw = pw / cols;
    const ch = ph / rows;

    ctx.strokeStyle = 'rgba(56, 239, 155, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= cols; x++) {
      ctx.beginPath();
      ctx.moveTo(x * cw, 0);
      ctx.lineTo(x * cw, ph);
      ctx.stroke();
    }
    for (let y = 0; y <= rows; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * ch);
      ctx.lineTo(pw, y * ch);
      ctx.stroke();
    }

    // Animated snake path
    const phase = t * 4.2;
    const segs = 10;
    for (let i = segs - 1; i >= 0; i--) {
      const p = phase - i * 0.42;
      const sx = pw * 0.5 + Math.cos(p * 0.85) * pw * 0.3;
      const sy = ph * 0.5 + Math.sin(p * 1.45) * ph * 0.28;
      const r = i === 0 ? 7.5 : 6.2 - i * 0.2;
      ctx.fillStyle = i === 0 ? '#89ffc5' : `rgba(56, 239, 155, ${1 - i * 0.065})`;
      ctx.beginPath();
      ctx.roundRect(sx - r, sy - r, r * 2, r * 2, 4);
      ctx.fill();
    }

    // Pulsing golden apple
    const pulse = 1 + Math.sin(t * 7) * 0.16;
    const ax = pw * 0.78;
    const ay = ph * 0.26;
    ctx.fillStyle = '#ffb830';
    ctx.beginPath();
    ctx.arc(ax, ay, 6 * pulse, 0, Math.PI * 2);
    ctx.fill();
  },

  create(ctx, hooks) {
    const fx = createEffects();
    let mode = 'classic';
    let snake = [];
    let dir = { x: 1, y: 0 };
    let queue = [];
    let food = null;
    let bonus = null;
    let score = 0;
    let combo = 0;
    let comboTimer = 0;
    let moveAccum = 0;
    let boosting = false;
    let alive = true;
    let eatenCount = 0;
    let elapsed = 0;

    function cellCenter(c) {
      return {
        x: OFFSET_X + c.x * CELL + CELL * 0.5,
        y: OFFSET_Y + c.y * CELL + CELL * 0.5
      };
    }

    function randomFreeCell() {
      const occupied = new Set(snake.map((s) => `${s.x},${s.y}`));
      if (food) occupied.add(`${food.x},${food.y}`);
      if (bonus) occupied.add(`${bonus.x},${bonus.y}`);
      for (let tries = 0; tries < 200; tries++) {
        const x = Math.floor(Math.random() * GRID_COLS);
        const y = Math.floor(Math.random() * GRID_ROWS);
        if (!occupied.has(`${x},${y}`)) return { x, y };
      }
      return { x: 1, y: 1 };
    }

    function spawnFood() {
      food = randomFreeCell();
    }

    function spawnBonus() {
      bonus = { ...randomFreeCell(), timer: 6.5, maxTimer: 6.5 };
    }

    function start(selectedMode = 'classic') {
      mode = selectedMode || 'classic';
      fx.clear();
      const midX = Math.floor(GRID_COLS / 2);
      const midY = Math.floor(GRID_ROWS / 2);
      snake = [
        { x: midX, y: midY },
        { x: midX - 1, y: midY },
        { x: midX - 2, y: midY },
        { x: midX - 3, y: midY }
      ];
      dir = { x: 1, y: 0 };
      queue = [];
      bonus = null;
      score = 0;
      combo = 0;
      comboTimer = 0;
      moveAccum = 0;
      boosting = false;
      alive = true;
      eatenCount = 0;
      elapsed = 0;
      spawnFood();
      hooks.onScore(0);
      hooks.onExtra('COMBO', '×1');
    }

    function stepInterval() {
      const base = mode === 'turbo' ? 0.088 : 0.125;
      const ramp = Math.min(0.052, eatenCount * 0.0022);
      const raw = Math.max(0.058, base - ramp);
      return boosting ? raw * 0.62 : raw;
    }

    function step() {
      if (queue.length) {
        const next = queue.shift();
        if (next.x !== -dir.x || next.y !== -dir.y) {
          dir = next;
        }
      }

      const head = snake[0];
      let nx = head.x + dir.x;
      let ny = head.y + dir.y;

      if (mode === 'portal') {
        if (nx < 0) nx = GRID_COLS - 1;
        else if (nx >= GRID_COLS) nx = 0;
        if (ny < 0) ny = GRID_ROWS - 1;
        else if (ny >= GRID_ROWS) ny = 0;
      } else if (nx < 0 || nx >= GRID_COLS || ny < 0 || ny >= GRID_ROWS) {
        die();
        return;
      }

      // Check self collision (allow moving into tailtip if not growing)
      const hitsSelf = snake.some((seg, i) => i < snake.length - 1 && seg.x === nx && seg.y === ny);
      if (hitsSelf) {
        die();
        return;
      }

      snake.unshift({ x: nx, y: ny });

      let grew = false;
      if (food && nx === food.x && ny === food.y) {
        grew = true;
        eatenCount += 1;
        combo = comboTimer > 0 ? Math.min(combo + 1, 10) : 1;
        comboTimer = 4.2;
        const boostMult = boosting ? 2 : 1;
        const pts = 100 * combo * boostMult;
        score += pts;
        const c = cellCenter(food);
        fx.burst(c.x, c.y, boosting ? '#38d4ff' : '#38ef9b', 14, 150, 3.2, 0.45);
        fx.popup(c.x, c.y - 8, `+${pts}`, boosting ? '#38d4ff' : '#38ef9b', 12);
        fx.shake(boosting ? 4 : 2.2, 0.09);
        hooks.audio.eat(combo);
        hooks.onScore(score);
        hooks.onExtra('COMBO', `×${combo}`);
        spawnFood();
        if (!bonus && eatenCount % 5 === 0) spawnBonus();
      } else if (bonus && nx === bonus.x && ny === bonus.y) {
        grew = true;
        eatenCount += 1;
        const boostMult = boosting ? 2 : 1;
        const pts = 350 * Math.max(1, combo) * boostMult;
        score += pts;
        const c = cellCenter(bonus);
        fx.burst(c.x, c.y, '#ffb830', 22, 190, 3.8, 0.58);
        fx.popup(c.x, c.y - 10, `GOLD +${pts}`, '#ffb830', 14);
        fx.shake(5, 0.14);
        fx.flash('#ffb830', 0.14);
        hooks.audio.bonus();
        hooks.onScore(score);
        bonus = null;
      }

      if (!grew) {
        snake.pop();
      }
    }

    function die() {
      if (!alive) return;
      alive = false;
      const c = cellCenter(snake[0]);
      fx.burst(c.x, c.y, '#ff5151', 28, 220, 4, 0.65);
      fx.shake(9, 0.28);
      fx.flash('#ff5151', 0.24);
      hooks.audio.explode();
      hooks.onGameOver(score, { label: `LENGTH ${snake.length}` });
    }

    return {
      start,
      update(dt) {
        elapsed += dt;
        fx.update(dt);
        if (!alive) return;

        if (comboTimer > 0) {
          comboTimer = Math.max(0, comboTimer - dt);
          if (comboTimer === 0) {
            combo = 0;
            hooks.onExtra('COMBO', '×1');
          }
        }

        if (bonus) {
          bonus.timer -= dt;
          if (bonus.timer <= 0) bonus = null;
        }

        moveAccum += dt;
        const interval = stepInterval();
        while (moveAccum >= interval && alive) {
          moveAccum -= interval;
          step();
        }
      },

      render() {
        ctx.save();
        ctx.fillStyle = '#0c0e11';
        ctx.fillRect(0, 0, W, H);
        fx.applyShake(ctx);

        // Arena board
        const boardW = GRID_COLS * CELL;
        const boardH = GRID_ROWS * CELL;
        ctx.fillStyle = '#111419';
        ctx.fillRect(OFFSET_X, OFFSET_Y, boardW, boardH);

        // Subtle grid
        ctx.strokeStyle = 'rgba(244, 239, 230, 0.04)';
        ctx.lineWidth = 1;
        for (let i = 1; i < GRID_COLS; i++) {
          ctx.beginPath();
          ctx.moveTo(OFFSET_X + i * CELL, OFFSET_Y);
          ctx.lineTo(OFFSET_X + i * CELL, OFFSET_Y + boardH);
          ctx.stroke();
        }
        for (let j = 1; j < GRID_ROWS; j++) {
          ctx.beginPath();
          ctx.moveTo(OFFSET_X, OFFSET_Y + j * CELL);
          ctx.lineTo(OFFSET_X + boardW, OFFSET_Y + j * CELL);
          ctx.stroke();
        }

        // Arena border (dashed cyan for portal walls)
        ctx.strokeStyle = mode === 'portal' ? '#38d4ff' : 'rgba(244, 239, 230, 0.24)';
        ctx.lineWidth = mode === 'portal' ? 2.5 : 2;
        if (mode === 'portal') ctx.setLineDash([10, 8]);
        ctx.strokeRect(OFFSET_X - 1, OFFSET_Y - 1, boardW + 2, boardH + 2);
        ctx.setLineDash([]);

        // Combo bar above board
        const barRatio = comboTimer > 0 ? clamp(comboTimer / 4.2, 0, 1) : 0;
        ctx.fillStyle = 'rgba(244, 239, 230, 0.08)';
        ctx.fillRect(OFFSET_X, OFFSET_Y - 16, 180, 6);
        ctx.fillStyle = boosting ? '#38d4ff' : '#38ef9b';
        ctx.fillRect(OFFSET_X, OFFSET_Y - 16, 180 * barRatio, 6);

        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = boosting ? '#38d4ff' : '#9a968c';
        ctx.textAlign = 'left';
        ctx.fillText(boosting ? 'OVERDRIVE 2×' : `MODE: ${mode.toUpperCase()}`, OFFSET_X + 194, OFFSET_Y - 9);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#f4efe6';
        ctx.fillText(`LEN ${snake.length}`, OFFSET_X + boardW, OFFSET_Y - 9);

        // Food apple
        if (food) {
          const fc = cellCenter(food);
          const pulse = 1 + Math.sin(elapsed * 7) * 0.12;
          ctx.fillStyle = 'rgba(255, 81, 81, 0.22)';
          ctx.beginPath();
          ctx.arc(fc.x, fc.y, 11 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ff5151';
          ctx.beginPath();
          ctx.arc(fc.x, fc.y, 7 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#38ef9b';
          ctx.fillRect(fc.x - 1, fc.y - 10, 3, 4);
        }

        // Golden bonus apple with countdown arc
        if (bonus) {
          const bc = cellCenter(bonus);
          const ratio = clamp(bonus.timer / bonus.maxTimer, 0, 1);
          ctx.strokeStyle = '#ffb830';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(bc.x, bc.y, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
          ctx.stroke();

          ctx.fillStyle = '#ffb830';
          ctx.beginPath();
          ctx.arc(bc.x, bc.y, 7.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff5cc';
          ctx.fillRect(bc.x - 2, bc.y - 3, 3, 3);
        }

        // Snake segments
        for (let i = snake.length - 1; i >= 0; i--) {
          const seg = snake[i];
          const x = OFFSET_X + seg.x * CELL + 1.5;
          const y = OFFSET_Y + seg.y * CELL + 1.5;
          const size = CELL - 3;
          const fade = clamp(1 - i * 0.022, 0.45, 1);

          if (i === 0) {
            ctx.fillStyle = boosting ? '#7ce7ff' : '#8affc8';
          } else {
            ctx.fillStyle = boosting
              ? `rgba(56, 212, 255, ${fade})`
              : `rgba(56, 239, 155, ${fade})`;
          }

          ctx.beginPath();
          ctx.roundRect(x, y, size, size, i === 0 ? 6 : 4);
          ctx.fill();

          // Cute expressive eyes on head
          if (i === 0) {
            const cx = OFFSET_X + seg.x * CELL + CELL * 0.5;
            const cy = OFFSET_Y + seg.y * CELL + CELL * 0.5;
            const ex1 = cx + dir.x * 4 - dir.y * 4;
            const ey1 = cy + dir.y * 4 + dir.x * 4;
            const ex2 = cx + dir.x * 4 + dir.y * 4;
            const ey2 = cy + dir.y * 4 - dir.x * 4;
            ctx.fillStyle = '#0c0e11';
            ctx.beginPath();
            ctx.arc(ex1, ey1, 2.2, 0, Math.PI * 2);
            ctx.arc(ex2, ey2, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        fx.drawParticles(ctx);
        fx.drawPopups(ctx);
        fx.drawFlash(ctx, W, H);
        ctx.restore();
      },

      onKeyDown(code) {
        if (DIRS[code]) {
          const last = queue.length ? queue[queue.length - 1] : dir;
          const next = DIRS[code];
          if ((next.x !== -last.x || next.y !== -last.y) && (next.x !== last.x || next.y !== last.y)) {
            if (queue.length < 3) queue.push(next);
          }
        }
        if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
          boosting = true;
        }
      },

      onKeyUp(code) {
        if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
          boosting = false;
        }
      }
    };
  }
};

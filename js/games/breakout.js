import { createEffects, clamp } from '../canvas-utils.js';

const W = 640;
const H = 480;
const COLS = 10;
const BRICK_W = 56;
const BRICK_H = 20;
const BRICK_GAP = 4;
const GRID_LEFT = (W - (COLS * BRICK_W + (COLS - 1) * BRICK_GAP)) / 2;
const GRID_TOP = 58;

const ROW_COLORS = ['#ff5151', '#ff8c42', '#ffb830', '#38ef9b', '#38d4ff', '#f4efe6'];

const LEVELS = [
  [
    '1111111111',
    '2222222222',
    '111T11T111',
    '1111111111',
    '1111111111'
  ],
  [
    '..222222..',
    '.111TT111.',
    '2211111122',
    '1112222111',
    '.11111111.'
  ],
  [
    '2121212121',
    '1T112211T1',
    '2111111112',
    '122T22T221',
    '1111111111',
    '.1.1..1.1.'
  ],
  [
    '3333333333',
    '2T222222T2',
    '1111TT1111',
    '2211221122',
    '1111111111'
  ],
  [
    '323T33T323',
    '2322332232',
    '1T112211T1',
    '2222TT2222',
    '1111111111',
    '2211111122'
  ]
];

export const breakoutGame = {
  id: 'breakout',
  title: 'BRICK BREAKER: BLITZ',
  genre: 'Arcade · Action',
  category: 'action',
  accent: '#ffb830',
  shortDesc: 'Smash 5 armored stages with multiball chaos, TNT bricks, and laser paddles.',
  fullDesc: 'Deflect the energy ball with spin physics, crack multi-hit armor bricks, detonate TNT clusters, and catch falling powerups to clear all 5 levels.',
  controls: [
    ['← / → or Mouse', 'Move Paddle'],
    ['Space / Click', 'Launch / Laser'],
    ['P', 'Pause']
  ],
  touchLabels: { main: 'FIRE', alt: 'WIDE' },
  modes: [
    { id: 'normal', label: 'NORMAL' },
    { id: 'blitz', label: 'FAST BALL' }
  ],
  width: W,
  height: H,

  drawPreview(ctx, pw, ph, t) {
    ctx.fillStyle = '#0f1014';
    ctx.fillRect(0, 0, pw, ph);

    const cols = 7;
    const rows = 4;
    const bw = (pw - 36) / cols;
    const bh = 13;
    const colors = ['#ff5151', '#ffb830', '#38ef9b', '#38d4ff'];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r + c + Math.floor(t)) % 7 === 0) continue;
        ctx.fillStyle = colors[r];
        ctx.beginPath();
        ctx.roundRect(18 + c * bw + 2, 18 + r * (bh + 4), bw - 4, bh, 3);
        ctx.fill();
      }
    }

    const px = pw * 0.5 + Math.sin(t * 2.1) * (pw * 0.25);
    ctx.fillStyle = '#f4efe6';
    ctx.beginPath();
    ctx.roundRect(px - 28, ph - 22, 56, 8, 4);
    ctx.fill();

    const bx = pw * 0.5 + Math.sin(t * 2.8) * (pw * 0.3);
    const by = ph * 0.62 - Math.abs(Math.sin(t * 3.8)) * (ph * 0.28);
    ctx.fillStyle = '#ffb830';
    ctx.beginPath();
    ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
    ctx.fill();
  },

  create(ctx, hooks) {
    const fx = createEffects();
    const keys = new Set();
    let mode = 'normal';
    let paddle = null;
    let balls = [];
    let bricks = [];
    let powerups = [];
    let lasers = [];
    let score = 0;
    let lives = 3;
    let level = 1;
    let combo = 0;
    let wideTimer = 0;
    let laserTimer = 0;
    let fireTimer = 0;
    let laserCooldown = 0;
    let alive = true;

    function baseBallSpeed() {
      return (mode === 'blitz' ? 355 : 295) + Math.min(level - 1, 6) * 24;
    }

    function buildLevel(num) {
      bricks = [];
      const template = LEVELS[(num - 1) % LEVELS.length];
      template.forEach((rowStr, r) => {
        for (let c = 0; c < COLS; c++) {
          const ch = rowStr[c];
          if (!ch || ch === '.') continue;
          const isTNT = ch === 'T';
          const hp = isTNT ? 1 : Number(ch) || 1;
          bricks.push({
            x: GRID_LEFT + c * (BRICK_W + BRICK_GAP),
            y: GRID_TOP + r * (BRICK_H + BRICK_GAP),
            w: BRICK_W,
            h: BRICK_H,
            hp,
            maxHp: hp,
            isTNT,
            color: isTNT ? '#ff5151' : ROW_COLORS[r % ROW_COLORS.length],
            flash: 0
          });
        }
      });
    }

    function spawnStuckBall() {
      balls = [{
        x: paddle.x,
        y: paddle.y - 12,
        vx: 0,
        vy: 0,
        r: 7,
        stuck: true
      }];
    }

    function start(selectedMode = 'normal') {
      mode = selectedMode || 'normal';
      fx.clear();
      keys.clear();
      score = 0;
      lives = 3;
      level = 1;
      combo = 0;
      wideTimer = 0;
      laserTimer = 0;
      fireTimer = 0;
      laserCooldown = 0;
      powerups = [];
      lasers = [];
      alive = true;
      paddle = { x: W / 2, y: H - 34, w: 108, h: 13 };
      buildLevel(level);
      spawnStuckBall();
      hooks.onScore(0);
      hooks.onExtra('LVL', '1');
    }

    function launchStuckBalls() {
      let launched = false;
      const spd = baseBallSpeed();
      for (const b of balls) {
        if (b.stuck) {
          b.stuck = false;
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.42;
          b.vx = Math.cos(angle) * spd;
          b.vy = Math.sin(angle) * spd;
          launched = true;
        }
      }
      if (launched) hooks.audio.jump();
    }

    function fireLasers() {
      if (laserTimer <= 0 || laserCooldown > 0) return;
      laserCooldown = 0.26;
      lasers.push({ x: paddle.x - paddle.w * 0.36, y: paddle.y - 8, vy: -540 });
      lasers.push({ x: paddle.x + paddle.w * 0.36, y: paddle.y - 8, vy: -540 });
      hooks.audio.shoot();
    }

    function maybeDropPowerup(x, y) {
      if (Math.random() > 0.23) return;
      const types = ['MULTI', 'WIDE', 'LASER', 'FIRE', 'LIFE'];
      const weights = [0.3, 0.28, 0.2, 0.16, 0.06];
      let r = Math.random();
      let pick = 'WIDE';
      for (let i = 0; i < types.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          pick = types[i];
          break;
        }
      }
      powerups.push({ x, y, vy: 135, type: pick });
    }

    function destroyBrick(index, allowChain = true) {
      const br = bricks[index];
      if (!br) return;
      bricks.splice(index, 1);

      combo = Math.min(combo + 1, 12);
      const pts = (br.isTNT ? 180 : 100) + combo * 15;
      score += pts;
      hooks.onScore(score);

      const cx = br.x + br.w / 2;
      const cy = br.y + br.h / 2;
      fx.burst(cx, cy, br.isTNT ? '#ffb830' : br.color, br.isTNT ? 20 : 10, 175, 3.2, 0.45);
      if (combo >= 4 || br.isTNT) {
        fx.popup(cx, cy, br.isTNT ? 'BOOM!' : `+${pts}`, br.isTNT ? '#ff5151' : '#ffb830', 12);
      }
      hooks.audio.brickBreak(combo);
      maybeDropPowerup(cx, cy);

      if (br.isTNT && allowChain) {
        fx.shake(7, 0.2);
        fx.flash('#ffb830', 0.18);
        hooks.audio.explode();
        for (let i = bricks.length - 1; i >= 0; i--) {
          const other = bricks[i];
          const ocx = other.x + other.w / 2;
          const ocy = other.y + other.h / 2;
          if (Math.hypot(ocx - cx, ocy - cy) < 88) {
            destroyBrick(i, true);
          }
        }
      }
    }

    function applyPowerup(type) {
      hooks.audio.powerup();
      fx.popup(paddle.x, paddle.y - 20, type, '#38ef9b', 13);
      if (type === 'MULTI') {
        const src = balls[0] || { x: paddle.x, y: paddle.y - 16, r: 7 };
        const spd = baseBallSpeed();
        for (let i = 0; i < 2; i++) {
          const ang = -Math.PI / 2 + (i === 0 ? -0.45 : 0.45);
          balls.push({
            x: src.x,
            y: src.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            r: 7,
            stuck: false
          });
        }
      } else if (type === 'WIDE') {
        wideTimer = 11;
      } else if (type === 'LASER') {
        laserTimer = 10;
      } else if (type === 'FIRE') {
        fireTimer = 7.5;
      } else if (type === 'LIFE') {
        lives = Math.min(lives + 1, 5);
      }
    }

    return {
      start,
      update(dt) {
        fx.update(dt);
        if (!alive) return;

        if (wideTimer > 0) wideTimer = Math.max(0, wideTimer - dt);
        if (laserTimer > 0) laserTimer = Math.max(0, laserTimer - dt);
        if (fireTimer > 0) fireTimer = Math.max(0, fireTimer - dt);
        if (laserCooldown > 0) laserCooldown = Math.max(0, laserCooldown - dt);

        paddle.w = wideTimer > 0 ? 156 : 108;

        const moveSpeed = 480;
        if (keys.has('ArrowLeft') || keys.has('KeyA')) paddle.x -= moveSpeed * dt;
        if (keys.has('ArrowRight') || keys.has('KeyD')) paddle.x += moveSpeed * dt;
        paddle.x = clamp(paddle.x, paddle.w / 2 + 6, W - paddle.w / 2 - 6);

        if (keys.has('Space') && laserTimer > 0) {
          fireLasers();
        }

        // Update brick hit flash
        for (const br of bricks) {
          if (br.flash > 0) br.flash = Math.max(0, br.flash - dt * 6);
        }

        // Lasers
        for (let i = lasers.length - 1; i >= 0; i--) {
          const l = lasers[i];
          l.y += l.vy * dt;
          if (l.y < -10) {
            lasers.splice(i, 1);
            continue;
          }
          let hit = false;
          for (let j = bricks.length - 1; j >= 0; j--) {
            const br = bricks[j];
            if (l.x >= br.x && l.x <= br.x + br.w && l.y >= br.y && l.y <= br.y + br.h) {
              hit = true;
              br.hp -= 1;
              br.flash = 1;
              if (br.hp <= 0) destroyBrick(j);
              else hooks.audio.hit();
              break;
            }
          }
          if (hit) lasers.splice(i, 1);
        }

        // Powerups
        for (let i = powerups.length - 1; i >= 0; i--) {
          const p = powerups[i];
          p.y += p.vy * dt;
          if (p.y > H + 20) {
            powerups.splice(i, 1);
            continue;
          }
          if (
            p.y + 10 >= paddle.y - paddle.h / 2 &&
            p.y - 10 <= paddle.y + paddle.h / 2 &&
            p.x >= paddle.x - paddle.w / 2 - 8 &&
            p.x <= paddle.x + paddle.w / 2 + 8
          ) {
            applyPowerup(p.type);
            powerups.splice(i, 1);
          }
        }

        // Balls
        for (let i = balls.length - 1; i >= 0; i--) {
          const b = balls[i];
          if (b.stuck) {
            b.x = paddle.x;
            b.y = paddle.y - 14;
            continue;
          }

          b.x += b.vx * dt;
          b.y += b.vy * dt;

          // Walls
          if (b.x - b.r <= 4) {
            b.x = 4 + b.r;
            b.vx = Math.abs(b.vx);
            hooks.audio.bounce(0.85);
          } else if (b.x + b.r >= W - 4) {
            b.x = W - 4 - b.r;
            b.vx = -Math.abs(b.vx);
            hooks.audio.bounce(0.85);
          }
          if (b.y - b.r <= 34) {
            b.y = 34 + b.r;
            b.vy = Math.abs(b.vy);
            hooks.audio.bounce(0.95);
          }

          // Paddle bounce with spin deflection
          if (
            b.vy > 0 &&
            b.y + b.r >= paddle.y - paddle.h / 2 &&
            b.y - b.r <= paddle.y + paddle.h / 2 &&
            b.x >= paddle.x - paddle.w / 2 - 4 &&
            b.x <= paddle.x + paddle.w / 2 + 4
          ) {
            const offset = clamp((b.x - paddle.x) / (paddle.w / 2), -1, 1);
            const angle = -Math.PI / 2 + offset * 1.05;
            const speed = Math.min(Math.hypot(b.vx, b.vy) * 1.015, baseBallSpeed() * 1.38);
            b.vx = Math.cos(angle) * speed;
            b.vy = Math.sin(angle) * speed;
            b.y = paddle.y - paddle.h / 2 - b.r;
            combo = 0;
            fx.spark(b.x, paddle.y - paddle.h / 2, '#f4efe6', 6, 110, 2.2);
            hooks.audio.bounce(1.05 + Math.abs(offset) * 0.2);
          }

          // Bricks collision
          for (let j = bricks.length - 1; j >= 0; j--) {
            const br = bricks[j];
            const closestX = clamp(b.x, br.x, br.x + br.w);
            const closestY = clamp(b.y, br.y, br.y + br.h);
            const dx = b.x - closestX;
            const dy = b.y - closestY;
            if (dx * dx + dy * dy <= b.r * b.r) {
              if (fireTimer <= 0) {
                if (Math.abs(dx) > Math.abs(dy)) b.vx = -b.vx;
                else b.vy = -b.vy;
              }
              br.hp -= fireTimer > 0 ? 3 : 1;
              br.flash = 1;
              if (br.hp <= 0) {
                destroyBrick(j);
              } else {
                hooks.audio.hit();
                fx.spark(closestX, closestY, '#f4efe6', 5, 90, 2);
              }
              if (fireTimer <= 0) break;
            }
          }

          // Lost ball
          if (b.y > H + 18) {
            balls.splice(i, 1);
          }
        }

        if (balls.length === 0) {
          lives -= 1;
          combo = 0;
          fx.shake(7, 0.22);
          hooks.audio.hit();
          if (lives <= 0) {
            alive = false;
            hooks.audio.gameOver();
            hooks.onGameOver(score, { label: `LEVEL ${level}` });
          } else {
            wideTimer = 0;
            laserTimer = 0;
            fireTimer = 0;
            spawnStuckBall();
          }
        }

        // Level complete
        if (bricks.length === 0 && alive) {
          level += 1;
          score += 500;
          hooks.onScore(score);
          hooks.onExtra('LVL', `${level}`);
          hooks.audio.levelUp();
          fx.flash('#38ef9b', 0.18);
          buildLevel(level);
          spawnStuckBall();
        }
      },

      render() {
        ctx.save();
        ctx.fillStyle = '#0d0f13';
        ctx.fillRect(0, 0, W, H);
        fx.applyShake(ctx);

        // Top HUD line
        ctx.fillStyle = '#14171d';
        ctx.fillRect(0, 0, W, 34);
        ctx.strokeStyle = 'rgba(244,239,230,0.12)';
        ctx.beginPath();
        ctx.moveTo(0, 34);
        ctx.lineTo(W, 34);
        ctx.stroke();

        // Lives pips
        for (let i = 0; i < lives; i++) {
          ctx.fillStyle = '#ff5151';
          ctx.beginPath();
          ctx.arc(24 + i * 20, 17, 6, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'right';
        const status = [];
        if (wideTimer > 0) status.push(`WIDE ${Math.ceil(wideTimer)}s`);
        if (laserTimer > 0) status.push(`LASER ${Math.ceil(laserTimer)}s`);
        if (fireTimer > 0) status.push(`FIRE ${Math.ceil(fireTimer)}s`);
        ctx.fillStyle = status.length ? '#38ef9b' : '#8e8a80';
        ctx.fillText(status.length ? status.join(' · ') : `STAGE ${level}`, W - 18, 21);

        // Bricks
        for (const br of bricks) {
          ctx.fillStyle = br.flash > 0 ? '#ffffff' : br.color;
          ctx.beginPath();
          ctx.roundRect(br.x, br.y, br.w, br.h, 4);
          ctx.fill();

          // Highlight bevel
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(br.x + 3, br.y + 2, br.w - 6, 3);

          if (br.isTNT) {
            ctx.fillStyle = '#120808';
            ctx.font = '700 10px "IBM Plex Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('TNT', br.x + br.w / 2, br.y + br.h / 2 + 1);
          } else if (br.hp > 1) {
            ctx.strokeStyle = 'rgba(15, 16, 20, 0.55)';
            ctx.lineWidth = 2;
            ctx.strokeRect(br.x + 2, br.y + 2, br.w - 4, br.h - 4);
            ctx.fillStyle = '#121315';
            ctx.font = '700 10px "IBM Plex Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(br.hp), br.x + br.w / 2, br.y + br.h / 2 + 0.5);
          }
        }

        // Powerups
        const puColors = {
          MULTI: '#38d4ff',
          WIDE: '#38ef9b',
          LASER: '#ff5151',
          FIRE: '#ffb830',
          LIFE: '#f4efe6'
        };
        for (const p of powerups) {
          ctx.fillStyle = puColors[p.type] || '#ffb830';
          ctx.beginPath();
          ctx.roundRect(p.x - 22, p.y - 9, 44, 18, 9);
          ctx.fill();
          ctx.fillStyle = '#0c0d10';
          ctx.font = '700 9px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.type, p.x, p.y + 0.5);
        }

        // Lasers
        ctx.fillStyle = '#ff5151';
        for (const l of lasers) {
          ctx.fillRect(l.x - 2, l.y - 8, 4, 16);
        }

        // Paddle
        ctx.fillStyle = laserTimer > 0 ? '#ff6c6c' : wideTimer > 0 ? '#38ef9b' : '#f4efe6';
        ctx.beginPath();
        ctx.roundRect(paddle.x - paddle.w / 2, paddle.y - paddle.h / 2, paddle.w, paddle.h, 6);
        ctx.fill();
        if (laserTimer > 0) {
          ctx.fillStyle = '#ffb830';
          ctx.fillRect(paddle.x - paddle.w * 0.36 - 3, paddle.y - paddle.h / 2 - 5, 6, 5);
          ctx.fillRect(paddle.x + paddle.w * 0.36 - 3, paddle.y - paddle.h / 2 - 5, 6, 5);
        }

        // Balls
        for (const b of balls) {
          ctx.fillStyle = fireTimer > 0 ? '#ff5151' : '#ffb830';
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff9df';
          ctx.beginPath();
          ctx.arc(b.x - 2, b.y - 2, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        if (balls.some((b) => b.stuck) && alive) {
          ctx.fillStyle = 'rgba(244,239,230,0.75)';
          ctx.font = '600 12px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('PRESS SPACE OR CLICK TO LAUNCH', W / 2, H - 72);
        }

        fx.drawParticles(ctx);
        fx.drawPopups(ctx);
        fx.drawFlash(ctx, W, H);
        ctx.restore();
      },

      onKeyDown(code) {
        keys.add(code);
        if (code === 'Space') {
          if (balls.some((b) => b.stuck)) launchStuckBalls();
          else fireLasers();
        }
      },

      onKeyUp(code) {
        keys.delete(code);
      },

      onPointerMove(x) {
        if (!paddle || !alive) return;
        paddle.x = clamp(x, paddle.w / 2 + 6, W - paddle.w / 2 - 6);
      },

      onPointerDown(x) {
        if (!paddle || !alive) return;
        paddle.x = clamp(x, paddle.w / 2 + 6, W - paddle.w / 2 - 6);
        if (balls.some((b) => b.stuck)) launchStuckBalls();
        else fireLasers();
      }
    };
  }
};

import { createEffects, createStarfield, clamp } from '../canvas-utils.js';

const W = 640;
const H = 480;

const ALIEN_SPRITES = [
  // Row type 0 (top - squid)
  [
    ['..11..', '.1111.', '111111', '1.11.1', '111111', '.1..1.', '1.11.1'],
    ['..11..', '.1111.', '111111', '1.11.1', '111111', '..11..', '.1..1.']
  ],
  // Row type 1 (crab)
  [
    ['.1...1.', '..1.1..', '.11111.', '11.1.11', '1111111', '1.111.1', '1.1.1.1'],
    ['.1...1.', '1.1.1.1', '1111111', '11.1.11', '1111111', '.11111.', '..1.1..']
  ],
  // Row type 2 (octopus)
  [
    ['..1111..', '.111111.', '11111111', '11.11.11', '11111111', '.1.11.1.', '1..11..1'],
    ['..1111..', '.111111.', '11111111', '11.11.11', '11111111', '..1..1..', '.1.11.1.']
  ]
];

const ROW_COLORS = ['#ff5151', '#ffb830', '#ffb830', '#38ef9b', '#38ef9b'];
const ROW_PTS = [40, 30, 30, 20, 20];

export const invadersGame = {
  id: 'invaders',
  title: 'STAR INVADERS',
  genre: 'Classic · Shooter',
  category: 'shooter',
  accent: '#ff5151',
  shortDesc: 'Defend destructible bunkers from marching pixel armadas and bonus motherships.',
  fullDesc: 'Slide behind your phosphor shields, snipe the red mystery saucer for 250 points, and hold the line as the marching synth tempo accelerates.',
  controls: [
    ['← / → or A / D', 'Move Cannon'],
    ['Space / ↑', 'Fire Bolt'],
    ['P', 'Pause']
  ],
  touchLabels: { main: 'FIRE', alt: 'FIRE' },
  modes: [
    { id: 'classic', label: 'CLASSIC' },
    { id: 'swarm', label: 'FAST SWARM' }
  ],
  width: W,
  height: H,

  drawPreview(ctx, pw, ph, t) {
    ctx.fillStyle = '#090b0f';
    ctx.fillRect(0, 0, pw, ph);

    const frame = Math.floor(t * 3) % 2;
    const ox = pw * 0.5 - 66 + Math.sin(t * 1.4) * 18;
    const drawMini = (sprite, x, y, color) => {
      ctx.fillStyle = color;
      sprite.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          if (row[c] === '1') ctx.fillRect(x + c * 2.5, y + r * 2.5, 2.2, 2.2);
        }
      });
    };

    for (let i = 0; i < 5; i++) {
      drawMini(ALIEN_SPRITES[0][frame], ox + i * 28, 26, '#ff5151');
      drawMini(ALIEN_SPRITES[1][frame], ox + i * 28, 52, '#ffb830');
      drawMini(ALIEN_SPRITES[2][frame], ox + i * 28, 78, '#38ef9b');
    }

    // Bunkers
    ctx.fillStyle = '#38ef9b';
    [0.24, 0.5, 0.76].forEach((rx) => {
      ctx.fillRect(pw * rx - 14, ph - 44, 28, 12);
    });

    // Player laser
    const ly = ph - 26 - ((t * 180) % (ph - 40));
    const px = pw * 0.5 + Math.cos(t * 1.8) * 52;
    ctx.fillStyle = '#ffb830';
    ctx.fillRect(px - 1.5, ly, 3, 10);

    // Player cannon
    ctx.fillStyle = '#38d4ff';
    ctx.fillRect(px - 12, ph - 22, 24, 8);
    ctx.fillRect(px - 3, ph - 28, 6, 6);
  },

  create(ctx, hooks) {
    const fx = createEffects();
    const stars = createStarfield(W, H, 55);
    const keys = new Set();

    let mode = 'classic';
    let player = null;
    let aliens = [];
    let bunkers = [];
    let bullets = [];
    let enemyBullets = [];
    let saucer = null;
    let saucerTimer = 14;
    let score = 0;
    let lives = 3;
    let wave = 1;
    let dir = 1;
    let stepTimer = 0;
    let stepFrame = 0;
    let fireCooldown = 0;
    let enemyFireTimer = 1.1;
    let alive = true;

    function buildBunkers() {
      bunkers = [];
      const positions = [120, 260, 400, 520];
      const bw = 6;
      const bh = 5;
      const bs = 8;
      for (const px of positions) {
        const blocks = [];
        for (let r = 0; r < bh; r++) {
          for (let c = 0; c < bw; c++) {
            if (r >= bh - 1 && (c === 2 || c === 3)) continue;
            if (r === 0 && (c === 0 || c === bw - 1)) continue;
            blocks.push({
              x: px - (bw * bs) / 2 + c * bs,
              y: H - 108 + r * bs,
              size: bs,
              hp: 2
            });
          }
        }
        bunkers.push(...blocks);
      }
    }

    function spawnWave() {
      aliens = [];
      const cols = 10;
      const rows = 5;
      const startX = 94;
      const startY = 74;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const type = r === 0 ? 0 : r <= 2 ? 1 : 2;
          aliens.push({
            x: startX + c * 46,
            y: startY + r * 36,
            w: 28,
            h: 22,
            type,
            color: ROW_COLORS[r],
            pts: ROW_PTS[r]
          });
        }
      }
      dir = 1;
      stepTimer = 0;
      hooks.onExtra('WAVE', String(wave));
    }

    function start(selectedMode = 'classic') {
      mode = selectedMode || 'classic';
      fx.clear();
      keys.clear();
      player = { x: W / 2, y: H - 36, w: 36, h: 18, invuln: 0 };
      bullets = [];
      enemyBullets = [];
      saucer = null;
      saucerTimer = 11;
      score = 0;
      lives = 3;
      wave = 1;
      fireCooldown = 0;
      enemyFireTimer = 1.1;
      stepFrame = 0;
      alive = true;
      buildBunkers();
      spawnWave();
      hooks.onScore(0);
      hooks.onExtra('WAVE', '1');
    }

    function shoot() {
      if (fireCooldown > 0 || bullets.length >= 2 || !alive) return;
      bullets.push({ x: player.x, y: player.y - 12, vy: -520 });
      fireCooldown = 0.24;
      hooks.audio.shoot();
    }

    function hurtPlayer() {
      if (player.invuln > 0 || !alive) return;
      lives -= 1;
      player.invuln = 2.0;
      fx.burst(player.x, player.y, '#38d4ff', 22, 180, 3.2, 0.55);
      fx.shake(8, 0.25);
      fx.flash('#ff5151', 0.24);
      hooks.audio.explode();
      if (lives <= 0) {
        alive = false;
        hooks.onGameOver(score, { label: `WAVE ${wave}` });
      }
    }

    return {
      start,
      update(dt) {
        fx.update(dt);
        stars.update(dt, 0.25, 0);
        if (!alive) return;

        if (fireCooldown > 0) fireCooldown -= dt;
        if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);

        const moveSpeed = 300;
        if (keys.has('ArrowLeft') || keys.has('KeyA')) player.x -= moveSpeed * dt;
        if (keys.has('ArrowRight') || keys.has('KeyD')) player.x += moveSpeed * dt;
        player.x = clamp(player.x, 32, W - 32);

        if (keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW')) shoot();

        // Alien march tempo scales with remaining aliens
        const ratio = aliens.length / 50;
        const baseStep = mode === 'swarm' ? 0.34 : 0.56;
        const stepInterval = Math.max(0.085, baseStep * (0.28 + ratio * 0.78) - (wave - 1) * 0.025);

        stepTimer += dt;
        if (stepTimer >= stepInterval) {
          stepTimer = 0;
          stepFrame = (stepFrame + 1) % 2;
          hooks.audio.step(stepFrame + Math.floor(Math.random() * 2));

          let hitEdge = false;
          for (const a of aliens) {
            if ((dir > 0 && a.x + 22 >= W - 24) || (dir < 0 && a.x - 22 <= 24)) {
              hitEdge = true;
              break;
            }
          }

          if (hitEdge) {
            dir *= -1;
            for (const a of aliens) {
              a.y += 18;
              if (a.y + 12 >= player.y - 10) {
                lives = 0;
                hurtPlayer();
                return;
              }
            }
          } else {
            const dx = (mode === 'swarm' ? 16 : 12) * dir;
            for (const a of aliens) a.x += dx;
          }
        }

        // Saucer mystery ship
        if (!saucer) {
          saucerTimer -= dt;
          if (saucerTimer <= 0) {
            const fromLeft = Math.random() < 0.5;
            saucer = { x: fromLeft ? -30 : W + 30, y: 42, vx: fromLeft ? 128 : -128 };
          }
        } else {
          saucer.x += saucer.vx * dt;
          if (saucer.x < -50 || saucer.x > W + 50) {
            saucer = null;
            saucerTimer = 14 + Math.random() * 6;
          }
        }

        // Enemy fire
        enemyFireTimer -= dt;
        if (enemyFireTimer <= 0 && aliens.length > 0) {
          const shooter = aliens[Math.floor(Math.random() * aliens.length)];
          enemyBullets.push({ x: shooter.x, y: shooter.y + 12, vy: 210 + wave * 18 });
          enemyFireTimer = Math.max(0.45, (mode === 'swarm' ? 0.85 : 1.15) - wave * 0.06);
        }

        // Player bullets
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.y += b.vy * dt;
          if (b.y < -12) {
            bullets.splice(i, 1);
            continue;
          }

          // Hit bunker
          let hit = false;
          for (let j = bunkers.length - 1; j >= 0; j--) {
            const bk = bunkers[j];
            if (b.x >= bk.x && b.x <= bk.x + bk.size && b.y >= bk.y && b.y <= bk.y + bk.size) {
              bk.hp -= 1;
              if (bk.hp <= 0) bunkers.splice(j, 1);
              hit = true;
              break;
            }
          }
          if (hit) {
            bullets.splice(i, 1);
            continue;
          }

          // Hit saucer
          if (saucer && Math.abs(b.x - saucer.x) < 22 && Math.abs(b.y - saucer.y) < 12) {
            score += 250;
            hooks.onScore(score);
            fx.burst(saucer.x, saucer.y, '#ff5151', 20, 170, 3, 0.5);
            fx.popup(saucer.x, saucer.y, '+250', '#ffb830', 14);
            hooks.audio.bonus();
            saucer = null;
            saucerTimer = 15;
            bullets.splice(i, 1);
            continue;
          }

          // Hit alien
          for (let j = aliens.length - 1; j >= 0; j--) {
            const a = aliens[j];
            if (Math.abs(b.x - a.x) < 16 && Math.abs(b.y - a.y) < 13) {
              score += a.pts;
              hooks.onScore(score);
              fx.burst(a.x, a.y, a.color, 10, 140, 2.8, 0.36);
              hooks.audio.hit();
              aliens.splice(j, 1);
              hit = true;
              break;
            }
          }
          if (hit) bullets.splice(i, 1);
        }

        // Enemy bullets
        for (let i = enemyBullets.length - 1; i >= 0; i--) {
          const eb = enemyBullets[i];
          eb.y += eb.vy * dt;
          if (eb.y > H + 12) {
            enemyBullets.splice(i, 1);
            continue;
          }

          let blocked = false;
          for (let j = bunkers.length - 1; j >= 0; j--) {
            const bk = bunkers[j];
            if (eb.x >= bk.x && eb.x <= bk.x + bk.size && eb.y >= bk.y && eb.y <= bk.y + bk.size) {
              bk.hp -= 1;
              if (bk.hp <= 0) bunkers.splice(j, 1);
              blocked = true;
              break;
            }
          }
          if (blocked) {
            enemyBullets.splice(i, 1);
            continue;
          }

          if (Math.abs(eb.x - player.x) < 18 && Math.abs(eb.y - player.y) < 12) {
            enemyBullets.splice(i, 1);
            hurtPlayer();
          }
        }

        if (aliens.length === 0) {
          wave += 1;
          score += 300;
          hooks.onScore(score);
          hooks.audio.levelUp();
          fx.flash('#38ef9b', 0.16);
          if (bunkers.length < 30) buildBunkers();
          spawnWave();
        }
      },

      render() {
        ctx.save();
        ctx.fillStyle = '#090b0f';
        ctx.fillRect(0, 0, W, H);
        fx.applyShake(ctx);
        stars.draw(ctx, '#f4efe6');

        // Ground baseline
        ctx.fillStyle = 'rgba(56, 239, 155, 0.35)';
        ctx.fillRect(20, H - 18, W - 40, 2);

        // Lives pips
        for (let i = 0; i < lives; i++) {
          ctx.fillStyle = '#38d4ff';
          ctx.fillRect(24 + i * 26, 16, 18, 8);
          ctx.fillRect(30 + i * 26, 12, 6, 4);
        }

        // Saucer
        if (saucer) {
          ctx.fillStyle = '#ff5151';
          ctx.beginPath();
          ctx.ellipse(saucer.x, saucer.y, 20, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffb830';
          ctx.fillRect(saucer.x - 10, saucer.y - 2, 4, 4);
          ctx.fillRect(saucer.x - 2, saucer.y - 2, 4, 4);
          ctx.fillRect(saucer.x + 6, saucer.y - 2, 4, 4);
        }

        // Aliens
        for (const a of aliens) {
          const sprite = ALIEN_SPRITES[a.type][stepFrame];
          const pxSize = 3.2;
          const sw = sprite[0].length * pxSize;
          const sh = sprite.length * pxSize;
          const ox = a.x - sw / 2;
          const oy = a.y - sh / 2;
          ctx.fillStyle = a.color;
          for (let r = 0; r < sprite.length; r++) {
            for (let c = 0; c < sprite[r].length; c++) {
              if (sprite[r][c] === '1') {
                ctx.fillRect(ox + c * pxSize, oy + r * pxSize, pxSize - 0.3, pxSize - 0.3);
              }
            }
          }
        }

        // Bunkers
        for (const bk of bunkers) {
          ctx.fillStyle = bk.hp === 2 ? '#38ef9b' : '#1f8a57';
          ctx.fillRect(bk.x, bk.y, bk.size - 0.5, bk.size - 0.5);
        }

        // Player cannon
        if (alive && (player.invuln <= 0 || Math.floor(Date.now() / 80) % 2 === 0)) {
          ctx.fillStyle = '#38d4ff';
          ctx.fillRect(player.x - 18, player.y, 36, 10);
          ctx.fillRect(player.x - 12, player.y - 5, 24, 5);
          ctx.fillRect(player.x - 3, player.y - 11, 6, 7);
        }

        // Bullets
        ctx.fillStyle = '#ffb830';
        for (const b of bullets) {
          ctx.fillRect(b.x - 2, b.y - 7, 4, 14);
        }

        ctx.fillStyle = '#ff5151';
        for (const eb of enemyBullets) {
          ctx.fillRect(eb.x - 2, eb.y - 6, 4, 12);
        }

        fx.drawParticles(ctx);
        fx.drawPopups(ctx);
        fx.drawFlash(ctx, W, H);
        ctx.restore();
      },

      onKeyDown(code) {
        keys.add(code);
        if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
          shoot();
        }
      },

      onKeyUp(code) {
        keys.delete(code);
      }
    };
  }
};

import { createEffects, clamp } from '../canvas-utils.js';

const W = 640;
const H = 480;
const GROUND_H = 56;
const BIRD_X = 165;

export const flappyGame = {
  id: 'flappy',
  title: 'CHROME FLAP: SKYWARD',
  genre: 'One-Button · Reflex',
  category: 'reflex',
  accent: '#ff8c42',
  shortDesc: 'Tap-to-fly skyline gauntlet with bonus coin rings and shifting dusk-to-night skies.',
  fullDesc: 'One button. Infinite obsession. Thread your chrome flyer through rising steel gates, snatch golden coin rings for bonus points, and chase the Platinum medal.',
  controls: [
    ['Space / ↑ / Click', 'Flap Wings'],
    ['P', 'Pause'],
    ['R', 'Instant Retry']
  ],
  touchLabels: { main: 'FLAP', alt: 'FLAP' },
  modes: [
    { id: 'normal', label: 'STANDARD' },
    { id: 'chill', label: 'WIDE GATES' }
  ],
  width: W,
  height: H,

  drawPreview(ctx, pw, ph, t) {
    const grad = ctx.createLinearGradient(0, 0, 0, ph);
    grad.addColorStop(0, '#1e2736');
    grad.addColorStop(0.65, '#3b2b30');
    grad.addColorStop(1, '#1a1a1f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, pw, ph);

    // Warm sun
    ctx.fillStyle = '#ffb830';
    ctx.beginPath();
    ctx.arc(pw * 0.72, ph * 0.62, 26, 0, Math.PI * 2);
    ctx.fill();

    // Moving pipes
    const px = pw - ((t * 60) % (pw + 50));
    const gapY = ph * 0.45;
    ctx.fillStyle = '#38ef9b';
    ctx.fillRect(px, 0, 22, gapY - 26);
    ctx.fillRect(px, gapY + 26, 22, ph - gapY - 26 - 16);

    // Ground
    ctx.fillStyle = '#24272f';
    ctx.fillRect(0, ph - 16, pw, 16);

    // Flyer
    const by = ph * 0.44 + Math.sin(t * 5) * 10;
    ctx.save();
    ctx.translate(pw * 0.3, by);
    ctx.rotate(Math.cos(t * 5) * 0.25);
    ctx.fillStyle = '#ffb830';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4efe6';
    ctx.beginPath();
    ctx.arc(4, -2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#121315';
    ctx.fillRect(5, -3, 2, 2);
    ctx.restore();
  },

  create(ctx, hooks) {
    const fx = createEffects();
    let mode = 'normal';
    let bird = null;
    let pipes = [];
    let coins = [];
    let clouds = [];
    let score = 0;
    let started = false;
    let alive = true;
    let scroll = 0;
    let spawnTimer = 0;
    let elapsed = 0;
    let gateCount = 0;

    function initClouds() {
      clouds = [];
      for (let i = 0; i < 6; i++) {
        clouds.push({
          x: i * 130 + Math.random() * 50,
          y: 55 + Math.random() * 150,
          w: 62 + Math.random() * 44,
          speed: 22 + Math.random() * 18
        });
      }
    }

    function medalLabel(s) {
      if (s >= 40) return 'PLATINUM';
      if (s >= 25) return 'GOLD';
      if (s >= 12) return 'SILVER';
      if (s >= 5) return 'BRONZE';
      return 'ROOKIE';
    }

    function spawnPipe() {
      const gap = mode === 'chill' ? 160 : clamp(144 - gateCount * 0.65, 118, 144);
      const minY = 85;
      const maxY = H - GROUND_H - gap - 70;
      const topH = minY + Math.random() * Math.max(40, maxY - minY);
      const x = W + 40;
      pipes.push({
        x,
        w: 64,
        topH,
        gap,
        passed: false
      });

      if (Math.random() < 0.7) {
        coins.push({
          x: x + 32,
          y: topH + gap * 0.5 + (Math.random() - 0.5) * 32,
          taken: false
        });
      }
    }

    function start(selectedMode = 'normal') {
      mode = selectedMode || 'normal';
      fx.clear();
      bird = {
        x: BIRD_X,
        y: H * 0.44,
        vy: 0,
        r: 13,
        rot: 0,
        wing: 0
      };
      pipes = [];
      coins = [];
      score = 0;
      gateCount = 0;
      started = false;
      alive = true;
      scroll = 0;
      spawnTimer = 0.9;
      elapsed = 0;
      initClouds();
      hooks.onScore(0);
      hooks.onExtra('MEDAL', 'ROOKIE');
    }

    function flap() {
      if (!alive) return;
      if (!started) started = true;
      bird.vy = -318;
      bird.wing = 1;
      fx.spark(bird.x - 10, bird.y + 8, '#f4efe6', 5, 80, 2.2);
      hooks.audio.jump();
    }

    function crash() {
      if (!alive) return;
      alive = false;
      fx.burst(bird.x, bird.y, '#ffb830', 22, 180, 3.5, 0.55);
      fx.shake(8, 0.26);
      fx.flash('#ff5151', 0.22);
      hooks.audio.explode();
      hooks.onGameOver(score, { label: `${medalLabel(score)} MEDAL` });
    }

    return {
      start,
      update(dt) {
        elapsed += dt;
        fx.update(dt);

        const speed = alive ? (mode === 'chill' ? 175 : 210 + Math.min(score * 1.4, 75)) : 0;
        scroll += speed * dt;

        for (const c of clouds) {
          c.x -= c.speed * dt;
          if (c.x + c.w < -10) c.x = W + 20;
        }

        if (!alive) return;

        if (!started) {
          bird.y = H * 0.44 + Math.sin(elapsed * 4) * 10;
          bird.rot = Math.cos(elapsed * 4) * 0.08;
          return;
        }

        bird.vy += 880 * dt;
        bird.vy = Math.min(bird.vy, 520);
        bird.y += bird.vy * dt;
        bird.rot = clamp(bird.vy / 460, -0.52, 1.15);
        if (bird.wing > 0) bird.wing = Math.max(0, bird.wing - dt * 5);

        if (bird.y - bird.r < 0) {
          bird.y = bird.r;
          bird.vy = 0;
        }

        if (bird.y + bird.r >= H - GROUND_H) {
          bird.y = H - GROUND_H - bird.r;
          crash();
          return;
        }

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnPipe();
          spawnTimer = mode === 'chill' ? 1.85 : clamp(1.56 - score * 0.008, 1.18, 1.56);
        }

        for (let i = pipes.length - 1; i >= 0; i--) {
          const p = pipes[i];
          p.x -= speed * dt;

          if (!p.passed && p.x + p.w < bird.x) {
            p.passed = true;
            gateCount += 1;
            score += 1;
            hooks.onScore(score);
            hooks.onExtra('MEDAL', medalLabel(score));
            hooks.audio.eat(Math.min(score, 10));
            fx.popup(bird.x + 12, bird.y - 24, '+1', '#38ef9b', 12);
          }

          // Fair forgiving hitbox (inset slightly)
          const hx = bird.x;
          const hy = bird.y;
          const hr = bird.r - 2.5;
          if (hx + hr > p.x && hx - hr < p.x + p.w) {
            if (hy - hr < p.topH || hy + hr > p.topH + p.gap) {
              crash();
              return;
            }
          }

          if (p.x + p.w < -40) pipes.splice(i, 1);
        }

        for (let i = coins.length - 1; i >= 0; i--) {
          const c = coins[i];
          c.x -= speed * dt;
          if (!c.taken && Math.hypot(bird.x - c.x, bird.y - c.y) < bird.r + 13) {
            c.taken = true;
            score += 2;
            hooks.onScore(score);
            hooks.onExtra('MEDAL', medalLabel(score));
            hooks.audio.bonus();
            fx.spark(c.x, c.y, '#ffb830', 12, 140, 2.8);
            fx.popup(c.x, c.y - 12, '+2 COIN', '#ffb830', 12);
          }
          if (c.taken || c.x < -30) coins.splice(i, 1);
        }
      },

      render() {
        ctx.save();
        fx.applyShake(ctx);

        // Dynamic sky cycle based on score (dusk -> amber -> deep twilight)
        const cycle = (score % 40) / 40;
        const sky = ctx.createLinearGradient(0, 0, 0, H - GROUND_H);
        if (cycle < 0.5) {
          sky.addColorStop(0, '#182433');
          sky.addColorStop(0.65, '#3b2e33');
          sky.addColorStop(1, '#5a3a2f');
        } else {
          sky.addColorStop(0, '#0f1622');
          sky.addColorStop(0.65, '#1d2838');
          sky.addColorStop(1, '#2d3540');
        }
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Horizon sun / moon
        ctx.fillStyle = cycle < 0.5 ? '#ffb830' : '#f4efe6';
        ctx.globalAlpha = cycle < 0.5 ? 0.85 : 0.72;
        ctx.beginPath();
        ctx.arc(W * 0.74, H - GROUND_H - 96, cycle < 0.5 ? 52 : 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Clouds
        ctx.fillStyle = 'rgba(244, 239, 230, 0.08)';
        for (const c of clouds) {
          ctx.beginPath();
          ctx.roundRect(c.x, c.y, c.w, 16, 8);
          ctx.fill();
        }

        // Far city silhouette parallax
        ctx.fillStyle = '#151820';
        const bOffset = (scroll * 0.25) % 80;
        const startIdx = Math.floor((scroll * 0.25) / 80);
        for (let i = -1; i <= Math.ceil(W / 80) + 1; i++) {
          const id = Math.abs(startIdx + i);
          const h = 42 + ((id * 53 + 17) % 68);
          const bw = 52 + ((id * 29) % 18);
          const bx = i * 80 - bOffset;
          ctx.fillRect(bx, H - GROUND_H - h, bw, h);
          if (id % 2 === 0) {
            ctx.fillStyle = 'rgba(255, 184, 48, 0.22)';
            for (let wy = H - GROUND_H - h + 10; wy < H - GROUND_H - 12; wy += 14) {
              ctx.fillRect(bx + 10, wy, 5, 5);
              if (bw > 56) ctx.fillRect(bx + 26, wy, 5, 5);
            }
            ctx.fillStyle = '#151820';
          }
        }

        // Pipes / Steel Gates
        for (const p of pipes) {
          // Top pipe
          ctx.fillStyle = '#25b878';
          ctx.fillRect(p.x, 0, p.w, p.topH);
          ctx.fillStyle = '#38ef9b';
          ctx.fillRect(p.x + 6, 0, 12, p.topH);
          ctx.fillStyle = '#17754b';
          ctx.fillRect(p.x + p.w - 10, 0, 10, p.topH);
          // Cap
          ctx.fillStyle = '#38ef9b';
          ctx.fillRect(p.x - 5, p.topH - 22, p.w + 10, 22);
          ctx.strokeStyle = '#0c1f16';
          ctx.lineWidth = 2;
          ctx.strokeRect(p.x - 5, p.topH - 22, p.w + 10, 22);

          // Bottom pipe
          const botY = p.topH + p.gap;
          const botH = H - GROUND_H - botY;
          ctx.fillStyle = '#25b878';
          ctx.fillRect(p.x, botY, p.w, botH);
          ctx.fillStyle = '#38ef9b';
          ctx.fillRect(p.x + 6, botY, 12, botH);
          ctx.fillStyle = '#17754b';
          ctx.fillRect(p.x + p.w - 10, botY, 10, botH);
          // Cap
          ctx.fillStyle = '#38ef9b';
          ctx.fillRect(p.x - 5, botY, p.w + 10, 22);
          ctx.strokeRect(p.x - 5, botY, p.w + 10, 22);
        }

        // Bonus Coin Rings
        for (const c of coins) {
          const pulse = 1 + Math.sin(elapsed * 8) * 0.1;
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.scale(pulse, pulse);
          ctx.fillStyle = '#ffb830';
          ctx.beginPath();
          ctx.arc(0, 0, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fff5cc';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Ground strip
        ctx.fillStyle = '#1f2228';
        ctx.fillRect(0, H - GROUND_H, W, GROUND_H);
        ctx.fillStyle = '#38ef9b';
        ctx.fillRect(0, H - GROUND_H, W, 5);
        ctx.fillStyle = '#2b2f38';
        const stripeOffset = scroll % 40;
        for (let x = -40; x < W + 40; x += 40) {
          ctx.fillRect(x - stripeOffset, H - GROUND_H + 12, 22, 8);
        }

        // Chrome Flyer Bird
        ctx.save();
        ctx.translate(bird.x, bird.y);
        ctx.rotate(bird.rot);

        // Tail
        ctx.fillStyle = '#ff5151';
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(-22, -7);
        ctx.lineTo(-19, 6);
        ctx.closePath();
        ctx.fill();

        // Body
        ctx.fillStyle = '#ffb830';
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, 12.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#121315';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Belly highlight
        ctx.fillStyle = '#ffe599';
        ctx.beginPath();
        ctx.ellipse(-1, 5, 10, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Wing
        ctx.fillStyle = '#f4efe6';
        ctx.beginPath();
        ctx.ellipse(-4, 2 - bird.wing * 6, 8, 5, -bird.wing * 0.4, 0, Math.PI * 2);
        ctx.fill();

        // Eye
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(7, -4, 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#121315';
        ctx.beginPath();
        ctx.arc(8.5, -4, 2, 0, Math.PI * 2);
        ctx.fill();

        // Beak
        ctx.fillStyle = '#ff5151';
        ctx.beginPath();
        ctx.moveTo(13, -1);
        ctx.lineTo(23, 2);
        ctx.lineTo(13, 6);
        ctx.closePath();
        ctx.fill();

        ctx.restore();

        // Big retro score inside screen
        if (started) {
          ctx.font = '700 32px "Silkscreen", monospace';
          ctx.textAlign = 'center';
          ctx.lineWidth = 4;
          ctx.strokeStyle = 'rgba(12, 14, 18, 0.72)';
          ctx.strokeText(String(score), W / 2, 54);
          ctx.fillStyle = '#f4efe6';
          ctx.fillText(String(score), W / 2, 54);
        } else {
          ctx.font = '700 14px "Silkscreen", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#f4efe6';
          ctx.fillText('TAP OR PRESS SPACE TO FLY', W / 2, H * 0.28);
        }

        fx.drawParticles(ctx);
        fx.drawPopups(ctx);
        fx.drawFlash(ctx, W, H);
        ctx.restore();
      },

      onKeyDown(code) {
        if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
          flap();
        }
      },

      onKeyUp() {},

      onPointerDown() {
        flap();
      }
    };
  }
};

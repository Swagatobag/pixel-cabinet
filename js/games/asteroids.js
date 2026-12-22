import { createEffects, createStarfield } from '../canvas-utils.js';

const W = 640;
const H = 480;

export const asteroidsGame = {
  id: 'asteroids',
  title: 'ASTEROID DRIFT',
  genre: 'Vector · Shooter',
  category: 'shooter',
  accent: '#38d4ff',
  shortDesc: 'Zero-gravity vector dogfights with splitting rocks, UFO saucers, and shield warp.',
  fullDesc: 'Pilot your phosphor interceptor through escalating asteroid fields. Blast rocks into shards, hunt bonus saucers, and trigger Shift for emergency shield warp.',
  controls: [
    ['← / → or A / D', 'Rotate'],
    ['↑ / W', 'Thrust'],
    ['Space', 'Fire Laser'],
    ['Shift', 'Shield Warp']
  ],
  touchLabels: { main: 'FIRE', alt: 'WARP' },
  modes: [
    { id: 'standard', label: 'ARCADE' },
    { id: 'rapid', label: 'RAPID FIRE' }
  ],
  width: W,
  height: H,

  drawPreview(ctx, pw, ph, t) {
    ctx.fillStyle = '#090c11';
    ctx.fillRect(0, 0, pw, ph);

    // Stars
    ctx.fillStyle = 'rgba(244, 239, 230, 0.5)';
    for (let i = 0; i < 20; i++) {
      const sx = ((i * 73 + t * 8) % pw);
      const sy = (i * 41) % ph;
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }

    // Drifting vector asteroids
    const drawRock = (cx, cy, r, rot) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.strokeStyle = '#c7c2b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        const rad = r * (i % 2 === 0 ? 1 : 0.78);
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };

    drawRock(pw * 0.24, ph * 0.34, 22, t * 0.6);
    drawRock(pw * 0.78, ph * 0.68, 26, -t * 0.45);
    drawRock(pw * 0.72, ph * 0.24, 13, t * 1.1);

    // Ship + laser
    const sx = pw * 0.5 + Math.sin(t * 1.2) * 14;
    const sy = ph * 0.55 + Math.cos(t * 1.4) * 10;
    const ang = -0.65 + Math.sin(t * 1.3) * 0.25;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang);
    ctx.strokeStyle = '#38d4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-10, -8);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, 8);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    const bt = (t * 220) % 110;
    ctx.fillStyle = '#ffb830';
    ctx.beginPath();
    ctx.arc(sx + Math.cos(ang) * (20 + bt), sy + Math.sin(ang) * (20 + bt), 2.5, 0, Math.PI * 2);
    ctx.fill();
  },

  create(ctx, hooks) {
    const fx = createEffects();
    const stars = createStarfield(W, H, 70);
    const keys = new Set();

    let mode = 'standard';
    let ship = null;
    let bullets = [];
    let enemyBullets = [];
    let asteroids = [];
    let ufo = null;
    let ufoTimer = 11;
    let score = 0;
    let lives = 3;
    let wave = 1;
    let fireCooldown = 0;
    let warpCooldown = 0;
    let waveBanner = 0;
    let alive = true;
    let elapsed = 0;

    function wrap(obj, margin = 0) {
      if (obj.x < -margin) obj.x = W + margin;
      else if (obj.x > W + margin) obj.x = -margin;
      if (obj.y < -margin) obj.y = H + margin;
      else if (obj.y > H + margin) obj.y = -margin;
    }

    function makeAsteroid(x, y, size = 3) {
      const radii = { 3: 36, 2: 21, 1: 11 };
      const r = radii[size];
      const speed = (4 - size) * 42 + Math.random() * 44 + wave * 6;
      const angle = Math.random() * Math.PI * 2;
      const verts = 9;
      const shape = [];
      for (let i = 0; i < verts; i++) {
        shape.push(0.74 + Math.random() * 0.34);
      }
      return {
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 1.9,
        size,
        r,
        shape
      };
    }

    function spawnWave() {
      const count = 4 + Math.min(wave, 6);
      for (let i = 0; i < count; i++) {
        let ax = Math.random() * W;
        let ay = Math.random() * H;
        if (Math.hypot(ax - ship.x, ay - ship.y) < 140) {
          ax = (ship.x + W * 0.5) % W;
          ay = (ship.y + H * 0.45) % H;
        }
        asteroids.push(makeAsteroid(ax, ay, 3));
      }
      waveBanner = 2.0;
      hooks.onExtra('WAVE', `${wave}`);
    }

    function resetShip() {
      ship = {
        x: W / 2,
        y: H / 2,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        invuln: 2.2,
        thrusting: false
      };
    }

    function start(selectedMode = 'standard') {
      mode = selectedMode || 'standard';
      fx.clear();
      keys.clear();
      bullets = [];
      enemyBullets = [];
      asteroids = [];
      ufo = null;
      ufoTimer = 10;
      score = 0;
      lives = 3;
      wave = 1;
      fireCooldown = 0;
      warpCooldown = 0;
      alive = true;
      elapsed = 0;
      resetShip();
      spawnWave();
      hooks.onScore(0);
      hooks.onExtra('WAVE', '1');
    }

    function loseLife() {
      if (ship.invuln > 0 || !alive) return;
      lives -= 1;
      fx.burst(ship.x, ship.y, '#38d4ff', 24, 210, 3.2, 0.65);
      fx.burst(ship.x, ship.y, '#ffb830', 12, 160, 2.8, 0.45);
      fx.shake(9, 0.28);
      fx.flash('#ff5151', 0.22);
      hooks.audio.explode();

      if (lives <= 0) {
        alive = false;
        hooks.onGameOver(score, { label: `WAVE ${wave}` });
      } else {
        resetShip();
      }
    }

    function triggerWarp() {
      if (!alive || warpCooldown > 0) return;
      fx.spark(ship.x, ship.y, '#38d4ff', 14, 180, 3);
      ship.x = 70 + Math.random() * (W - 140);
      ship.y = 70 + Math.random() * (H - 140);
      ship.vx *= 0.25;
      ship.vy *= 0.25;
      ship.invuln = Math.max(ship.invuln, 1.3);
      warpCooldown = 4.5;
      fx.spark(ship.x, ship.y, '#38ef9b', 16, 160, 3);
      hooks.audio.powerup();
    }

    function shoot() {
      if (fireCooldown > 0 || !alive) return;
      const speed = 520;
      const noseX = ship.x + Math.cos(ship.angle) * 16;
      const noseY = ship.y + Math.sin(ship.angle) * 16;
      bullets.push({
        x: noseX,
        y: noseY,
        vx: Math.cos(ship.angle) * speed + ship.vx * 0.25,
        vy: Math.sin(ship.angle) * speed + ship.vy * 0.25,
        life: 0.92
      });
      fireCooldown = mode === 'rapid' ? 0.095 : 0.175;
      hooks.audio.shoot();
    }

    return {
      start,
      update(dt) {
        elapsed += dt;
        fx.update(dt);
        stars.update(dt, 0.3, -0.15);
        if (!alive) return;

        if (waveBanner > 0) waveBanner -= dt;
        if (fireCooldown > 0) fireCooldown -= dt;
        if (warpCooldown > 0) warpCooldown = Math.max(0, warpCooldown - dt);
        if (ship.invuln > 0) ship.invuln = Math.max(0, ship.invuln - dt);

        // Controls
        if (keys.has('ArrowLeft') || keys.has('KeyA')) ship.angle -= 3.9 * dt;
        if (keys.has('ArrowRight') || keys.has('KeyD')) ship.angle += 3.9 * dt;

        ship.thrusting = keys.has('ArrowUp') || keys.has('KeyW');
        if (ship.thrusting) {
          ship.vx += Math.cos(ship.angle) * 285 * dt;
          ship.vy += Math.sin(ship.angle) * 285 * dt;
          const speed = Math.hypot(ship.vx, ship.vy);
          if (speed > 320) {
            ship.vx = (ship.vx / speed) * 320;
            ship.vy = (ship.vy / speed) * 320;
          }
        }

        if (keys.has('Space')) shoot();

        // Ship physics
        ship.vx *= Math.pow(0.55, dt);
        ship.vy *= Math.pow(0.55, dt);
        ship.x += ship.vx * dt;
        ship.y += ship.vy * dt;
        wrap(ship, 16);

        // Bullets
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.life -= dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          wrap(b, 4);
          if (b.life <= 0) bullets.splice(i, 1);
        }

        // Enemy bullets
        for (let i = enemyBullets.length - 1; i >= 0; i--) {
          const eb = enemyBullets[i];
          eb.life -= dt;
          eb.x += eb.vx * dt;
          eb.y += eb.vy * dt;
          if (eb.life <= 0) {
            enemyBullets.splice(i, 1);
            continue;
          }
          if (Math.hypot(eb.x - ship.x, eb.y - ship.y) < 14) {
            enemyBullets.splice(i, 1);
            loseLife();
          }
        }

        // UFO hunter
        if (!ufo) {
          ufoTimer -= dt;
          if (ufoTimer <= 0) {
            const fromLeft = Math.random() < 0.5;
            ufo = {
              x: fromLeft ? -24 : W + 24,
              y: 70 + Math.random() * (H - 140),
              vx: fromLeft ? 105 : -105,
              fireTimer: 1.5
            };
          }
        } else {
          ufo.x += ufo.vx * dt;
          ufo.y += Math.sin(elapsed * 2.8) * 34 * dt;
          ufo.fireTimer -= dt;
          if (ufo.fireTimer <= 0) {
            ufo.fireTimer = Math.max(1.0, 1.8 - wave * 0.08);
            const ang = Math.atan2(ship.y - ufo.y, ship.x - ufo.x) + (Math.random() - 0.5) * 0.35;
            enemyBullets.push({
              x: ufo.x,
              y: ufo.y,
              vx: Math.cos(ang) * 230,
              vy: Math.sin(ang) * 230,
              life: 2.2
            });
            hooks.audio.hit();
          }
          if (ufo.x < -40 || ufo.x > W + 40) {
            ufo = null;
            ufoTimer = 11 + Math.random() * 5;
          }
        }

        // Asteroids & collisions
        for (let i = asteroids.length - 1; i >= 0; i--) {
          const a = asteroids[i];
          a.x += a.vx * dt;
          a.y += a.vy * dt;
          a.rot += a.rotSpeed * dt;
          wrap(a, a.r);

          // Bullet hit asteroid
          let destroyed = false;
          for (let j = bullets.length - 1; j >= 0; j--) {
            const b = bullets[j];
            if (Math.hypot(b.x - a.x, b.y - a.y) < a.r + 3) {
              bullets.splice(j, 1);
              asteroids.splice(i, 1);
              destroyed = true;
              const pts = a.size === 3 ? 100 : a.size === 2 ? 200 : 350;
              score += pts;
              hooks.onScore(score);
              fx.burst(a.x, a.y, a.size === 1 ? '#ffb830' : '#f4efe6', 8 + a.size * 3, 140, 2.8, 0.42);
              fx.popup(a.x, a.y - 6, `+${pts}`, '#38d4ff', 11);
              fx.shake(a.size * 1.4, 0.1);
              hooks.audio.hit();

              if (a.size > 1) {
                asteroids.push(makeAsteroid(a.x, a.y, a.size - 1));
                asteroids.push(makeAsteroid(a.x, a.y, a.size - 1));
              }
              break;
            }
          }

          if (destroyed) continue;

          // Ship hit asteroid
          if (Math.hypot(ship.x - a.x, ship.y - a.y) < a.r + 10) {
            loseLife();
          }
        }

        // Bullet hit UFO
        if (ufo) {
          for (let j = bullets.length - 1; j >= 0; j--) {
            const b = bullets[j];
            if (Math.hypot(b.x - ufo.x, b.y - ufo.y) < 22) {
              bullets.splice(j, 1);
              score += 500;
              hooks.onScore(score);
              fx.burst(ufo.x, ufo.y, '#ff5151', 22, 190, 3.2, 0.55);
              fx.popup(ufo.x, ufo.y - 10, 'UFO +500', '#ffb830', 14);
              fx.shake(6, 0.16);
              hooks.audio.bonus();
              ufo = null;
              ufoTimer = 12;
              break;
            }
          }
        }

        // Next wave
        if (asteroids.length === 0) {
          wave += 1;
          score += 300;
          hooks.onScore(score);
          hooks.audio.levelUp();
          spawnWave();
        }
      },

      render() {
        ctx.save();
        ctx.fillStyle = '#090c11';
        ctx.fillRect(0, 0, W, H);
        fx.applyShake(ctx);
        stars.draw(ctx, '#f4efe6');

        // HUD Lives & Warp bar
        for (let i = 0; i < lives; i++) {
          ctx.save();
          ctx.translate(28 + i * 24, 24);
          ctx.rotate(-Math.PI / 2);
          ctx.strokeStyle = '#38d4ff';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(8, 0);
          ctx.lineTo(-6, -5);
          ctx.lineTo(-4, 0);
          ctx.lineTo(-6, 5);
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }

        const warpReady = 1 - warpCooldown / 4.5;
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = warpCooldown <= 0 ? '#38ef9b' : '#8e8a80';
        ctx.textAlign = 'right';
        ctx.fillText(warpCooldown <= 0 ? 'WARP READY' : 'RECHARGING', W - 20, 22);
        ctx.fillStyle = 'rgba(244,239,230,0.1)';
        ctx.fillRect(W - 104, 28, 84, 5);
        ctx.fillStyle = warpCooldown <= 0 ? '#38ef9b' : '#38d4ff';
        ctx.fillRect(W - 104, 28, 84 * warpReady, 5);

        // Wave banner
        if (waveBanner > 0) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, waveBanner);
          ctx.font = '700 26px "Silkscreen", monospace';
          ctx.fillStyle = '#f4efe6';
          ctx.textAlign = 'center';
          ctx.fillText(`WAVE ${wave}`, W / 2, H * 0.24);
          ctx.restore();
        }

        // Asteroids
        ctx.strokeStyle = '#e6e0d4';
        ctx.lineWidth = 2;
        for (const a of asteroids) {
          ctx.save();
          ctx.translate(a.x, a.y);
          ctx.rotate(a.rot);
          ctx.beginPath();
          const len = a.shape.length;
          for (let i = 0; i < len; i++) {
            const ang = (Math.PI * 2 * i) / len;
            const rad = a.r * a.shape[i];
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = '#14171d';
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // UFO Saucer
        if (ufo) {
          ctx.save();
          ctx.translate(ufo.x, ufo.y);
          ctx.strokeStyle = '#ff5151';
          ctx.fillStyle = '#240f12';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-20, 0);
          ctx.lineTo(-10, -7);
          ctx.lineTo(10, -7);
          ctx.lineTo(20, 0);
          ctx.lineTo(12, 7);
          ctx.lineTo(-12, 7);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, -7, 6, Math.PI, 0);
          ctx.stroke();
          ctx.restore();
        }

        // Ship
        if (alive && (ship.invuln <= 0 || Math.floor(elapsed * 16) % 2 === 0)) {
          ctx.save();
          ctx.translate(ship.x, ship.y);
          ctx.rotate(ship.angle);

          if (ship.invuln > 0) {
            ctx.strokeStyle = 'rgba(56, 239, 155, 0.5)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, 22, 0, Math.PI * 2);
            ctx.stroke();
          }

          if (ship.thrusting) {
            ctx.fillStyle = Math.random() > 0.4 ? '#ffb830' : '#ff5151';
            ctx.beginPath();
            ctx.moveTo(-8, -5);
            ctx.lineTo(-20 - Math.random() * 10, 0);
            ctx.lineTo(-8, 5);
            ctx.closePath();
            ctx.fill();
          }

          ctx.strokeStyle = '#38d4ff';
          ctx.fillStyle = '#0f222d';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(15, 0);
          ctx.lineTo(-11, -10);
          ctx.lineTo(-6, 0);
          ctx.lineTo(-11, 10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Bullets
        ctx.fillStyle = '#ffb830';
        for (const b of bullets) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Enemy bullets
        ctx.fillStyle = '#ff5151';
        for (const eb of enemyBullets) {
          ctx.beginPath();
          ctx.arc(eb.x, eb.y, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }

        fx.drawParticles(ctx);
        fx.drawPopups(ctx);
        fx.drawFlash(ctx, W, H);
        ctx.restore();
      },

      onKeyDown(code) {
        keys.add(code);
        if (code === 'ShiftLeft' || code === 'ShiftRight') {
          triggerWarp();
        }
      },

      onKeyUp(code) {
        keys.delete(code);
      }
    };
  }
};

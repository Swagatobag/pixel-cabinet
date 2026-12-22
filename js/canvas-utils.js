/**
 * Shared canvas utilities for HiDPI clarity, juicy particles, screen shake,
 * and floating arcade score popups.
 */

export function setupHiDPICanvas(canvas, logicalWidth, logicalHeight) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(logicalWidth * dpr);
  canvas.height = Math.round(logicalHeight * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

export function createEffects() {
  return {
    particles: [],
    popups: [],
    shakeTime: 0,
    shakePower: 0,
    flashAlpha: 0,
    flashColor: '#f4efe6',

    burst(x, y, color = '#ffb830', count = 12, speed = 170, size = 3.5, life = 0.52) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.55;
        const mag = speed * (0.4 + Math.random() * 0.85);
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag,
          color,
          size: size * (0.65 + Math.random() * 0.7),
          life,
          maxLife: life,
          gravity: 160
        });
      }
    },

    spark(x, y, color = '#38ef9b', count = 8, speed = 120, size = 2.5) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const mag = speed * (0.35 + Math.random() * 0.9);
        const life = 0.28 + Math.random() * 0.22;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag,
          color,
          size,
          life,
          maxLife: life,
          gravity: 0
        });
      }
    },

    popup(x, y, text, color = '#ffb830', size = 14) {
      this.popups.push({
        x,
        y,
        vy: -52,
        text: String(text),
        color,
        size,
        life: 0.75,
        maxLife: 0.75
      });
    },

    shake(power = 6, duration = 0.16) {
      this.shakePower = Math.max(this.shakePower, power);
      this.shakeTime = Math.max(this.shakeTime, duration);
    },

    flash(color = '#f4efe6', alpha = 0.22) {
      this.flashColor = color;
      this.flashAlpha = Math.max(this.flashAlpha, alpha);
    },

    clear() {
      this.particles.length = 0;
      this.popups.length = 0;
      this.shakeTime = 0;
      this.shakePower = 0;
      this.flashAlpha = 0;
    },

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
      }

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          this.popups.splice(i, 1);
          continue;
        }
        pop.y += pop.vy * dt;
        pop.vy *= 0.94;
      }

      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        if (this.shakeTime === 0) this.shakePower = 0;
      }

      if (this.flashAlpha > 0) {
        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
      }
    },

    applyShake(ctx) {
      if (this.shakeTime <= 0 || this.shakePower <= 0) return;
      const dx = (Math.random() * 2 - 1) * this.shakePower;
      const dy = (Math.random() * 2 - 1) * this.shakePower;
      ctx.translate(dx, dy);
    },

    drawParticles(ctx) {
      for (const p of this.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
        ctx.restore();
      }
    },

    drawPopups(ctx) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const pop of this.popups) {
        const alpha = Math.max(0, pop.life / pop.maxLife);
        ctx.globalAlpha = alpha;
        ctx.font = `700 ${pop.size}px "Silkscreen", "IBM Plex Mono", monospace`;
        ctx.fillStyle = '#0e0f12';
        ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.restore();
    },

    drawFlash(ctx, width, height) {
      if (this.flashAlpha <= 0.005) return;
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  };
}

export function createStarfield(width, height, count = 65) {
  const stars = [];
  for (let i = 0; i < count; i++) {
    const layer = (i % 3) + 1;
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      size: layer === 3 ? 2.1 : layer === 2 ? 1.5 : 1,
      speed: layer * 10 + Math.random() * 8,
      alpha: 0.28 + layer * 0.22 + Math.random() * 0.1
    });
  }
  return {
    update(dt, driftY = 1, driftX = 0) {
      for (const s of stars) {
        s.y += s.speed * driftY * dt;
        s.x += s.speed * driftX * dt;
        if (s.y > height + 4) s.y = -4;
        if (s.y < -4) s.y = height + 4;
        if (s.x > width + 4) s.x = -4;
        if (s.x < -4) s.x = width + 4;
      }
    },
    draw(ctx, color = '#f4efe6') {
      ctx.save();
      ctx.fillStyle = color;
      for (const s of stars) {
        ctx.globalAlpha = s.alpha;
        ctx.fillRect(s.x, s.y, s.size, s.size);
      }
      ctx.restore();
    }
  };
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function formatScore(num) {
  return Math.floor(Number(num) || 0).toLocaleString('en-US');
}

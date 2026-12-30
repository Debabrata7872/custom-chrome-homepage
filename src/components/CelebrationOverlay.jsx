import React, { useEffect, useRef, useState } from 'react';
import { Flame, Flower2, Heart, PartyPopper, Snowflake, Sparkles, Star, X } from 'lucide-react';
import { getOccasionAccentStyle, normalizeCelebrationEffect } from '../utils';

const DEFAULT_DURATION_MS = 7600;
const FADE_OUT_MS = 650;

const FIREWORK_PALETTES = [
  ['#fef08a', '#fbbf24', '#f59e0b'], // warm champagne gold
  ['#fbcfe8', '#f472b6', '#ec4899'], // sakura rose
  ['#bae6fd', '#60a5fa', '#818cf8'], // midnight sky
  ['#ddd6fe', '#a78bfa', '#f472b6'], // aurora violet
  ['#a7f3d0', '#34d399', '#fbbf24']  // emerald & gold
];

const CONFETTI_COLORS = [
  { front: '#f43f5e', back: '#be123c' },
  { front: '#fbbf24', back: '#b45309' },
  { front: '#34d399', back: '#047857' },
  { front: '#60a5fa', back: '#1d4ed8' },
  { front: '#c084fc', back: '#7e22ce' },
  { front: '#f472b6', back: '#be185d' },
  { front: '#fef3c7', back: '#d97706' }
];

function drawGlow(ctx, x, y, radius, color, alpha) {
  if (alpha <= 0.01 || radius <= 0.5) return;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawFourPointStar(ctx, x, y, r, color, alpha, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.12, -r * 0.12, r, 0);
  ctx.quadraticCurveTo(r * 0.12, r * 0.12, 0, r);
  ctx.quadraticCurveTo(-r * 0.12, r * 0.12, -r, 0);
  ctx.quadraticCurveTo(-r * 0.12, -r * 0.12, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSnowCrystal(ctx, x, y, r, rotation, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(0.8, r * 0.16);
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(-r * 0.25, -r * 0.78);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.25, -r * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeart(ctx, x, y, size, color, alpha, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(size * 0.55, -size * 0.25, size, size * 0.2, 0, size);
  ctx.bezierCurveTo(-size, size * 0.2, -size * 0.55, -size * 0.25, 0, size * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPetal(ctx, x, y, rx, ry, color, alpha, rotation, flip) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(1, Math.max(0.28, Math.abs(Math.cos(flip))));
  ctx.globalAlpha = alpha;
  const grad = ctx.createRadialGradient(-rx * 0.2, -ry * 0.2, 0, 0, 0, rx * 1.15);
  grad.addColorStop(0, '#fff1f2');
  grad.addColorStop(0.55, color);
  grad.addColorStop(1, color);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -ry);
  ctx.bezierCurveTo(rx * 1.1, -ry * 0.6, rx * 1.05, ry * 0.7, 0, ry);
  ctx.bezierCurveTo(-rx * 0.9, ry * 0.6, -rx * 1.05, -ry * 0.5, 0, -ry);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLantern(ctx, x, y, size, sway, flicker, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);

  // Soft warm sky halo
  drawGlow(ctx, 0, 0, size * 2.4, 'rgba(251,146,60,0.85)', alpha * (0.28 + flicker * 0.1));

  // Tapered paper body
  const grad = ctx.createLinearGradient(0, -size * 0.9, 0, size * 0.9);
  grad.addColorStop(0, 'rgba(254,215,170,0.92)');
  grad.addColorStop(0.45, 'rgba(251,146,60,0.92)');
  grad.addColorStop(1, 'rgba(194,65,12,0.94)');

  ctx.globalAlpha = alpha;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-size * 0.42, -size * 0.72);
  ctx.quadraticCurveTo(-size * 0.74, -size * 0.08, -size * 0.34, size * 0.68);
  ctx.lineTo(size * 0.34, size * 0.68);
  ctx.quadraticCurveTo(size * 0.74, -size * 0.08, size * 0.42, -size * 0.72);
  ctx.closePath();
  ctx.fill();

  // Inner glowing candle core
  drawGlow(ctx, 0, size * 0.25, size * 0.55, '#fef9c3', alpha * (0.65 + flicker * 0.25));

  // Rim line
  ctx.strokeStyle = 'rgba(124,45,18,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-size * 0.34, size * 0.68);
  ctx.lineTo(size * 0.34, size * 0.68);
  ctx.stroke();

  ctx.restore();
}

function createEffectRunner(effectId, getSize) {
  // ── 1. Fireworks: glowing rising trails, flash halos, dual-ring & willow bursts ──
  if (effectId === 'fireworks') {
    const rockets = [];
    const sparks = [];
    const flashes = [];
    let spawnTimer = 0;
    let nextDelay = 520;

    const launchRocket = (preferredSide = null) => {
      const { w, h } = getSize();
      const xRange =
        preferredSide === 'left'
          ? 0.14 + Math.random() * 0.22
          : preferredSide === 'right'
            ? 0.64 + Math.random() * 0.22
            : 0.16 + Math.random() * 0.68;
      const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
      const targetY = h * (0.16 + Math.random() * 0.28);
      const startY = h + 12;
      const distance = startY - targetY;
      const gravity = 0.11;
      const vy = -Math.sqrt(2 * gravity * distance) * (0.96 + Math.random() * 0.08);

      rockets.push({
        x: w * xRange,
        y: startY,
        vx: (Math.random() - 0.5) * 1.15,
        vy,
        gravity,
        targetY,
        palette,
        trail: []
      });
    };

    const explode = (rocket) => {
      const { palette } = rocket;
      const isWillow = Math.random() < 0.34;
      const isDualRing = !isWillow && Math.random() < 0.45;
      const count = isWillow ? 46 : 42 + Math.floor(Math.random() * 18);

      flashes.push({
        x: rocket.x,
        y: rocket.y,
        r: isWillow ? 110 : 88,
        alpha: 0.48,
        color: palette[0]
      });

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.12;
        const speed = isWillow
          ? 1.8 + Math.random() * 2.9
          : 2.2 + Math.random() * 3.8;
        sparks.push({
          x: rocket.x,
          y: rocket.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: isWillow ? 0.972 : 0.968,
          gravity: isWillow ? 0.072 : 0.052,
          alpha: 1,
          decay: isWillow ? 0.008 + Math.random() * 0.006 : 0.011 + Math.random() * 0.01,
          size: isWillow ? 1.8 + Math.random() * 1.4 : 1.6 + Math.random() * 1.8,
          color: i % 3 === 0 ? palette[0] : palette[1 + (i % 2)],
          twinkleSeed: Math.random() * Math.PI * 2,
          trail: []
        });
      }

      if (isDualRing) {
        const innerCount = 20;
        for (let i = 0; i < innerCount; i++) {
          const angle = (Math.PI * 2 * i) / innerCount + Math.random() * 0.08;
          const speed = 1.1 + Math.random() * 1.25;
          sparks.push({
            x: rocket.x,
            y: rocket.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            drag: 0.962,
            gravity: 0.04,
            alpha: 0.95,
            decay: 0.018 + Math.random() * 0.01,
            size: 1.5,
            color: '#fffbeb',
            twinkleSeed: Math.random() * Math.PI * 2,
            trail: []
          });
        }
      }
    };

    let secondLaunched = false;
    launchRocket('left');

    return (ctx, w, h, dt, elapsedMs, stopSpawning, envAlpha) => {
      const step = Math.min(dt, 40) / 16.67;
      ctx.clearRect(0, 0, w, h);

      if (!secondLaunched && !stopSpawning && elapsedMs >= 260) {
        secondLaunched = true;
        launchRocket('right');
      }

      spawnTimer += dt;
      if (!stopSpawning && spawnTimer >= nextDelay) {
        spawnTimer = 0;
        nextDelay = 620 + Math.random() * 480;
        launchRocket();
        if (elapsedMs < 3800 && Math.random() > 0.58) {
          launchRocket();
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Soft sky illumination halos
      for (let i = flashes.length - 1; i >= 0; i--) {
        const fl = flashes[i];
        drawGlow(ctx, fl.x, fl.y, fl.r, fl.color, fl.alpha * envAlpha);
        fl.r += 1.8 * step;
        fl.alpha -= 0.022 * step;
        if (fl.alpha <= 0.01) flashes.splice(i, 1);
      }

      // Rising rockets with glowing tails
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 10) r.trail.shift();

        r.x += r.vx * step;
        r.y += r.vy * step;
        r.vy += r.gravity * step;

        for (let t = 0; t < r.trail.length; t++) {
          const pt = r.trail[t];
          const progress = (t + 1) / r.trail.length;
          ctx.globalAlpha = progress * 0.55 * envAlpha;
          ctx.fillStyle = r.palette[0];
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 0.8 + progress * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }

        drawGlow(ctx, r.x, r.y, 12, r.palette[0], 0.55 * envAlpha);
        ctx.globalAlpha = 0.95 * envAlpha;
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.35) {
          explode(r);
          rockets.splice(i, 1);
        }
      }

      // Burst sparks with fading trails & gentle ember twinkle
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 6) s.trail.shift();

        const dragFactor = Math.pow(s.drag, step);
        s.vx *= dragFactor;
        s.vy = s.vy * dragFactor + s.gravity * step;
        s.x += s.vx * step;
        s.y += s.vy * step;
        s.alpha -= s.decay * step;

        if (s.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        const twinkle =
          s.alpha < 0.42
            ? 0.55 + 0.45 * Math.sin(elapsedMs * 0.028 + s.twinkleSeed)
            : 1;
        const finalAlpha = Math.max(0, s.alpha * twinkle * envAlpha);

        if (s.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(s.trail[0].x, s.trail[0].y);
          for (let t = 1; t < s.trail.length; t++) {
            ctx.lineTo(s.trail[t].x, s.trail[t].y);
          }
          ctx.lineTo(s.x, s.y);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.size * 0.9;
          ctx.lineCap = 'round';
          ctx.globalAlpha = finalAlpha * 0.55;
          ctx.stroke();
        }

        ctx.globalAlpha = finalAlpha;
        ctx.fillStyle = s.alpha > 0.72 ? '#fffdf5' : s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      ctx.globalAlpha = 1;
    };
  }

  // ── 2. Confetti: side cannon pop + 3D paper tumble, streamers & foil dots ──
  if (effectId === 'confetti') {
    const { w, h } = getSize();
    const shapes = ['rect', 'rect', 'ribbon', 'circle'];
    const pieces = [];

    const makePiece = (fromCannon = null) => {
      const palette = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      const shape = shapes[Math.floor(Math.random() * shapes.length)];
      const scale = 0.72 + Math.random() * 0.58;

      if (fromCannon === 'left' || fromCannon === 'right') {
        const isLeft = fromCannon === 'left';
        const angle = isLeft
          ? -(0.65 + Math.random() * 0.65)
          : -(Math.PI - (0.65 + Math.random() * 0.65));
        const power = 7.5 + Math.random() * 7.5;
        return {
          x: isLeft ? -8 : w + 8,
          y: h * (0.62 + Math.random() * 0.16),
          vx: Math.cos(angle) * power,
          vy: Math.sin(angle) * power,
          drag: 0.972,
          gravity: 0.13 + Math.random() * 0.06,
          sizeW: (shape === 'ribbon' ? 12 : 8) * scale,
          sizeH: (shape === 'ribbon' ? 3.5 : 6) * scale,
          shape,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.16,
          tilt: Math.random() * Math.PI * 2,
          tiltSpeed: 0.08 + Math.random() * 0.12,
          swayPhase: Math.random() * Math.PI * 2,
          color: palette,
          cannon: true
        };
      }

      return {
        x: Math.random() * w,
        y: -Math.random() * h * 0.7 - 20,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 1.5 + Math.random() * 2.2,
        drag: 0.992,
        gravity: 0.012,
        sizeW: (shape === 'ribbon' ? 13 : 8.5) * scale,
        sizeH: (shape === 'ribbon' ? 3.5 : 5.5) * scale,
        shape,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.1,
        tilt: Math.random() * Math.PI * 2,
        tiltSpeed: 0.05 + Math.random() * 0.09,
        swayPhase: Math.random() * Math.PI * 2,
        color: palette,
        cannon: false
      };
    };

    for (let i = 0; i < 36; i++) pieces.push(makePiece('left'));
    for (let i = 0; i < 36; i++) pieces.push(makePiece('right'));
    for (let i = 0; i < 72; i++) pieces.push(makePiece(null));

    return (ctx, width, height, dt, elapsedMs, stopSpawning, envAlpha) => {
      const step = Math.min(dt, 40) / 16.67;
      const wind = Math.sin(elapsedMs * 0.0012) * 0.45;
      ctx.clearRect(0, 0, width, height);

      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        p.swayPhase += 0.045 * step;
        p.tilt += p.tiltSpeed * step;
        p.rot += p.vRot * step;

        const dragFactor = Math.pow(p.drag, step);
        p.vx *= dragFactor;
        p.vy = Math.min(p.vy * dragFactor + p.gravity * step, p.cannon ? 4.2 : 3.6);
        p.x += (p.vx + Math.sin(p.swayPhase) * 0.85 + wind) * step;
        p.y += p.vy * step;

        if (p.y > height + 28) {
          if (stopSpawning || p.cannon) {
            pieces.splice(i, 1);
            continue;
          }
          const refreshed = makePiece(null);
          refreshed.y = -18;
          pieces[i] = refreshed;
          continue;
        }

        const flip = Math.cos(p.tilt);
        const faceColor = flip >= 0 ? p.color.front : p.color.back;
        const heightScale = Math.max(0.18, Math.abs(flip));

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = 0.92 * envAlpha;
        ctx.fillStyle = faceColor;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.sizeH * 0.55, p.sizeH * 0.55 * heightScale, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(
            -p.sizeW / 2,
            (-p.sizeH * heightScale) / 2,
            p.sizeW,
            p.sizeH * heightScale
          );
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };
  }

  // ── 3. Snowfall: 3-depth bokeh flakes, crystalline stars & gentle wind ──
  if (effectId === 'snowfall') {
    const { w, h } = getSize();
    const layers = [
      { count: 48, rMin: 1.0, rMax: 2.0, vyMin: 0.45, vyMax: 0.95, alphaMin: 0.25, alphaMax: 0.48, bokeh: false },
      { count: 38, rMin: 2.1, rMax: 3.8, vyMin: 0.85, vyMax: 1.6, alphaMin: 0.42, alphaMax: 0.72, bokeh: false },
      { count: 16, rMin: 5.5, rMax: 10.5, vyMin: 1.35, vyMax: 2.3, alphaMin: 0.16, alphaMax: 0.34, bokeh: true }
    ];

    const flakes = [];
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        flakes.push({
          x: Math.random() * w,
          y: Math.random() * h - h * 0.25,
          r: layer.rMin + Math.random() * (layer.rMax - layer.rMin),
          vy: layer.vyMin + Math.random() * (layer.vyMax - layer.vyMin),
          drift: 0.25 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 0.015,
          alpha: layer.alphaMin + Math.random() * (layer.alphaMax - layer.alphaMin),
          bokeh: layer.bokeh,
          isCrystal: !layer.bokeh && layer.rMin > 2 && Math.random() < 0.28
        });
      }
    }

    return (ctx, width, height, dt, elapsedMs, stopSpawning, envAlpha) => {
      const step = Math.min(dt, 40) / 16.67;
      const wind =
        Math.sin(elapsedMs * 0.0007) * 0.65 +
        Math.sin(elapsedMs * 0.0019) * 0.28;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.phase += 0.018 * step;
        f.rot += f.vRot * step;
        f.x += (wind * (0.45 + f.r * 0.12) + Math.sin(f.phase) * f.drift) * step;
        f.y += f.vy * step;

        if (f.x > width + 24) f.x = -24;
        if (f.x < -24) f.x = width + 24;
        if (f.y > height + 24) {
          if (stopSpawning) continue;
          f.y = -20;
          f.x = Math.random() * width;
        }

        const alpha = f.alpha * envAlpha;
        if (f.bokeh) {
          drawGlow(ctx, f.x, f.y, f.r, 'rgba(230,245,255,0.85)', alpha);
        } else if (f.isCrystal) {
          drawSnowCrystal(ctx, f.x, f.y, f.r * 1.45, f.rot, alpha * 0.9);
        } else {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };
  }

  // ── 4. Sky Lanterns: warm glowing paper lanterns rising softly ──
  if (effectId === 'lanterns') {
    const { w, h } = getSize();
    const lanterns = Array.from({ length: 24 }, (_, idx) => {
      const depth = 0.55 + Math.random() * 0.75;
      return {
        x: Math.random() * w,
        y: h * (0.35 + Math.random() * 0.95) + idx * 14,
        size: 13 * depth,
        vy: -(0.55 + Math.random() * 0.65) * depth,
        phase: Math.random() * Math.PI * 2,
        flickerPhase: Math.random() * Math.PI * 2,
        drift: 0.2 + Math.random() * 0.4,
        alpha: 0.55 + depth * 0.32
      };
    });

    return (ctx, width, height, dt, elapsedMs, stopSpawning, envAlpha) => {
      const step = Math.min(dt, 40) / 16.67;
      const breeze = Math.sin(elapsedMs * 0.0008) * 0.35;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < lanterns.length; i++) {
        const l = lanterns[i];
        l.phase += 0.015 * step;
        l.flickerPhase += 0.14 * step;
        l.x += (breeze + Math.sin(l.phase) * l.drift) * step;
        l.y += l.vy * step;

        if (l.y < -l.size * 3.2) {
          if (stopSpawning) continue;
          l.y = height + l.size * 2.5;
          l.x = Math.random() * width;
        }

        const flicker = 0.5 + 0.5 * Math.sin(l.flickerPhase);
        const sway = Math.sin(l.phase) * 0.08;
        drawLantern(ctx, l.x, l.y, l.size, sway, flicker, l.alpha * envAlpha);
      }
      ctx.globalAlpha = 1;
    };
  }

  // ── 5. Flower Petals: tumbling blossom petals drifting on warm wind ──
  if (effectId === 'petals') {
    const { w, h } = getSize();
    const petalPalette = ['#fda4af', '#fbcfe8', '#f9a8d4', '#fecdd3', '#fed7aa'];
    const petals = Array.from({ length: 68 }, () => ({
      x: Math.random() * w,
      y: -Math.random() * h * 0.9 - 15,
      rx: 6 + Math.random() * 5,
      ry: 4 + Math.random() * 3.5,
      vx: 0.45 + Math.random() * 0.9,
      vy: 0.9 + Math.random() * 1.45,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.035,
      flip: Math.random() * Math.PI * 2,
      vFlip: 0.025 + Math.random() * 0.04,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.65 + Math.random() * 0.3,
      color: petalPalette[Math.floor(Math.random() * petalPalette.length)]
    }));

    return (ctx, width, height, dt, elapsedMs, stopSpawning, envAlpha) => {
      const step = Math.min(dt, 40) / 16.67;
      const wind = Math.sin(elapsedMs * 0.001) * 0.75 + 0.35;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.phase += 0.022 * step;
        p.rot += p.vRot * step;
        p.flip += p.vFlip * step;
        p.x += (p.vx * 0.45 + wind * 0.8 + Math.sin(p.phase) * 0.75) * step;
        p.y += p.vy * step;

        if (p.x > width + 30) p.x = -30;
        if (p.y > height + 24) {
          if (stopSpawning) continue;
          p.y = -20;
          p.x = Math.random() * width;
        }

        drawPetal(ctx, p.x, p.y, p.rx, p.ry, p.color, p.alpha * envAlpha, p.rot, p.flip);
      }
      ctx.globalAlpha = 1;
    };
  }

  // ── 6. Balloons: glossy floating celebration balloons with swaying strings ──
  if (effectId === 'balloons') {
    const { w, h } = getSize();
    const balloonColors = [
      { main: '#f43f5e', light: '#fda4af' },
      { main: '#3b82f6', light: '#93c5fd' },
      { main: '#f59e0b', light: '#fde68a' },
      { main: '#a855f7', light: '#d8b4fe' },
      { main: '#10b981', light: '#6ee7b7' },
      { main: '#ec4899', light: '#f9a8d4' }
    ];
    const balloons = Array.from({ length: 22 }, (_, i) => {
      const palette = balloonColors[i % balloonColors.length];
      const scale = 0.75 + Math.random() * 0.55;
      return {
        x: w * (0.06 + Math.random() * 0.88),
        y: h + 60 + Math.random() * h * 0.85,
        rx: 18 * scale,
        ry: 22 * scale,
        vy: -(1.05 + Math.random() * 0.95) * scale,
        phase: Math.random() * Math.PI * 2,
        drift: 0.35 + Math.random() * 0.5,
        color: palette,
        alpha: 0.78 + Math.random() * 0.16
      };
    });

    return (ctx, width, height, dt, _elapsedMs, stopSpawning, envAlpha) => {
      const step = Math.min(dt, 40) / 16.67;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < balloons.length; i++) {
        const b = balloons[i];
        b.phase += 0.025 * step;
        b.x += Math.sin(b.phase) * b.drift * step;
        b.y += b.vy * step;

        if (b.y < -b.ry * 4.5) {
          if (stopSpawning) continue;
          b.y = height + b.ry * 2.8;
          b.x = Math.random() * width;
        }

        const alpha = b.alpha * envAlpha;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.sin(b.phase) * 0.06);
        ctx.globalAlpha = alpha;

        // Swaying string
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, b.ry);
        ctx.quadraticCurveTo(Math.sin(b.phase * 1.3) * 8, b.ry + 24, Math.sin(b.phase) * 5, b.ry + 46);
        ctx.stroke();

        // Balloon body with specular gradient
        const grad = ctx.createRadialGradient(-b.rx * 0.35, -b.ry * 0.38, b.rx * 0.1, 0, 0, b.ry * 1.1);
        grad.addColorStop(0, b.color.light);
        grad.addColorStop(0.55, b.color.main);
        grad.addColorStop(1, b.color.main);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 0, b.rx, b.ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Glossy highlight
        ctx.globalAlpha = alpha * 0.45;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(-b.rx * 0.34, -b.ry * 0.34, b.rx * 0.18, b.ry * 0.28, -0.45, 0, Math.PI * 2);
        ctx.fill();

        // Knot
        ctx.globalAlpha = alpha;
        ctx.fillStyle = b.color.main;
        ctx.beginPath();
        ctx.moveTo(-3, b.ry + 1);
        ctx.lineTo(3, b.ry + 1);
        ctx.lineTo(0, b.ry - 3);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };
  }

  // ── 7. Floating Hearts: luminous delicate hearts rising with soft halos ──
  if (effectId === 'hearts') {
    const { w, h } = getSize();
    const heartColors = ['#fb7185', '#f472b6', '#fda4af', '#f43f5e', '#fbcfe8'];
    const hearts = Array.from({ length: 42 }, () => {
      const size = 9 + Math.random() * 14;
      return {
        x: Math.random() * w,
        y: h + Math.random() * h * 0.75,
        size,
        vy: -(0.75 + Math.random() * 1.1),
        phase: Math.random() * Math.PI * 2,
        drift: 0.35 + Math.random() * 0.65,
        rot: (Math.random() - 0.5) * 0.28,
        alpha: 0.45 + Math.random() * 0.45,
        color: heartColors[Math.floor(Math.random() * heartColors.length)]
      };
    });

    return (ctx, width, height, dt, _elapsedMs, stopSpawning, envAlpha) => {
      const step = Math.min(dt, 40) / 16.67;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < hearts.length; i++) {
        const ht = hearts[i];
        ht.phase += 0.025 * step;
        ht.x += Math.sin(ht.phase) * ht.drift * step;
        ht.y += ht.vy * step;

        if (ht.y < -ht.size * 2.5) {
          if (stopSpawning) continue;
          ht.y = height + ht.size * 1.8;
          ht.x = Math.random() * width;
        }

        const pulse = 0.85 + 0.15 * Math.sin(ht.phase * 1.6);
        const alpha = ht.alpha * envAlpha;
        drawGlow(ctx, ht.x, ht.y + ht.size * 0.4, ht.size * 1.8, ht.color, alpha * 0.24);
        drawHeart(ctx, ht.x, ht.y, ht.size * pulse, ht.color, alpha, ht.rot + Math.sin(ht.phase) * 0.08);
      }
      ctx.globalAlpha = 1;
    };
  }

  // ── 8. Shooting Stars: diagonal meteors with tapered tails & soft stardust ──
  if (effectId === 'shooting_stars') {
    const { w, h } = getSize();
    const stardust = Array.from({ length: 60 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h * 0.82,
      r: 0.9 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      speed: 0.02 + Math.random() * 0.04
    }));
    const meteors = [];
    let spawnTimer = 0;
    let nextDelay = 380;

    const spawnMeteor = () => {
      const size = getSize();
      const angle = 0.48 + Math.random() * 0.22; // ~28-40° diagonal down-right
      const speed = 11 + Math.random() * 7;
      meteors.push({
        x: size.w * (Math.random() * 0.65 - 0.05),
        y: size.h * (Math.random() * 0.42 - 0.08),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        length: 95 + Math.random() * 90,
        alpha: 1,
        decay: 0.011 + Math.random() * 0.008,
        color: Math.random() < 0.35 ? '#bae6fd' : '#fef3c7'
      });
    };

    spawnMeteor();

    return (ctx, width, height, dt, _elapsedMs, stopSpawning, envAlpha) => {
      const step = Math.min(dt, 40) / 16.67;
      ctx.clearRect(0, 0, width, height);

      spawnTimer += dt;
      if (!stopSpawning && spawnTimer >= nextDelay) {
        spawnTimer = 0;
        nextDelay = 520 + Math.random() * 580;
        spawnMeteor();
        if (Math.random() < 0.35) spawnMeteor();
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Soft twinkling background stardust
      for (let i = 0; i < stardust.length; i++) {
        const st = stardust[i];
        st.phase += st.speed * step;
        const alpha = (0.2 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(st.phase), 2)) * envAlpha;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Luminous streaking meteors
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.x += m.vx * step;
        m.y += m.vy * step;
        m.alpha -= m.decay * step;

        if (m.alpha <= 0.02 || m.x > width + 220 || m.y > height + 220) {
          meteors.splice(i, 1);
          continue;
        }

        const mag = Math.hypot(m.vx, m.vy) || 1;
        const tailX = m.x - (m.vx / mag) * m.length;
        const tailY = m.y - (m.vy / mag) * m.length;
        const grad = ctx.createLinearGradient(tailX, tailY, m.x, m.y);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.65, m.color);
        grad.addColorStop(1, '#ffffff');

        ctx.globalAlpha = m.alpha * envAlpha;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();

        drawGlow(ctx, m.x, m.y, 16, m.color, m.alpha * 0.65 * envAlpha);
        drawFourPointStar(ctx, m.x, m.y, 5.5, '#ffffff', m.alpha * envAlpha, 0);
      }

      ctx.restore();
      ctx.globalAlpha = 1;
    };
  }

  // ── 9. Sparkles: warm luminous ambient dust & pulsing star glints ──
  const { w, h } = getSize();
  const colors = ['#fef3c7', '#fde68a', '#fbbf24', '#f5d0fe', '#e0f2fe'];
  const glints = Array.from({ length: 78 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: 2.2 + Math.random() * 5.2,
    vy: -(0.22 + Math.random() * 0.65),
    driftPhase: Math.random() * Math.PI * 2,
    driftAmp: 0.25 + Math.random() * 0.55,
    phase: Math.random() * Math.PI * 2,
    speed: 0.025 + Math.random() * 0.045,
    rot: Math.random() * Math.PI,
    vRot: (Math.random() - 0.5) * 0.02,
    isStar: Math.random() < 0.55,
    color: colors[Math.floor(Math.random() * colors.length)]
  }));

  return (ctx, width, height, dt, _elapsedMs, stopSpawning, envAlpha) => {
    const step = Math.min(dt, 40) / 16.67;
    ctx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < glints.length; i++) {
      const g = glints[i];
      g.phase += g.speed * step;
      g.driftPhase += 0.018 * step;
      g.rot += g.vRot * step;
      g.x += Math.sin(g.driftPhase) * g.driftAmp * step;
      g.y += g.vy * step;

      if (g.y < -18) {
        if (stopSpawning) continue;
        g.y = height + 18;
        g.x = Math.random() * width;
      }

      const breath = Math.pow(0.5 + 0.5 * Math.sin(g.phase), 2);
      const alpha = (0.14 + 0.86 * breath) * envAlpha;

      drawGlow(ctx, g.x, g.y, g.r * 3.4, g.color, alpha * 0.34);
      if (g.isStar) {
        drawFourPointStar(ctx, g.x, g.y, g.r * (0.75 + 0.45 * breath), g.color, alpha, g.rot);
      } else {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = g.color;
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
    ctx.globalAlpha = 1;
  };
}

function getBannerStyle(effectId, accentId) {
  const customAccent = accentId && accentId !== 'none' ? getOccasionAccentStyle(accentId) : null;

  if (effectId === 'snowfall') {
    return {
      icon: Snowflake,
      eyebrow: "Season's Greetings",
      gradient: 'from-cyan-200 via-white to-sky-300',
      orb: 'from-cyan-400/35 to-blue-500/35',
      orbIcon: 'text-cyan-100',
      border: customAccent?.pillBorder || 'rgba(125,211,252,0.34)',
      glow: '0 24px 70px rgba(8,47,73,0.55), 0 0 42px rgba(56,189,248,0.18)',
      bar: 'linear-gradient(90deg, #67e8f9, #60a5fa)',
      tint: 'rgba(14,116,144,0.24)'
    };
  }
  if (effectId === 'confetti') {
    return {
      icon: PartyPopper,
      eyebrow: 'Time to Celebrate',
      gradient: 'from-pink-200 via-amber-100 to-purple-200',
      orb: 'from-pink-500/35 via-amber-400/30 to-purple-500/35',
      orbIcon: 'text-amber-100',
      border: customAccent?.pillBorder || 'rgba(244,114,182,0.34)',
      glow: '0 24px 70px rgba(46,16,101,0.55), 0 0 42px rgba(244,114,182,0.18)',
      bar: 'linear-gradient(90deg, #f472b6, #fbbf24, #a78bfa)',
      tint: 'rgba(157,23,77,0.22)'
    };
  }
  if (effectId === 'fireworks') {
    return {
      icon: Sparkles,
      eyebrow: 'Special Celebration',
      gradient: 'from-amber-200 via-yellow-100 to-pink-200',
      orb: 'from-amber-400/38 via-orange-400/32 to-pink-500/35',
      orbIcon: 'text-amber-100',
      border: customAccent?.pillBorder || 'rgba(251,191,36,0.36)',
      glow: '0 24px 70px rgba(24,14,8,0.62), 0 0 44px rgba(251,191,36,0.18)',
      bar: 'linear-gradient(90deg, #fde68a, #fb923c, #f472b6)',
      tint: 'rgba(180,83,9,0.22)'
    };
  }
  if (effectId === 'lanterns') {
    return {
      icon: Flame,
      eyebrow: 'Festival of Lights',
      gradient: 'from-amber-200 via-yellow-100 to-orange-300',
      orb: 'from-amber-400/40 to-orange-500/35',
      orbIcon: 'text-amber-100',
      border: customAccent?.pillBorder || 'rgba(251,146,60,0.38)',
      glow: '0 24px 70px rgba(45,18,6,0.62), 0 0 44px rgba(251,146,60,0.2)',
      bar: 'linear-gradient(90deg, #fef08a, #fb923c, #ea580c)',
      tint: 'rgba(194,65,12,0.24)'
    };
  }
  if (effectId === 'petals') {
    return {
      icon: Flower2,
      eyebrow: 'With Warmth',
      gradient: 'from-rose-200 via-pink-100 to-amber-100',
      orb: 'from-rose-400/35 to-pink-400/30',
      orbIcon: 'text-rose-100',
      border: customAccent?.pillBorder || 'rgba(253,164,175,0.36)',
      glow: '0 24px 70px rgba(56,16,32,0.55), 0 0 40px rgba(244,114,182,0.18)',
      bar: 'linear-gradient(90deg, #fda4af, #f9a8d4, #fed7aa)',
      tint: 'rgba(190,24,93,0.2)'
    };
  }
  if (effectId === 'balloons') {
    return {
      icon: PartyPopper,
      eyebrow: 'Happy Celebration',
      gradient: 'from-sky-200 via-amber-100 to-pink-200',
      orb: 'from-blue-400/35 via-amber-400/30 to-pink-400/35',
      orbIcon: 'text-amber-100',
      border: customAccent?.pillBorder || 'rgba(147,197,253,0.36)',
      glow: '0 24px 70px rgba(15,23,42,0.58), 0 0 40px rgba(96,165,250,0.2)',
      bar: 'linear-gradient(90deg, #60a5fa, #fbbf24, #f472b6)',
      tint: 'rgba(29,78,216,0.2)'
    };
  }
  if (effectId === 'hearts') {
    return {
      icon: Heart,
      eyebrow: 'Made With Love',
      gradient: 'from-rose-200 via-pink-100 to-fuchsia-200',
      orb: 'from-rose-500/38 to-pink-500/32',
      orbIcon: 'text-rose-100',
      border: customAccent?.pillBorder || 'rgba(251,113,133,0.38)',
      glow: '0 24px 70px rgba(60,12,30,0.58), 0 0 42px rgba(244,63,94,0.2)',
      bar: 'linear-gradient(90deg, #fb7185, #f472b6, #e879f9)',
      tint: 'rgba(190,18,60,0.22)'
    };
  }
  if (effectId === 'shooting_stars') {
    return {
      icon: Star,
      eyebrow: 'Make a Wish',
      gradient: 'from-sky-100 via-white to-amber-200',
      orb: 'from-sky-400/30 via-indigo-400/30 to-amber-300/30',
      orbIcon: 'text-sky-100',
      border: customAccent?.pillBorder || 'rgba(186,230,253,0.34)',
      glow: '0 24px 70px rgba(10,16,38,0.65), 0 0 42px rgba(125,211,252,0.18)',
      bar: 'linear-gradient(90deg, #bae6fd, #fef3c7, #c4b5fd)',
      tint: 'rgba(30,58,138,0.24)'
    };
  }
  return {
    icon: Sparkles,
    eyebrow: 'Warm Wishes',
    gradient: 'from-amber-100 via-white to-purple-200',
    orb: 'from-purple-400/35 to-amber-300/30',
    orbIcon: 'text-amber-100',
    border: customAccent?.pillBorder || 'rgba(216,180,254,0.32)',
    glow: '0 24px 70px rgba(24,16,42,0.58), 0 0 38px rgba(192,132,252,0.18)',
    bar: 'linear-gradient(90deg, #fde68a, #c084fc)',
    tint: 'rgba(107,33,168,0.22)'
  };
}

const CelebrationOverlay = ({ item, onClose, durationMs = DEFAULT_DURATION_MS }) => {
  const canvasRef = useRef(null);
  const manualCloseTimerRef = useRef(null);
  const [leavingItem, setLeavingItem] = useState(null);
  const isLeaving = Boolean(item && leavingItem === item);

  useEffect(() => {
    if (!item) return undefined;

    const fadeTimer = setTimeout(() => {
      setLeavingItem(item);
    }, Math.max(1200, durationMs - FADE_OUT_MS));
    const closeTimer = setTimeout(() => {
      onClose?.();
    }, durationMs);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLeavingItem(item);
        clearTimeout(manualCloseTimerRef.current);
        manualCloseTimerRef.current = setTimeout(() => onClose?.(), 280);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(closeTimer);
      clearTimeout(manualCloseTimerRef.current);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [item, durationMs, onClose]);

  useEffect(() => {
    if (!item) return undefined;
    const effectId = normalizeCelebrationEffect(item.effect);
    if (effectId === 'none') return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const getSize = () => ({ w: window.innerWidth, h: window.innerHeight });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { w, h } = getSize();
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const drawFrame = createEffectRunner(effectId, getSize);
    const startTime = performance.now();
    let lastTime = startTime;
    let rafId = 0;

    const render = (now) => {
      const dt = now - lastTime;
      const elapsedMs = now - startTime;
      lastTime = now;
      const { w, h } = getSize();
      const stopSpawning = elapsedMs > durationMs - 2200;

      // Smooth fade-in (first 550ms) and gentle dissolve out (last 1100ms)
      const fadeIn = Math.min(1, elapsedMs / 550);
      const remaining = durationMs - elapsedMs;
      const fadeOut = remaining < 1100 ? Math.max(0, remaining / 1100) : 1;
      const envAlpha = fadeIn * fadeOut;

      drawFrame(ctx, w, h, dt, elapsedMs, stopSpawning, envAlpha);
      if (elapsedMs < durationMs + 100) {
        rafId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    };
  }, [item, durationMs]);

  if (!item) return null;

  const effectId = normalizeCelebrationEffect(item.effect);
  const style = getBannerStyle(effectId, item.accent);
  const Icon = style.icon;

  return (
    <div
      className={`fixed inset-0 z-[120] pointer-events-none transition-all duration-500 ${
        isLeaving ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <style>{`
        @keyframes celebration-card-in {
          0% { opacity: 0; transform: translate(-50%, -18px) scale(0.95); filter: blur(6px); }
          100% { opacity: 1; transform: translate(-50%, 0) scale(1); filter: blur(0); }
        }
        @keyframes celebration-shimmer {
          0% { transform: translateX(-120%) skewX(-18deg); opacity: 0; }
          35% { opacity: 0.45; }
          100% { transform: translateX(260%) skewX(-18deg); opacity: 0; }
        }
        @keyframes celebration-progress {
          from { transform: scaleX(1); }
          to { transform: scaleX(0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .celebration-motion-el { animation: none !important; transition: opacity 250ms ease !important; }
        }
      `}</style>

      {effectId !== 'none' && (
        <canvas ref={canvasRef} className="fixed inset-0 w-full h-full pointer-events-none" />
      )}

      <div
        className={`fixed top-10 sm:top-14 left-1/2 w-[calc(100vw-2rem)] max-w-lg pointer-events-auto transition-all duration-500 ${
          isLeaving ? 'opacity-0 -translate-x-1/2 -translate-y-3 scale-95' : ''
        }`}
        style={
          !isLeaving
            ? {
                transform: 'translate(-50%, 0)',
                animation: 'celebration-card-in 520ms cubic-bezier(0.22, 1, 0.36, 1) both'
              }
            : undefined
        }
      >
        <div
          className="relative overflow-hidden rounded-[26px] px-5 py-4 sm:px-6 sm:py-5 backdrop-blur-2xl"
          style={{
            background: `linear-gradient(145deg, ${style.tint}, rgba(14,14,18,0.82) 55%, rgba(10,10,14,0.88))`,
            border: `1px solid ${style.border}`,
            boxShadow: `${style.glow}, inset 0 1px 0 rgba(255,255,255,0.18)`
          }}
        >
          {/* Subtle one-shot glass shimmer sweep */}
          <div
            aria-hidden="true"
            className="celebration-motion-el pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent"
            style={{ animation: 'celebration-shimmer 1600ms ease-out 260ms 1 both' }}
          />

          <button
            type="button"
            onClick={() => {
              setLeavingItem(item);
              clearTimeout(manualCloseTimerRef.current);
              manualCloseTimerRef.current = setTimeout(() => onClose?.(), 280);
            }}
            aria-label="Close wish"
            className="absolute top-3.5 right-3.5 w-7 h-7 rounded-full bg-white/8 hover:bg-white/16 border border-white/10 text-white/55 hover:text-white flex items-center justify-center transition cursor-pointer z-10"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          <div className="relative flex items-center gap-4 pr-7">
            {/* Soft radiant emblem */}
            <div className="relative shrink-0">
              <div
                aria-hidden="true"
                className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${style.orb} blur-md opacity-80`}
              />
              <div
                className={`relative w-12 h-12 rounded-2xl bg-gradient-to-br ${style.orb} border border-white/20 flex items-center justify-center shadow-inner`}
              >
                <Icon className={`w-5 h-5 sm:w-6 sm:h-6 ${style.orbIcon}`} />
              </div>
            </div>

            <div className="min-w-0 text-left">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/45 mb-0.5">
                {style.eyebrow}
              </p>
              <h3
                className={`text-lg sm:text-xl font-bold tracking-tight bg-gradient-to-r ${style.gradient} bg-clip-text text-transparent leading-snug`}
              >
                {item.title}
              </h3>
              {item.message && (
                <p className="text-xs sm:text-sm text-white/75 leading-relaxed mt-1">
                  {item.message}
                </p>
              )}
            </div>
          </div>

          {/* Hairline auto-dismiss progress bar */}
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/8 overflow-hidden">
            <div
              className="h-full origin-left"
              style={{
                background: style.bar,
                animation: `celebration-progress ${durationMs}ms linear forwards`
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default CelebrationOverlay;

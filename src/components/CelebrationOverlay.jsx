import React, { useEffect, useRef, useState } from 'react';
import { PartyPopper, Snowflake, Sparkles, X } from 'lucide-react';
import { normalizeCelebrationEffect } from '../utils';

const DEFAULT_DURATION_MS = 6800;
const FADE_OUT_MS = 450;

const FIREWORK_COLORS = ['#fbbf24', '#f472b6', '#60a5fa', '#a78bfa', '#34d399', '#fb7185'];
const CONFETTI_COLORS = ['#f43f5e', '#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#eab308', '#ec4899'];

function createEffectRunner(effectId, getSize) {
  if (effectId === 'fireworks') {
    const rockets = [];
    const sparks = [];
    let spawnTimer = 0;

    const launchRocket = () => {
      const { w, h } = getSize();
      rockets.push({
        x: w * (0.14 + Math.random() * 0.72),
        y: h + 10,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -(Math.random() * 4 + 8.5),
        targetY: h * (0.16 + Math.random() * 0.34),
        color: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)]
      });
    };

    const explode = (rocket) => {
      const count = 38 + Math.floor(Math.random() * 20);
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = 1.4 + Math.random() * 4.4;
        sparks.push({
          x: rocket.x,
          y: rocket.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.012 + Math.random() * 0.014,
          size: 1.5 + Math.random() * 2.2,
          color: rocket.color
        });
      }
    };

    launchRocket();
    launchRocket();

    return (ctx, w, h, dt, elapsedMs, stopSpawning) => {
      ctx.clearRect(0, 0, w, h);
      spawnTimer += dt;
      if (!stopSpawning && spawnTimer > 620) {
        spawnTimer = 0;
        launchRocket();
        if (elapsedMs < 3500 && Math.random() > 0.45) launchRocket();
      }

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.08;

        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = r.color;
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.5) {
          explode(r);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.982;
        s.vy = s.vy * 0.982 + 0.055;
        s.alpha -= s.decay;

        if (s.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = s.alpha;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
  }

  if (effectId === 'confetti') {
    const { w, h } = getSize();
    const pieces = Array.from({ length: 110 }, () => ({
      x: Math.random() * w,
      y: -Math.random() * h * 0.8 - 10,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      vx: (Math.random() - 0.5) * 1.8,
      vy: 2 + Math.random() * 3.1,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.16,
      swayPhase: Math.random() * Math.PI * 2,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]
    }));

    return (ctx, width, height, _dt, _elapsedMs, stopSpawning) => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        p.swayPhase += 0.04;
        p.x += p.vx + Math.sin(p.swayPhase) * 0.9;
        p.y += p.vy;
        p.rot += p.vRot;

        if (p.y > height + 20) {
          if (stopSpawning) continue;
          p.y = -16;
          p.x = Math.random() * width;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = stopSpawning ? Math.max(0, 1 - Math.max(0, p.y - height * 0.8) / 140) : 0.92;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };
  }

  if (effectId === 'snowfall') {
    const { w, h } = getSize();
    const flakes = Array.from({ length: 95 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h - h * 0.2,
      r: 1.4 + Math.random() * 3.6,
      vy: 0.7 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.6,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.55
    }));

    return (ctx, width, height, _dt, _elapsedMs, stopSpawning) => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.phase += 0.02;
        f.x += f.vx + Math.sin(f.phase) * 0.5;
        f.y += f.vy;

        if (f.y > height + 10) {
          if (stopSpawning) continue;
          f.y = -10;
          f.x = Math.random() * width;
        }

        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
  }

  // sparkles (default warm golden glints)
  const { w, h } = getSize();
  const glints = Array.from({ length: 65 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: 2 + Math.random() * 4,
    vy: -(0.25 + Math.random() * 0.7),
    phase: Math.random() * Math.PI * 2,
    speed: 0.03 + Math.random() * 0.05,
    color: ['#fde68a', '#fef3c7', '#fbbf24', '#c4b5fd'][Math.floor(Math.random() * 4)]
  }));

  return (ctx, width, height, _dt, _elapsedMs, stopSpawning) => {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < glints.length; i++) {
      const g = glints[i];
      g.phase += g.speed;
      g.y += g.vy;
      if (g.y < -10) {
        if (stopSpawning) continue;
        g.y = height + 10;
        g.x = Math.random() * width;
      }

      const pulse = 0.25 + 0.75 * Math.abs(Math.sin(g.phase));
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.moveTo(0, -g.r);
      ctx.lineTo(g.r * 0.28, -g.r * 0.28);
      ctx.lineTo(g.r, 0);
      ctx.lineTo(g.r * 0.28, g.r * 0.28);
      ctx.lineTo(0, g.r);
      ctx.lineTo(-g.r * 0.28, g.r * 0.28);
      ctx.lineTo(-g.r, 0);
      ctx.lineTo(-g.r * 0.28, -g.r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  };
}

function getBannerStyle(effectId) {
  if (effectId === 'snowfall') {
    return {
      icon: Snowflake,
      accent: 'from-cyan-400 to-blue-400',
      border: 'border-cyan-300/35',
      glow: 'shadow-cyan-500/20'
    };
  }
  if (effectId === 'confetti') {
    return {
      icon: PartyPopper,
      accent: 'from-pink-400 via-amber-300 to-purple-400',
      border: 'border-pink-300/35',
      glow: 'shadow-pink-500/20'
    };
  }
  if (effectId === 'fireworks') {
    return {
      icon: Sparkles,
      accent: 'from-amber-300 via-orange-400 to-pink-400',
      border: 'border-amber-300/35',
      glow: 'shadow-amber-500/25'
    };
  }
  return {
    icon: Sparkles,
    accent: 'from-purple-300 to-amber-300',
    border: 'border-purple-300/35',
    glow: 'shadow-purple-500/20'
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
        manualCloseTimerRef.current = setTimeout(() => onClose?.(), 180);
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
      const stopSpawning = elapsedMs > durationMs - 2000;

      drawFrame(ctx, w, h, dt, elapsedMs, stopSpawning);
      if (elapsedMs < durationMs + 200) {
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
  const style = getBannerStyle(effectId);
  const Icon = style.icon;

  return (
    <div
      className={`fixed inset-0 z-[120] pointer-events-none transition-opacity duration-500 ${
        isLeaving ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {effectId !== 'none' && (
        <canvas ref={canvasRef} className="fixed inset-0 w-full h-full pointer-events-none" />
      )}

      <div className="fixed top-12 sm:top-14 left-1/2 -translate-x-1/2 w-[calc(100vw-2rem)] max-w-md pointer-events-auto">
        <div
          className={`relative bg-[#101014]/88 backdrop-blur-2xl border ${style.border} rounded-3xl px-5 py-4 shadow-2xl ${style.glow} animate-in fade-in slide-in-from-top-4 duration-500`}
        >
          <button
            type="button"
            onClick={() => {
              setLeavingItem(item);
              clearTimeout(manualCloseTimerRef.current);
              manualCloseTimerRef.current = setTimeout(() => onClose?.(), 180);
            }}
            aria-label="Close wish"
            className="absolute top-3 right-3 w-7 h-7 rounded-full bg-white/8 hover:bg-white/15 text-white/60 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-start gap-3.5 pr-6">
            <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${style.accent} flex items-center justify-center shrink-0 shadow-lg`}>
              <Icon className="w-5 h-5 text-black/80" />
            </div>
            <div className="min-w-0">
              <h3 className={`text-base sm:text-lg font-bold bg-gradient-to-r ${style.accent} bg-clip-text text-transparent leading-snug`}>
                {item.title}
              </h3>
              {item.message && (
                <p className="text-xs sm:text-sm text-white/80 leading-relaxed mt-1">
                  {item.message}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CelebrationOverlay;

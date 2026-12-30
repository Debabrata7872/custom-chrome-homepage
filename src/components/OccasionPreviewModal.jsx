import React, { useEffect, useState } from 'react';
import { RotateCcw, Search, Sparkles, X } from 'lucide-react';
import CelebrationOverlay from './CelebrationOverlay';
import {
  getOccasionAccentStyle,
  getOccasionTypeMeta,
  getTodayStr,
  inferOccasionType,
  resolveOccasionBackground,
  resolveOccasionPill
} from '../utils';

const PERIODS = [
  { id: 'morning', label: 'Morning', greeting: 'Good Morning', time: '8:30 AM' },
  { id: 'afternoon', label: 'Afternoon', greeting: 'Good Afternoon', time: '2:15 PM' },
  { id: 'evening', label: 'Evening', greeting: 'Good Evening', time: '6:45 PM' },
  { id: 'night', label: 'Night', greeting: 'Good Night', time: '10:30 PM' }
];

const OccasionPreviewModal = ({ item, onClose }) => {
  const [previewPeriod, setPreviewPeriod] = useState('afternoon');
  const [replayCount, setReplayCount] = useState(0);
  const [showEffect, setShowEffect] = useState(true);
  const [previewPillMode, setPreviewPillMode] = useState('active'); // 'active' | 'countdown'

  useEffect(() => {
    if (!item) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const resolvedType = inferOccasionType(item);
  const typeMeta = getOccasionTypeMeta(resolvedType);
  const hasEffectLayer = resolvedType === 'full' || resolvedType === 'effect';
  const periodMeta = PERIODS.find((p) => p.id === previewPeriod) || PERIODS[1];
  const bgUrl = resolvedType === 'full' || resolvedType === 'background'
    ? resolveOccasionBackground(item, previewPeriod)
    : '';
  const accentStyle = getOccasionAccentStyle(
    resolvedType === 'full' || resolvedType === 'theme' ? item.accent : 'none'
  );
  const hasPeriodBgs = Boolean(
    (resolvedType === 'full' || resolvedType === 'background') &&
    item.bgPeriods && Object.values(item.bgPeriods).some((url) => typeof url === 'string' && url.trim())
  );
  const greetingText =
    (resolvedType === 'full' || resolvedType === 'greeting') && item.greetingText?.trim()
      ? item.greetingText.trim()
      : periodMeta.greeting;
  const displayQuote =
    (resolvedType === 'full' || resolvedType === 'quote') && item.quote?.trim()
      ? item.quote.trim()
      : 'Make each day your masterpiece.';
  const showPreviewPill = (resolvedType === 'full' || resolvedType === 'theme') && Boolean(item.showPill);
  const todayStr = getTodayStr();
  const realPill = resolveOccasionPill([{ ...item, entryType: resolvedType, enabled: true }], todayStr);
  const previewPillLabel = showPreviewPill
    ? previewPillMode === 'countdown'
      ? `${Math.max(1, Number(item.countdownDaysBefore) || 2)} days until ${item.title}`
      : realPill?.type === 'countdown' && item.fromDate > todayStr
        ? realPill.label
        : item.title
    : '';

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  }).format(new Date());

  return (
    <div className="fixed inset-0 z-[115] bg-[#0a0a0f] flex flex-col overflow-hidden animate-in fade-in duration-300">
      {/* Background Layer */}
      {bgUrl ? (
        <div
          className="absolute inset-0 bg-cover bg-center scale-105 blur-[2px] transition-all duration-500"
          style={{ backgroundImage: `url("${bgUrl}")` }}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-[#121626] to-[#0a0a0f]" />
      )}
      <div className="absolute inset-0 bg-black/45" />

      {/* Preview Controls Bar */}
      <div className="relative z-[130] flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-black/60 backdrop-blur-xl border-b border-white/10">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/30">
            Preview • {typeMeta.label}
          </span>
          {hasPeriodBgs && (
            <div className="flex items-center bg-white/5 border border-white/10 rounded-lg p-0.5">
              {PERIODS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreviewPeriod(p.id)}
                  className={`px-2 py-1 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                    previewPeriod === p.id ? 'bg-white/20 text-white' : 'text-white/50 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
          {showPreviewPill && (
            <button
              type="button"
              onClick={() => setPreviewPillMode((prev) => (prev === 'active' ? 'countdown' : 'active'))}
              className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-white/8 hover:bg-white/15 border border-white/10 text-white/75 transition cursor-pointer"
            >
              Pill: {previewPillMode === 'active' ? 'Active' : 'Countdown'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hasEffectLayer && (
            <button
              type="button"
              onClick={() => {
                setShowEffect(true);
                setReplayCount((c) => c + 1);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 text-xs font-semibold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Replay Effect
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Close
          </button>
        </div>
      </div>

      {/* Simulated Homepage */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
        <p
          className="text-xs sm:text-sm font-medium tracking-[0.3em] uppercase text-white/60 mb-3"
          style={{ textShadow: '0 1px 10px rgba(0,0,0,0.8)' }}
        >
          {greetingText}, Dev
        </p>

        <h1
          className="font-bold tabular-nums leading-none tracking-[-0.02em] text-white text-[clamp(3.6rem,11vw,7.5rem)]"
          style={{ textShadow: '0 4px 32px rgba(0,0,0,0.6), 0 1px 6px rgba(0,0,0,0.9)' }}
        >
          {periodMeta.time}
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
          <div
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full backdrop-blur-md border shadow-lg transition-colors"
            style={{
              backgroundColor: accentStyle.pillBg,
              borderColor: accentStyle.pillBorder,
              color: accentStyle.pillText
            }}
          >
            <span className="text-xs sm:text-sm font-medium tracking-wide">{formattedDate}</span>
          </div>

          {showPreviewPill && previewPillLabel && (
            <div
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full backdrop-blur-md border shadow-lg text-xs font-semibold"
              style={{
                backgroundColor: accentStyle.pillBg,
                borderColor: accentStyle.pillBorder,
                color: accentStyle.pillText
              }}
            >
              <Sparkles className="w-3 h-3" />
              <span>{previewPillLabel}</span>
            </div>
          )}
        </div>

        <div className="w-full max-w-md mt-10">
          <div
            className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-white/10 backdrop-blur-xl text-white/50 text-sm"
            style={{
              border: `1px solid ${accentStyle.pillBorder}`,
              boxShadow: accentStyle.ringGlow
            }}
          >
            <Search className="w-4 h-4 shrink-0" />
            <span className="truncate">Enter URL or search Google...</span>
          </div>
        </div>
      </main>

      {/* Footer Quote */}
      <footer className="relative z-10 px-6 py-4 flex items-center justify-between">
        <p
          className="text-xs text-white/65 italic max-w-md line-clamp-2"
          style={{ textShadow: '0 1px 6px rgba(0,0,0,0.85)' }}
        >
          "{displayQuote}"
        </p>
        {!bgUrl && (
          <span className="text-[10px] text-white/35">Using default background</span>
        )}
      </footer>

      {hasEffectLayer && showEffect && (
        <CelebrationOverlay
          key={`${item.id || 'draft'}-${replayCount}`}
          item={item}
          onClose={() => setShowEffect(false)}
        />
      )}
    </div>
  );
};

export default OccasionPreviewModal;

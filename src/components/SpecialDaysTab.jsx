import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Clock,
  Eye,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  Quote,
  Repeat,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  CELEBRATION_EFFECTS,
  OCCASION_ACCENTS,
  OCCASION_TYPES,
  formatQuoteDateLabel,
  getOccasionAccentStyle,
  getOccasionTypeMeta,
  getSpecialDayStatus,
  getTodayStr,
  inferOccasionType,
  normalizeCelebrationEffect
} from '../utils';

const STATUS_BADGE_STYLES = {
  active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  upcoming: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  expired: 'bg-white/8 text-white/45 border-white/10'
};

const STATUS_LABELS = {
  active: 'Active Today',
  upcoming: 'Upcoming',
  expired: 'Expired'
};

const TYPE_BADGE_STYLES = {
  full: 'bg-gradient-to-r from-amber-500/20 to-pink-500/20 text-amber-200 border-amber-400/35',
  quote: 'bg-purple-500/15 text-purple-200 border-purple-400/30',
  effect: 'bg-pink-500/15 text-pink-200 border-pink-400/30',
  background: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/30',
  greeting: 'bg-orange-500/15 text-orange-200 border-orange-400/30',
  theme: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30'
};

const TYPE_ICONS = {
  full: Sparkles,
  quote: Quote,
  effect: Sparkles,
  background: ImageIcon,
  greeting: MessageSquare,
  theme: Palette
};

const PERIOD_KEYS = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  { id: 'night', label: 'Night' }
];

const EMPTY_PERIOD_BGS = { morning: '', afternoon: '', evening: '', night: '' };

const getEffectLabel = (effectId) => {
  const found = CELEBRATION_EFFECTS.find((e) => e.id === normalizeCelebrationEffect(effectId));
  return found ? found.label : 'Fireworks';
};

const getFrequencyLabel = (freq) => {
  if (freq === 'always') return 'Every Reload';
  if (freq === 'daily') return 'Once/Day';
  return 'First Open';
};

function getTitlePlaceholder(entryType) {
  if (entryType === 'quote') return 'e.g. Year-End Quote';
  if (entryType === 'background') return 'e.g. Winter Evening BG';
  if (entryType === 'greeting') return 'e.g. Exam Week Encouragement';
  if (entryType === 'theme') return 'e.g. New Year Gold Theme';
  if (entryType === 'effect') return 'e.g. Happy New Year!';
  return 'e.g. New Year Celebration';
}

function BgThumbPreview({ url, label }) {
  const [failedUrl, setFailedUrl] = useState('');
  const trimmed = (url || '').trim();
  if (!trimmed) return null;
  const failed = failedUrl === trimmed;

  return (
    <div className="mt-1.5 flex items-center gap-2">
      {failed ? (
        <span className="text-[10px] text-amber-300/90">Preview failed — check image URL</span>
      ) : (
        <img
          src={trimmed}
          alt={label}
          onError={() => setFailedUrl(trimmed)}
          className="h-10 w-16 rounded-lg object-cover border border-white/15 bg-black/40 shrink-0"
        />
      )}
    </div>
  );
}

const SpecialDaysTab = ({
  specialDays = [],
  onAddSpecialDay,
  onUpdateSpecialDay,
  onDeleteSpecialDay,
  onToggleRepeat,
  onToggleEnabled,
  onPreview
}) => {
  const todayStr = getTodayStr();
  const formRef = useRef(null);

  const [editingId, setEditingId] = useState(null);
  const [entryType, setEntryType] = useState('full'); // 'full' | 'quote' | 'effect' | 'background' | 'greeting' | 'theme'
  const [listFilter, setListFilter] = useState('all'); // 'all' | OCCASION_TYPES[].id
  const [title, setTitle] = useState('');
  const [greetingText, setGreetingText] = useState('');
  const [message, setMessage] = useState('');
  const [quote, setQuote] = useState('');
  const [scheduleType, setScheduleType] = useState('single'); // 'single' | 'period'
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [repeatYearly, setRepeatYearly] = useState(false);
  const [effect, setEffect] = useState('fireworks');
  const [frequency, setFrequency] = useState('once'); // 'once' | 'daily' | 'always'
  const [bgImage, setBgImage] = useState('');
  const [usePeriodBgs, setUsePeriodBgs] = useState(false);
  const [bgPeriods, setBgPeriods] = useState(EMPTY_PERIOD_BGS);
  const [accent, setAccent] = useState('none');
  const [showPill, setShowPill] = useState(false);
  const [countdownDaysBefore, setCountdownDaysBefore] = useState(3);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [formError, setFormError] = useState('');

  const showGreetingField = entryType === 'full' || entryType === 'greeting';
  const showEffectSection = entryType === 'full' || entryType === 'effect';
  const showQuoteSection = entryType === 'full' || entryType === 'quote';
  const showBgSection = entryType === 'full' || entryType === 'background';
  const showThemeSection = entryType === 'full' || entryType === 'theme';
  const activeTypeMeta = getOccasionTypeMeta(entryType);

  const stats = useMemo(() => {
    const activeCount = specialDays.filter(
      (item) => item.enabled !== false && getSpecialDayStatus(item, todayStr) === 'active'
    ).length;
    const yearlyCount = specialDays.filter((item) => Boolean(item.repeatYearly)).length;
    const countsByType = specialDays.reduce((acc, item) => {
      const t = inferOccasionType(item);
      acc[t] = (acc[t] || 0) + 1;
      return acc;
    }, {});
    return {
      total: specialDays.length,
      active: activeCount,
      yearly: yearlyCount,
      countsByType
    };
  }, [specialDays, todayStr]);

  const filteredItems = useMemo(() => {
    if (listFilter === 'all') return specialDays;
    return specialDays.filter((item) => inferOccasionType(item) === listFilter);
  }, [specialDays, listFilter]);

  const resetForm = (nextType = entryType) => {
    setEditingId(null);
    setEntryType(nextType);
    setTitle('');
    setGreetingText('');
    setMessage('');
    setQuote('');
    setScheduleType('single');
    setFromDate(todayStr);
    setToDate(todayStr);
    setRepeatYearly(false);
    setEffect('fireworks');
    setFrequency('once');
    setBgImage('');
    setUsePeriodBgs(false);
    setBgPeriods(EMPTY_PERIOD_BGS);
    setAccent('none');
    setShowPill(false);
    setCountdownDaysBefore(3);
    setFormError('');
  };

  const loadItemForEdit = (item) => {
    const resolvedType = inferOccasionType(item);
    const isPeriod = Boolean(item.fromDate && item.toDate && item.toDate !== item.fromDate);
    const periods = {
      morning: item.bgPeriods?.morning || '',
      afternoon: item.bgPeriods?.afternoon || '',
      evening: item.bgPeriods?.evening || '',
      night: item.bgPeriods?.night || ''
    };
    const hasPeriods = Object.values(periods).some((v) => v.trim());

    setEditingId(item.id);
    setEntryType(resolvedType);
    setTitle(item.title || '');
    setGreetingText(item.greetingText || '');
    setMessage(item.message || '');
    setQuote(item.quote || '');
    setScheduleType(isPeriod ? 'period' : 'single');
    setFromDate(item.fromDate || todayStr);
    setToDate(item.toDate || item.fromDate || todayStr);
    setRepeatYearly(Boolean(item.repeatYearly));
    setEffect(normalizeCelebrationEffect(item.effect));
    setFrequency(
      item.frequency === 'always' || (item.frequency === 'daily' && isPeriod)
        ? item.frequency
        : 'once'
    );
    setBgImage(item.bgImage || '');
    setUsePeriodBgs(hasPeriods);
    setBgPeriods(periods);
    setAccent(item.accent || 'none');
    setShowPill(Boolean(item.showPill));
    setCountdownDaysBefore(
      Number.isFinite(Number(item.countdownDaysBefore)) ? Number(item.countdownDaysBefore) : 3
    );
    setFormError('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFromDateChange = (nextFrom) => {
    setFromDate(nextFrom);
    setFormError('');
    if (scheduleType === 'single' || (nextFrom && toDate && toDate < nextFrom)) {
      setToDate(nextFrom);
    }
  };

  const handleScheduleTypeChange = (nextType) => {
    setScheduleType(nextType);
    setFormError('');
    if (nextType === 'single') {
      setToDate(fromDate);
      if (frequency === 'daily') {
        setFrequency('once');
      }
    }
  };

  const buildPayload = () => {
    const cleanedPeriods = usePeriodBgs
      ? Object.fromEntries(PERIOD_KEYS.map(({ id }) => [id, (bgPeriods[id] || '').trim()]))
      : { ...EMPTY_PERIOD_BGS };

    return {
      entryType,
      title: title.trim(),
      greetingText: showGreetingField ? greetingText.trim() : '',
      message: showEffectSection ? message.trim() : '',
      quote: showQuoteSection ? quote.trim() : '',
      fromDate,
      toDate: scheduleType === 'single' ? fromDate : toDate,
      repeatYearly: Boolean(repeatYearly),
      effect: showEffectSection ? effect : 'none',
      frequency: showEffectSection ? frequency : 'once',
      bgImage: showBgSection ? bgImage.trim() : '',
      bgPeriods: showBgSection ? cleanedPeriods : { ...EMPTY_PERIOD_BGS },
      accent: showThemeSection ? accent : 'none',
      showPill: showThemeSection ? Boolean(showPill) : false,
      countdownDaysBefore: showThemeSection
        ? Math.max(0, Math.min(30, Number(countdownDaysBefore) || 0))
        : 0
    };
  };

  const handlePreviewDraft = () => {
    const payload = buildPayload();
    onPreview?.({
      id: editingId || 'preview-draft',
      ...payload,
      title: payload.title || (entryType === 'full' ? 'Happy New Year!' : activeTypeMeta.label),
      message: showEffectSection
        ? payload.message || 'Wishing you joy, focus, and bright moments ahead.'
        : ''
    });
  };

  const handleSubmit = async () => {
    if (isSaving) return;
    const payload = buildPayload();
    if (!payload.title) {
      setFormError(`Please enter a ${entryType === 'full' || entryType === 'effect' ? 'title / heading' : 'label'}.`);
      return;
    }
    if (!payload.fromDate || !payload.toDate) {
      setFormError('Please choose valid date(s).');
      return;
    }
    if (payload.toDate < payload.fromDate) {
      setFormError('To Date must be on or after From Date.');
      return;
    }

    if (entryType === 'quote' && !payload.quote) {
      setFormError('Please enter a quote for this date.');
      return;
    }
    if (entryType === 'greeting' && !payload.greetingText) {
      setFormError('Please enter a greeting text override.');
      return;
    }
    if (entryType === 'background') {
      const hasAnyBg =
        Boolean(payload.bgImage) ||
        Object.values(payload.bgPeriods).some((v) => Boolean(v));
      if (!hasAnyBg) {
        setFormError('Please enter at least one background image URL.');
        return;
      }
    }
    if (entryType === 'theme' && payload.accent === 'none' && !payload.showPill) {
      setFormError('Please pick an accent color or enable the occasion / countdown pill.');
      return;
    }

    setFormError('');
    setIsSaving(true);
    try {
      if (editingId) {
        await onUpdateSpecialDay(editingId, payload);
      } else {
        await onAddSpecialDay(payload);
      }
      resetForm(entryType);
    } catch {
      setFormError('Could not save. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const runItemAction = async (id, fn) => {
    if (busyId) return;
    setFormError('');
    setBusyId(id);
    try {
      await fn();
    } catch {
      setFormError('Could not update entry. Please try again.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-gradient-to-br from-amber-500/10 to-pink-500/10 border border-amber-500/20 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-amber-500/20 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400" />
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-bold text-white leading-none">{stats.total}</p>
            <p className="text-[10px] sm:text-xs text-amber-300 mt-1">
              Scheduled Items
              {stats.countsByType.full > 0 ? ` • ${stats.countsByType.full} full` : ''}
            </p>
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-500/10 to-cyan-500/10 border border-emerald-500/20 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-emerald-500/20 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5 sm:w-6 sm:h-6 text-emerald-400" />
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-bold text-white leading-none">{stats.active}</p>
            <p className="text-[10px] sm:text-xs text-emerald-300 mt-1">Active Today</p>
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-500/10 to-blue-500/10 border border-purple-500/20 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-purple-500/20 flex items-center justify-center shrink-0">
            <Repeat className="w-5 h-5 sm:w-6 sm:h-6 text-purple-400" />
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-bold text-white leading-none">{stats.yearly}</p>
            <p className="text-[10px] sm:text-xs text-purple-300 mt-1">Repeating Yearly</p>
          </div>
        </div>
      </div>

      {/* Add / Edit Form Card */}
      <div
        ref={formRef}
        className="bg-gradient-to-br from-[#1a1a1a]/90 to-[#0f0f0f]/90 border border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl space-y-5"
      >
        {/* Header + Schedule Type */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-gradient-to-br from-amber-500 to-pink-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-white">
                {editingId ? `Edit ${activeTypeMeta.label}` : 'Add to Special Occasions'}
              </h3>
              <p className="text-[10px] sm:text-xs text-white/40">{activeTypeMeta.description}</p>
            </div>
          </div>

          <div className="flex items-center bg-black/40 border border-white/10 rounded-xl p-1">
            <button
              type="button"
              onClick={() => handleScheduleTypeChange('single')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer border-none ${
                scheduleType === 'single'
                  ? 'bg-amber-600 text-white shadow'
                  : 'bg-transparent text-white/50 hover:text-white'
              }`}
            >
              Specific Day
            </button>
            <button
              type="button"
              onClick={() => handleScheduleTypeChange('period')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer border-none ${
                scheduleType === 'period'
                  ? 'bg-cyan-600 text-white shadow'
                  : 'bg-transparent text-white/50 hover:text-white'
              }`}
            >
              Date Period
            </button>
          </div>
        </div>

        {/* Mode Selector: Single change vs Full Occasion Vibes */}
        <div className="space-y-2">
          <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider">
            What do you want to add?
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {OCCASION_TYPES.map((opt) => {
              const Icon = TYPE_ICONS[opt.id] || Sparkles;
              const selected = entryType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setEntryType(opt.id);
                    setFormError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                    selected
                      ? opt.id === 'full'
                        ? 'bg-gradient-to-r from-amber-500/25 to-pink-500/25 border-amber-400/50 text-amber-100 shadow-lg shadow-amber-500/10'
                        : 'bg-white/15 border-white/35 text-white shadow'
                      : 'bg-black/30 border-white/8 text-white/50 hover:text-white hover:bg-white/8'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${selected && opt.id === 'full' ? 'text-amber-300' : ''}`} />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Title & Date Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
              {entryType === 'full' || entryType === 'effect' ? 'Occasion Title / Wish Heading *' : 'Label / Name *'}
            </label>
            <input
              type="text"
              value={title}
              maxLength={60}
              onChange={(e) => {
                setTitle(e.target.value);
                setFormError('');
              }}
              placeholder={getTitlePlaceholder(entryType)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-500/20 transition text-xs sm:text-sm text-white placeholder:text-white/30"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
              {scheduleType === 'single' ? 'Date' : 'From Date'}
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => handleFromDateChange(e.target.value)}
              className="w-full bg-black/40 border border-white/12 rounded-xl px-3 py-2.5 text-xs text-white outline-none focus:border-amber-400/60 [&::-webkit-calendar-picker-indicator]:invert cursor-pointer"
            />
          </div>

          {scheduleType === 'period' ? (
            <div>
              <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
                To Date
              </label>
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setFormError('');
                }}
                className="w-full bg-black/40 border border-white/12 rounded-xl px-3 py-2.5 text-xs text-white outline-none focus:border-amber-400/60 [&::-webkit-calendar-picker-indicator]:invert cursor-pointer"
              />
            </div>
          ) : (
            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-black/30 border border-white/10 hover:border-white/20 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={repeatYearly}
                  onChange={(e) => setRepeatYearly(e.target.checked)}
                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                />
                <span className="flex items-center gap-1.5 text-xs font-medium text-white/85">
                  <Repeat className="w-3.5 h-3.5 text-amber-400" />
                  Repeat every year
                </span>
              </label>
            </div>
          )}
        </div>

        {scheduleType === 'period' && (
          <label className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/30 border border-white/10 hover:border-white/20 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={repeatYearly}
              onChange={(e) => setRepeatYearly(e.target.checked)}
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
            <span className="flex items-center gap-1.5 text-xs font-medium text-white/85">
              <Repeat className="w-3.5 h-3.5 text-amber-400" />
              Repeat every year
            </span>
          </label>
        )}

        {/* Section: Greeting & Effect (Full / Greeting / Effect) */}
        {(showGreetingField || showEffectSection) && (
          <div className="bg-white/[0.03] border border-white/8 rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
              {showEffectSection ? (
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <MessageSquare className="w-3.5 h-3.5 text-orange-400" />
              )}
              {showGreetingField && showEffectSection
                ? 'Greeting & Celebration Effect'
                : showGreetingField
                  ? 'Clock Greeting Override'
                  : 'Celebration Effect & Wish Banner'}
            </div>

            <div className={`grid grid-cols-1 gap-3 ${showGreetingField && showEffectSection ? 'sm:grid-cols-2 lg:grid-cols-4' : showEffectSection ? 'sm:grid-cols-3' : 'sm:grid-cols-1'}`}>
              {showGreetingField && (
                <div>
                  <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
                    Clock Greeting Override {entryType === 'greeting' ? '*' : '(Optional)'}
                  </label>
                  <input
                    type="text"
                    value={greetingText}
                    maxLength={40}
                    onChange={(e) => {
                      setGreetingText(e.target.value);
                      setFormError('');
                    }}
                    placeholder="e.g. Happy New Year"
                    className="w-full bg-black/40 border border-white/12 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/25 outline-none focus:border-amber-400/60"
                  />
                </div>
              )}

              {showEffectSection && (
                <>
                  <div>
                    <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
                      Wish Message (Optional)
                    </label>
                    <input
                      type="text"
                      value={message}
                      maxLength={140}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Shown inside the wish banner"
                      className="w-full bg-black/40 border border-white/12 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/25 outline-none focus:border-amber-400/60"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
                      Effect
                    </label>
                    <select
                      value={effect}
                      onChange={(e) => setEffect(e.target.value)}
                      className="w-full bg-[#121216] border border-white/12 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400/60 cursor-pointer"
                    >
                      {CELEBRATION_EFFECTS.map((opt) => (
                        <option key={opt.id} value={opt.id} className="bg-[#121216] text-white">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
                      Show Frequency
                    </label>
                    <select
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value)}
                      className="w-full bg-[#121216] border border-white/12 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400/60 cursor-pointer"
                    >
                      <option value="once" className="bg-[#121216] text-white">Once on first open</option>
                      {scheduleType === 'period' && (
                        <option value="daily" className="bg-[#121216] text-white">Once per day</option>
                      )}
                      <option value="always" className="bg-[#121216] text-white">On every reload</option>
                    </select>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Section: Quote Override */}
        {showQuoteSection && (
          <div className="bg-white/[0.03] border border-white/8 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-purple-200">
              <Quote className="w-3.5 h-3.5 text-purple-400" />
              Quote {entryType === 'quote' ? '*' : '(Optional)'}
            </div>
            <input
              type="text"
              value={quote}
              maxLength={180}
              onChange={(e) => {
                setQuote(e.target.value);
                setFormError('');
              }}
              placeholder="Overrides the homepage footer quote during this date/period..."
              className="w-full bg-black/40 border border-white/12 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-white/25 outline-none focus:border-purple-400/60"
            />
          </div>
        )}

        {/* Section: Background Override */}
        {showBgSection && (
          <div className="bg-white/[0.03] border border-white/8 rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
                <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                Background {entryType === 'background' ? '*' : '(Optional)'}
              </div>
              <span className="text-[10px] text-white/40">
                Only applies when a user has not uploaded a custom background
              </span>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
                Default Background URL
              </label>
              <input
                type="url"
                value={bgImage}
                onChange={(e) => {
                  setBgImage(e.target.value);
                  setFormError('');
                }}
                placeholder="https://images.unsplash.com/..."
                className="w-full bg-black/40 border border-white/12 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-white/25 outline-none focus:border-cyan-400/60"
              />
              <BgThumbPreview url={bgImage} label="Default occasion background" />
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={usePeriodBgs}
                onChange={(e) => setUsePeriodBgs(e.target.checked)}
                className="w-3.5 h-3.5 accent-cyan-500 rounded cursor-pointer"
              />
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-white/75">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                Customize per time of day (Morning / Afternoon / Evening / Night)
              </span>
            </label>

            {usePeriodBgs && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {PERIOD_KEYS.map(({ id, label }) => (
                  <div key={id}>
                    <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1">
                      {label} URL (Optional)
                    </label>
                    <input
                      type="url"
                      value={bgPeriods[id] || ''}
                      onChange={(e) =>
                        setBgPeriods((prev) => ({ ...prev, [id]: e.target.value }))
                      }
                      placeholder={`Falls back to default ${label.toLowerCase()} / occasion BG`}
                      className="w-full bg-black/40 border border-white/12 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/25 outline-none focus:border-cyan-400/60"
                    />
                    <BgThumbPreview url={bgPeriods[id]} label={`${label} occasion background`} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Section: Theme Accent & Countdown Pill */}
        {showThemeSection && (
          <div className="bg-white/[0.03] border border-white/8 rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
              <Palette className="w-3.5 h-3.5 text-emerald-400" />
              Accent Color & Countdown Pill {entryType === 'theme' ? '*' : '(Optional)'}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {OCCASION_ACCENTS.map((opt) => {
                const selected = accent === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAccent(opt.id);
                      setFormError('');
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                      selected
                        ? 'bg-white/15 border-white/40 text-white shadow'
                        : 'bg-black/30 border-white/10 text-white/55 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/20"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showPill}
                  onChange={(e) => {
                    setShowPill(e.target.checked);
                    setFormError('');
                  }}
                  className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                />
                <span className="text-xs font-medium text-white/80">
                  Show occasion / countdown pill near the date
                </span>
              </label>

              {showPill && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-white/45">Show countdown</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={countdownDaysBefore}
                    onChange={(e) => setCountdownDaysBefore(e.target.value)}
                    className="w-16 bg-black/40 border border-white/12 rounded-lg px-2 py-1 text-xs text-white text-center outline-none focus:border-emerald-400/60"
                  />
                  <span className="text-[11px] text-white/45">day(s) before</span>
                </div>
              )}
            </div>
          </div>
        )}

        {formError && <p className="text-red-400 text-xs px-1">{formError}</p>}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handlePreviewDraft}
            className="sm:w-auto w-full bg-white/8 hover:bg-white/14 border border-white/12 text-white/85 hover:text-white py-3 px-5 rounded-xl font-medium transition cursor-pointer text-xs sm:text-sm flex items-center justify-center gap-2"
          >
            <Eye className="w-4 h-4 text-amber-300" />
            Preview
          </button>

          {editingId && (
            <button
              type="button"
              onClick={() => resetForm(entryType)}
              className="sm:w-auto w-full bg-white/6 hover:bg-white/12 border border-white/10 text-white/65 hover:text-white py-3 px-4 rounded-xl font-medium transition cursor-pointer text-xs sm:text-sm flex items-center justify-center gap-1.5"
            >
              <X className="w-4 h-4" />
              Cancel
            </button>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!title.trim() || isSaving}
            className="flex-1 bg-gradient-to-r from-amber-500 to-pink-600 hover:from-amber-400 hover:to-pink-500 disabled:from-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed py-3 px-6 rounded-xl font-semibold transition cursor-pointer text-white text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {isSaving
              ? 'Saving...'
              : editingId
                ? 'Save Changes'
                : `Schedule ${activeTypeMeta.label}`}
          </button>
        </div>
      </div>

      {/* Filter Bar + List Header */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <h3 className="text-base sm:text-lg font-semibold text-white">Scheduled Items</h3>
            <span className="text-[10px] sm:text-xs font-bold bg-amber-500/20 text-amber-300 px-2 sm:px-3 py-1 rounded-full border border-amber-500/30">
              {filteredItems.length}
            </span>
          </div>
          {specialDays.length > 0 && (
            <span className="text-[10px] sm:text-xs text-white/40">
              Separate items combine automatically • shortest date wins per feature
            </span>
          )}
        </div>

        {specialDays.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setListFilter('all')}
              className={`px-3 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                listFilter === 'all'
                  ? 'bg-white/15 border-white/30 text-white'
                  : 'bg-white/5 border-white/8 text-white/50 hover:text-white'
              }`}
            >
              All ({specialDays.length})
            </button>
            {OCCASION_TYPES.map((opt) => {
              const count = stats.countsByType[opt.id] || 0;
              if (count === 0 && listFilter !== opt.id) return null;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setListFilter(opt.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                    listFilter === opt.id
                      ? 'bg-white/15 border-white/30 text-white'
                      : 'bg-white/5 border-white/8 text-white/50 hover:text-white'
                  }`}
                >
                  {opt.shortLabel} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {filteredItems.length === 0 ? (
        <div className="bg-gradient-to-br from-white/5 to-white/10 border border-dashed border-white/20 rounded-2xl sm:rounded-3xl p-8 sm:p-12 text-center">
          <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-3 sm:mb-4 rounded-xl sm:rounded-2xl bg-gradient-to-br from-amber-500/20 to-pink-500/20 flex items-center justify-center">
            <Sparkles className="w-8 h-8 sm:w-10 sm:h-10 text-amber-400" />
          </div>
          <h4 className="text-base sm:text-lg font-semibold text-white mb-2">
            {specialDays.length === 0 ? 'No scheduled items yet' : 'No items match this filter'}
          </h4>
          <p className="text-xs sm:text-sm text-white/40 max-w-md mx-auto">
            {specialDays.length === 0
              ? 'Add a single quote, effect, background, greeting, or theme — or choose Full Occasion to bundle everything together.'
              : 'Try switching back to All to see your other scheduled changes.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
          {filteredItems.map((item) => {
            const resolvedType = inferOccasionType(item);
            const typeMeta = getOccasionTypeMeta(resolvedType);
            const status = getSpecialDayStatus(item, todayStr);
            const isEnabled = item.enabled !== false;
            const isBusy = busyId === item.id;
            const accentStyle = getOccasionAccentStyle(item.accent);
            const hasEffectLayer = resolvedType === 'full' || resolvedType === 'effect';
            const periodBgCount = item.bgPeriods
              ? Object.values(item.bgPeriods).filter((v) => typeof v === 'string' && v.trim()).length
              : 0;
            const dateRangeText =
              item.fromDate === item.toDate
                ? formatQuoteDateLabel(item.fromDate)
                : `${formatQuoteDateLabel(item.fromDate)} → ${formatQuoteDateLabel(item.toDate)}`;

            return (
              <div
                key={item.id}
                className={`group relative bg-gradient-to-br from-[#1a1a1a]/90 to-[#0f0f0f]/90 border rounded-xl sm:rounded-2xl p-4 sm:p-5 transition-all duration-300 hover:border-white/20 hover:shadow-xl ${
                  editingId === item.id
                    ? 'border-blue-400/60 shadow-lg shadow-blue-500/10'
                    : isEnabled && status === 'active'
                      ? 'border-amber-400/55 shadow-lg shadow-amber-500/10'
                      : 'border-white/10'
                } ${isEnabled ? '' : 'opacity-65'}`}
              >
                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${TYPE_BADGE_STYLES[resolvedType]}`}>
                    {typeMeta.shortLabel}
                  </span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_BADGE_STYLES[status]}`}>
                    {STATUS_LABELS[status]}
                  </span>
                  {!isEnabled && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-amber-500/10 text-amber-300 border-amber-500/25">
                      Paused
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runItemAction(item.id, () => onToggleRepeat(item.id))}
                    title="Click to toggle repeat every year"
                    className={`text-[10px] font-medium px-2 py-0.5 rounded-full border flex items-center gap-1 transition cursor-pointer disabled:opacity-50 ${
                      item.repeatYearly
                        ? 'bg-purple-500/15 text-purple-300 border-purple-400/30 hover:bg-purple-500/25'
                        : 'bg-white/5 text-white/45 border-white/10 hover:text-white/80'
                    }`}
                  >
                    <Repeat className="w-2.5 h-2.5" />
                    {item.repeatYearly ? 'Repeats Yearly' : 'One-Time'}
                  </button>
                  {hasEffectLayer && (
                    <>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border bg-white/5 text-white/60 border-white/10">
                        {getEffectLabel(item.effect)}
                      </span>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border bg-white/5 text-white/50 border-white/10">
                        {getFrequencyLabel(item.frequency)}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-start gap-3">
                  {(resolvedType === 'full' || resolvedType === 'background') && item.bgImage?.trim() && (
                    <img
                      src={item.bgImage}
                      alt={item.title}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-16 h-12 rounded-xl object-cover border border-white/15 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm sm:text-base font-semibold text-white mb-0.5 truncate">
                      {item.title}
                    </h4>
                    {(resolvedType === 'full' || resolvedType === 'greeting') && item.greetingText?.trim() && (
                      <p className="text-[11px] text-amber-200/80 mb-0.5">
                        Greeting: “{item.greetingText}”
                      </p>
                    )}
                    {hasEffectLayer && item.message && (
                      <p className="text-xs text-white/60 leading-relaxed mb-1">{item.message}</p>
                    )}
                    {(resolvedType === 'full' || resolvedType === 'quote') && item.quote?.trim() && (
                      <p className="text-[11px] text-purple-200/75 italic truncate">
                        Quote: “{item.quote}”
                      </p>
                    )}
                  </div>
                </div>

                {/* Metadata row */}
                <div className="flex flex-wrap items-center gap-1.5 mt-3 mb-2">
                  <div className="flex items-center gap-1 text-[10px] text-amber-300/80 mr-1">
                    <Calendar className="w-3 h-3" />
                    <span>{dateRangeText}</span>
                  </div>
                  {(resolvedType === 'full' || resolvedType === 'background') && periodBgCount > 0 && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-200 border border-cyan-400/20">
                      {periodBgCount} Time BG{periodBgCount > 1 ? 's' : ''}
                    </span>
                  )}
                  {(resolvedType === 'full' || resolvedType === 'theme') && item.showPill && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-400/20">
                      Pill{Number(item.countdownDaysBefore) > 0 ? ` (${item.countdownDaysBefore}d countdown)` : ''}
                    </span>
                  )}
                  {(resolvedType === 'full' || resolvedType === 'theme') && item.accent && item.accent !== 'none' && (
                    <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded bg-white/5 text-white/70 border border-white/10">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: accentStyle.swatch }}
                      />
                      {accentStyle.label}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity pt-1">
                  <button
                    type="button"
                    onClick={() => onPreview?.(item)}
                    className="flex-1 bg-white/5 hover:bg-amber-500/20 text-white/75 hover:text-amber-200 text-[10px] sm:text-xs py-1.5 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1 border border-white/8"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Preview</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => loadItemForEdit(item)}
                    className="flex-1 bg-white/5 hover:bg-blue-500/20 text-white/70 hover:text-blue-200 text-[10px] sm:text-xs py-1.5 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1 border border-white/8"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runItemAction(item.id, () => onToggleEnabled(item.id))}
                    className="flex-1 bg-white/5 hover:bg-white/10 text-white/65 hover:text-white text-[10px] sm:text-xs py-1.5 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1 border border-white/8 disabled:opacity-50"
                  >
                    {isEnabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{isEnabled ? 'Pause' : 'Resume'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => runItemAction(item.id, () => onDeleteSpecialDay(item.id))}
                    className="bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 text-[10px] sm:text-xs py-1.5 px-2.5 rounded-lg transition cursor-pointer flex items-center justify-center border border-red-500/15 disabled:opacity-50"
                    title="Delete item"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Helper Text */}
      <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center shrink-0 mt-0.5">
          <Sparkles className="w-4 h-4 text-amber-400" />
        </div>
        <div>
          <h4 className="text-sm font-semibold text-amber-200 mb-1">Single items & full occasions work together</h4>
          <p className="text-xs text-amber-100/65 leading-relaxed">
            Pick a single option when you only want one change on a day (for example, just a quote or just a
            background). Pick <strong>Full Occasion</strong> to bundle everything together. Overlapping items combine
            layer by layer, and if two set the same feature, the shorter date range wins.
          </p>
        </div>
      </div>
    </div>
  );
};

export default SpecialDaysTab;

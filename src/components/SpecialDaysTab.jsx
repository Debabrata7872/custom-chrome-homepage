import React, { useMemo, useState } from 'react';
import { Calendar, Eye, Loader2, Pause, Play, Plus, Repeat, Sparkles, Trash2 } from 'lucide-react';
import {
  CELEBRATION_EFFECTS,
  formatQuoteDateLabel,
  getSpecialDayStatus,
  getTodayStr,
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

const getEffectLabel = (effectId) => {
  const found = CELEBRATION_EFFECTS.find((e) => e.id === normalizeCelebrationEffect(effectId));
  return found ? found.label : 'Fireworks';
};

const SpecialDaysTab = ({
  specialDays = [],
  onAddSpecialDay,
  onDeleteSpecialDay,
  onToggleRepeat,
  onToggleEnabled,
  onPreview
}) => {
  const todayStr = getTodayStr();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [scheduleType, setScheduleType] = useState('single'); // 'single' | 'period'
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [repeatYearly, setRepeatYearly] = useState(false);
  const [effect, setEffect] = useState('fireworks');
  const [frequency, setFrequency] = useState('once'); // 'once' | 'daily'
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [formError, setFormError] = useState('');

  const stats = useMemo(() => {
    const activeCount = specialDays.filter(
      (item) => item.enabled !== false && getSpecialDayStatus(item, todayStr) === 'active'
    ).length;
    const yearlyCount = specialDays.filter((item) => Boolean(item.repeatYearly)).length;
    return {
      total: specialDays.length,
      active: activeCount,
      yearly: yearlyCount
    };
  }, [specialDays, todayStr]);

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

  const handlePreviewDraft = () => {
    onPreview?.({
      id: 'preview-draft',
      title: title.trim() || 'Happy New Year!',
      message: message.trim() || 'Wishing you joy, focus, and bright moments ahead.',
      effect
    });
  };

  const handleSubmit = async () => {
    if (isSaving) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Please enter a greeting title.');
      return;
    }
    const finalToDate = scheduleType === 'single' ? fromDate : toDate;
    if (!fromDate || !finalToDate) {
      setFormError('Please choose valid date(s).');
      return;
    }
    if (finalToDate < fromDate) {
      setFormError('To Date must be on or after From Date.');
      return;
    }

    setFormError('');
    setIsSaving(true);
    try {
      await onAddSpecialDay({
        title: trimmedTitle,
        message: message.trim(),
        fromDate,
        toDate: finalToDate,
        repeatYearly,
        effect,
        frequency
      });
      setTitle('');
      setMessage('');
      setScheduleType('single');
      setFromDate(todayStr);
      setToDate(todayStr);
      setRepeatYearly(false);
      setEffect('fireworks');
      setFrequency('once');
    } catch {
      setFormError('Could not save special day. Please try again.');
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
      setFormError('Could not update special day. Please try again.');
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
            <p className="text-[10px] sm:text-xs text-amber-300 mt-1">Special Days</p>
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

      {/* Add Special Day Form */}
      <div className="bg-gradient-to-br from-[#1a1a1a]/90 to-[#0f0f0f]/90 border border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-gradient-to-br from-amber-500 to-pink-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-white">Add Special Day Wish</h3>
              <p className="text-[10px] sm:text-xs text-white/40">
                Plays a celebration effect and wish banner on first open
              </p>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
              Wish Heading
            </label>
            <input
              type="text"
              value={title}
              maxLength={60}
              onChange={(e) => {
                setTitle(e.target.value);
                setFormError('');
              }}
              placeholder="e.g. Happy New Year!"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-500/20 transition text-xs sm:text-sm text-white placeholder:text-white/30"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
              Wish Message (Optional)
            </label>
            <input
              type="text"
              value={message}
              maxLength={140}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              placeholder="e.g. Wishing you a bright and productive year ahead."
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-500/20 transition text-xs sm:text-sm text-white placeholder:text-white/30"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white/[0.03] border border-white/8 rounded-2xl p-3 sm:p-4">
          <div>
            <label className="block text-[10px] font-semibold text-white/45 uppercase tracking-wider mb-1.5">
              {scheduleType === 'single' ? 'Date' : 'From Date'}
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => handleFromDateChange(e.target.value)}
              className="w-full bg-black/40 border border-white/12 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400/60 [&::-webkit-calendar-picker-indicator]:invert cursor-pointer"
            />
          </div>

          {scheduleType === 'period' && (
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
                className="w-full bg-black/40 border border-white/12 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400/60 [&::-webkit-calendar-picker-indicator]:invert cursor-pointer"
              />
            </div>
          )}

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

          <div className="flex flex-col justify-end">
            <label className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/30 border border-white/10 hover:border-white/20 cursor-pointer select-none">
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
        </div>

        {formError && <p className="text-red-400 text-xs px-1">{formError}</p>}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handlePreviewDraft}
            className="sm:w-auto w-full bg-white/8 hover:bg-white/14 border border-white/12 text-white/85 hover:text-white py-3 px-5 rounded-xl font-medium transition cursor-pointer text-xs sm:text-sm flex items-center justify-center gap-2"
          >
            <Eye className="w-4 h-4 text-amber-300" />
            Preview Effect
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!title.trim() || isSaving}
            className="flex-1 bg-gradient-to-r from-amber-500 to-pink-600 hover:from-amber-400 hover:to-pink-500 disabled:from-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed py-3 px-6 rounded-xl font-semibold transition cursor-pointer text-white text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {isSaving ? 'Saving...' : 'Schedule Special Day'}
          </button>
        </div>
      </div>

      {/* Special Days List */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 sm:gap-3">
          <h3 className="text-base sm:text-lg font-semibold text-white">Scheduled Special Days</h3>
          <span className="text-[10px] sm:text-xs font-bold bg-amber-500/20 text-amber-300 px-2 sm:px-3 py-1 rounded-full border border-amber-500/30">
            {specialDays.length}
          </span>
        </div>
        {specialDays.length > 0 && (
          <span className="text-[10px] sm:text-xs text-white/40">
            Shortest matching window takes priority on overlap
          </span>
        )}
      </div>

      {specialDays.length === 0 ? (
        <div className="bg-gradient-to-br from-white/5 to-white/10 border border-dashed border-white/20 rounded-2xl sm:rounded-3xl p-8 sm:p-12 text-center">
          <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-3 sm:mb-4 rounded-xl sm:rounded-2xl bg-gradient-to-br from-amber-500/20 to-pink-500/20 flex items-center justify-center">
            <Sparkles className="w-8 h-8 sm:w-10 sm:h-10 text-amber-400" />
          </div>
          <h4 className="text-base sm:text-lg font-semibold text-white mb-2">No special days yet</h4>
          <p className="text-xs sm:text-sm text-white/40 max-w-md mx-auto">
            Add holidays, birthdays, or milestone days to greet users with an effect on first open.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
          {specialDays.map((item) => {
            const status = getSpecialDayStatus(item, todayStr);
            const isEnabled = item.enabled !== false;
            const isBusy = busyId === item.id;
            const dateRangeText =
              item.fromDate === item.toDate
                ? formatQuoteDateLabel(item.fromDate)
                : `${formatQuoteDateLabel(item.fromDate)} → ${formatQuoteDateLabel(item.toDate)}`;

            return (
              <div
                key={item.id}
                className={`group relative bg-gradient-to-br from-[#1a1a1a]/90 to-[#0f0f0f]/90 border rounded-xl sm:rounded-2xl p-4 sm:p-5 transition-all duration-300 hover:border-white/20 hover:shadow-xl ${
                  isEnabled && status === 'active'
                    ? 'border-amber-400/55 shadow-lg shadow-amber-500/10'
                    : 'border-white/10'
                } ${isEnabled ? '' : 'opacity-65'}`}
              >
                <div className="flex flex-wrap items-center gap-2 mb-3">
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
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border bg-white/5 text-white/60 border-white/10">
                    {getEffectLabel(item.effect)}
                  </span>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border bg-white/5 text-white/50 border-white/10">
                    {item.frequency === 'always'
                      ? 'Every Reload'
                      : item.frequency === 'daily'
                        ? 'Once/Day'
                        : 'First Open'}
                  </span>
                </div>

                <h4 className="text-sm sm:text-base font-semibold text-white mb-1">{item.title}</h4>
                {item.message && (
                  <p className="text-xs sm:text-sm text-white/65 leading-relaxed mb-3">{item.message}</p>
                )}

                <div className="flex items-center gap-1.5 mb-3 text-[10px] sm:text-[11px] text-amber-300/80">
                  <Calendar className="w-3 h-3" />
                  <span>{dateRangeText}</span>
                </div>

                <div className="flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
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
                    className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 text-[10px] sm:text-xs py-1.5 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1 border border-red-500/15 disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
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
          <h4 className="text-sm font-semibold text-amber-200 mb-1">How special days work</h4>
          <p className="text-xs text-amber-100/65 leading-relaxed">
            During an active special day, the selected effect and wish banner play without blocking your links or URL
            bar. Choose <strong>Once on first open</strong> for one-time greetings per event/year,{' '}
            <strong>Once per day</strong> (on Date Period) to replay once daily, or{' '}
            <strong>On every reload</strong> to play each time the homepage loads.
          </p>
        </div>
      </div>
    </div>
  );
};

export default SpecialDaysTab;

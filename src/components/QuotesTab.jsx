import React, { useMemo, useState } from 'react';
import { Calendar, Check, Copy, Edit2, Plus, Quote, Repeat, Sparkles, Star, Trash2 } from 'lucide-react';
import {
  formatQuoteDateLabel,
  getScheduledQuoteStatus,
  getTodayStr,
  resolveActiveHomepageQuote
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

function QuoteActionBar({ quoteText, isSelectedForToday, onSelectToday, onCopy, isCopied, onDelete }) {
  return (
    <div className="flex items-center justify-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
      <button
        type="button"
        onClick={() => onSelectToday(quoteText)}
        title={isSelectedForToday ? 'Unselect for today' : 'Show this quote on homepage today'}
        className={`flex-1 text-[10px] sm:text-xs py-1.5 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1 border ${
          isSelectedForToday
            ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-400/40'
            : 'bg-white/5 hover:bg-purple-500/20 text-white/65 hover:text-purple-200 border-white/8'
        }`}
      >
        <Star className={`w-3 h-3 ${isSelectedForToday ? 'fill-amber-300 text-amber-300' : ''}`} />
        <span className="truncate">{isSelectedForToday ? 'Selected' : 'Today'}</span>
      </button>

      <button
        type="button"
        onClick={() => onCopy(quoteText)}
        title="Copy to clipboard"
        className="flex-1 bg-white/5 hover:bg-white/10 text-white/60 hover:text-white text-[10px] sm:text-xs py-1.5 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1 border border-white/8"
      >
        {isCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
        <span>{isCopied ? 'Copied' : 'Copy'}</span>
      </button>

      <button
        type="button"
        onClick={onDelete}
        title="Delete quote"
        className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 text-[10px] sm:text-xs py-1.5 px-2 rounded-lg transition cursor-pointer flex items-center justify-center gap-1 border border-red-500/15"
      >
        <Trash2 className="w-3 h-3" />
        <span>Delete</span>
      </button>
    </div>
  );
}

const QuotesTab = ({
  globalQuotes = [],
  scheduledQuotes = [],
  specialDays = [],
  featuredQuote = null,
  onAddPermanentQuote,
  onDeletePermanentQuote,
  onDeleteScheduledQuote,
  onToggleScheduledRepeat,
  onSelectForToday,
  onOpenOccasions
}) => {
  const todayStr = getTodayStr();
  const [quoteText, setQuoteText] = useState('');
  const [copiedText, setCopiedText] = useState('');

  const activeToday = useMemo(
    () =>
      resolveActiveHomepageQuote(
        { quotes: globalQuotes, scheduledQuotes, specialDays, featuredQuote },
        todayStr
      ),
    [globalQuotes, scheduledQuotes, specialDays, featuredQuote, todayStr]
  );

  const isFeaturedActive = Boolean(featuredQuote?.date === todayStr && featuredQuote?.text?.trim());

  const avgLength = useMemo(() => {
    if (!globalQuotes.length) return 0;
    return Math.round(globalQuotes.reduce((sum, text) => sum + text.length, 0) / globalQuotes.length);
  }, [globalQuotes]);

  const handleCopy = (text) => {
    navigator.clipboard?.writeText(text);
    setCopiedText(text);
    setTimeout(() => {
      setCopiedText((prev) => (prev === text ? '' : prev));
    }, 1500);
  };

  const handleSubmitQuote = async () => {
    const trimmed = quoteText.trim();
    if (!trimmed) return;
    await onAddPermanentQuote(trimmed);
    setQuoteText('');
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-gradient-to-br from-purple-500/10 to-pink-500/10 border border-purple-500/20 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-purple-500/20 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-purple-400" />
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-bold text-white leading-none">{globalQuotes.length}</p>
            <p className="text-[10px] sm:text-xs text-purple-300 mt-1">Permanent Quotes</p>
          </div>
        </div>

        <div className="bg-gradient-to-br from-blue-500/10 to-cyan-500/10 border border-blue-500/20 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-blue-500/20 flex items-center justify-center shrink-0">
            <Quote className="w-5 h-5 sm:w-6 sm:h-6 text-blue-400" />
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-bold text-white leading-none">{avgLength}</p>
            <p className="text-[10px] sm:text-xs text-blue-300 mt-1">Avg. Length</p>
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500/10 to-orange-500/10 border border-amber-500/20 rounded-xl sm:rounded-2xl p-3 sm:p-4 flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-amber-500/20 flex items-center justify-center shrink-0">
            <Edit2 className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400" />
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-bold text-white leading-none">
              {activeToday.text ? activeToday.text.split(/\s+/).filter(Boolean).length : 0}
            </p>
            <p className="text-[10px] sm:text-xs text-amber-300 mt-1">
              {activeToday.source === 'featured'
                ? "Today's Manual Pick"
                : activeToday.source === 'occasion'
                  ? "Occasion Quote Active"
                  : activeToday.source === 'scheduled'
                    ? "Legacy Dated Quote"
                    : "Today's Words"}
            </p>
          </div>
        </div>
      </div>

      {/* Add Permanent Quote Card */}
      <div className="bg-gradient-to-br from-[#1a1a1a]/90 to-[#0f0f0f]/90 border border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
              <Plus className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-white">Add Permanent Quote</h3>
              <p className="text-[10px] sm:text-xs text-white/40">
                Adds to the daily rotating pool. For date-based quotes, use Special Occasions.
              </p>
            </div>
          </div>

          {onOpenOccasions && (
            <button
              type="button"
              onClick={onOpenOccasions}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 text-xs font-semibold transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Special Occasions
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Quote className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-white/20" />
            <input
              type="text"
              value={quoteText}
              onChange={(e) => setQuoteText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmitQuote()}
              placeholder="Type a motivational quote..."
              className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 sm:pl-12 pr-3 sm:pr-4 py-3 sm:py-3.5 outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition text-xs sm:text-sm text-white placeholder:text-white/30"
            />
          </div>

          <button
            type="button"
            onClick={handleSubmitQuote}
            disabled={!quoteText.trim()}
            className="sm:w-auto w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:from-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed py-3 sm:py-3.5 px-6 rounded-xl font-semibold transition cursor-pointer text-white text-xs sm:text-sm shadow-lg hover:shadow-purple-500/20 flex items-center justify-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Quote
          </button>
        </div>
      </div>

      {/* Legacy Dated Quotes (only displayed if old records already exist in Firestore) */}
      {scheduledQuotes.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 sm:gap-3">
              <h3 className="text-base sm:text-lg font-semibold text-white">Legacy Dated Quotes</h3>
              <span className="text-[10px] sm:text-xs font-bold bg-cyan-500/20 text-cyan-300 px-2 sm:px-3 py-1 rounded-full border border-cyan-500/30">
                {scheduledQuotes.length}
              </span>
            </div>
            <span className="text-[10px] sm:text-xs text-white/40">
              Kept safely — add new date-based quotes inside Special Occasions
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
            {scheduledQuotes.map((item) => {
              const status = getScheduledQuoteStatus(item, todayStr);
              const isManualToday = isFeaturedActive && featuredQuote.text.trim() === item.text.trim();
              const isActiveShowing =
                isManualToday ||
                (activeToday.source === 'scheduled' && activeToday.scheduledId === item.id);
              const dateRangeText =
                item.fromDate === item.toDate
                  ? formatQuoteDateLabel(item.fromDate)
                  : `${formatQuoteDateLabel(item.fromDate)} → ${formatQuoteDateLabel(item.toDate)}`;

              return (
                <div
                  key={item.id}
                  className={`group relative bg-gradient-to-br from-[#1a1a1a]/90 to-[#0f0f0f]/90 border rounded-xl sm:rounded-2xl p-4 sm:p-5 hover:border-white/20 transition-all duration-300 hover:shadow-xl ${
                    isActiveShowing
                      ? 'border-cyan-400/55 shadow-lg shadow-cyan-500/10'
                      : 'border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_BADGE_STYLES[status]}`}>
                      {STATUS_LABELS[status]}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleScheduledRepeat(item.id)}
                      title="Click to toggle repeat every year"
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full border flex items-center gap-1 transition cursor-pointer ${
                        item.repeatYearly
                          ? 'bg-purple-500/15 text-purple-300 border-purple-400/30 hover:bg-purple-500/25'
                          : 'bg-white/5 text-white/45 border-white/10 hover:text-white/80'
                      }`}
                    >
                      <Repeat className="w-2.5 h-2.5" />
                      {item.repeatYearly ? 'Repeats Yearly' : 'One-Time'}
                    </button>
                  </div>

                  <p className="text-white/85 text-xs sm:text-sm leading-relaxed text-center italic mb-3 px-2 min-h-[44px] flex items-center justify-center">
                    "{item.text}"
                  </p>

                  <div className="flex items-center justify-center gap-1.5 mb-3 text-[10px] sm:text-[11px] text-cyan-300/80">
                    <Calendar className="w-3 h-3" />
                    <span>{dateRangeText}</span>
                  </div>

                  <QuoteActionBar
                    quoteText={item.text}
                    isSelectedForToday={isManualToday}
                    onSelectToday={onSelectForToday}
                    onCopy={handleCopy}
                    isCopied={copiedText === item.text}
                    onDelete={() => onDeleteScheduledQuote(item.id)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Permanent Quotes List Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 sm:gap-3">
          <h3 className="text-base sm:text-lg font-semibold text-white">All Permanent Quotes</h3>
          <span className="text-[10px] sm:text-xs font-bold bg-purple-500/20 text-purple-300 px-2 sm:px-3 py-1 rounded-full border border-purple-500/30">
            {globalQuotes.length}
          </span>
        </div>
        {globalQuotes.length > 0 && (
          <div className="text-[10px] sm:text-xs text-white/40">
            Daily rotation • {globalQuotes.length} days
          </div>
        )}
      </div>

      {/* Permanent Quotes Grid */}
      {globalQuotes.length === 0 ? (
        <div className="bg-gradient-to-br from-white/5 to-white/10 border border-dashed border-white/20 rounded-2xl sm:rounded-3xl p-8 sm:p-12 text-center">
          <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto mb-3 sm:mb-4 rounded-xl sm:rounded-2xl bg-gradient-to-br from-purple-500/20 to-pink-500/20 flex items-center justify-center">
            <Quote className="w-8 h-8 sm:w-10 sm:h-10 text-purple-400" />
          </div>
          <h4 className="text-base sm:text-lg font-semibold text-white mb-2">No permanent quotes yet</h4>
          <p className="text-xs sm:text-sm text-white/40 max-w-md mx-auto">
            Start adding inspirational quotes to motivate your users.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
          {globalQuotes.map((q, idx) => {
            const isManualToday = isFeaturedActive && featuredQuote.text.trim() === q.trim();
            const isToday =
              isManualToday ||
              (activeToday.source === 'rotating' && activeToday.quoteIndex === idx);
            const wordCount = q.split(/\s+/).filter(Boolean).length;
            const charCount = q.length;

            return (
              <div
                key={idx}
                className={`group relative bg-gradient-to-br from-[#1a1a1a]/90 to-[#0f0f0f]/90 border rounded-xl sm:rounded-2xl p-4 sm:p-5 hover:border-white/20 transition-all duration-300 hover:shadow-xl ${
                  isToday ? 'border-purple-500/50 shadow-lg shadow-purple-500/10' : 'border-white/10'
                }`}
              >
                {isToday && (
                  <div className="absolute -top-2 -right-2 bg-gradient-to-r from-purple-500 to-pink-500 text-white text-[9px] sm:text-[10px] font-bold px-2 sm:px-3 py-1 rounded-full shadow-lg flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                    {isManualToday ? 'SELECTED TODAY' : 'TODAY'}
                  </div>
                )}

                <div className="absolute top-3 sm:top-4 left-3 sm:left-4 w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/5 flex items-center justify-center">
                  <span className="text-[10px] sm:text-xs font-bold text-white/40">#{idx + 1}</span>
                </div>

                <div className="flex justify-center mb-2 sm:mb-3 mt-6 sm:mt-8">
                  <Quote className="w-6 h-6 sm:w-8 sm:h-8 text-purple-400/30" />
                </div>

                <p className="text-white/80 text-xs sm:text-sm leading-relaxed text-center italic mb-3 sm:mb-4 px-2 min-h-[50px] sm:min-h-[60px] flex items-center justify-center">
                  "{q}"
                </p>

                <div className="flex items-center justify-center gap-3 sm:gap-4 mb-2 sm:mb-3 text-[9px] sm:text-[10px] text-white/30">
                  <span>{wordCount} words</span>
                  <span>•</span>
                  <span>{charCount} chars</span>
                </div>

                <QuoteActionBar
                  quoteText={q}
                  isSelectedForToday={isManualToday}
                  onSelectToday={onSelectForToday}
                  onCopy={handleCopy}
                  isCopied={copiedText === q}
                  onDelete={() => onDeletePermanentQuote(idx)}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Helper Text */}
      <div className="bg-blue-500/10 border border-blue-500/20 rounded-2xl p-4 flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0 mt-0.5">
          <Sparkles className="w-4 h-4 text-blue-400" />
        </div>
        <div>
          <h4 className="text-sm font-semibold text-blue-300 mb-1">Quote Priority</h4>
          <p className="text-xs text-blue-200/60 leading-relaxed">
            <strong>Today</strong> manual pick → active <strong>Special Occasion</strong> quote → permanent daily
            rotation. To tie a quote together with an effect, background, or greeting, add it inside{' '}
            <strong>Special Occasions</strong>.
          </p>
        </div>
      </div>
    </div>
  );
};

export default QuotesTab;

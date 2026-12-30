// Shared utility functions

/**
 * Returns today's date as a YYYY-MM-DD string in local time.
 */
export const getTodayStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Compresses an image data URL to a smaller size using HTML Canvas.
 * @param {string} base64Str - The original base64 data URL.
 * @param {number} maxWidth - Maximum width of the compressed image.
 * @param {number} maxHeight - Maximum height of the compressed image.
 * @param {number} quality - Image quality (0.0 to 1.0).
 * @returns {Promise<string>} The compressed base64 data URL (JPEG).
 */
export const compressImage = (base64Str, maxWidth = 1920, maxHeight = 1080, quality = 0.7) => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      // Maintain aspect ratio
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      if (height > maxHeight) {
        width = Math.round((width * maxHeight) / height);
        height = maxHeight;
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      // Convert to JPEG with quality compression
      const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
      resolve(compressedDataUrl);
    };
    img.onerror = () => {
      // Return original if image loading fails
      resolve(base64Str);
    };
  });
};

/**
 * Fetches a remote image (when CORS allows) and compresses it to a lightweight JPEG data URL for offline caching.
 * Returns null if fetching or compression fails.
 * @param {string} url - Remote image URL.
 * @param {number} maxWidth - Maximum width for cached background.
 * @param {number} maxHeight - Maximum height for cached background.
 * @param {number} quality - JPEG compression quality (0.0 to 1.0).
 * @returns {Promise<string|null>}
 */
export const cacheRemoteImage = async (url, maxWidth = 1280, maxHeight = 720, quality = 0.65) => {
  if (!url) return null;
  if (url.startsWith('data:')) return url;

  try {
    const response = await fetch(url, { mode: 'cors', cache: 'no-cache' });
    if (!response.ok) return null;

    const blob = await response.blob();
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read image blob'));
      reader.readAsDataURL(blob);
    });

    if (typeof dataUrl !== 'string') return null;
    return await compressImage(dataUrl, maxWidth, maxHeight, quality);
  } catch {
    return null;
  }
};

const IP_GEO_PROVIDERS = [
  {
    name: 'freeipapi.com',
    buildUrl: (ip) => `https://freeipapi.com/api/json/${encodeURIComponent(ip)}`,
    parse: (data) => ({
      ok: Boolean(data && data.latitude !== undefined && data.longitude !== undefined),
      lat: data?.latitude,
      lng: data?.longitude,
      city: data?.cityName,
      country: data?.countryName
    })
  },
  {
    name: 'ipwho.is',
    buildUrl: (ip) => `https://ipwho.is/${encodeURIComponent(ip)}`,
    parse: (data) => ({
      ok: Boolean(data?.success),
      lat: data?.latitude,
      lng: data?.longitude,
      city: data?.city,
      country: data?.country
    })
  },
  {
    name: 'ipapi.co',
    buildUrl: (ip) => `https://ipapi.co/${encodeURIComponent(ip)}/json/`,
    parse: (data) => ({
      ok: Boolean(data && !data.error),
      lat: data?.latitude,
      lng: data?.longitude,
      city: data?.city,
      country: data?.country_name
    })
  },
  {
    name: 'geojs.io',
    buildUrl: (ip) => `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`,
    parse: (data) => ({
      ok: Boolean(data && data.latitude !== undefined && data.longitude !== undefined),
      lat: data?.latitude,
      lng: data?.longitude,
      city: data?.city,
      country: data?.country
    })
  }
];

function toFiniteCoord(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Normalizes a cached or resolved IP location record into finite numeric coordinates.
 */
export function normalizeGeoEntry(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') {
    return { cityCountry: entry, lat: null, lng: null };
  }
  const lat = toFiniteCoord(entry.lat);
  const lng = toFiniteCoord(entry.lng);
  const hasCoords = lat !== null && lng !== null && !(lat === 0 && lng === 0);
  return {
    cityCountry: entry.cityCountry || 'Unknown Location',
    lat: hasCoords ? lat : null,
    lng: hasCoords ? lng : null
  };
}

/**
 * Returns true if the cached IP location entry contains usable non-zero coordinates.
 */
export function hasValidGeoCoords(entry) {
  const normalized = normalizeGeoEntry(entry);
  return Boolean(normalized && normalized.lat !== null && normalized.lng !== null);
}

async function fetchJsonWithTimeout(url, timeoutMs, externalSignal) {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Resolves a public IP address to { cityCountry, lat, lng } using multiple CORS-friendly fallbacks.
 */
export async function resolveIpLocation(ip, signal) {
  if (!ip || typeof ip !== 'string') return null;
  const trimmedIp = ip.trim();
  if (!trimmedIp) return null;

  for (const provider of IP_GEO_PROVIDERS) {
    if (signal?.aborted) return null;
    try {
      const data = await fetchJsonWithTimeout(provider.buildUrl(trimmedIp), 5000, signal);
      if (!data) continue;

      const parsed = provider.parse(data);
      const lat = toFiniteCoord(parsed.lat);
      const lng = toFiniteCoord(parsed.lng);
      if (!parsed.ok || lat === null || lng === null || (lat === 0 && lng === 0)) {
        continue;
      }

      const city = typeof parsed.city === 'string' ? parsed.city.trim() : '';
      const country = typeof parsed.country === 'string' ? parsed.country.trim() : '';
      const cityCountry = city && country ? `${city}, ${country}` : country || city || 'Unknown Location';
      return { cityCountry, lat, lng };
    } catch (err) {
      if (signal?.aborted) return null;
      console.warn(`${provider.name} lookup failed for ${trimmedIp}:`, err?.message || err);
    }
  }

  return null;
}

const PUBLIC_IP_PROVIDERS = [
  { url: 'https://api.ipify.org?format=json', extract: (d) => d?.ip },
  { url: 'https://freeipapi.com/api/json', extract: (d) => d?.ipAddress },
  { url: 'https://ipwho.is/', extract: (d) => d?.ip },
  { url: 'https://get.geojs.io/v1/ip.json', extract: (d) => d?.ip }
];

/**
 * Races CORS-enabled public IP providers and returns the fastest valid IP string.
 */
export async function fetchPublicIp(signal) {
  if (signal?.aborted) return null;

  const raceController = new AbortController();
  const onExternalAbort = () => raceController.abort();
  if (signal) {
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const attempts = PUBLIC_IP_PROVIDERS.map(async (provider) => {
      const data = await fetchJsonWithTimeout(provider.url, 4000, raceController.signal);
      const rawIp = provider.extract(data);
      if (typeof rawIp === 'string' && rawIp.trim()) {
        return rawIp.trim();
      }
      throw new Error(`Invalid IP payload from ${provider.url}`);
    });

    return await Promise.any(attempts);
  } catch {
    return null;
  } finally {
    raceController.abort();
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

const FILE_EXTENSION_TLDS = /\.(js|mjs|cjs|ts|tsx|jsx|css|scss|less|html|htm|json|xml|md|txt|csv|log|py|java|c|cpp|h|php|rb|go|rs|sh|bat|ps1|png|jpg|jpeg|gif|svg|webp|pdf|zip|exe)$/i;
const LOCAL_HOST_REGEX = /^(localhost|(\d{1,3}(?:\.\d{1,3}){3}))(?::(\d{1,5}))?([/?#][^\s]*)?$/i;
const INTRANET_HOST_REGEX = /^([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)(?::(\d{1,5})([/?#][^\s]*)?|\/([^\s]*))$/;
const WINDOWS_DRIVE_PATH_REGEX = /^[a-zA-Z]:[\\/]/;
const DOMAIN_LIKE_REGEX = /^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?::\d{1,5})?(?:[/?#][^\s]*)?$/;
const VALID_TLD_REGEX = /\.(?:[a-zA-Z]{2,}|xn--[a-zA-Z0-9]+)$/i;

function isValidIpv4(ip) {
  const parts = ip.split('.');
  return parts.length === 4 && parts.every((p) => {
    const n = Number(p);
    return Number.isInteger(n) && n >= 0 && n <= 255;
  });
}

function windowsPathToFileUrl(winPath) {
  const normalized = winPath.replace(/\\/g, '/');
  return encodeURI(`file:///${normalized}`);
}

/**
 * Classifies URL-bar input into direct web navigation, Google search, or local-file path.
 */
export function resolveOmniboxInput(rawInput) {
  const trimmed = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!trimmed) return null;

  if (/^file:\/\//i.test(trimmed)) {
    return { kind: 'local-file', url: trimmed, displayLabel: trimmed };
  }
  if (WINDOWS_DRIVE_PATH_REGEX.test(trimmed)) {
    return { kind: 'local-file', url: windowsPathToFileUrl(trimmed), displayLabel: trimmed };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return { kind: 'url', url: parsed.href };
    } catch {
      return { kind: 'search', url: `https://www.google.com/search?q=${encodeURIComponent(trimmed)}` };
    }
  }

  if (/^(javascript|vbscript|data):/i.test(trimmed)) {
    return { kind: 'search', url: `https://www.google.com/search?q=${encodeURIComponent(trimmed)}` };
  }

  const localMatch = trimmed.match(LOCAL_HOST_REGEX);
  if (localMatch) {
    const host = localMatch[1].toLowerCase();
    const ipPart = localMatch[2];
    const port = localMatch[3] ? Number(localMatch[3]) : null;
    if (
      (host === 'localhost' || (ipPart && isValidIpv4(ipPart))) &&
      (port === null || (port >= 1 && port <= 65535))
    ) {
      try {
        const parsed = new URL(`http://${trimmed}`);
        return { kind: 'url', url: parsed.href };
      } catch {
        // Fall through to search
      }
    }
  }

  // Single-label intranet/LAN host with trailing slash or port (e.g. softech-2/, softech-2:8080, erp/login)
  const intranetMatch = trimmed.match(INTRANET_HOST_REGEX);
  if (intranetMatch) {
    const port = intranetMatch[2] ? Number(intranetMatch[2]) : null;
    if (port === null || (port >= 1 && port <= 65535)) {
      try {
        const parsed = new URL(`http://${trimmed}`);
        return { kind: 'url', url: parsed.href };
      } catch {
        // Fall through to search
      }
    }
  }

  if (!/\s/.test(trimmed) && DOMAIN_LIKE_REGEX.test(trimmed)) {
    const hostOnly = trimmed.split(/[/:?#]/)[0].split(':')[0];
    if (VALID_TLD_REGEX.test(hostOnly) && !FILE_EXTENSION_TLDS.test(hostOnly)) {
      try {
        const parsed = new URL(`https://${trimmed}`);
        return { kind: 'url', url: parsed.href };
      } catch {
        // Fall through to search
      }
    }
  }

  return { kind: 'search', url: `https://www.google.com/search?q=${encodeURIComponent(trimmed)}` };
}

/**
 * Normalizes a shortcut URL from Add/Edit modals using omnibox rules (supporting localhost, softech-2/, and bare domains).
 */
export function normalizeShortcutUrl(rawUrl) {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) return '';

  const resolved = resolveOmniboxInput(trimmed);
  if (resolved && (resolved.kind === 'url' || resolved.kind === 'local-file')) {
    return resolved.url;
  }
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getUtcDayIndex(dateStr) {
  if (!ISO_DATE_REGEX.test(dateStr)) {
    return Math.floor(Date.now() / 86400000);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

function isDateRangeActiveOnDate(fromDate, toDate, repeatYearly, dateStr = getTodayStr()) {
  if (!ISO_DATE_REGEX.test(dateStr) || !ISO_DATE_REGEX.test(fromDate) || !ISO_DATE_REGEX.test(toDate)) {
    return false;
  }

  if (!repeatYearly) {
    return dateStr >= fromDate && dateStr <= toDate;
  }

  const fromMD = fromDate.slice(5);
  const toMD = toDate.slice(5);
  const targetMD = dateStr.slice(5);

  if (fromMD <= toMD) {
    return targetMD >= fromMD && targetMD <= toMD;
  }
  return targetMD >= fromMD || targetMD <= toMD;
}

function getDateRangeStatus(fromDate, toDate, repeatYearly, todayStr, isActive) {
  if (isActive) return 'active';
  if (repeatYearly) return 'upcoming';
  if (fromDate && todayStr < fromDate) return 'upcoming';
  return 'expired';
}

/**
 * Returns true if a scheduled temporary quote is active on dateStr (YYYY-MM-DD).
 * Supports both one-time ranges and yearly repeating ranges (including Dec->Jan wrap).
 */
export function isScheduledQuoteActiveOnDate(item, dateStr = getTodayStr()) {
  if (!item || typeof item.text !== 'string' || !item.text.trim()) return false;
  return isDateRangeActiveOnDate(item.fromDate, item.toDate, item.repeatYearly, dateStr);
}

/**
 * Returns lifecycle status ('active' | 'upcoming' | 'expired') for a scheduled quote.
 */
export function getScheduledQuoteStatus(item, todayStr = getTodayStr()) {
  if (isScheduledQuoteActiveOnDate(item, todayStr)) return 'active';
  if (item?.repeatYearly) return 'upcoming';
  if (item?.fromDate && todayStr < item.fromDate) return 'upcoming';
  return 'expired';
}

/**
 * Built-in celebration effects for Special Occasions (add new effect IDs here as needed).
 */
export const CELEBRATION_EFFECTS = [
  { id: 'fireworks', label: 'Fireworks', description: 'Bursting festival rockets across the sky' },
  { id: 'confetti', label: 'Confetti', description: 'Colorful celebration ribbons falling down' },
  { id: 'snowfall', label: 'Snowfall', description: 'Soft drifting winter snowflakes' },
  { id: 'sparkles', label: 'Sparkles', description: 'Warm floating golden glints' },
  { id: 'lanterns', label: 'Sky Lanterns', description: 'Warm glowing paper lanterns drifting upward' },
  { id: 'petals', label: 'Flower Petals', description: 'Soft blossom petals tumbling in a warm breeze' },
  { id: 'balloons', label: 'Balloons', description: 'Glossy celebration balloons floating skyward' },
  { id: 'hearts', label: 'Floating Hearts', description: 'Delicate glowing hearts rising gently' },
  { id: 'shooting_stars', label: 'Shooting Stars', description: 'Graceful meteors streaking across stardust' },
  { id: 'none', label: 'Banner Only', description: 'Show the wish card without animation' }
];

const CELEBRATION_EFFECT_IDS = new Set(CELEBRATION_EFFECTS.map((effect) => effect.id));

export function normalizeCelebrationEffect(effectId) {
  return CELEBRATION_EFFECT_IDS.has(effectId) ? effectId : 'fireworks';
}

/**
 * Accent color tint presets for Special Occasions (inline RGBA values avoid Tailwind purging).
 */
export const OCCASION_ACCENTS = [
  {
    id: 'none',
    label: 'Default',
    swatch: '#e5e7eb',
    pillBg: 'rgba(255,255,255,0.10)',
    pillBorder: 'rgba(255,255,255,0.15)',
    pillText: 'rgba(255,255,255,0.92)',
    ringGlow: '0 0 0 1px rgba(255,255,255,0.22)'
  },
  {
    id: 'gold',
    label: 'Gold',
    swatch: '#fbbf24',
    pillBg: 'rgba(245,158,11,0.18)',
    pillBorder: 'rgba(251,191,36,0.42)',
    pillText: '#fef3c7',
    ringGlow: '0 0 0 1px rgba(251,191,36,0.45), 0 0 24px rgba(245,158,11,0.22)'
  },
  {
    id: 'cyan',
    label: 'Cyan',
    swatch: '#22d3ee',
    pillBg: 'rgba(6,182,212,0.18)',
    pillBorder: 'rgba(34,211,238,0.42)',
    pillText: '#cffafe',
    ringGlow: '0 0 0 1px rgba(34,211,238,0.45), 0 0 24px rgba(6,182,212,0.22)'
  },
  {
    id: 'rose',
    label: 'Rose',
    swatch: '#fb7185',
    pillBg: 'rgba(244,63,94,0.18)',
    pillBorder: 'rgba(251,113,133,0.42)',
    pillText: '#ffe4e6',
    ringGlow: '0 0 0 1px rgba(251,113,133,0.45), 0 0 24px rgba(244,63,94,0.22)'
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatch: '#34d399',
    pillBg: 'rgba(16,185,129,0.18)',
    pillBorder: 'rgba(52,211,153,0.42)',
    pillText: '#d1fae5',
    ringGlow: '0 0 0 1px rgba(52,211,153,0.45), 0 0 24px rgba(16,185,129,0.22)'
  },
  {
    id: 'purple',
    label: 'Purple',
    swatch: '#c084fc',
    pillBg: 'rgba(168,85,247,0.18)',
    pillBorder: 'rgba(192,132,252,0.42)',
    pillText: '#f3e8ff',
    ringGlow: '0 0 0 1px rgba(192,132,252,0.45), 0 0 24px rgba(168,85,247,0.22)'
  }
];

export function getOccasionAccentStyle(accentId) {
  return OCCASION_ACCENTS.find((item) => item.id === accentId) || OCCASION_ACCENTS[0];
}

export function resolveOccasionBackground(occasion, period = 'morning') {
  if (!occasion) return '';
  const periodUrl = typeof occasion?.bgPeriods?.[period] === 'string'
    ? occasion.bgPeriods[period].trim()
    : '';
  if (periodUrl) return periodUrl;
  return typeof occasion?.bgImage === 'string' ? occasion.bgImage.trim() : '';
}

function getNextOccasionStartDate(item, todayStr) {
  if (!item || !ISO_DATE_REGEX.test(item.fromDate) || !ISO_DATE_REGEX.test(todayStr)) return '';
  if (!item.repeatYearly) {
    return todayStr < item.fromDate ? item.fromDate : '';
  }

  const todayYear = Number(todayStr.slice(0, 4));
  const fromMD = item.fromDate.slice(5);
  const candidateThisYear = `${todayYear}-${fromMD}`;
  if (candidateThisYear > todayStr) return candidateThisYear;
  return `${todayYear + 1}-${fromMD}`;
}

/**
 * Supported entry types inside the Special Occasions tab.
 * Single-purpose types let admins schedule one change cleanly without filling out a full bundle.
 */
export const OCCASION_TYPES = [
  { id: 'full', label: 'Full Occasion', shortLabel: 'Full Occasion', description: 'Quote, effect, background, greeting & theme together' },
  { id: 'quote', label: 'Quote Only', shortLabel: 'Quote', description: 'Just a date-based quote override' },
  { id: 'effect', label: 'Effect & Wish', shortLabel: 'Effect', description: 'Just a celebration effect & wish banner' },
  { id: 'background', label: 'Background Only', shortLabel: 'Background', description: 'Just a date-based background image' },
  { id: 'greeting', label: 'Greeting Only', shortLabel: 'Greeting', description: 'Just a clock greeting text override' },
  { id: 'theme', label: 'Theme / Pill', shortLabel: 'Theme / Pill', description: 'Just an accent tint and/or countdown pill' }
];

const OCCASION_TYPE_IDS = new Set(OCCASION_TYPES.map((t) => t.id));

export function inferOccasionType(item) {
  if (item?.entryType && OCCASION_TYPE_IDS.has(item.entryType)) {
    return item.entryType;
  }
  const hasQuote = Boolean(typeof item?.quote === 'string' && item.quote.trim());
  const hasBg = Boolean(
    (typeof item?.bgImage === 'string' && item.bgImage.trim()) ||
    (item?.bgPeriods && Object.values(item.bgPeriods).some((v) => typeof v === 'string' && v.trim()))
  );
  const hasGreeting = Boolean(typeof item?.greetingText === 'string' && item.greetingText.trim());
  const hasTheme = Boolean((item?.accent && item.accent !== 'none') || item?.showPill);
  const count = [hasQuote, hasBg, hasGreeting, hasTheme].filter(Boolean).length;

  if (count >= 2) return 'full';
  if (hasQuote) return 'quote';
  if (hasBg) return 'background';
  if (hasGreeting) return 'greeting';
  if (hasTheme) return 'theme';
  return 'effect';
}

export function getOccasionTypeMeta(typeId) {
  return OCCASION_TYPES.find((t) => t.id === typeId) || OCCASION_TYPES[0];
}

function getActiveSpecialItemsSorted(specialDays, todayStr = getTodayStr()) {
  if (!Array.isArray(specialDays) || specialDays.length === 0) return [];

  const activeItems = specialDays.filter(
    (item) => item?.enabled !== false && isSpecialDayActiveOnDate(item, todayStr)
  );
  // Prefer the most specific (shortest) matching window when multiple entries overlap
  activeItems.sort((a, b) => {
    const spanA = Math.max(0, getUtcDayIndex(a.toDate) - getUtcDayIndex(a.fromDate));
    const spanB = Math.max(0, getUtcDayIndex(b.toDate) - getUtcDayIndex(b.fromDate));
    return spanA - spanB;
  });
  return activeItems;
}

export function resolveOccasionPill(specialDays, todayStr = getTodayStr()) {
  if (!Array.isArray(specialDays) || specialDays.length === 0) return null;

  const activeWithPill = getActiveSpecialItemsSorted(specialDays, todayStr).filter((item) => {
    const type = inferOccasionType(item);
    return item.showPill && (type === 'full' || type === 'theme');
  });
  if (activeWithPill.length > 0) {
    const active = activeWithPill[0];
    return {
      type: 'active',
      label: active.title,
      accent: active.accent || 'none',
      occasion: active
    };
  }

  let bestCountdown = null;
  const todayIdx = getUtcDayIndex(todayStr);

  for (const item of specialDays) {
    if (!item || item.enabled === false || !item.showPill) continue;
    const type = inferOccasionType(item);
    if (type !== 'full' && type !== 'theme') continue;
    if (typeof item.title !== 'string' || !item.title.trim()) continue;
    if (isSpecialDayActiveOnDate(item, todayStr)) continue;

    const maxDays = Number.isFinite(Number(item.countdownDaysBefore))
      ? Math.max(0, Math.min(30, Number(item.countdownDaysBefore)))
      : 0;
    if (maxDays <= 0) continue;

    const nextStart = getNextOccasionStartDate(item, todayStr);
    if (!nextStart) continue;

    const daysUntil = getUtcDayIndex(nextStart) - todayIdx;
    if (daysUntil >= 1 && daysUntil <= maxDays) {
      if (!bestCountdown || daysUntil < bestCountdown.daysUntil) {
        bestCountdown = {
          type: 'countdown',
          daysUntil,
          label: daysUntil === 1 ? `Tomorrow: ${item.title}` : `${daysUntil} days until ${item.title}`,
          accent: item.accent || 'none',
          occasion: item
        };
      }
    }
  }

  return bestCountdown;
}

/**
 * Resolves each Special Occasion feature independently so single-purpose entries
 * (e.g. a Background Only + a Quote Only + an Effect Only) combine cleanly on the same day.
 */
export function resolveActiveOccasionLayers(specialDays, todayStr = getTodayStr()) {
  const active = getActiveSpecialItemsSorted(specialDays, todayStr);

  const quoteItem = active.find((item) => {
    const type = inferOccasionType(item);
    return (type === 'full' || type === 'quote') && typeof item.quote === 'string' && item.quote.trim();
  }) || null;

  const greetingItem = active.find((item) => {
    const type = inferOccasionType(item);
    return (type === 'full' || type === 'greeting') && typeof item.greetingText === 'string' && item.greetingText.trim();
  }) || null;

  const accentItem = active.find((item) => {
    const type = inferOccasionType(item);
    return (type === 'full' || type === 'theme') && item.accent && item.accent !== 'none';
  }) || null;

  const celebration = active.find((item) => {
    const type = inferOccasionType(item);
    return type === 'full' || type === 'effect';
  }) || null;

  return {
    quote: quoteItem ? quoteItem.quote.trim() : '',
    quoteItem,
    greetingText: greetingItem ? greetingItem.greetingText.trim() : '',
    greetingItem,
    accent: accentItem ? accentItem.accent : 'none',
    accentItem,
    celebration,
    getBackgroundUrl: (period = 'morning') => {
      const bgItem = active.find((item) => {
        const type = inferOccasionType(item);
        return (type === 'full' || type === 'background') && Boolean(resolveOccasionBackground(item, period));
      });
      return bgItem ? resolveOccasionBackground(bgItem, period) : '';
    },
    pill: resolveOccasionPill(specialDays, todayStr)
  };
}

export function isSpecialDayActiveOnDate(item, dateStr = getTodayStr()) {
  if (!item || typeof item.title !== 'string' || !item.title.trim()) return false;
  return isDateRangeActiveOnDate(item.fromDate, item.toDate, item.repeatYearly, dateStr);
}

export function getSpecialDayStatus(item, todayStr = getTodayStr()) {
  if (isSpecialDayActiveOnDate(item, todayStr)) return 'active';
  return getDateRangeStatus(item?.fromDate, item?.toDate, item?.repeatYearly, todayStr, false);
}

export function getSpecialDaySeenKey(item, todayStr = getTodayStr()) {
  if (item?.frequency === 'always') return null;
  const safeId = item?.id || item?.fromDate || 'special';
  if (item?.frequency === 'daily') {
    return `celebration_seen_${safeId}_${todayStr}`;
  }
  if (!item?.repeatYearly) {
    return `celebration_seen_${safeId}_${item?.fromDate || 'once'}`;
  }

  const fromMD = ISO_DATE_REGEX.test(item.fromDate) ? item.fromDate.slice(5) : '';
  const toMD = ISO_DATE_REGEX.test(item.toDate) ? item.toDate.slice(5) : '';
  const targetMD = ISO_DATE_REGEX.test(todayStr) ? todayStr.slice(5) : '';
  const baseYear = Number(todayStr.slice(0, 4)) || new Date().getFullYear();
  const cycleYear = fromMD > toMD && targetMD <= toMD ? baseYear - 1 : baseYear;
  return `celebration_seen_${safeId}_${cycleYear}`;
}

export function resolveActiveSpecialDay(specialDays, todayStr = getTodayStr()) {
  const activeItems = getActiveSpecialItemsSorted(specialDays, todayStr);
  return activeItems.length > 0 ? activeItems[0] : null;
}

/**
 * Formats YYYY-MM-DD with explicit year for admin display (e.g. "25 Dec 2026").
 */
export function formatQuoteDateLabel(dateStr) {
  if (!ISO_DATE_REGEX.test(dateStr)) return dateStr || '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

/**
 * Resolves today's homepage quote with priority:
 * 1) Manual "Select for Today" override, 2) Active Special Occasion quote,
 * 3) Legacy scheduled quotes, 4) Rotating permanent quotes, 5) Fallback quotes.
 */
export function resolveActiveHomepageQuote(settings, todayStr = getTodayStr(), fallbackQuotes = []) {
  const featured = settings?.featuredQuote;
  if (featured && featured.date === todayStr && typeof featured.text === 'string' && featured.text.trim()) {
    return {
      text: featured.text.trim(),
      source: 'featured',
      quoteIndex: -1,
      scheduledId: null
    };
  }

  const layers = resolveActiveOccasionLayers(settings?.specialDays, todayStr);
  if (layers.quote) {
    return {
      text: layers.quote,
      source: 'occasion',
      quoteIndex: -1,
      scheduledId: layers.quoteItem?.id || null
    };
  }

  const dayIndex = getUtcDayIndex(todayStr);
  const scheduled = Array.isArray(settings?.scheduledQuotes)
    ? settings.scheduledQuotes.filter((q) => isScheduledQuoteActiveOnDate(q, todayStr))
    : [];

  if (scheduled.length > 0) {
    const picked = scheduled[dayIndex % scheduled.length];
    return {
      text: picked.text.trim(),
      source: 'scheduled',
      quoteIndex: -1,
      scheduledId: picked.id || null
    };
  }

  const cloudPool = Array.isArray(settings?.quotes)
    ? settings.quotes.filter((q) => typeof q === 'string' && q.trim())
    : [];

  if (cloudPool.length > 0) {
    const idx = dayIndex % cloudPool.length;
    return {
      text: cloudPool[idx].trim(),
      source: 'rotating',
      quoteIndex: idx,
      scheduledId: null
    };
  }

  if (fallbackQuotes.length > 0) {
    return {
      text: fallbackQuotes[dayIndex % fallbackQuotes.length],
      source: 'fallback',
      quoteIndex: -1,
      scheduledId: null
    };
  }

  return { text: '', source: 'fallback', quoteIndex: -1, scheduledId: null };
}

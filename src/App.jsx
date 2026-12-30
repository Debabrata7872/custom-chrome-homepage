import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Plus, Trash2, CloudSun, MapPin, Image as ImageIcon, X, Loader2, CheckCircle, LogOut, ShieldCheck, Settings, RefreshCw, GripVertical, Pencil, Check, Calendar, Mail, Eye, EyeOff, Globe, ArrowRight, Sparkles } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

// --- Firebase Imports ---
import { auth, db } from './firebase';
import { signInWithPopup, GoogleAuthProvider, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, fetchSignInMethodsForEmail, isSignInWithEmailLink, signInWithEmailLink, updateProfile, signInAnonymously, linkWithCredential, EmailAuthProvider, sendEmailVerification, signInWithCredential, signInWithCustomToken } from 'firebase/auth';
import { doc, setDoc, getDoc, getDocFromServer, runTransaction, updateDoc, increment, arrayUnion, onSnapshot } from 'firebase/firestore';

// --- Drag and Drop ---
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, rectSortingStrategy, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// --- Custom Components ---
import AdminPanel from './components/AdminPanel';
import SortableLink from './components/SortableLink';
import CelebrationOverlay from './components/CelebrationOverlay';

// --- Constants & Utils ---
import { ADMIN_EMAIL, MAX_LINKS } from './constants';
import { getTodayStr, compressImage, cacheRemoteImage, fetchPublicIp, resolveOmniboxInput, normalizeShortcutUrl, resolveActiveHomepageQuote, resolveActiveOccasionLayers, getSpecialDaySeenKey, getOccasionAccentStyle } from './utils';
import DEFAULT_BG_IMAGE from './assets/default-bg.jpg';

const CACHED_BG_URL_KEY = 'cachedBgUrl';
const CACHED_BG_DATA_KEY = 'cachedBgData';
const STRONG_PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*[!@#$&*]).{6,}$/;
const STRONG_PASSWORD_MSG = 'Password must be 6+ chars, include 1 uppercase & 1 special character (!@#$&*).';
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

const postAuthApi = async (endpoint, payload) => {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }
  return data;
};

const AUTH_ERROR_MESSAGES = {
  'auth/wrong-password': 'Wrong password. Please try again.',
  'auth/invalid-credential': 'Invalid sign-in details. Please try again.',
  'auth/user-not-found': 'No account found with this email.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/email-already-in-use': 'This email is already registered. Please sign in with your password or Google.',
  'auth/credential-already-in-use': 'This account is already registered. Please sign in to it instead.',
  'auth/account-exists-with-different-credential': 'This email is linked to another sign-in method. Please try that option instead.',
  'auth/popup-closed-by-user': 'Sign-in was cancelled. You can try again anytime.',
  'auth/cancelled-popup-request': 'Sign-in was cancelled. Please try again.',
  'auth/popup-blocked': 'Pop-up was blocked by your browser. Please allow pop-ups and try again.',
  'auth/too-many-requests': 'Too many failed attempts. Please wait a moment and try again.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/weak-password': 'Password is too weak. Please choose a stronger one.',
  'auth/network-request-failed': 'Connection issue. Please check your internet and try again.',
  'auth/invalid-action-code': 'This sign-in link has expired or already been used.',
  'auth/expired-action-code': 'This sign-in link has expired. Please request a new one.',
  'auth/requires-recent-login': 'Please sign in again to complete this action.',
  'auth/unauthorized-domain': 'Sign-in is not available from this address right now.',
  'auth/operation-not-allowed': 'This sign-in option is currently unavailable.',
  'auth/operation-not-supported-in-this-environment': 'Sign-in is not supported in this browser window.',
  'auth/web-storage-unsupported': 'Please enable cookies and browser storage to sign in.',
  'auth/internal-error': 'Something went wrong while connecting. Please try again.'
};

const TECHNICAL_ERROR_PATTERN = /firebase|firestore|vite_|app_url|\benv\b|access token|redirect url|failed to fetch|networkerror|typeerror|syntaxerror|json|request failed|oauth|chromium|stack|permission|quota|econn|enotfound|smtp|socket|timeout|err_/i;

const formatFirebaseAuthError = (err, fallback = 'Something went wrong. Please try again.') => {
  if (err?.code && AUTH_ERROR_MESSAGES[err.code]) {
    return AUTH_ERROR_MESSAGES[err.code];
  }
  if (typeof err?.code === 'string' && err.code.startsWith('auth/')) {
    return fallback;
  }
  const cleaned = (typeof err === 'string' ? err : err?.message || '')
    .replace(/^Firebase:\s*/i, '')
    .replace(/\s*\(auth\/[^)]+\)\.?$/i, '')
    .trim();
  if (!cleaned || /^Error\.?$/i.test(cleaned) || TECHNICAL_ERROR_PATTERN.test(cleaned)) {
    return fallback;
  }
  return cleaned;
};

const createStrongPassword = () => {
  const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const digits = '0123456789';
  const symbols = '!@#$&*';
  const all = `abcdefghijklmnopqrstuvwxyz${upper}${digits}${symbols}`;
  let result =
    upper.charAt(Math.floor(Math.random() * upper.length)) +
    digits.charAt(Math.floor(Math.random() * digits.length));
  for (let i = 0; i < 13; i++) {
    result += all.charAt(Math.floor(Math.random() * all.length));
  }
  return `${result}${symbols.charAt(Math.floor(Math.random() * symbols.length))}`;
};

const getPasswordStrength = (pwd) => {
  if (!pwd) return null;
  let score = 0;
  if (pwd.length >= 6) score += 1;
  if (pwd.length >= 10) score += 1;
  if (/[A-Z]/.test(pwd)) score += 1;
  if (/[0-9]/.test(pwd)) score += 1;
  if (/[!@#$&*]/.test(pwd)) score += 1;

  if (!STRONG_PASSWORD_REGEX.test(pwd)) {
    return score >= 3
      ? { label: 'Fair', textColor: 'text-amber-400', barColor: 'bg-amber-400', bars: 2 }
      : { label: 'Weak', textColor: 'text-red-400', barColor: 'bg-red-400', bars: 1 };
  }

  return score >= 5
    ? { label: 'Very Strong', textColor: 'text-emerald-400', barColor: 'bg-emerald-400', bars: 3 }
    : { label: 'Strong', textColor: 'text-green-400', barColor: 'bg-green-400', bars: 3 };
};

const DEFAULT_LOCATION = {
  city: 'Barrackpore',
  timezone: 'Asia/Kolkata',
  temp: '28°C',
  desc: 'Partly Cloudy',
  icon: null
};

const DEFAULT_TASKS = [
  { id: 1, text: 'Review project proposals', completed: false },
  { id: 2, text: 'Reply to emails', completed: true }
];

const USER_STORAGE_KEYS = [
  'links',
  'tasksByDate',
  'currentLocation',
  'customBg',
  'customBgBlur',
  'userName',
  'is24Hour',
  'showSeconds',
  'cached_user',
  'login_method',
  'user_ip_stored',
  'totalTimeSpent',
  'timeSpentByDate',
  'emailForSignIn'
];

const hasChromeLocalStorage = () =>
  typeof window !== 'undefined' &&
  window.location.protocol === 'chrome-extension:' &&
  window.chrome &&
  window.chrome.storage &&
  window.chrome.storage.local;

const safeJsonParse = (raw, fallback) => {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const resolveLoginMethod = (currentUser) => {
  if (currentUser.email) {
    const isGoogle = currentUser.providerData.some((p) => p.providerId === 'google.com');
    return isGoogle ? 'google' : 'email';
  }
  const cachedMethod = localStorage.getItem('login_method');
  if (cachedMethod === 'named_guest' || cachedMethod === 'guest') {
    return cachedMethod;
  }
  return currentUser.displayName && currentUser.displayName !== 'Guest' ? 'named_guest' : 'guest';
};

const normalizeUserDocData = (data, currentUser) => {
  const todayStr = getTodayStr();
  const tasksByDate = data.tasksByDate
    ? data.tasksByDate
    : data.tasks
      ? { [todayStr]: data.tasks }
      : {};
  const loc = data.currentLocation || DEFAULT_LOCATION;

  return {
    links: Array.isArray(data.links) ? data.links : DEFAULT_LINKS,
    tasksByDate,
    currentLocation: {
      city: loc.city ?? DEFAULT_LOCATION.city,
      timezone: loc.timezone ?? DEFAULT_LOCATION.timezone,
      timezoneOffset: loc.timezoneOffset ?? undefined,
      temp: loc.temp ?? DEFAULT_LOCATION.temp,
      desc: loc.desc ?? DEFAULT_LOCATION.desc,
      icon: loc.icon ?? null
    },
    customBg: data.customBg ?? null,
    customBgBlur: data.customBgBlur !== undefined ? data.customBgBlur : true,
    userName: data.userName ?? (currentUser?.displayName || ''),
    email: data.email ?? currentUser?.email ?? null,
    is24Hour: data.is24Hour !== undefined ? data.is24Hour : false,
    showSeconds: data.showSeconds !== undefined ? data.showSeconds : true
  };
};

const areUserStatesEqual = (dbData, localState) => {
  if (!dbData) return false;
  if ((dbData.userName ?? '') !== (localState.userName ?? '')) return false;
  if ((dbData.customBg ?? null) !== (localState.customBg ?? null)) return false;
  if ((dbData.customBgBlur ?? true) !== (localState.customBgBlur ?? true)) return false;
  if ((dbData.is24Hour ?? false) !== (localState.is24Hour ?? false)) return false;
  if ((dbData.showSeconds ?? true) !== (localState.showSeconds ?? true)) return false;

  const dbLoc = dbData.currentLocation || DEFAULT_LOCATION;
  const localLoc = localState.currentLocation || DEFAULT_LOCATION;
  if (
    (dbLoc.city ?? DEFAULT_LOCATION.city) !== (localLoc.city ?? DEFAULT_LOCATION.city) ||
    (dbLoc.timezone ?? DEFAULT_LOCATION.timezone) !== (localLoc.timezone ?? DEFAULT_LOCATION.timezone) ||
    (dbLoc.temp ?? DEFAULT_LOCATION.temp) !== (localLoc.temp ?? DEFAULT_LOCATION.temp) ||
    (dbLoc.desc ?? DEFAULT_LOCATION.desc) !== (localLoc.desc ?? DEFAULT_LOCATION.desc) ||
    (dbLoc.icon ?? null) !== (localLoc.icon ?? null) ||
    (dbLoc.timezoneOffset ?? undefined) !== (localLoc.timezoneOffset ?? undefined)
  ) {
    return false;
  }

  const dbLinks = dbData.links || [];
  const localLinks = localState.links || [];
  if (dbLinks.length !== localLinks.length) return false;
  for (let i = 0; i < localLinks.length; i++) {
    if (
      dbLinks[i].id !== localLinks[i].id ||
      dbLinks[i].name !== localLinks[i].name ||
      dbLinks[i].url !== localLinks[i].url ||
      dbLinks[i].icon !== localLinks[i].icon
    ) {
      return false;
    }
  }

  return JSON.stringify(dbData.tasksByDate || {}) === JSON.stringify(localState.tasksByDate || {});
};

const readLocalGuestBackup = () => {
  const todayStr = getTodayStr();
  return {
    links: safeJsonParse(localStorage.getItem('links'), DEFAULT_LINKS),
    tasksByDate: safeJsonParse(localStorage.getItem('tasksByDate'), {}),
    currentLocation: safeJsonParse(localStorage.getItem('currentLocation'), DEFAULT_LOCATION),
    customBg: safeJsonParse(localStorage.getItem('customBg'), null),
    customBgBlur: safeJsonParse(localStorage.getItem('customBgBlur'), true),
    is24Hour: safeJsonParse(localStorage.getItem('is24Hour'), false),
    showSeconds: safeJsonParse(localStorage.getItem('showSeconds'), true),
    totalTimeSpent: parseInt(localStorage.getItem('totalTimeSpent') || '0', 10) || 0,
    timeSpentByDate: safeJsonParse(localStorage.getItem('timeSpentByDate'), { [todayStr]: 0 })
  };
};

const persistUserBundleToStorage = (bundle, cachedUserInfo = null, loginMethod = null) => {
  try {
    localStorage.setItem('links', JSON.stringify(bundle.links));
    localStorage.setItem('tasksByDate', JSON.stringify(bundle.tasksByDate));
    localStorage.setItem('currentLocation', JSON.stringify(bundle.currentLocation));
    if (bundle.customBg) localStorage.setItem('customBg', JSON.stringify(bundle.customBg));
    else localStorage.removeItem('customBg');
    localStorage.setItem('customBgBlur', JSON.stringify(bundle.customBgBlur));
    localStorage.setItem('userName', JSON.stringify(bundle.userName));
    localStorage.setItem('is24Hour', JSON.stringify(bundle.is24Hour));
    localStorage.setItem('showSeconds', JSON.stringify(bundle.showSeconds));
    if (cachedUserInfo) localStorage.setItem('cached_user', JSON.stringify(cachedUserInfo));
    if (loginMethod) localStorage.setItem('login_method', loginMethod);

    if (hasChromeLocalStorage()) {
      const payload = {
        links: bundle.links,
        tasksByDate: bundle.tasksByDate,
        currentLocation: bundle.currentLocation,
        customBg: bundle.customBg,
        customBgBlur: bundle.customBgBlur,
        userName: bundle.userName,
        is24Hour: bundle.is24Hour,
        showSeconds: bundle.showSeconds
      };
      if (cachedUserInfo) payload.cached_user = cachedUserInfo;
      if (loginMethod) payload.login_method = loginMethod;
      window.chrome.storage.local.set(payload);
    }
  } catch (e) {
    console.error("Failed to sync state to storage:", e);
  }
};

const clearUserStoragePreserveBgCache = () => {
  try {
    USER_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
    if (hasChromeLocalStorage()) {
      window.chrome.storage.local.clear();
    }
  } catch (e) {
    console.error("Failed to clear storage:", e);
  }
};

const ensureUserDocument = async (docRef, currentUser, profile = null) => {
  // Always check server directly first; throws when offline so existing docs are never overwritten
  const serverSnap = await getDocFromServer(docRef);
  if (serverSnap.exists()) {
    return { data: serverSnap.data(), created: false };
  }

  return runTransaction(db, async (tx) => {
    const txSnap = await tx.get(docRef);
    if (txSnap.exists()) {
      return { data: txSnap.data(), created: false };
    }

    const todayStr = getTodayStr();
    const backup = profile?.preserveLocalState ? readLocalGuestBackup() : null;
    const fallbackName = currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'Friend');

    const newData = {
      links: backup ? backup.links : DEFAULT_LINKS,
      tasksByDate: backup && Object.keys(backup.tasksByDate).length > 0
        ? backup.tasksByDate
        : { [todayStr]: DEFAULT_TASKS },
      currentLocation: backup ? backup.currentLocation : DEFAULT_LOCATION,
      customBg: backup ? backup.customBg : null,
      customBgBlur: backup ? backup.customBgBlur : true,
      userName: profile?.userName || fallbackName,
      email: currentUser.email || null,
      totalTimeSpent: backup ? backup.totalTimeSpent : 0,
      timeSpentByDate: backup ? backup.timeSpentByDate : { [todayStr]: 0 },
      loginDates: [todayStr],
      lastActive: new Date().toISOString(),
      [`firstLogin_${todayStr}`]: new Date().toISOString(),
      is24Hour: backup ? backup.is24Hour : false,
      showSeconds: backup ? backup.showSeconds : true
    };

    tx.set(docRef, newData);
    return { data: newData, created: true };
  });
};

const MOTIVATIONAL_QUOTES = [
  "The only way to do great work is to love what you do.",
  "Make each day your masterpiece.",
  "Someday is not a day of the week.",
  "It’s not whether you get knocked down, it’s whether you get up.",
  "The future belongs to those who believe in the beauty of their dreams.",
  "Do what you can, with all you have, wherever you are.",
  "You are never too old to set another goal or to dream a new dream.",
  "Focus on being productive instead of busy.",
  "Small daily improvements over time lead to stunning results.",
  "Don't wait. The time will never be just right."
];

const DYNAMIC_BACKGROUNDS = {
  morning: ['https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?q=80&w=2070&auto=format&fit=crop'],
  afternoon: ['https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=2070&auto=format&fit=crop'],
  evening: ['https://images.unsplash.com/photo-1472141521881-95d0e87e2e39?q=80&w=2072&auto=format&fit=crop'],
  night: ['https://images.unsplash.com/photo-1419242902214-272b3f66ee7a?q=80&w=2013&auto=format&fit=crop']
};

const DEFAULT_LINKS = [
  { id: '1', name: 'YouTube', url: 'https://youtube.com', icon: 'youtube' },
  { id: '2', name: 'GitHub', url: 'https://github.com', icon: 'github' },
  { id: '3', name: 'Gmail', url: 'https://mail.google.com', icon: 'gmail' },
  { id: '4', name: 'ChatGPT', url: 'https://chat.openai.com', icon: 'chatgpt' },
  { id: '5', name: 'Gemini', url: 'https://gemini.google.com', icon: 'gemini' },
  { id: '6', name: 'LinkedIn', url: 'https://linkedin.com', icon: 'linkedin' },
];

// ── Sortable Task Item ──────────────────────────────────────────────────────
function SortableTaskItem({ task, editingTaskId, editingTaskText, setEditingTaskText, startEditTask, saveEditTask, cancelEditTask, toggleTask, deleteTask }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  const inputRef = useRef(null);
  const skipBlurSaveRef = useRef(false);

  useEffect(() => {
    if (editingTaskId === task.id) {
      skipBlurSaveRef.current = false;
      inputRef.current?.focus();
    }
  }, [editingTaskId, task.id]);

  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-all ${
        isDragging ? 'bg-white/15 border-white/30 shadow-2xl' : 'bg-white/5 hover:bg-white/10 border-white/8 hover:border-white/18'
      }`}
    >
      {/* Drag handle */}
      <button
        {...attributes}
        {...listeners}
        className="shrink-0 p-0.5 text-white/20 hover:text-white/60 cursor-grab active:cursor-grabbing transition-colors touch-none"
        tabIndex={-1}
      >
        <GripVertical className="w-3.5 h-3.5" />
      </button>

      {/* Checkbox */}
      <button
        onClick={() => toggleTask(task.id)}
        className={`w-5 h-5 rounded-lg border-2 flex items-center justify-center shrink-0 transition-all cursor-pointer ${
          task.completed ? 'bg-blue-500 border-blue-500 shadow-md shadow-blue-500/40' : 'border-white/25 hover:border-blue-400/60'
        }`}
      >
        {task.completed && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
      </button>

      {/* Text / Edit input */}
      <div className="flex-1 min-w-0">
        {editingTaskId === task.id ? (
          <input
            ref={inputRef}
            value={editingTaskText}
            onChange={(e) => setEditingTaskText(e.target.value)}
            onBlur={() => {
              if (skipBlurSaveRef.current) {
                skipBlurSaveRef.current = false;
                return;
              }
              saveEditTask(task.id);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveEditTask(task.id);
              if (e.key === 'Escape') {
                skipBlurSaveRef.current = true;
                cancelEditTask();
              }
            }}
            className="w-full bg-white/10 border border-blue-400/50 rounded-lg px-2 py-0.5 text-sm text-white outline-none"
          />
        ) : (
          <span
            title={task.text}
            onDoubleClick={() => !task.completed && startEditTask(task)}
            className={`block text-sm truncate select-none transition-colors ${
              task.completed ? 'text-white/30 line-through' : 'text-white/85 cursor-text'
            }`}
          >
            {task.text}
          </span>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-1 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
        {!task.completed && editingTaskId !== task.id && (
          <button
            onClick={() => startEditTask(task)}
            className="p-1.5 bg-white/8 hover:bg-blue-500/30 text-white/40 hover:text-blue-300 rounded-lg transition-all cursor-pointer"
            title="Edit task"
          >
            <Pencil className="w-3 h-3" />
          </button>
        )}
        <button
          onClick={() => deleteTask(task.id)}
          className="p-1.5 bg-white/8 hover:bg-red-500/30 text-white/40 hover:text-red-300 rounded-lg transition-all cursor-pointer"
          title="Delete task"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

/**
 * Renders the full-screen background image and dark vignette overlays.
 */
function BackgroundBackdrop({ imageUrl, isBlurred }) {
  return (
    <>
      <div
        className="absolute inset-0 bg-cover bg-center transition-all duration-1000 ease-in-out"
        style={{
          backgroundImage: `url(${imageUrl})`,
          filter: isBlurred ? 'blur(3px)' : 'none',
          transform: isBlurred ? 'scale(1.05)' : 'scale(1)'
        }}
      />
      {/* Rich layered overlay: dark vignette + subtle gradient tint */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/30 to-black/70" />
      <div className="absolute inset-0 bg-gradient-to-tr from-blue-950/20 via-transparent to-purple-950/20" />
    </>
  );
}

/**
 * Password input with an inline show/hide eye toggle button.
 */
function PasswordField({ value, onChange, placeholder, required = true }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        className="w-full bg-white/5 border border-white/10 rounded-2xl pl-4 pr-11 py-3 text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 transition-colors text-sm"
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        title={visible ? 'Hide password' : 'Show password'}
        className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-white/40 hover:text-white/80 transition-colors cursor-pointer"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

/**
 * Compact pill switch with elastic droplet slide animation.
 */
function ElasticSwitch({ checked, activeTrackClass, animPhase, onAnimEnd }) {
  const animClass =
    animPhase === 'to-on'
      ? 'anim-to-on'
      : animPhase === 'to-off'
        ? 'anim-to-off'
        : '';

  return (
    <span
      className={`elastic-toggle-track shrink-0 ${
        checked ? activeTrackClass : 'bg-white/15'
      }`}
    >
      <span
        onAnimationEnd={onAnimEnd}
        className={`elastic-toggle-thumb ${checked ? 'is-on' : 'is-off'} ${animClass}`}
      />
    </span>
  );
}

/**
 * Compact toggle card button for clock and appearance settings.
 */
function ElasticToggleButton({
  label,
  checked,
  disabled = false,
  onToggle,
  activeCardClass,
  activeTrackClass,
  compact = true
}) {
  const [animPhase, setAnimPhase] = useState(null);

  const handleClick = () => {
    if (!disabled) {
      setAnimPhase(checked ? 'to-off' : 'to-on');
    }
    onToggle();
  };

  if (!compact) {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="w-full text-left px-3 py-2 rounded-lg transition-colors duration-300 flex items-center justify-between text-xs text-white/80 hover:bg-white/5 cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-pink-400" />
          {label}
        </span>
        <ElasticSwitch
          checked={checked}
          activeTrackClass={activeTrackClass}
          animPhase={animPhase}
          onAnimEnd={() => setAnimPhase(null)}
        />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`px-2.5 py-2 rounded-xl border transition-all duration-300 flex items-center justify-between gap-1.5 text-xs ${
        disabled
          ? 'opacity-40 cursor-not-allowed border-white/8 bg-white/3 text-white/50'
          : checked
            ? `${activeCardClass} text-white cursor-pointer`
            : 'bg-white/5 hover:bg-white/8 border-white/10 text-white/70 cursor-pointer'
      }`}
    >
      <span className="font-medium text-[11px]">{label}</span>
      <ElasticSwitch
        checked={checked}
        activeTrackClass={activeTrackClass}
        animPhase={animPhase}
        onAnimEnd={() => setAnimPhase(null)}
      />
    </button>
  );
}

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem('cached_user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [authLoading, setAuthLoading] = useState(() => {
    try {
      return !localStorage.getItem('cached_user');
    } catch {
      return true;
    }
  });
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [isRestored, setIsRestored] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  // --- NEW AUTH STATES ---
  const [authStep, setAuthStep] = useState('onboarding'); // 'onboarding', 'email', 'login', 'signup'
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [signupName, setSignupName] = useState('');
  const [typedName, setTypedName] = useState('');
  const [linkEmail, setLinkEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkError, setLinkError] = useState('');
  const [linkSuccess, setLinkSuccess] = useState('');
  const [isLinking, setIsLinking] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isBanned, setIsBanned] = useState(false);
  const [isDeleted, setIsDeleted] = useState(false);
  const [showMagicLinkModal, setShowMagicLinkModal] = useState(false);
  const [magicLinkEmail, setMagicLinkEmail] = useState('');
  const [magicLinkError, setMagicLinkError] = useState('');
  const [isVerifyingMagicLink, setIsVerifyingMagicLink] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [resetCustomToken, setResetCustomToken] = useState('');
  const [resetPasswordToken, setResetPasswordToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isSendingMagicLink, setIsSendingMagicLink] = useState(false);

  const [currentTime, setCurrentTime] = useState(new Date());  
  const [userName, setUserName] = useState(() => {
    try {
      const cached = localStorage.getItem('userName');
      return cached ? JSON.parse(cached) : '';
    } catch {
      return '';
    }
  });
  const [greeting, setGreeting] = useState('Good Day');
  const [editingName, setEditingName] = useState(false);
  const [tempName, setTempName] = useState('');          
  const [currentLocation, setCurrentLocation] = useState(() => {
    try {
      const cached = localStorage.getItem('currentLocation');
      return cached ? JSON.parse(cached) : {
        city: "Barrackpore",
        timezone: "Asia/Kolkata",
        temp: "28°C",
        desc: "Partly Cloudy",
        icon: null
      };
    } catch {
      return {
        city: "Barrackpore",
        timezone: "Asia/Kolkata",
        temp: "28°C",
        desc: "Partly Cloudy",
        icon: null
      };
    }
  });
  const [tasksByDate, setTasksByDate] = useState(() => {
    try {
      const cached = localStorage.getItem('tasksByDate');
      return cached ? JSON.parse(cached) : {};
    } catch {
      return {};
    }
  });
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [selectedMonth, setSelectedMonth] = useState(() => getTodayStr().substring(0, 7)); // Default: current month "YYYY-MM"
  const [selectedYear, setSelectedYear] = useState(() => getTodayStr().substring(0, 4)); // Default: current year "YYYY"
  const [links, setLinks] = useState(() => {
    try {
      const cached = localStorage.getItem('links');
      return cached ? JSON.parse(cached) : DEFAULT_LINKS;
    } catch {
      return DEFAULT_LINKS;
    }
  });
  const [customBg, setCustomBg] = useState(() => {
    try {
      const cached = localStorage.getItem('customBg');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [customBgBlur, setCustomBgBlur] = useState(() => {
    try {
      const cached = localStorage.getItem('customBgBlur');
      return cached ? JSON.parse(cached) : true;
    } catch {
      return true;
    }
  });
  const [is24Hour, setIs24Hour] = useState(() => {
    try {
      const cached = localStorage.getItem('is24Hour');
      return cached ? JSON.parse(cached) : false;
    } catch {
      return false;
    }
  });
  const [showSeconds, setShowSeconds] = useState(() => {
    try {
      const cached = localStorage.getItem('showSeconds');
      return cached ? JSON.parse(cached) : true;
    } catch {
      return true;
    }
  });
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef(null);
  const lastDbData = useRef(null);
  const lastSyncedUidRef = useRef(null);
  const serverIpRef = useRef('');
  const pendingSyncRef = useRef(null);
  const authSessionIdRef = useRef(0);
  const pendingLoginProfileRef = useRef(null);
  const [todayDateStr, setTodayDateStr] = useState(getTodayStr);
  const [isWeatherRefreshing, setIsWeatherRefreshing] = useState(false);

  const applyUserDataToState = useCallback((normalized) => {
    setLinks(normalized.links);
    setTasksByDate(normalized.tasksByDate);
    setCurrentLocation(normalized.currentLocation);
    setCustomBg(normalized.customBg);
    setCustomBgBlur(normalized.customBgBlur);
    setUserName(normalized.userName);
    setIs24Hour(normalized.is24Hour);
    setShowSeconds(normalized.showSeconds);
  }, []);

  const resetSessionState = useCallback(() => {
    setLinks(DEFAULT_LINKS);
    setTasksByDate({});
    setCurrentLocation(DEFAULT_LOCATION);
    setCustomBg(null);
    setCustomBgBlur(true);
    setUserName('');
    setIs24Hour(false);
    setShowSeconds(true);
    setIsBanned(false);
    setIsDeleted(false);
  }, []);

  const flushPendingSync = useCallback(async () => {
    const pending = pendingSyncRef.current;
    if (!pending) return;
    if (lastSyncedUidRef.current !== pending.uid) {
      pendingSyncRef.current = null;
      return;
    }

    pendingSyncRef.current = null;
    try {
      await setDoc(doc(db, 'users', pending.uid), pending.payload, { merge: true });
      if (lastSyncedUidRef.current === pending.uid) {
        lastDbData.current = pending.payload;
      }
    } catch (err) {
      console.error("Failed to sync state to Firestore:", err);
    }
  }, []);

  // --- SERVICE WORKER UPDATE STATES ---
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegistered(r) {
      console.log('SW Registered: ', r);
    },
    onRegisterError(error) {
      console.error('SW registration error: ', error);
    },
  });

  const [showTestPrompt, setShowTestPrompt] = useState(() => {
    try {
      const isDev = import.meta.env.DEV;
      const isTestQuery = new URLSearchParams(window.location.search).get('test-update') === 'true';
      return isDev && isTestQuery;
    } catch {
      return false;
    }
  });

  const [dismissedAt, setDismissedAt] = useState(() => {
    try {
      const val = localStorage.getItem('sw_update_dismissed_at');
      return val ? parseInt(val, 10) : null;
    } catch {
      return null;
    }
  });

  const isToasterSnoozed = (() => {
    if (!dismissedAt) return false;
    const limitMs = 24 * 60 * 60 * 1000; // Snooze for 24 Hours (1 Day)
    return Date.now() - dismissedAt < limitMs;
  })();

  const isGuest = !!(user && user.isAnonymous && userName.toLowerCase() === 'guest');
  const isEmailVerified = !!(user && user.emailVerified);

  const syncClientIpForUser = useCallback(async (uid, dateStr, signal) => {
    if (!uid || lastSyncedUidRef.current !== uid) return;

    const cached = safeJsonParse(localStorage.getItem('user_ip_stored'), null);
    const knownIp = serverIpRef.current;
    const alreadyCheckedToday =
      cached &&
      typeof cached === 'object' &&
      cached.uid === uid &&
      cached.date === dateStr &&
      Boolean(cached.ip) &&
      knownIp === cached.ip;

    if (alreadyCheckedToday) return;

    try {
      const currentIp = await fetchPublicIp(signal);
      if (!currentIp || signal?.aborted || lastSyncedUidRef.current !== uid) {
        return;
      }

      if (currentIp !== serverIpRef.current) {
        await updateDoc(doc(db, 'users', uid), { ipAddress: currentIp });
        serverIpRef.current = currentIp;
      }

      if (!signal?.aborted && lastSyncedUidRef.current === uid) {
        localStorage.setItem(
          'user_ip_stored',
          JSON.stringify({ uid, date: dateStr, ip: currentIp })
        );
      }
    } catch (e) {
      console.error("Failed to log IP address:", e);
    }
  }, []);

  // --- ANALYTICS: Time Spent Tracker ---
  useEffect(() => {
    if (!user || !isDataLoaded) return;

    const heartbeat = setInterval(async () => {
      // Only track time if the tab is active/visible to the user
      if (document.visibilityState !== 'visible') return;

      try {
        const userRef = doc(db, 'users', user.uid);
        const todayStr = getTodayStr();
        
        await updateDoc(userRef, {
          totalTimeSpent: increment(1),
          [`timeSpentByDate.${todayStr}`]: increment(1), 
          loginDates: arrayUnion(todayStr), 
          lastActive: new Date().toISOString()
        });

        if (!serverIpRef.current) {
          syncClientIpForUser(user.uid, todayStr);
        }
        
      } catch (err) {
        console.error("❌ Analytics ping failed:", err);
      }
    }, 60000); 

    return () => clearInterval(heartbeat);
  }, [user, isDataLoaded, syncClientIpForUser]);

  // --- NEW: Global Hash Router Logic ---
  const [currentView, setCurrentView] = useState('dashboard');
  const [showTasksSidebar, setShowTasksSidebar] = useState(false);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#admin')) {
        setCurrentView('admin');
        setShowTasksSidebar(false);
      } else if (hash === '#tasks') {
        setCurrentView('dashboard');
        setShowTasksSidebar(true);
      } else {
        setCurrentView('dashboard');
        setShowTasksSidebar(false);
        
        // Reset to current month when closing tasks
        const currentYearMonth = getTodayStr().substring(0, 7);
        const currentYear = getTodayStr().substring(0, 4);
        setSelectedYear(currentYear);
        setSelectedMonth(currentYearMonth);
        setSelectedDate(getTodayStr());
      }
    };

    handleHashChange(); // Run once on load
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);
  // ------------------------------------

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const isShortcutDraggingRef = useRef(false);
  const suppressShortcutClickRef = useRef(false);
  const clearClickSuppressTimerRef = useRef(null);

  useEffect(() => {
    const handleWindowClickCapture = (e) => {
      if (isShortcutDraggingRef.current || suppressShortcutClickRef.current) {
        e.preventDefault();
        e.stopPropagation();
        suppressShortcutClickRef.current = false;
        if (clearClickSuppressTimerRef.current) {
          clearTimeout(clearClickSuppressTimerRef.current);
          clearClickSuppressTimerRef.current = null;
        }
      }
    };

    const handleWindowPointerDownCapture = () => {
      if (!isShortcutDraggingRef.current && suppressShortcutClickRef.current) {
        suppressShortcutClickRef.current = false;
        if (clearClickSuppressTimerRef.current) {
          clearTimeout(clearClickSuppressTimerRef.current);
          clearClickSuppressTimerRef.current = null;
        }
      }
    };

    window.addEventListener('click', handleWindowClickCapture, true);
    window.addEventListener('pointerdown', handleWindowPointerDownCapture, true);
    return () => {
      window.removeEventListener('click', handleWindowClickCapture, true);
      window.removeEventListener('pointerdown', handleWindowPointerDownCapture, true);
      if (clearClickSuppressTimerRef.current) {
        clearTimeout(clearClickSuppressTimerRef.current);
      }
    };
  }, []);

  const endShortcutDrag = () => {
    isShortcutDraggingRef.current = false;
    suppressShortcutClickRef.current = true;
    if (clearClickSuppressTimerRef.current) {
      clearTimeout(clearClickSuppressTimerRef.current);
    }
    clearClickSuppressTimerRef.current = setTimeout(() => {
      suppressShortcutClickRef.current = false;
      clearClickSuppressTimerRef.current = null;
    }, 150);
  };

  const handleDragStart = () => {
    isShortcutDraggingRef.current = true;
    suppressShortcutClickRef.current = true;
    if (clearClickSuppressTimerRef.current) {
      clearTimeout(clearClickSuppressTimerRef.current);
      clearClickSuppressTimerRef.current = null;
    }
  };

  const handleDragCancel = () => {
    endShortcutDrag();
  };

  const handleDragEnd = (event) => {
    endShortcutDrag();
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setLinks((items) => {
        const oldIndex = items.findIndex((item) => item.id === active.id);
        const newIndex = items.findIndex((item) => item.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const isAdmin = user && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  const [showLocationMenu, setShowLocationMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [omniboxQuery, setOmniboxQuery] = useState('');
  const [omniboxHint, setOmniboxHint] = useState('');
  const omniboxInputRef = useRef(null);
  const hasAutoFocusedRef = useRef(false);
  const [bgImage, setBgImage] = useState(() => {
    try {
      const cachedData = localStorage.getItem(CACHED_BG_DATA_KEY);
      if (cachedData) return cachedData;
    } catch {
      // Ignore storage errors and use bundled offline background
    }
    return DEFAULT_BG_IMAGE;
  });
  const [quoteOfTheDay, setQuoteOfTheDay] = useState('');
  const [activeOccasion, setActiveOccasion] = useState(null);
  const [occasionPill, setOccasionPill] = useState(null);
  const [activeCelebration, setActiveCelebration] = useState(null);
  const shownCelebrationKeyRef = useRef('');
  const handleCloseCelebration = useCallback(() => setActiveCelebration(null), []);
  const [newTaskText, setNewTaskText] = useState('');
  const [showAddLinkModal, setShowAddLinkModal] = useState(false);
  const [newLinkData, setNewLinkData] = useState({ name: '', url: '' });
  const [editingLink, setEditingLink] = useState(null); 

  const handleEditLinkSubmit = (e) => {
    e.preventDefault();
    if (!editingLink.name || !editingLink.url) return;
    const finalUrl = normalizeShortcutUrl(editingLink.url);
    if (!finalUrl) return;

    setLinks(links.map(l => l.id === editingLink.id ? { ...l, name: editingLink.name.trim(), url: finalUrl } : l));
    setEditingLink(null);
  };

  // Fetch live weather for the user's saved city on load
  useEffect(() => {
    const fetchInitialWeather = async () => {
      try {
        const OPENWEATHER_API_KEY = import.meta.env.VITE_OPENWEATHER_API_KEY;
        if (!OPENWEATHER_API_KEY) return;

        // Fetch using the city name saved in state/Firebase
        const url = `https://api.openweathermap.org/data/2.5/weather?q=${currentLocation.city}&appid=${OPENWEATHER_API_KEY}&units=metric`;
        const res = await fetch(url);
        
        if (res.ok) {
          const data = await res.json();
          setCurrentLocation(prev => ({
            ...prev,
            timezoneOffset: data.timezone,
            temp: `${Math.round(data.main.temp)}°C`,
            desc: data.weather[0].main,
            icon: `https://openweathermap.org/img/wn/${data.weather[0].icon}@4x.png`
          }));
        }
      } catch (error) {
        console.error("Failed to fetch initial weather:", error);
      }
    };

    // Only run this after Firebase has loaded your saved profile
    if (isDataLoaded) {
      fetchInitialWeather();
    }
  }, [isDataLoaded]);

  const fileInputRef = useRef(null);
  const menuRef = useRef(null);

  // --- MAGIC LINK CATCHER ---
  useEffect(() => {
    if (!isSignInWithEmailLink(auth, window.location.href)) return;

    const savedEmail = window.localStorage.getItem('emailForSignIn');
    if (!savedEmail) {
      // Cross-device link: show compact email verification modal
      setMagicLinkError('');
      setShowMagicLinkModal(true);
      return;
    }

    let isCancelled = false;
    signInWithEmailLink(auth, savedEmail, window.location.href)
      .then(() => {
        if (isCancelled) return;
        window.localStorage.removeItem('emailForSignIn');
        window.history.replaceState(null, '', window.location.pathname);
      })
      .catch((err) => {
        if (isCancelled) return;
        const message = formatFirebaseAuthError(err, 'Invalid or expired sign-in link.');
        setAuthError(message);
        setMagicLinkEmail(savedEmail);
        setMagicLinkError(message);
        setShowMagicLinkModal(true);
      });

    return () => {
      isCancelled = true;
    };
  }, []);

  const handleMagicLinkSubmit = async (e) => {
    e.preventDefault();
    const trimmed = magicLinkEmail.trim();
    if (!trimmed) {
      setMagicLinkError('Please enter your email address.');
      return;
    }
    setMagicLinkError('');
    setIsVerifyingMagicLink(true);
    try {
      await signInWithEmailLink(auth, trimmed, window.location.href);
      window.localStorage.removeItem('emailForSignIn');
      window.history.replaceState(null, '', window.location.pathname);
      setShowMagicLinkModal(false);
      setMagicLinkEmail('');
    } catch (err) {
      const message = formatFirebaseAuthError(err, 'Invalid or expired sign-in link.');
      setMagicLinkError(message);
    } finally {
      setIsVerifyingMagicLink(false);
    }
  };

  // --- RESTORE SETTINGS FROM CHROME STORAGE ON MOUNT ---
  useEffect(() => {
    const restoreFromChrome = async () => {
      if (hasChromeLocalStorage()) {
        try {
          const keys = [
            'links',
            'tasksByDate',
            'currentLocation',
            'customBg',
            'customBgBlur',
            'userName',
            'is24Hour',
            'showSeconds',
            'cached_user',
            'login_method'
          ];

          window.chrome.storage.local.get(keys, (res) => {
            if (res.userName) {
              const restoredBundle = normalizeUserDocData(res, res.cached_user || null);
              persistUserBundleToStorage(restoredBundle, res.cached_user || null, res.login_method || null);
              applyUserDataToState(restoredBundle);

              if (res.cached_user) {
                setUser(res.cached_user);
                setAuthLoading(false);
              }
            }
            setIsRestored(true);
          });
        } catch (err) {
          console.error("Failed to restore from chrome.storage.local:", err);
          setIsRestored(true);
        }
      } else {
        setIsRestored(true);
      }
    };
    restoreFromChrome();
  }, [applyUserDataToState]);

  useEffect(() => {
    if (!isRestored) return;

    let isMounted = true;
    let unsubscribeSnapshot = null;

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      const sessionId = ++authSessionIdRef.current;
      const isStale = () => !isMounted || sessionId !== authSessionIdRef.current;

      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      if (!currentUser) {
        setUser(null);
        setIsDataLoaded(false);
        lastDbData.current = null;
        lastSyncedUidRef.current = null;
        serverIpRef.current = '';
        pendingSyncRef.current = null;

        const cachedUser = safeJsonParse(localStorage.getItem('cached_user'), null);
        const cachedMethod = localStorage.getItem('login_method');
        const cachedName = safeJsonParse(localStorage.getItem('userName'), '');
        const isUnlinkedGuest =
          (cachedMethod === 'guest' || cachedMethod === 'named_guest') &&
          cachedUser &&
          !cachedUser.email;

        if (isUnlinkedGuest && cachedName) {
          setAuthLoading(true);
          pendingLoginProfileRef.current = {
            userName: cachedName,
            method: cachedMethod,
            preserveLocalState: true
          };
          signInAnonymously(auth).catch((err) => {
            console.error("Auto guest login failed:", err);
            pendingLoginProfileRef.current = null;
            if (!isStale()) {
              clearUserStoragePreserveBgCache();
              resetSessionState();
              setAuthLoading(false);
            }
          });
        } else {
          resetSessionState();
          setAuthLoading(false);
        }
        return;
      }

      const cachedUser = safeJsonParse(localStorage.getItem('cached_user'), null);
      const cachedUid = cachedUser?.uid || null;
      const switchedAccounts =
        (lastSyncedUidRef.current && lastSyncedUidRef.current !== currentUser.uid) ||
        (cachedUid && cachedUid !== currentUser.uid);

      // Immediately halt Firestore writes until this exact UID's server document loads
      setIsDataLoaded(false);
      lastDbData.current = null;
      pendingSyncRef.current = null;
      if (switchedAccounts) {
        lastSyncedUidRef.current = null;
        serverIpRef.current = '';
        resetSessionState();
        setAuthLoading(true);
      }

      setUser(currentUser);

      const pendingProfile = pendingLoginProfileRef.current;
      pendingLoginProfileRef.current = null;
      const method = pendingProfile?.method || resolveLoginMethod(currentUser);
      localStorage.setItem('login_method', method);
      if (hasChromeLocalStorage()) {
        window.chrome.storage.local.set({ login_method: method });
      }

      const docRef = doc(db, 'users', currentUser.uid);

      try {
        const { data, created } = await ensureUserDocument(docRef, currentUser, pendingProfile);
        if (isStale()) return;
        serverIpRef.current = typeof data.ipAddress === 'string' ? data.ipAddress.trim() : '';

        if (data.disabled) {
          setIsBanned(true);
          setIsDeleted(false);
          setIsDataLoaded(true);
          setAuthLoading(false);
        } else if (data.deleted) {
          setIsBanned(false);
          setIsDeleted(true);
          setIsDataLoaded(true);
          setAuthLoading(false);
        } else {
          setIsBanned(false);
          setIsDeleted(false);
          const normalized = normalizeUserDocData(data, currentUser);
          const cachedUserInfo = {
            uid: currentUser.uid,
            email: currentUser.email || null,
            displayName: currentUser.displayName || normalized.userName || null
          };
          applyUserDataToState(normalized);
          lastDbData.current = normalized;
          lastSyncedUidRef.current = currentUser.uid;
          persistUserBundleToStorage(normalized, cachedUserInfo, method);
          setIsDataLoaded(true);
          setAuthLoading(false);
        }

        if (!created) {
          const todayStr = getTodayStr();
          const updates = {
            loginDates: arrayUnion(todayStr),
            lastActive: new Date().toISOString()
          };
          if (!data[`firstLogin_${todayStr}`]) {
            updates[`firstLogin_${todayStr}`] = new Date().toISOString();
          }
          updateDoc(docRef, updates).catch((e) => console.error("Failed to record login data", e));
        }
      } catch (err) {
        console.warn("Could not verify user doc from server (possibly offline):", err);
        if (isStale()) return;
        if (cachedUid && cachedUid === currentUser.uid) {
          setAuthLoading(false);
        }
      }

      if (isStale()) return;

      // Realtime listener only applies existing docs; never overwrites missing docs with defaults
      unsubscribeSnapshot = onSnapshot(docRef, (docSnap) => {
        if (isStale() || !docSnap.exists()) return;
        const data = docSnap.data();
        serverIpRef.current = typeof data.ipAddress === 'string' ? data.ipAddress.trim() : '';

        if (data.disabled) {
          setIsBanned(true);
          setIsDeleted(false);
          setIsDataLoaded(true);
          setAuthLoading(false);
          return;
        }
        setIsBanned(false);

        if (data.deleted) {
          setIsDeleted(true);
          setIsDataLoaded(true);
          setAuthLoading(false);
          return;
        }
        setIsDeleted(false);

        // Preserve unsaved local edits while debounced Firestore write is pending
        if (pendingSyncRef.current?.uid === currentUser.uid) {
          return;
        }

        const normalized = normalizeUserDocData(data, currentUser);
        const cachedUserInfo = {
          uid: currentUser.uid,
          email: currentUser.email || null,
          displayName: currentUser.displayName || normalized.userName || null
        };
        applyUserDataToState(normalized);
        lastDbData.current = normalized;
        lastSyncedUidRef.current = currentUser.uid;
        persistUserBundleToStorage(normalized, cachedUserInfo, method);
        setIsDataLoaded(true);
        setAuthLoading(false);
      }, (err) => {
        console.error("Real-time listener failed:", err);
      });
    });

    return () => {
      isMounted = false;
      unsubscribe();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, [isRestored, applyUserDataToState, resetSessionState]);

  // --- Sync local state changes to localStorage and chrome.storage.local ---
  useEffect(() => {
    if (!user || !isDataLoaded || lastSyncedUidRef.current !== user.uid) return;
    persistUserBundleToStorage({
      links,
      tasksByDate,
      currentLocation,
      customBg,
      customBgBlur,
      userName,
      is24Hour,
      showSeconds
    });
  }, [links, tasksByDate, currentLocation, customBg, customBgBlur, userName, user, isDataLoaded, is24Hour, showSeconds]);

  // Debounced Firestore sync — only writes after server doc is verified for this exact UID
  useEffect(() => {
    if (!user || !isDataLoaded || lastSyncedUidRef.current !== user.uid) return;

    const localState = {
      links,
      tasksByDate,
      currentLocation,
      customBg,
      customBgBlur,
      userName,
      is24Hour,
      showSeconds
    };

    if (lastDbData.current && areUserStatesEqual(lastDbData.current, localState)) {
      pendingSyncRef.current = null;
      return;
    }

    pendingSyncRef.current = {
      uid: user.uid,
      payload: {
        ...localState,
        email: user.email || null
      }
    };

    const timer = setTimeout(() => {
      flushPendingSync();
    }, 1000);
    return () => clearTimeout(timer);
  }, [links, tasksByDate, currentLocation, customBg, customBgBlur, userName, user, isDataLoaded, is24Hour, showSeconds, flushPendingSync]);

  // Flush pending Firestore changes when closing or hiding the tab
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSync();
      }
    };
    const handlePageHide = () => {
      flushPendingSync();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [flushPendingSync]);

  // --- Fetch client IP per user/day and backfill if missing or changed ---
  useEffect(() => {
    if (!user || !isDataLoaded || lastSyncedUidRef.current !== user.uid) return;

    const controller = new AbortController();
    syncClientIpForUser(user.uid, todayDateStr, controller.signal);

    return () => {
      controller.abort();
    };
  }, [user, isDataLoaded, todayDateStr, syncClientIpForUser]);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(now);
      const nextDateStr = getTodayStr();
      setTodayDateStr(prev => (prev === nextDateStr ? prev : nextDateStr));
      
      // Auto-update greeting based on current hour
      const hour = now.getHours();
      if (hour >= 5 && hour < 12) setGreeting('Good Morning');
      else if (hour >= 12 && hour < 17) setGreeting('Good Afternoon');
      else if (hour >= 17 && hour < 21) setGreeting('Good Evening');
      else setGreeting('Good Night');
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let isCancelled = false;

    const testImage = (url, timeoutMs = 6000) => {
      return new Promise((resolve) => {
        const img = new Image();
        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          img.onload = null;
          img.onerror = null;
          resolve(ok);
        };
        const timer = setTimeout(() => finish(false), timeoutMs);
        img.onload = () => finish(true);
        img.onerror = () => finish(false);
        img.src = url;
      });
    };

    const fetchAndSetBackground = async () => {
      let hour;

      try {
        // 1. Clean Time Math (Exactly the same as your working clock!)
        if (currentLocation.timezoneOffset !== undefined) {
          const currentTimestamp = Date.now(); // Inherently UTC
          const cityTime = new Date(currentTimestamp + (currentLocation.timezoneOffset * 1000));
          hour = cityTime.getUTCHours(); // Extract the exact target city hour
        } else {
          hour = new Date().getHours();
        }
      } catch {
        hour = new Date().getHours();
      }

      // 2. Determine the time of day
      let currentPeriod = 'night';
      if (hour >= 5 && hour < 12) { setGreeting('Good Morning'); currentPeriod = 'morning'; }
      else if (hour >= 12 && hour < 17) { setGreeting('Good Afternoon'); currentPeriod = 'afternoon'; }
      else if (hour >= 17 && hour < 21) { setGreeting('Good Evening'); currentPeriod = 'evening'; }
      else { setGreeting('Good Night'); currentPeriod = 'night'; }

      // 3. Fetch image safely in background; keep cached/bundled image visible if slow or offline
      if (customBg || currentView !== 'dashboard') return;

      let activeArray = DYNAMIC_BACKGROUNDS[currentPeriod];
      let defaultImage = '';
      let occasionBgUrl = '';

      try {
        const docRef = doc(db, "globalConfig", "settings");
        const docSnap = await Promise.race([
          getDoc(docRef),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Cloud config timeout')), 4000))
        ]);

        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data[`${currentPeriod}Images`]) {
            const cloudArray = data[`${currentPeriod}Images`];
            if (cloudArray.length > 0) activeArray = cloudArray;
          }
          // Get the default image for this time period
          const defaultKey = `default${currentPeriod.charAt(0).toUpperCase() + currentPeriod.slice(1)}`;
          defaultImage = data[defaultKey] || '';

          const layers = resolveActiveOccasionLayers(data.specialDays, todayDateStr);
          occasionBgUrl = layers.getBackgroundUrl(currentPeriod);
        }
      } catch {
        console.warn("Could not fetch cloud images, using defaults.");
      }

      if (isCancelled) return;

      const dayIndex = Math.floor(Date.now() / 86400000);
      const selectedImage = activeArray[dayIndex % activeArray.length];
      const candidates = [...new Set([occasionBgUrl, selectedImage, defaultImage, ...activeArray].filter(Boolean))];

      for (const url of candidates) {
        const works = await testImage(url);
        if (isCancelled) return;
        if (works) {
          setBgImage(url);
          // Cache a compressed offline copy only when the active URL changes
          try {
            const prevCachedUrl = localStorage.getItem(CACHED_BG_URL_KEY);
            const hasCachedData = Boolean(localStorage.getItem(CACHED_BG_DATA_KEY));
            if (prevCachedUrl !== url || !hasCachedData) {
              const dataUrl = await cacheRemoteImage(url);
              if (dataUrl && !isCancelled) {
                localStorage.setItem(CACHED_BG_URL_KEY, url);
                localStorage.setItem(CACHED_BG_DATA_KEY, dataUrl);
              }
            }
          } catch {
            // Ignore storage quota errors; bundled DEFAULT_BG_IMAGE remains available
          }
          return;
        }
      }
      // Keep the existing cached/bundled fallback image if all remote candidates fail
    };

    fetchAndSetBackground();

    return () => {
      isCancelled = true;
    };

    // ⚠️ CRITICAL FIX: Removed `currentTime` from this array so it doesn't spam Firebase!
  }, [currentLocation.timezoneOffset, customBg, todayDateStr, currentView]);

  // Resolve today's homepage quote (Today override -> active dated/yearly quote -> rotating library -> fallback)
  useEffect(() => {
    if (currentView !== 'dashboard') return;
    let isCancelled = false;

    const getCloudQuote = async () => {
      try {
        const docRef = doc(db, "globalConfig", "settings");
        const docSnap = await getDoc(docRef);
        const settings = docSnap.exists() ? docSnap.data() : {};
        const { text } = resolveActiveHomepageQuote(settings, todayDateStr, MOTIVATIONAL_QUOTES);
        if (!isCancelled) {
          setQuoteOfTheDay(text);
          const layers = resolveActiveOccasionLayers(settings.specialDays, todayDateStr);
          setActiveOccasion(layers);
          setOccasionPill(layers.pill);
          const specialDay = layers.celebration;
          if (specialDay) {
            if (specialDay.frequency === 'always') {
              const mountKey = `always_${specialDay.id}_${todayDateStr}`;
              if (shownCelebrationKeyRef.current !== mountKey) {
                shownCelebrationKeyRef.current = mountKey;
                setActiveCelebration(specialDay);
              }
            } else {
              const seenKey = getSpecialDaySeenKey(specialDay, todayDateStr);
              if (seenKey && shownCelebrationKeyRef.current !== seenKey) {
                let alreadySeen = false;
                try {
                  alreadySeen = Boolean(localStorage.getItem(seenKey));
                } catch {
                  alreadySeen = false;
                }
                if (!alreadySeen) {
                  shownCelebrationKeyRef.current = seenKey;
                  try {
                    localStorage.setItem(seenKey, '1');
                  } catch {
                    // Ignore storage errors; still play this session once
                  }
                  setActiveCelebration(specialDay);
                }
              }
            }
          }
        }
      } catch {
        const { text } = resolveActiveHomepageQuote({}, todayDateStr, MOTIVATIONAL_QUOTES);
        if (!isCancelled) {
          setQuoteOfTheDay(text);
          setActiveOccasion(null);
          setOccasionPill(null);
        }
      }
    };

    getCloudQuote();

    return () => {
      isCancelled = true;
    };
  }, [currentView, todayDateStr]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setShowLocationMenu(false);
      // Added this line to close settings when clicking away!
      if (settingsRef.current && !settingsRef.current.contains(event.target)) setShowSettings(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // --- UPGRADED: OpenWeather Search Suggestions ---
  useEffect(() => {
    if (searchQuery.length < 2) {
      searchResults.length && setSearchResults([]);
      return;
    }
    const fetchCities = async () => {
      setIsSearching(true);
      try {
        const OPENWEATHER_API_KEY = import.meta.env.VITE_OPENWEATHER_API_KEY;
        if (!OPENWEATHER_API_KEY) return;

        // Fetching directly from OpenWeather's search database
        const res = await fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${searchQuery}&limit=5&appid=${OPENWEATHER_API_KEY}`);
        const data = await res.json();
        
        // We format OpenWeather's data to match your existing dropdown UI
        const formattedResults = data.map((city, index) => ({
          id: `${city.lat}-${city.lon}-${index}`,
          name: city.name,
          latitude: city.lat,
          longitude: city.lon,
          admin1: city.state,
          country: city.country
        }));

        setSearchResults(formattedResults || []);
      } catch (err) {
        console.error("Failed to fetch cities", err);
      } finally {
        setIsSearching(false);
      }
    };
    
    const timeoutId = setTimeout(fetchCities, 500);
    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  const signInGuestSession = async (name, method, errorLabel) => {
    setAuthError('');
    setAuthLoading(true);
    pendingLoginProfileRef.current = {
      userName: name,
      method,
      preserveLocalState: false
    };
    try {
      await signInAnonymously(auth);
      // onAuthStateChanged atomically verifies or initializes the user document
    } catch (err) {
      pendingLoginProfileRef.current = null;
      console.error(err);
      setAuthError(formatFirebaseAuthError(err, `${errorLabel}. Please try again.`));
      setAuthLoading(false);
    }
  };

  const handleGuestLogin = () => signInGuestSession('Guest', 'guest', 'Failed to continue as guest');

  const handleNamedLogin = async (e) => {
    e.preventDefault();
    if (!typedName.trim()) {
      setAuthError("Please enter your name.");
      return;
    }
    await signInGuestSession(typedName.trim(), 'named_guest', 'Failed to get started');
  };

  const finalizeAccountLink = async (linkedUser, method) => {
    const linkedEmail = linkedUser.email || null;
    await updateDoc(doc(db, 'users', linkedUser.uid), {
      email: linkedEmail
    });
    const cachedUserInfo = {
      uid: linkedUser.uid,
      email: linkedEmail,
      displayName: linkedUser.displayName || userName || null
    };
    localStorage.setItem('cached_user', JSON.stringify(cachedUserInfo));
    localStorage.setItem('login_method', method);
    if (hasChromeLocalStorage()) {
      window.chrome.storage.local.set({
        cached_user: cachedUserInfo,
        login_method: method
      });
    }
    if (lastDbData.current) {
      lastDbData.current = { ...lastDbData.current, email: linkedEmail };
    }
  };

  const handleLinkEmail = async (e) => {
    e.preventDefault();
    setLinkError('');
    setLinkSuccess('');
    setIsLinking(true);
    try {
      const credential = EmailAuthProvider.credential(linkEmail.trim(), linkPassword);
      // Link the current anonymous user account with the email/password credential
      const userCredential = await linkWithCredential(auth.currentUser, credential);
      
      // Update display name in Firebase profile and Firestore/storage metadata
      await updateProfile(userCredential.user, { displayName: userName });
      await finalizeAccountLink(userCredential.user, 'email');

      // Send verification email
      await sendEmailVerification(userCredential.user);
      
      setLinkSuccess("Account registered! Check your inbox for verification email.");
      setLinkEmail('');
      setLinkPassword('');
    } catch (err) {
      console.error("Linking failed:", err);
      if (err.code === 'auth/credential-already-in-use') {
        setLinkError("This email is already registered. Would you like to sign in to your existing account instead?");
      } else {
        setLinkError(formatFirebaseAuthError(err, 'Could not register your email. Please try again.'));
      }
    } finally {
      setIsLinking(false);
    }
  };

  const handleLinkGoogle = async () => {
    setLinkError('');
    setLinkSuccess('');
    setIsLinking(true);
    try {
      const provider = new GoogleAuthProvider();

      // Check if running in a Chrome Extension environment
      if (window.location.protocol === 'chrome-extension:' && window.chrome && chrome.identity) {
        const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
        if (!clientId) {
          console.error("VITE_GOOGLE_CLIENT_ID is not configured in .env.");
          setLinkError('Google account linking is unavailable right now.');
          setIsLinking(false);
          return;
        }

        const extensionId = window.location.host;
        const redirectUri = `https://${extensionId}.chromiumapp.org/`;
        const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
          `client_id=${encodeURIComponent(clientId)}&` +
          `response_type=token&` +
          `redirect_uri=${encodeURIComponent(redirectUri)}&` +
          `scope=${encodeURIComponent("openid email profile")}`;

        chrome.identity.launchWebAuthFlow(
          { url: authUrl, interactive: true },
          async (redirectUrl) => {
            if (chrome.runtime.lastError || !redirectUrl) {
              const err = chrome.runtime.lastError ? chrome.runtime.lastError.message : "User cancelled or redirect failed.";
              console.error("Chrome launchWebAuthFlow failed:", err);
              setLinkError('Google linking was cancelled. Please try again.');
              setIsLinking(false);
              return;
            }

            try {
              const url = new URL(redirectUrl);
              const params = new URLSearchParams(url.hash.substring(1));
              const accessToken = params.get('access_token');
              if (!accessToken) {
                console.error("No access token found in Google redirect URL.");
                setLinkError('Could not link your Google account. Please try again.');
                return;
              }

              const credential = GoogleAuthProvider.credential(null, accessToken);
              const userCredential = await linkWithCredential(auth.currentUser, credential);
              await finalizeAccountLink(userCredential.user, 'google');

              setLinkSuccess("Account successfully linked with Google!");
              setTimeout(() => setShowRegisterModal(false), 1500);
            } catch (err) {
              console.error("Linking Google failed:", err);
              if (err.code === 'auth/credential-already-in-use') {
                setLinkError("This Google account is already registered. Would you like to sign in to your existing account instead?");
              } else {
                setLinkError(formatFirebaseAuthError(err, 'Could not link your Google account. Please try again.'));
              }
            } finally {
              setIsLinking(false);
            }
          }
        );
      } else {
        // Fallback to standard web popup sign-in
        const result = await signInWithPopup(auth, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        const userCredential = await linkWithCredential(auth.currentUser, credential);
        await finalizeAccountLink(userCredential.user, 'google');

        setLinkSuccess("Account successfully linked with Google!");
        setTimeout(() => setShowRegisterModal(false), 1500);
        setIsLinking(false);
      }
    } catch (err) {
      console.error("Linking Google failed:", err);
      if (err.code === 'auth/credential-already-in-use') {
        setLinkError("This Google account is already registered. Would you like to sign in to your existing account instead?");
      } else {
        setLinkError(formatFirebaseAuthError(err, 'Could not link your Google account. Please try again.'));
      }
      setIsLinking(false);
    }
  };


  const handleResendVerification = async () => {
    setLinkError('');
    setLinkSuccess('');
    setIsResending(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setLinkSuccess("Verification email sent! Check your inbox.");
    } catch (err) {
      console.error(err);
      setLinkError(formatFirebaseAuthError(err, 'Could not send the verification email. Please try again in a moment.'));
    } finally {
      setIsResending(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError('');
    try {
      const provider = new GoogleAuthProvider();

      // Check if running in a Chrome Extension environment
      if (window.location.protocol === 'chrome-extension:' && window.chrome && chrome.identity) {
        const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
        if (!clientId) {
          console.error("VITE_GOOGLE_CLIENT_ID is not configured in .env.");
          setAuthError('Google sign-in is unavailable right now.');
          return;
        }

        const extensionId = window.location.host;
        const redirectUri = `https://${extensionId}.chromiumapp.org/`;
        const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
          `client_id=${encodeURIComponent(clientId)}&` +
          `response_type=token&` +
          `redirect_uri=${encodeURIComponent(redirectUri)}&` +
          `scope=${encodeURIComponent("openid email profile")}`;

        chrome.identity.launchWebAuthFlow(
          { url: authUrl, interactive: true },
          async (redirectUrl) => {
            if (chrome.runtime.lastError || !redirectUrl) {
              const err = chrome.runtime.lastError ? chrome.runtime.lastError.message : "User cancelled or redirect failed.";
              console.error("Chrome launchWebAuthFlow failed:", err);
              setAuthError('Sign-in was cancelled. You can try again anytime.');
              return;
            }

            try {
              const url = new URL(redirectUrl);
              const params = new URLSearchParams(url.hash.substring(1));
              const accessToken = params.get('access_token');
              if (!accessToken) {
                console.error("No access token found in Google redirect URL.");
                setAuthError('Could not sign in with Google. Please try again.');
                return;
              }

              const credential = GoogleAuthProvider.credential(null, accessToken);
              await signInWithCredential(auth, credential);
            } catch (err) {
              console.error("Google sign in failed:", err);
              setAuthError(formatFirebaseAuthError(err, 'Could not sign in with Google. Please try again.'));
            }
          }
        );
      } else {
        // Fallback to standard web popup sign-in
        await signInWithPopup(auth, provider);
      }
    } catch (err) {
      console.error("Google sign in failed:", err);
      setAuthError(formatFirebaseAuthError(err, 'Could not sign in with Google. Please try again.'));
    }
  };

  // 1. Step One: Check if email exists
  const handleEmailNext = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const methods = await fetchSignInMethodsForEmail(auth, email);
      if (methods.length > 0) {
        setAuthStep('login'); // User exists, ask for password
      } else {
        setAuthStep('signup'); // New user, create password
      }
    } catch (err) {
      setAuthError("Please enter a valid email address.");
    }
  };

  const resetForgotFlowState = () => {
    setOtpCode('');
    setOtpToken('');
    setResetCustomToken('');
    setResetPasswordToken('');
    setNewPassword('');
    setConfirmNewPassword('');
    setPasswordError('');
    setAuthError('');
    setAuthSuccess('');
  };

  // 2. Generate a highly secure password
  const generateStrongPassword = (forReset = false) => {
    const newPass = createStrongPassword();
    if (forReset) {
      setNewPassword(newPass);
      setConfirmNewPassword(newPass);
    } else {
      setPassword(newPass);
      setConfirmPassword(newPass);
    }
    setPasswordError('');
  };

  // 3. Handle actual Login or Signup
  const handleFinalAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    setPasswordError('');

    if (authStep === 'signup') {
      if (!signupName.trim()) return setAuthError("Please tell us what to call you.");
      if (password !== confirmPassword) return setPasswordError("Passwords do not match.");
      if (!STRONG_PASSWORD_REGEX.test(password)) {
        return setPasswordError(STRONG_PASSWORD_MSG);
      }
    }

    try {
      if (authStep === 'login') {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const trimmedName = signupName.trim();
        pendingLoginProfileRef.current = {
          userName: trimmedName,
          method: 'email',
          preserveLocalState: false
        };
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(userCredential.user, { displayName: trimmedName });
        await setDoc(doc(db, 'users', userCredential.user.uid), {
          userName: trimmedName
        }, { merge: true });
      }
    } catch (err) {
      pendingLoginProfileRef.current = null;
      if (err.code === 'auth/email-already-in-use') {
        setAuthStep('login');
        setAuthError("This email is already registered. Please sign in with your password or Google.");
      } else if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        setAuthError("Wrong password. Please try again.");
      } else {
        setAuthError(formatFirebaseAuthError(err, "Authentication failed. Please try again."));
      }
    }
  };

  const handleSendForgotOtp = async () => {
    setAuthError('');
    setAuthSuccess('');
    setPasswordError('');
    setIsSendingOtp(true);
    try {
      const data = await postAuthApi('/api/send-otp', { email });
      setOtpToken(data.otpToken);
      setOtpCode('');
      setAuthStep('forgot-otp');
      setAuthSuccess(`6-digit OTP sent to ${email}`);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Could not send verification code. Please try again.'));
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    const code = otpCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setAuthError('Please enter the 6-digit verification code.');
      return;
    }

    setIsVerifyingOtp(true);
    try {
      const data = await postAuthApi('/api/verify-otp', {
        email,
        otp: code,
        otpToken
      });
      setResetCustomToken(data.customToken);
      setResetPasswordToken(data.resetToken);
      setOtpToken('');
      setOtpCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordError('');
      setAuthStep('reset-choice');
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Invalid or expired verification code. Please try again.'));
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleSkipPasswordUpdate = async () => {
    if (!resetCustomToken) return;
    setAuthError('');
    setIsUpdatingPassword(true);
    try {
      await signInWithCustomToken(auth, resetCustomToken);
      resetForgotFlowState();
      setAuthStep('onboarding');
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Could not sign in.'));
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleUpdatePasswordAfterOtp = async (e) => {
    e.preventDefault();
    setAuthError('');
    setPasswordError('');

    if (newPassword !== confirmNewPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    if (!STRONG_PASSWORD_REGEX.test(newPassword)) {
      setPasswordError(STRONG_PASSWORD_MSG);
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await postAuthApi('/api/reset-password', {
        resetToken: resetPasswordToken,
        newPassword
      });
      await signInWithCustomToken(auth, resetCustomToken);
      resetForgotFlowState();
      setAuthStep('onboarding');
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Could not update password.'));
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleMagicLink = async () => {
    setAuthError('');
    setAuthSuccess('');
    setIsSendingMagicLink(true);

    const continueUrl =
      import.meta.env.VITE_APP_URL ||
      (window.location.protocol.startsWith('http') ? window.location.origin : '');

    try {
      await postAuthApi('/api/send-magic-link', { email, continueUrl });
      window.localStorage.setItem('emailForSignIn', email);
      setAuthSuccess('✨ Magic link sent! Check your email inbox.');
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err, 'Could not send the sign-in link. Please try again.'));
    } finally {
      setIsSendingMagicLink(false);
    }
  };

  const handleSignOut = async () => {
    await flushPendingSync();
    pendingLoginProfileRef.current = null;
    pendingSyncRef.current = null;
    lastDbData.current = null;
    lastSyncedUidRef.current = null;
    serverIpRef.current = '';
    hasAutoFocusedRef.current = false;
    setOmniboxQuery('');
    setOmniboxHint('');
    setIsDataLoaded(false);
    clearUserStoragePreserveBgCache();
    resetSessionState();
    resetForgotFlowState();
    setAuthStep('onboarding');
    await signOut(auth);
  };

  const handleSelectCity = async (city) => {
    // Close the dropdown and clear search immediately
    setShowLocationMenu(false);
    setSearchQuery('');
    setSearchResults([]);

    try {
      const OPENWEATHER_API_KEY = import.meta.env.VITE_OPENWEATHER_API_KEY;

      if (!OPENWEATHER_API_KEY) {
        console.error("❌ OpenWeather Error: API Key is missing! Check your .env file.");
        return;
      }

      const url = `https://api.openweathermap.org/data/2.5/weather?lat=${city.latitude}&lon=${city.longitude}&appid=${OPENWEATHER_API_KEY}&units=metric`;
      const weatherRes = await fetch(url);
      const weatherData = await weatherRes.json();

      if (!weatherRes.ok) {
        console.error(`❌ OpenWeather API Failed (${weatherData.cod}):`, weatherData.message);
        return;
      }

      const temp = Math.round(weatherData.main.temp);
      const desc = weatherData.weather[0].main;
      const icon = weatherData.weather[0].icon;
      const iconUrl = `https://openweathermap.org/img/wn/${icon}@4x.png`;

      setCurrentLocation({
        city: city.name,
        timezoneOffset: weatherData.timezone,
        temp: `${temp}°C`,
        desc,
        icon: iconUrl
      });

    } catch (error) {
      console.error("❌ Weather catch block error:", error);
    }
  };

  // Refresh weather for the currently selected city
  const refreshWeather = useCallback(async () => {
    if (isWeatherRefreshing) return;
    setIsWeatherRefreshing(true);
    try {
      const OPENWEATHER_API_KEY = import.meta.env.VITE_OPENWEATHER_API_KEY;
      if (!OPENWEATHER_API_KEY) return;
      const url = `https://api.openweathermap.org/data/2.5/weather?q=${currentLocation.city}&appid=${OPENWEATHER_API_KEY}&units=metric`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setCurrentLocation(prev => ({
          ...prev,
          timezoneOffset: data.timezone,
          temp: `${Math.round(data.main.temp)}°C`,
          desc: data.weather[0].main,
          icon: `https://openweathermap.org/img/wn/${data.weather[0].icon}@4x.png`
        }));
      }
    } catch (err) {
      console.error("Weather refresh failed:", err);
    } finally {
      setIsWeatherRefreshing(false);
    }
  }, [currentLocation.city, isWeatherRefreshing]);

  // Auto-refresh weather every 10 minutes
  useEffect(() => {
    if (!isDataLoaded) return;
    const interval = setInterval(refreshWeather, 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, [isDataLoaded, refreshWeather]);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const compressed = await compressImage(reader.result);
        setCustomBg(compressed);
      };
      reader.readAsDataURL(file);
    }
  };

  const resetBackground = () => {
    setCustomBg(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editingTaskText, setEditingTaskText] = useState('');

  const startEditTask = (task) => {
    setEditingTaskId(task.id);
    setEditingTaskText(task.text);
  };

  const saveEditTask = (id) => {
    const trimmed = editingTaskText.trim();
    if (!trimmed) {
      setEditingTaskId(null);
      setEditingTaskText('');
      return;
    }
    setTasksByDate(prev => {
      const dayTasks = prev[selectedDate] || [];
      return { ...prev, [selectedDate]: dayTasks.map(t => t.id === id ? { ...t, text: trimmed } : t) };
    });
    setEditingTaskId(null);
    setEditingTaskText('');
  };

  const cancelEditTask = () => {
    setEditingTaskId(null);
    setEditingTaskText('');
  };

  const handleTaskDragEnd = (event) => {
    if (isGuest) return;
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setTasksByDate(prev => {
        const dayTasks = prev[selectedDate] || [];
        const oldIndex = dayTasks.findIndex(t => t.id === active.id);
        const newIndex = dayTasks.findIndex(t => t.id === over.id);
        return { ...prev, [selectedDate]: arrayMove(dayTasks, oldIndex, newIndex) };
      });
    }
  };

  const toggleTask = (id) => {
    if (isGuest) return;
    setTasksByDate(prev => {
      const dayTasks = prev[selectedDate] || [];
      return { ...prev, [selectedDate]: dayTasks.map(t => t.id === id ? { ...t, completed: !t.completed } : t) };
    });
  };

  const deleteTask = (id) => {
    if (isGuest) return;
    setTasksByDate(prev => {
      const dayTasks = prev[selectedDate] || [];
      const updatedTasks = dayTasks.filter(t => t.id !== id);
      
      const newState = { ...prev };
      if (updatedTasks.length === 0) {
        delete newState[selectedDate]; // The magic cleanup! Deletes the day if empty.
      } else {
        newState[selectedDate] = updatedTasks;
      }
      return newState;
    });
  };

  const addTask = (e) => {
    e.preventDefault();
    if (isGuest) return;
    if (!newTaskText.trim()) return;
    const newTask = { id: Date.now(), text: newTaskText, completed: false };
    
    setTasksByDate(prev => {
      const dayTasks = prev[selectedDate] || [];
      return { ...prev, [selectedDate]: [...dayTasks, newTask] };
    });
    setNewTaskText('');
  };

  // Helper variables for the UI
  const currentTasks = tasksByDate[selectedDate] || [];
  const availableDates = Object.keys(tasksByDate);
  const todayStr = getTodayStr();

  // 1. Always keep "Today" in the dropdown so you can always jump back
  if (!availableDates.includes(todayStr)) {
    availableDates.push(todayStr);
  }
  // 2. Always keep the currently viewed date in the dropdown
  if (!availableDates.includes(selectedDate)) {
    availableDates.push(selectedDate);
  }
  
  // Sort them newest to oldest
  availableDates.sort((a,b) => b.localeCompare(a));

  // Group dates by year and month
  const groupedDates = availableDates.reduce((acc, date) => {
    const [year, month] = date.split('-');
    const yearMonth = `${year}-${month}`;
    
    if (!acc[year]) acc[year] = {};
    if (!acc[year][yearMonth]) acc[year][yearMonth] = [];
    acc[year][yearMonth].push(date);
    
    return acc;
  }, {});

  // Get years sorted descending
  const years = Object.keys(groupedDates).sort((a, b) => b.localeCompare(a));
  
  // Get months for selected year
  const monthsInYear = selectedYear ? Object.keys(groupedDates[selectedYear] || {}).sort((a, b) => b.localeCompare(a)) : [];
  
  // Get dates to display
  // Default: show only current month's dates
  const currentYearMonth = todayStr.substring(0, 7); // "YYYY-MM"
  const datesToDisplay = selectedMonth 
    ? (groupedDates[selectedYear]?.[selectedMonth] || [])
    : selectedYear
    ? Object.values(groupedDates[selectedYear] || {}).flat()
    : (groupedDates[currentYearMonth.split('-')[0]]?.[currentYearMonth] || []);

  const handleAddLink = (e) => {
    e.preventDefault();
    if (!newLinkData.name.trim() || !newLinkData.url.trim()) return;
    if (links.length >= MAX_LINKS) return;
    const finalUrl = normalizeShortcutUrl(newLinkData.url);
    if (!finalUrl) return;
    setLinks([...links, { id: Date.now().toString(), name: newLinkData.name.trim(), url: finalUrl, icon: 'default' }]);
    setNewLinkData({ name: '', url: '' });
    setShowAddLinkModal(false);
  };

  const isBgBlurred = customBg ? customBgBlur : true;
  const resetPasswordMismatch = Boolean(confirmNewPassword && newPassword !== confirmNewPassword);
  const resetInlineError = resetPasswordMismatch ? 'Passwords do not match.' : passwordError;
  const resetPasswordStrength = getPasswordStrength(newPassword);

  const isDashboardVisible = Boolean(
    user &&
    !authLoading &&
    !isBanned &&
    !isDeleted &&
    authStep !== 'forgot-otp' &&
    authStep !== 'forgot-reset' &&
    currentView === 'dashboard'
  );

  const hasDashboardOverlay = Boolean(
    showSettings ||
    showTasksSidebar ||
    showAddLinkModal ||
    showRegisterModal ||
    showMagicLinkModal ||
    showLocationMenu ||
    editingLink ||
    editingName
  );

  useEffect(() => {
    if (!isDashboardVisible || hasDashboardOverlay || hasAutoFocusedRef.current) return;
    hasAutoFocusedRef.current = true;
    const frameId = requestAnimationFrame(() => {
      omniboxInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frameId);
  }, [isDashboardVisible, hasDashboardOverlay]);

  useEffect(() => {
    if (!isDashboardVisible || hasDashboardOverlay) return;
    const handleSlashShortcut = (e) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      const isTyping =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;
      e.preventDefault();
      omniboxInputRef.current?.focus();
      omniboxInputRef.current?.select();
    };
    window.addEventListener('keydown', handleSlashShortcut);
    return () => window.removeEventListener('keydown', handleSlashShortcut);
  }, [isDashboardVisible, hasDashboardOverlay]);

  const liveOmniboxTarget = resolveOmniboxInput(omniboxQuery);

  const handleOmniboxSubmit = (e) => {
    e.preventDefault();
    const resolved = resolveOmniboxInput(omniboxQuery);
    if (!resolved) return;

    if (resolved.kind === 'local-file') {
      if (window.location.protocol === 'chrome-extension:' && window.chrome?.tabs?.update) {
        window.chrome.tabs.update({ url: resolved.url }, () => {
          if (window.chrome?.runtime?.lastError) {
            setOmniboxHint('Enable "Allow access to file URLs" for this extension in chrome://extensions.');
          }
        });
        return;
      }
      setOmniboxHint('Chrome blocks direct file:// paths from https:// sites. Serve via localhost (e.g. localhost:5500) or use the Chrome extension.');
      return;
    }

    setOmniboxHint('');
    window.location.assign(resolved.url);
  };

  let mainContent = null;

  if (isBanned) {
    mainContent = (
      <div className="min-h-screen w-screen bg-[#0a0a0a] flex items-center justify-center relative overflow-auto font-sans py-6 px-4">
        <div className="absolute inset-0 bg-red-950/20" />
        <div className="bg-[#1a1a1a]/90 backdrop-blur-xl border border-red-500/20 p-6 sm:p-8 rounded-3xl shadow-2xl w-full max-w-sm sm:max-w-md text-center z-10 animate-in fade-in zoom-in-95 duration-300">
          <div className="w-16 h-16 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 00-2 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white mb-2 tracking-wide">
            Account Banned
          </h2>
          <p className="text-white/60 mb-6 text-sm leading-relaxed">
            Your account has been disabled/banned by the administrator. If you believe this is a mistake, please contact support.
          </p>
          <button
            onClick={handleSignOut}
            className="w-full py-3 bg-red-600 hover:bg-red-500 rounded-2xl text-sm font-semibold tracking-wide transition shadow-lg text-white cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  } else if (isDeleted) {
    mainContent = (
      <div className="min-h-screen w-screen bg-[#0a0a0a] flex items-center justify-center relative overflow-auto font-sans py-6 px-4">
        <div className="absolute inset-0 bg-zinc-950/20" />
        <div className="bg-[#1a1a1a]/90 backdrop-blur-xl border border-white/10 p-6 sm:p-8 rounded-3xl shadow-2xl w-full max-w-sm sm:max-w-md text-center z-10 animate-in fade-in zoom-in-95 duration-300">
          <div className="w-16 h-16 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-white/60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white mb-2 tracking-wide">
            Account Deleted
          </h2>
          <p className="text-white/60 mb-6 text-sm leading-relaxed">
            This account has been deleted by the administrator.
          </p>
          <button
            onClick={handleSignOut}
            className="w-full py-3 bg-white/10 hover:bg-white/15 rounded-2xl text-sm font-semibold tracking-wide transition border border-white/10 text-white cursor-pointer"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  } else if (authLoading) {
    mainContent = (
      <div className="h-screen w-screen relative overflow-hidden bg-[#0a0a0a] flex items-center justify-center">
        <BackgroundBackdrop imageUrl={customBg || bgImage} isBlurred={isBgBlurred} />
        <Loader2 className="relative z-10 w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  } else if (!user) {
    mainContent = (
      <div className="min-h-screen w-screen bg-[#0a0a0a] flex items-center justify-center relative overflow-auto font-sans py-6 px-4">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-900/20 to-purple-900/20" />
        <div className="bg-[#1a1a1a]/90 backdrop-blur-xl border border-white/10 p-6 sm:p-8 rounded-3xl shadow-2xl w-full max-w-sm sm:max-w-md text-center z-10">
          
          {/* STEP 0: Onboarding simplified Name / Guest */}
          {authStep === 'onboarding' && (
            <div className="animate-in fade-in zoom-in-95 duration-300">
              <h2 className="text-2xl sm:text-3xl font-light text-white mb-1.5 sm:mb-2 tracking-wide">
                Welcome
              </h2>
              <p className="text-white/50 mb-6 sm:mb-8 text-xs sm:text-sm">Your personal dashboard, anywhere.</p>

              <form onSubmit={handleNamedLogin} className="space-y-4">
                <input
                  type="text"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Enter your name"
                  maxLength={25}
                  required
                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3.5 text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 transition-colors text-sm"
                />
                
                {authError && <p className="text-red-400 text-xs text-left px-1">{authError}</p>}

                <button
                  type="submit"
                  className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 rounded-2xl text-sm font-medium tracking-wide transition-colors shadow-lg text-white"
                >
                  Get Started
                </button>
              </form>

              <div className="flex items-center justify-between mt-6 mb-4">
                <div className="relative flex-grow border-t border-white/10"></div>
                <span className="mx-4 text-white/30 text-[10px] uppercase tracking-widest">or</span>
                <div className="relative flex-grow border-t border-white/10"></div>
              </div>


              <button
                type="button"
                onClick={handleGuestLogin}
                className="w-full py-3.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl text-sm font-medium tracking-wide transition-colors text-white mb-6"
              >
                Continue as Guest
              </button>

              <button
                type="button"
                onClick={() => { setAuthStep('email'); setAuthError(''); }}
                className="text-blue-400 hover:text-blue-300 text-xs transition-colors"
              >
                Already have an account? Sign In
              </button>
            </div>
          )}

          {/* STEP 1: Email Only */}
          {authStep === 'email' && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300">
              <h2 className="text-2xl sm:text-3xl font-light text-white mb-1.5 sm:mb-2 tracking-wide">
                Welcome Back
              </h2>
              <p className="text-white/50 mb-6 sm:mb-8 text-xs sm:text-sm">Log in to sync your cloud profile.</p>

              <form onSubmit={handleEmailNext} className="space-y-4 mb-4">
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email address" className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3.5 text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 transition-colors text-sm" required />
                {authError && <p className="text-red-400 text-xs text-left px-1">{authError}</p>}
                <button type="submit" className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 rounded-2xl text-sm font-medium tracking-wide transition-colors shadow-lg text-white">Continue with Email</button>
              </form>

              <button onClick={handleGoogleLogin} className="w-full py-3.5 bg-white text-black hover:bg-gray-100 rounded-2xl text-sm font-semibold tracking-wide transition-colors shadow-lg flex items-center justify-center gap-2 mb-6">
                <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                Continue with Google
              </button>

              <button
                type="button"
                onClick={() => { setAuthStep('onboarding'); setAuthError(''); }}
                className="text-white/40 hover:text-white/60 text-xs transition-colors"
              >
                ← Back to start
              </button>
            </div>
          )}

          {/* STEP 2: Sign In OR Sign Up */}
          {(authStep === 'login' || authStep === 'signup') && (
            <form onSubmit={handleFinalAuth} className="space-y-4 mb-6 animate-in fade-in slide-in-from-right-4 duration-300">
              <div className="flex items-center justify-between px-1">
                <span className="text-white/50 text-xs truncate max-w-[200px]">{email}</span>
                <button type="button" onClick={() => { setAuthStep('email'); setPassword(''); setConfirmPassword(''); resetForgotFlowState(); }} className="text-blue-400 text-xs hover:underline cursor-pointer">Change</button>
              </div>

              {authStep === 'signup' && (
                <div className="bg-blue-500/10 border border-blue-500/20 p-3 rounded-xl mb-4 text-left">
                  <p className="text-blue-300 text-xs font-medium mb-1">Looks like you are new here!</p>
                  <p className="text-white/50 text-[10px]">Create a password to secure your account.</p>
                </div>
              )}

              {authStep === 'signup' && (
                <input type="text" value={signupName} onChange={(e) => setSignupName(e.target.value)} placeholder="What should we call you?" required className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3.5 text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 transition-colors text-sm mb-4" />
              )}

              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" required className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3.5 text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 transition-colors text-sm" />

              {authStep === 'login' && (
                <div className="flex justify-end px-1 -mt-1">
                  <button
                    type="button"
                    onClick={handleSendForgotOtp}
                    disabled={isSendingOtp}
                    className="text-xs text-blue-400 hover:text-blue-300 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSendingOtp ? 'Sending OTP...' : 'Forgot password?'}
                  </button>
                </div>
              )}

              {authStep === 'signup' && (
                <>
                  <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm Password" required className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3.5 text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/50 transition-colors text-sm" />
                  <button type="button" onClick={() => generateStrongPassword(false)} className="w-full py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-medium tracking-wide transition-colors text-white flex items-center justify-center gap-2 cursor-pointer">
                    <ShieldCheck className="w-3.5 h-3.5" /> Generate Secure Password
                  </button>
                </>
              )}

              {passwordError && <p className="text-red-400 text-xs text-left px-1">{passwordError}</p>}
              {authError && <p className="text-red-400 text-xs text-left px-1">{authError}</p>}
              {authSuccess && <p className="text-green-400 text-xs text-left px-1 font-medium">{authSuccess}</p>}
              
              <button type="submit" className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 rounded-2xl text-sm font-medium tracking-wide transition-colors shadow-lg text-white flex items-center justify-center gap-2 mt-2 cursor-pointer">
                {authStep === 'login' ? 'Sign In' : 'Create Account'}
              </button>

              <div className="flex items-center justify-between mt-4 mb-2">
                <div className="relative flex-grow border-t border-white/10"></div>
                <span className="mx-4 text-white/40 text-[10px] uppercase tracking-widest">or</span>
                <div className="relative flex-grow border-t border-white/10"></div>
              </div>

              <button
                type="button"
                onClick={handleMagicLink}
                disabled={isSendingMagicLink}
                className="w-full py-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl text-xs font-medium tracking-wide transition-colors text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSendingMagicLink ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '✨ Sign in with Magic Link instead'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setAuthStep(authStep === 'login' ? 'signup' : 'login');
                  setAuthError('');
                  setPasswordError('');
                }}
                className="text-blue-400 hover:text-blue-300 text-xs transition-colors block mx-auto mt-3 cursor-pointer"
              >
                {authStep === 'login' ? 'New user? Create an account' : 'Already have an account? Sign In'}
              </button>

              <button
                type="button"
                onClick={() => { setAuthStep('onboarding'); resetForgotFlowState(); }}
                className="text-white/40 hover:text-white/60 text-xs transition-colors block mx-auto mt-3 cursor-pointer"
              >
                ← Back to start
              </button>
            </form>
          )}

          {/* STEP 2B: Verify Email OTP */}
          {authStep === 'forgot-otp' && (
            <form onSubmit={handleVerifyOtp} className="space-y-4 mb-2 animate-in fade-in slide-in-from-right-4 duration-300">
              <div className="flex items-center justify-between px-1">
                <span className="text-white/50 text-xs truncate max-w-[200px]">{email}</span>
                <button
                  type="button"
                  onClick={() => { setAuthStep('email'); resetForgotFlowState(); }}
                  className="text-blue-400 text-xs hover:underline cursor-pointer"
                >
                  Change
                </button>
              </div>

              <div className="bg-blue-500/10 border border-blue-500/20 p-3 rounded-xl text-left">
                <p className="text-blue-300 text-xs font-medium mb-0.5">Verify your email</p>
                <p className="text-white/50 text-[11px]">Enter the 6-digit OTP sent to your email address.</p>
              </div>

              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                required
                className="w-full bg-white/5 border border-white/10 rounded-2xl px-4 py-3.5 text-center font-mono text-lg tracking-[0.4em] text-white placeholder:text-white/20 focus:outline-none focus:border-blue-500/50 transition-colors"
              />

              {authError && <p className="text-red-400 text-xs text-left px-1">{authError}</p>}
              {authSuccess && <p className="text-green-400 text-xs text-left px-1 font-medium">{authSuccess}</p>}

              <button
                type="submit"
                disabled={isVerifyingOtp}
                className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-2xl text-sm font-medium tracking-wide transition-colors shadow-lg text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                {isVerifyingOtp ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Verify OTP'}
              </button>

              <div className="flex items-center justify-between px-1 pt-1">
                <button
                  type="button"
                  onClick={() => { setAuthStep('login'); setAuthError(''); setAuthSuccess(''); }}
                  className="text-white/40 hover:text-white/70 text-xs transition-colors cursor-pointer"
                >
                  ← Back to sign in
                </button>
                <button
                  type="button"
                  onClick={handleSendForgotOtp}
                  disabled={isSendingOtp}
                  className="text-blue-400 hover:text-blue-300 text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSendingOtp ? 'Sending...' : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          {/* STEP 2C: Update Password OR Skip to Homepage */}
          {authStep === 'reset-choice' && (
            <form onSubmit={handleUpdatePasswordAfterOtp} className="space-y-3.5 mb-2 animate-in fade-in slide-in-from-right-4 duration-300">
              <div className="bg-green-500/10 border border-green-500/20 p-3 rounded-xl text-left flex items-start gap-2.5">
                <CheckCircle className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-green-300 text-xs font-medium">OTP Verified!</p>
                  <p className="text-white/50 text-[11px]">Set a new password below, or skip straight to your homepage.</p>
                </div>
              </div>

              <PasswordField
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setPasswordError('');
                }}
                placeholder="New Password"
              />
              <PasswordField
                value={confirmNewPassword}
                onChange={(e) => {
                  setConfirmNewPassword(e.target.value);
                  setPasswordError('');
                }}
                placeholder="Confirm New Password"
              />

              {/* Mismatch Error / Password Strength + Compact Generate Button */}
              <div className="flex items-center justify-between gap-3 px-1 min-h-[30px]">
                <div className="flex-1 min-w-0 text-left">
                  {resetInlineError ? (
                    <p className="text-red-400 text-xs font-medium leading-tight">{resetInlineError}</p>
                  ) : resetPasswordStrength ? (
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1">
                        {[1, 2, 3].map((bar) => (
                          <span
                            key={bar}
                            className={`h-1.5 w-4 rounded-full transition-colors ${
                              bar <= resetPasswordStrength.bars ? resetPasswordStrength.barColor : 'bg-white/10'
                            }`}
                          />
                        ))}
                      </div>
                      <span className={`text-xs font-medium ${resetPasswordStrength.textColor}`}>
                        {resetPasswordStrength.label}
                      </span>
                    </div>
                  ) : (
                    <p className="text-[11px] text-white/35 truncate">6+ chars, uppercase &amp; symbol</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => generateStrongPassword(true)}
                  className="shrink-0 px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-medium text-white/85 hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
                  Generate
                </button>
              </div>

              {authError && <p className="text-red-400 text-xs text-left px-1">{authError}</p>}

              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-2xl text-sm font-medium tracking-wide transition-colors shadow-lg text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                {isUpdatingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Update Password & Continue'}
              </button>

              <button
                type="button"
                onClick={handleSkipPasswordUpdate}
                disabled={isUpdatingPassword}
                className="w-full py-3 bg-white/6 hover:bg-white/12 border border-white/10 rounded-2xl text-xs font-medium tracking-wide transition-colors text-white/80 hover:text-white cursor-pointer disabled:opacity-50"
              >
                Skip & Go to Homepage →
              </button>
            </form>
          )}
        </div>
      </div>
    );
  } else if (currentView === 'admin') {
    mainContent = <AdminPanel onBack={() => window.location.hash = ''} />;
  } else {

  let formattedTime = '';
  let formattedDate = '';

  let timeOptions = { hour: 'numeric', minute: '2-digit', hour12: !is24Hour };
  if (showSeconds) timeOptions.second = '2-digit'; // Dynamically adds seconds if enabled

  try {
    if (currentLocation.timezoneOffset !== undefined) {
      const currentTimestamp = currentTime.getTime();
      const cityTime = new Date(currentTimestamp + (currentLocation.timezoneOffset * 1000));
      
      formattedTime = new Intl.DateTimeFormat('en-US', { ...timeOptions, timeZone: 'UTC' }).format(cityTime);
      formattedDate = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(cityTime);
    } else {
      formattedTime = new Intl.DateTimeFormat('en-US', timeOptions).format(currentTime);
      formattedDate = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(currentTime);
    }
  } catch (e) {
    formattedTime = new Intl.DateTimeFormat('en-US', timeOptions).format(currentTime);
    formattedDate = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(currentTime);
  }

  mainContent = (
    <div className="h-screen w-screen relative font-sans overflow-hidden text-white flex flex-col">
      <BackgroundBackdrop imageUrl={customBg || bgImage} isBlurred={isBgBlurred} />

      <header className="relative z-50 w-full px-4 py-3 sm:px-5 sm:py-3 md:px-8 md:py-4 flex justify-between items-center gap-2 shrink-0">
        <div className="relative" ref={menuRef}>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (isGuest) return;
                setShowLocationMenu(!showLocationMenu);
              }}
              className={`flex items-center gap-2 bg-white/10 ${isGuest ? 'opacity-75 cursor-not-allowed' : 'hover:bg-white/20 cursor-pointer'} transition-all backdrop-blur-xl border border-white/15 px-3 py-2 rounded-2xl shadow-lg text-left group`}
              title={isGuest ? "Location change disabled in Guest Mode" : "Change city"}
            >
              <MapPin className="w-3.5 h-3.5 text-blue-300 shrink-0" />
              <div className="flex flex-col">
                <span className="text-xs font-semibold leading-tight truncate max-w-[90px] sm:max-w-[130px] text-white">{currentLocation.city}</span>
                <span className="text-[10px] text-white/60 leading-tight">{currentLocation.temp}<span className="hidden sm:inline">, {currentLocation.desc}</span></span>
              </div>
              {currentLocation.icon
                ? <img src={currentLocation.icon} alt="weather" className="w-6 h-6 ml-0.5 hidden sm:block object-contain drop-shadow-md" />
                : <CloudSun className="w-5 h-5 ml-0.5 text-yellow-300 hidden sm:block" />
              }
            </button>
            {!isGuest && (
              <button onClick={refreshWeather} disabled={isWeatherRefreshing} title="Refresh weather" className="p-2 bg-white/10 hover:bg-white/20 backdrop-blur-xl border border-white/15 rounded-xl transition shadow-lg text-white/60 hover:text-white disabled:opacity-40 cursor-pointer">
                <RefreshCw className={`w-3.5 h-3.5 ${isWeatherRefreshing ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
          {showLocationMenu && (
            <div className="absolute top-full left-0 mt-2 w-72 sm:w-80 bg-[#1a1a1a]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-200">
              <div className="p-3 border-b border-white/10 bg-black/20">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/50" />
                  <input
                    type="text"
                    placeholder="Search any city..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl py-2 pl-9 pr-4 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/30 transition-colors"
                    autoFocus
                  />
                </div>
              </div>
              <div className="max-h-60 overflow-y-auto custom-scrollbar">
                {isSearching
                  ? <div className="flex items-center justify-center p-6 text-white/50 gap-2"><Loader2 className="w-4 h-4 animate-spin" /><span className="text-sm">Searching...</span></div>
                  : searchResults.length > 0
                    ? searchResults.map(city => (
                        <button key={city.id} onClick={() => handleSelectCity(city)} className="w-full text-left px-4 py-3 hover:bg-white/10 transition-colors flex flex-col group">
                          <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">{city.name}</span>
                          <span className="text-xs text-white/50">{city.admin1 ? `${city.admin1}, ` : ''}{city.country}</span>
                        </button>
                      ))
                    : searchQuery.length > 1
                      ? <div className="p-6 text-center text-sm text-white/50">No cities found</div>
                      : <div className="p-6 text-center text-xs text-white/40">Type 2+ characters to search</div>
                }
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (!isEmailVerified) {
                alert("Please verify/register your email in Settings to upload custom backgrounds!");
                return;
              }
              fileInputRef.current?.click();
            }}
            className={`p-2 bg-white/10 border border-white/15 rounded-xl transition shadow-lg group ${!isEmailVerified ? 'opacity-50 cursor-not-allowed' : 'hover:bg-white/20 cursor-pointer'}`}
            title={!isEmailVerified ? "Custom Background (Requires Email Verification)" : "Upload Custom Background"}
          >
            {!isEmailVerified ? (
              <svg className="w-4 h-4 text-white/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 00-2 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            ) : (
              <ImageIcon className="w-4 h-4 text-white/70 group-hover:text-white" />
            )}
          </button>
          {customBg && isEmailVerified && (
            <button onClick={resetBackground} className="px-3 py-1.5 text-[10px] font-semibold bg-red-500/70 hover:bg-red-500 border border-red-400/40 rounded-xl backdrop-blur-xl transition shadow-lg tracking-wide">
              Reset BG
            </button>
          )}
          <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*" className="hidden" />
        </div>
      </header>

      {/* MAIN */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center w-full overflow-hidden px-4 sm:px-8">

        {/* CLOCK + DATE */}
        {(() => {
          const activeAccent = activeOccasion?.accent && activeOccasion.accent !== 'none'
            ? getOccasionAccentStyle(activeOccasion.accent)
            : null;
          const pillAccent = occasionPill?.accent && occasionPill.accent !== 'none'
            ? getOccasionAccentStyle(occasionPill.accent)
            : activeAccent;
          return (
            <div className="text-center animate-in fade-in zoom-in duration-700 w-full shrink-0 mb-10 sm:mb-12">
              {/* Greeting */}
              <p className="text-xs sm:text-sm font-medium tracking-[0.3em] uppercase text-white/50 mb-3"
                style={{ textShadow: '0 1px 10px rgba(0,0,0,0.8)' }}>
                {activeOccasion?.greetingText?.trim() || greeting}, {userName || 'there'}
              </p>
              {/* Time */}
              <h1
                className="font-bold tabular-nums leading-none tracking-[-0.02em] text-[clamp(3.8rem,13vw,8.5rem)] sm:text-[clamp(4.5rem,15vh,9.5rem)]"
                style={{ textShadow: '0 4px 32px rgba(0,0,0,0.6), 0 1px 6px rgba(0,0,0,0.9)' }}
              >
                {formattedTime}
              </h1>
              {/* Date + Optional Occasion / Countdown pill */}
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                <div
                  className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 shadow-lg transition-colors"
                  style={activeAccent ? {
                    backgroundColor: activeAccent.pillBg,
                    borderColor: activeAccent.pillBorder,
                    color: activeAccent.pillText
                  } : undefined}
                >
                  <span className="text-xs sm:text-sm font-medium tracking-wide">{formattedDate}</span>
                </div>

                {occasionPill && (
                  <div
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 shadow-lg text-xs font-semibold text-white/90 transition-colors"
                    style={pillAccent ? {
                      backgroundColor: pillAccent.pillBg,
                      borderColor: pillAccent.pillBorder,
                      color: pillAccent.pillText
                    } : undefined}
                  >
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>{occasionPill.label}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* URL BAR / GOOGLE SEARCH */}
        <div className="w-full max-w-[260px] sm:max-w-sm md:max-w-md lg:max-w-lg shrink-0 mb-10 sm:mb-12">
          <form onSubmit={handleOmniboxSubmit} className="relative flex items-center group">
            <div className="absolute left-4 flex items-center pointer-events-none">
              {liveOmniboxTarget?.kind === 'url' || liveOmniboxTarget?.kind === 'local-file' ? (
                <Globe className="h-4 w-4 text-blue-300/80 transition" />
              ) : (
                <Search className="h-4 w-4 text-white/40 group-focus-within:text-white/70 transition" />
              )}
            </div>
            <input
              ref={omniboxInputRef}
              type="text"
              value={omniboxQuery}
              onChange={(e) => {
                setOmniboxQuery(e.target.value);
                if (omniboxHint) setOmniboxHint('');
              }}
              placeholder="Enter URL or search Google..."
              style={
                activeOccasion?.accent && activeOccasion.accent !== 'none'
                  ? {
                      borderColor: getOccasionAccentStyle(activeOccasion.accent).pillBorder,
                      boxShadow: getOccasionAccentStyle(activeOccasion.accent).ringGlow
                    }
                  : undefined
              }
              className="w-full pl-11 pr-[5.5rem] sm:pr-28 py-3 sm:py-3.5 bg-white/10 hover:bg-white/15 focus:bg-white/20 border border-white/15 hover:border-white/25 focus:border-white/35 text-white rounded-2xl outline-none backdrop-blur-xl shadow-xl transition-all text-sm placeholder:text-white/35 focus:ring-1 focus:ring-white/20"
              autoComplete="off"
              spellCheck={false}
            />
            <div className="absolute right-1.5 flex items-center gap-1.5">
              {!omniboxQuery && (
                <kbd
                  title="Press / to focus"
                  className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/8 border border-white/12 text-[10px] font-mono text-white/40 group-focus-within:hidden pointer-events-none select-none"
                >
                  /
                </kbd>
              )}
              <button
                type="submit"
                className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 active:scale-95 border border-white/20 text-white rounded-xl px-3 py-2 text-xs font-semibold transition-all backdrop-blur-sm shadow tracking-wide cursor-pointer"
              >
                {liveOmniboxTarget?.kind === 'url' || liveOmniboxTarget?.kind === 'local-file' ? (
                  <>
                    <ArrowRight className="w-3 h-3" />
                    <span className="hidden sm:inline">Go</span>
                  </>
                ) : (
                  <>
                    <Search className="w-3 h-3" />
                    <span className="hidden sm:inline">Search</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {omniboxHint && (
            <div className="mt-2.5 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/55 backdrop-blur-xl border border-amber-400/25 text-[11px] text-amber-200/90 shadow-lg">
              <span>{omniboxHint}</span>
              <button
                type="button"
                onClick={() => setOmniboxHint('')}
                aria-label="Dismiss notice"
                className="text-white/50 hover:text-white p-0.5 cursor-pointer bg-transparent border-none shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* APP LINKS */}
        <div className="flex flex-wrap justify-center gap-4 sm:gap-5 md:gap-6 max-w-[95vw] sm:max-w-2xl md:max-w-3xl lg:max-w-4xl w-full shrink-0">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
          >
            <SortableContext items={links.map(link => link.id)} strategy={rectSortingStrategy}>
              {links.map((link) => (
                <SortableLink
                  key={link.id}
                  link={link}
                  onEdit={(l) => setEditingLink(l)}
                  onDelete={(id) => setLinks(links.filter(l => l.id !== id))}
                  isLocked={!isEmailVerified}
                />
              ))}
            </SortableContext>
          </DndContext>

          {links.length < MAX_LINKS && (
            <button
              onClick={() => {
                if (!isEmailVerified) {
                  alert("Please verify/register your email in Settings to customize shortcut links!");
                  return;
                }
                setShowAddLinkModal(true);
              }}
              className={`group flex flex-col items-center gap-2 transition-all duration-200 w-14 sm:w-16 md:w-20 ${!isEmailVerified ? 'opacity-50 cursor-not-allowed' : 'hover:-translate-y-1.5 cursor-pointer'}`}
            >
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 bg-white/8 hover:bg-white/15 border border-dashed border-white/25 hover:border-white/40 rounded-2xl flex items-center justify-center backdrop-blur-xl shadow-lg transition-all shrink-0">
                {!isEmailVerified ? (
                  <svg className="w-5 h-5 text-white/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 00-2 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                ) : (
                  <Plus className="w-5 h-5 text-white/50 group-hover:text-white transition-colors" />
                )}
              </div>
              <span className="text-[10px] sm:text-xs font-medium text-white/50 group-hover:text-white/90 drop-shadow-md w-full text-center truncate px-0.5 transition-colors">Add</span>
            </button>
          )}
        </div>

      </main>

      <footer className="relative z-20 w-full px-4 py-3 sm:px-5 sm:py-3 md:px-8 md:py-4 flex flex-col shrink-0">
        <div className="flex items-center justify-between w-full">
          {/* Quote */}
          <div className="hidden sm:block max-w-[40vw] md:max-w-xs lg:max-w-sm">
            <p className="text-[10px] sm:text-xs text-white/50 italic line-clamp-2 leading-relaxed"
              style={{ textShadow: '0 1px 6px rgba(0,0,0,0.8)' }}>
              "{quoteOfTheDay}"
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex gap-2 ml-auto items-center">
            {isAdmin && (
              <button onClick={() => window.location.hash = 'admin'} className="flex items-center justify-center bg-blue-500/20 hover:bg-blue-500/50 backdrop-blur-xl border border-blue-400/25 hover:border-blue-400/50 w-8 h-8 sm:w-9 sm:h-9 rounded-xl transition-all shadow-lg cursor-pointer text-blue-300 hover:text-white group" title="Admin Panel">
                <ShieldCheck className="w-4 h-4 group-hover:scale-110 transition-transform" />
              </button>
            )}

            {isGuest ? (
              <button
                onClick={handleSignOut}
                className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 border border-blue-500/25 px-4 py-2 sm:py-2.5 rounded-xl transition-all shadow-lg cursor-pointer text-xs font-semibold text-white group animate-in zoom-in-95 duration-200"
                title="Sign In / Register"
              >
                <LogOut className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                Sign In
              </button>
            ) : (
              <div className="relative" ref={settingsRef}>
                <button onClick={() => setShowSettings(!showSettings)} className="relative flex items-center justify-center bg-white/10 hover:bg-white/20 backdrop-blur-xl border border-white/15 w-8 h-8 sm:w-9 sm:h-9 rounded-xl transition-all shadow-lg cursor-pointer text-white/60 hover:text-white group" title="Settings">
                  <Settings className="w-4 h-4 group-hover:rotate-45 transition-transform duration-300" />
                  {(needRefresh || showTestPrompt) && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
                    </span>
                  )}
                </button>
                {showSettings && (
                  <div className="absolute bottom-full right-0 mb-2 w-64 bg-[#0f0f0f]/95 backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-200">
                    
                    {/* Header */}
                    <div className="px-4 py-3 border-b border-white/8 bg-gradient-to-r from-blue-500/10 to-purple-500/10 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Settings className="w-4 h-4 text-blue-400" />
                        <h3 className="text-sm font-semibold text-white">Settings</h3>
                      </div>
                      {isEmailVerified && (
                        <span
                          title={user?.email || 'Verified Premium User'}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-semibold tracking-wide text-white bg-gradient-to-r from-purple-600 via-violet-500 to-fuchsia-500 shadow-sm shadow-purple-500/30 border border-purple-300/25 shrink-0"
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          Premium User
                        </span>
                      )}
                    </div>

                    {/* App Update Section */}
                    {(needRefresh || showTestPrompt) && (
                      <div className="px-4 py-3 border-b border-white/8 bg-blue-500/5 flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-blue-500"></span>
                            </span>
                            New Update Available
                          </span>
                        </div>
                        <button
                          onClick={() => {
                            try {
                              localStorage.removeItem('sw_update_dismissed_at');
                            } catch (e) {
                              console.error(e);
                            }
                            updateServiceWorker(true);
                          }}
                          className="w-full bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white font-medium text-xs py-2 rounded-xl transition duration-200 shadow-md shadow-blue-500/10 active:scale-95 cursor-pointer border-none text-center"
                        >
                          Update & Restart
                        </button>
                      </div>
                    )}

                    {/* Account Linking / Verification Banner */}
                    {user && user.isAnonymous ? (
                      <div className="px-4 py-3 border-b border-white/8 space-y-2 bg-violet-500/5">
                        <label className="block text-[9px] font-semibold text-violet-400 uppercase tracking-wider flex items-center gap-1">
                          🔒 Lock Customizations
                        </label>
                        <p className="text-[9px] text-white/50 leading-tight">
                          Register your email to enable custom background, shortcuts, and clock settings.
                        </p>
                        <button
                          onClick={() => {
                            setShowRegisterModal(true);
                            setShowSettings(false);
                            setLinkError('');
                            setLinkSuccess('');
                          }}
                          className="w-full py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-xs font-semibold transition active:scale-95 cursor-pointer border-none"
                        >
                          Register & Verify
                        </button>
                      </div>
                    ) : user && !user.emailVerified ? (
                      <div className="px-4 py-3 border-b border-white/8 space-y-2 bg-yellow-500/5">
                        <label className="block text-[9px] font-semibold text-yellow-400 uppercase tracking-wider">
                          ⚠️ Email Unverified
                        </label>
                        <p className="text-[9px] text-white/50 leading-tight">
                          Verify your email address ({user.email}) to unlock all customizations.
                        </p>
                        <button
                          onClick={() => {
                            setShowRegisterModal(true);
                            setShowSettings(false);
                            setLinkError('');
                            setLinkSuccess('');
                          }}
                          className="w-full py-2 bg-yellow-600 hover:bg-yellow-500 text-white rounded-lg text-xs font-semibold transition active:scale-95 cursor-pointer border-none"
                        >
                          Verify Account
                        </button>
                      </div>
                    ) : null}

                    {/* Name Section */}
                    <div className="px-4 py-2.5 border-b border-white/8 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-medium text-white/40 uppercase tracking-wider shrink-0">Display Name</span>
                      {editingName ? (
                        <div className="flex items-center gap-1.5 flex-1 justify-end min-w-0">
                          <input
                            type="text"
                            value={tempName}
                            onChange={(e) => setTempName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                setUserName(tempName.trim() || userName);
                                setEditingName(false);
                              } else if (e.key === 'Escape') {
                                setEditingName(false);
                                setTempName(userName);
                              }
                            }}
                            autoFocus
                            placeholder="Your name"
                            className="w-full max-w-[110px] bg-white/8 border border-white/15 rounded-lg px-2 py-1 text-xs text-white outline-none focus:border-purple-400/60 transition"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setUserName(tempName.trim() || userName);
                              setEditingName(false);
                            }}
                            aria-label="Save display name"
                            className="p-1 bg-purple-600 hover:bg-purple-500 rounded-lg text-white transition cursor-pointer shrink-0"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setTempName(userName);
                            setEditingName(true);
                          }}
                          title="Click to edit display name"
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/8 text-xs font-medium text-white/90 hover:text-white transition cursor-pointer group min-w-0 bg-transparent border-none"
                        >
                          <span className="truncate max-w-[110px]">{userName || 'Set name'}</span>
                          <Pencil className="w-3 h-3 text-purple-300/70 group-hover:text-purple-200 transition shrink-0" />
                        </button>
                      )}
                    </div>

                    {/* Custom Background Settings */}
                    {customBg && (
                      <div className="px-4 py-3 space-y-2 border-b border-white/8">
                        <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-2">Custom Background</label>
                        <ElasticToggleButton
                          label="Blur Background"
                          checked={customBgBlur}
                          onToggle={() => setCustomBgBlur(!customBgBlur)}
                          activeTrackClass="bg-pink-500"
                          compact={false}
                        />
                      </div>
                    )}

                    {/* Clock Settings */}
                    <div className="px-4 py-2.5">
                      <label className="block text-[10px] font-medium text-white/40 uppercase tracking-wider mb-2">Clock</label>
                      <div className="grid grid-cols-2 gap-2">
                        <ElasticToggleButton
                          label={isEmailVerified ? '24H' : '24H 🔒'}
                          checked={is24Hour && isEmailVerified}
                          disabled={!isEmailVerified}
                          onToggle={() => {
                            if (!isEmailVerified) {
                              alert("Please verify/register your email in Settings to customize clock format!");
                              return;
                            }
                            setIs24Hour(!is24Hour);
                          }}
                          activeCardClass="bg-blue-500/15 border-blue-400/40"
                          activeTrackClass="bg-blue-500"
                        />
                        <ElasticToggleButton
                          label={isEmailVerified ? 'Seconds' : 'Sec 🔒'}
                          checked={showSeconds && isEmailVerified}
                          disabled={!isEmailVerified}
                          onToggle={() => {
                            if (!isEmailVerified) {
                              alert("Please verify/register your email in Settings to customize clock format!");
                              return;
                            }
                            setShowSeconds(!showSeconds);
                          }}
                          activeCardClass="bg-purple-500/15 border-purple-400/40"
                          activeTrackClass="bg-purple-500"
                        />
                      </div>
                    </div>

                  </div>
                )}
              </div>
            )}

            {!isGuest && (
              <button onClick={handleSignOut} className="flex items-center justify-center bg-white/10 hover:bg-red-500/60 backdrop-blur-xl border border-white/15 hover:border-red-400/40 w-8 h-8 sm:w-9 sm:h-9 rounded-xl transition-all shadow-lg cursor-pointer text-white/60 hover:text-white group" title="Sign Out">
                <LogOut className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
              </button>
            )}

            <button onClick={() => window.location.hash = 'tasks'} className="flex items-center gap-2 bg-white/10 hover:bg-white/20 backdrop-blur-xl border border-white/15 hover:border-white/25 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl transition-all shadow-lg cursor-pointer group">
              <CheckCircle className="w-3.5 h-3.5 text-blue-300 group-hover:text-blue-200" />
              <span className="text-xs font-semibold text-white/80 group-hover:text-white">Tasks</span>
              <span className="text-[10px] font-bold bg-blue-500/40 group-hover:bg-blue-500/60 px-1.5 py-0.5 rounded-lg text-blue-200 transition-colors">
                {currentTasks.filter(t => !t.completed).length}
              </span>
            </button>
          </div>
        </div>

        <p className="text-[9px] text-white/25 font-light tracking-widest text-center mt-2" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.8)' }}>
          Developed with ❤️ by Debabrata &copy; {new Date().getFullYear()} &middot; v{__APP_VERSION__}
        </p>
      </footer>

      <div className={`fixed top-0 right-0 h-full w-full sm:w-96 md:w-[420px] bg-black/50 backdrop-blur-3xl border-l border-white/8 z-[100] transform transition-transform duration-500 shadow-2xl flex flex-col ${showTasksSidebar ? 'translate-x-0' : 'translate-x-full'}`}>

        {/* ── Sidebar Header ── */}
        <header className="px-5 pt-5 pb-3 shrink-0">
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-blue-500/20 border border-blue-400/30 rounded-xl flex items-center justify-center">
                <CheckCircle className="w-4 h-4 text-blue-300" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white leading-tight">My Tasks</h2>
                <p className="text-[10px] text-white/40 leading-tight">
                  {currentTasks.filter(t => !t.completed).length} remaining · {currentTasks.filter(t => t.completed).length} done
                </p>
              </div>
            </div>
            <button onClick={() => window.location.hash = ''} className="p-2 bg-white/8 hover:bg-white/15 rounded-xl transition cursor-pointer">
              <X className="w-4 h-4 text-white/60" />
            </button>
          </div>

          {/* ── Year/Month/Date Navigation ── */}
          {/* ── Year/Month/Date Navigation ── */}
          <div className="space-y-2">
            {/* Current view indicator with navigation */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {!selectedMonth ? (
                  // Showing all years
                  <>
                    <Calendar className="w-4 h-4 text-blue-400" />
                    <span className="text-sm font-semibold text-white">Select Year</span>
                  </>
                ) : selectedYear && selectedMonth === getTodayStr().substring(0, 7) ? (
                  // Default view - current month
                  <>
                    <Calendar className="w-4 h-4 text-blue-400" />
                    <span className="text-sm font-semibold text-white">
                      {new Date(selectedMonth + '-01').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                    </span>
                  </>
                ) : selectedYear && !monthsInYear.includes(selectedMonth) ? (
                  // Showing months of selected year
                  <>
                    <Calendar className="w-4 h-4 text-blue-400" />
                    <span className="text-sm font-semibold text-white">{selectedYear}</span>
                  </>
                ) : (
                  // Showing specific month
                  <>
                    <Calendar className="w-4 h-4 text-blue-400" />
                    <span className="text-sm font-semibold text-white">
                      {new Date(selectedMonth + '-01').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                    </span>
                  </>
                )}
              </div>

              {/* Navigation buttons */}
              <div className="flex items-center gap-2">
                {selectedMonth && selectedYear ? (
                  // In month view - show "Other Months" button
                  <button
                    onClick={() => {
                      setSelectedMonth(null);
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300 transition flex items-center gap-1 px-2 py-1 bg-blue-500/10 hover:bg-blue-500/20 rounded-lg"
                  >
                    <Calendar className="w-3 h-3" />
                    Other Months
                  </button>
                ) : null}

                {selectedYear && !selectedMonth ? (
                  // In months view - show "Other Years" button
                  <button
                    onClick={() => {
                      setSelectedYear(null);
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300 transition flex items-center gap-1 px-2 py-1 bg-blue-500/10 hover:bg-blue-500/20 rounded-lg"
                  >
                    <Calendar className="w-3 h-3" />
                    Other Years
                  </button>
                ) : null}

                {(!selectedYear || !selectedMonth) && (
                  // Show "Back to Current" when not in current month
                  <button
                    onClick={() => {
                      const currentYearMonth = getTodayStr().substring(0, 7);
                      const currentYear = getTodayStr().substring(0, 4);
                      setSelectedYear(currentYear);
                      setSelectedMonth(currentYearMonth);
                    }}
                    className="text-xs text-white/40 hover:text-white transition flex items-center gap-1"
                  >
                    ← Current
                  </button>
                )}
              </div>
            </div>

            {/* Year selector (when no year selected) */}
            {!selectedYear && (
              <div className="flex gap-2 overflow-x-auto pb-1 admin-scrollbar">
                {years.map(year => {
                  const yearTaskCount = Object.values(groupedDates[year] || {}).flat().reduce((sum, date) => sum + (tasksByDate[date] || []).length, 0);
                  return (
                    <button
                      key={year}
                      onClick={() => {
                        setSelectedYear(year);
                        setSelectedMonth(null);
                      }}
                      className="flex flex-col items-center shrink-0 px-4 py-2.5 rounded-2xl border bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20 transition-all min-w-[80px]"
                    >
                      <Calendar className="w-4 h-4 text-white/40 mb-1" />
                      <span className="text-base font-bold text-white/80">{year}</span>
                      <span className="text-[9px] text-white/30 mt-0.5">{yearTaskCount} tasks</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Month selector (when year selected but no specific month) */}
            {selectedYear && !selectedMonth && (
              <div className="flex gap-2 overflow-x-auto pb-1 admin-scrollbar">
                {monthsInYear.map(yearMonth => {
                  const monthName = new Date(yearMonth + '-01').toLocaleDateString(undefined, { month: 'long' });
                  const monthTaskCount = (groupedDates[selectedYear]?.[yearMonth] || []).reduce((sum, date) => sum + (tasksByDate[date] || []).length, 0);
                  const isCurrentMonth = yearMonth === getTodayStr().substring(0, 7);
                  return (
                    <button
                      key={yearMonth}
                      onClick={() => setSelectedMonth(yearMonth)}
                      className={`flex flex-col items-center shrink-0 px-4 py-2.5 rounded-2xl border transition-all min-w-[90px] ${
                        isCurrentMonth
                          ? 'bg-blue-500/20 border-blue-400/40'
                          : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'
                      }`}
                    >
                      <span className={`text-sm font-bold ${isCurrentMonth ? 'text-blue-300' : 'text-white/80'}`}>{monthName}</span>
                      <span className="text-[9px] text-white/30 mt-0.5">{monthTaskCount} tasks</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Date pills (always shown) */}
            <div className="flex gap-2 overflow-x-auto pb-1 admin-scrollbar">
              {datesToDisplay.map(date => {
                const isToday = date === getTodayStr();
                const isSelected = date === selectedDate;
                const d = new Date(date + 'T00:00:00');
                const dayName = isToday ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short' });
                const dayNum = d.getDate();
                const monthName = d.toLocaleDateString(undefined, { month: 'short' });
                const taskCount = (tasksByDate[date] || []).length;
                return (
                  <button
                    key={date}
                    onClick={() => setSelectedDate(date)}
                    className={`flex flex-col items-center shrink-0 px-3 py-2 rounded-2xl border transition-all duration-200 min-w-[56px] ${
                      isSelected
                        ? 'bg-blue-500/30 border-blue-400/50 shadow-lg shadow-blue-500/20'
                        : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20'
                    }`}
                  >
                    <span className={`text-[10px] font-semibold uppercase tracking-wider leading-tight ${isSelected ? 'text-blue-300' : 'text-white/50'}`}>{dayName}</span>
                    <span className={`text-lg font-bold leading-tight ${isSelected ? 'text-white' : 'text-white/70'}`}>{dayNum}</span>
                    <span className={`text-[9px] leading-tight ${isSelected ? 'text-blue-300/80' : 'text-white/30'}`}>{monthName}</span>
                    {taskCount > 0 && (
                      <span className={`mt-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full leading-none ${isSelected ? 'bg-blue-400/40 text-blue-200' : 'bg-white/10 text-white/40'}`}>
                        {taskCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        <div className="h-px bg-white/8 mx-5 shrink-0" />

        {/* ── Task List ── */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 admin-scrollbar space-y-2">
          {/* Add task input */}
          <form onSubmit={addTask} className="flex gap-2 mb-4">
            <input
              type="text"
              value={isGuest ? '' : newTaskText}
              disabled={isGuest}
              onChange={(e) => setNewTaskText(e.target.value)}
              placeholder={isGuest ? "🔒 Tasks locked in Guest Mode" : "Add a new task..."}
              className={`flex-1 bg-white/8 focus:bg-white/15 border border-white/10 focus:border-blue-400/40 rounded-xl px-4 py-2.5 text-sm text-white outline-none transition placeholder:text-white/25 ${isGuest ? 'cursor-not-allowed opacity-50 bg-white/5' : 'hover:bg-white/12'}`}
            />
            <button
              type="submit"
              disabled={isGuest}
              className={`px-4 rounded-xl transition-all flex items-center justify-center ${isGuest ? 'bg-white/5 border border-white/5 text-white/20 cursor-not-allowed' : 'bg-blue-500/80 hover:bg-blue-500 active:scale-95 text-white cursor-pointer shadow-lg shadow-blue-500/20'}`}
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          {/* Pending tasks with drag-to-reorder */}
          {currentTasks.filter(t => !t.completed).length > 0 && (
            <div className="mb-1">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-white/30 px-1 mb-2">Pending</p>
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleTaskDragEnd}
              >
                <SortableContext
                  items={currentTasks.filter(t => !t.completed).map(t => t.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-2">
                    {currentTasks.filter(t => !t.completed).map(task => (
                      <SortableTaskItem
                        key={task.id}
                        task={task}
                        editingTaskId={editingTaskId}
                        editingTaskText={editingTaskText}
                        setEditingTaskText={setEditingTaskText}
                        startEditTask={startEditTask}
                        saveEditTask={saveEditTask}
                        cancelEditTask={cancelEditTask}
                        toggleTask={toggleTask}
                        deleteTask={deleteTask}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            </div>
          )}

          {/* Completed tasks */}
          {currentTasks.filter(t => t.completed).length > 0 && (
            <div className="mt-3">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-white/30 px-1 mb-2">Completed</p>
              <div className="space-y-2">
                {currentTasks.filter(t => t.completed).map(task => (
                  <SortableTaskItem
                    key={task.id}
                    task={task}
                    editingTaskId={editingTaskId}
                    editingTaskText={editingTaskText}
                    setEditingTaskText={setEditingTaskText}
                    startEditTask={startEditTask}
                    saveEditTask={saveEditTask}
                    toggleTask={toggleTask}
                    deleteTask={deleteTask}
                  />
                ))}
              </div>
            </div>
          )}

          {currentTasks.length === 0 && (
            <div className="text-center text-white/25 mt-16 space-y-3">
              <Calendar className="w-10 h-10 mx-auto opacity-20" />
              <p className="text-sm">No tasks for this day.</p>
              <p className="text-xs text-white/15">Add one above to get started.</p>
            </div>
          )}
        </div>
      </div>

      {/* UPDATED: Overlay also clears hash */}
      {showTasksSidebar && <div onClick={() => window.location.hash = ''} className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[90] transition-opacity duration-300" />}

      {/* ── Add Shortcut Modal ── */}
      {showAddLinkModal && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={() => { setShowAddLinkModal(false); setNewLinkData({ name: '', url: '' }); }} />

          {/* Sheet on mobile, centered card on sm+ */}
          <div className="relative z-10 w-full sm:w-[420px] animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-300">
            {/* Drag handle (mobile only) */}
            <div className="flex justify-center mb-2 sm:hidden">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            <div className="bg-[#0f0f0f] sm:bg-[#111]/95 border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden backdrop-blur-2xl">

              {/* Header */}
              <div className="relative px-6 pt-6 pb-4">
                {/* Glow accent */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-px bg-gradient-to-r from-transparent via-blue-500/60 to-transparent" />

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
                      <Plus className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-white leading-none">Add Shortcut</h2>
                      <p className="text-[11px] text-white/35 mt-0.5">Quick access to your favourite sites</p>
                    </div>
                  </div>
                  <button
                    onClick={() => { setShowAddLinkModal(false); setNewLinkData({ name: '', url: '' }); }}
                    className="w-8 h-8 rounded-xl bg-white/6 hover:bg-white/12 flex items-center justify-center text-white/40 hover:text-white transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Form */}
              <form onSubmit={handleAddLink} className="px-6 pb-6 space-y-3">

                {/* Name field */}
                <div className="group">
                  <label className="block text-[11px] font-medium text-white/40 uppercase tracking-wider mb-1.5 ml-1">Site Name</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={newLinkData.name}
                      onChange={(e) => setNewLinkData({ ...newLinkData, name: e.target.value })}
                      required
                      autoFocus
                      placeholder="e.g. Netflix, Notion, Figma…"
                      className="w-full bg-white/5 border border-white/8 hover:border-white/15 focus:border-blue-500/70 focus:bg-blue-500/5 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-all duration-200"
                    />
                    {newLinkData.name && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-blue-500/20 flex items-center justify-center">
                        <Check className="w-3 h-3 text-blue-400" />
                      </div>
                    )}
                  </div>
                </div>

                {/* URL field */}
                <div className="group">
                  <label className="block text-[11px] font-medium text-white/40 uppercase tracking-wider mb-1.5 ml-1">Website URL</label>
                  <div className="relative">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-white/20 text-xs font-mono select-none pointer-events-none">
                      🔗
                    </div>
                    <input
                      type="text"
                      value={newLinkData.url}
                      onChange={(e) => setNewLinkData({ ...newLinkData, url: e.target.value })}
                      required
                      placeholder="https://example.com or softech-2/"
                      className="w-full bg-white/5 border border-white/8 hover:border-white/15 focus:border-blue-500/70 focus:bg-blue-500/5 rounded-xl pl-9 pr-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-all duration-200"
                    />
                    {newLinkData.url && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-blue-500/20 flex items-center justify-center">
                        <Check className="w-3 h-3 text-blue-400" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Preview pill */}
                {newLinkData.name && (
                  <div className="flex items-center gap-2 px-3 py-2 bg-white/4 border border-white/8 rounded-xl">
                    <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-blue-500/30 to-indigo-500/30 border border-white/10 flex items-center justify-center text-[10px] font-bold text-white/60 shrink-0">
                      {newLinkData.name.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-xs text-white/50 truncate">{newLinkData.name}</span>
                    {newLinkData.url && <span className="text-[10px] text-white/25 truncate ml-auto">{newLinkData.url.replace(/^https?:\/\//, '').split('/')[0]}</span>}
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => { setShowAddLinkModal(false); setNewLinkData({ name: '', url: '' }); }}
                    className="flex-1 bg-white/6 hover:bg-white/10 text-white/60 hover:text-white py-3 rounded-xl text-sm font-medium transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newLinkData.name || !newLinkData.url}
                    className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:from-white/8 disabled:to-white/8 disabled:text-white/25 text-white py-3 rounded-xl text-sm font-semibold transition cursor-pointer shadow-lg shadow-blue-500/20 disabled:shadow-none"
                  >
                    Add Shortcut
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit Shortcut Modal ── */}
      {editingLink && (
        <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={() => setEditingLink(null)} />

          <div className="relative z-10 w-full sm:w-[420px] animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-300">
            <div className="flex justify-center mb-2 sm:hidden">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            <div className="bg-[#0f0f0f] sm:bg-[#111]/95 border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden backdrop-blur-2xl">

              {/* Header */}
              <div className="relative px-6 pt-6 pb-4">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-px bg-gradient-to-r from-transparent via-violet-500/60 to-transparent" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-violet-500/30">
                      <Pencil className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-white leading-none">Edit Shortcut</h2>
                      <p className="text-[11px] text-white/35 mt-0.5">Update name or URL</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setEditingLink(null)}
                    className="w-8 h-8 rounded-xl bg-white/6 hover:bg-white/12 flex items-center justify-center text-white/40 hover:text-white transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Form */}
              <form onSubmit={handleEditLinkSubmit} className="px-6 pb-6 space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-white/40 uppercase tracking-wider mb-1.5 ml-1">Site Name</label>
                  <input
                    type="text"
                    value={editingLink.name}
                    onChange={e => setEditingLink({ ...editingLink, name: e.target.value })}
                    autoFocus
                    className="w-full bg-white/5 border border-white/8 hover:border-white/15 focus:border-violet-500/70 focus:bg-violet-500/5 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-all duration-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-white/40 uppercase tracking-wider mb-1.5 ml-1">Website URL</label>
                  <input
                    type="text"
                    value={editingLink.url}
                    onChange={e => setEditingLink({ ...editingLink, url: e.target.value })}
                    className="w-full bg-white/5 border border-white/8 hover:border-white/15 focus:border-violet-500/70 focus:bg-violet-500/5 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-all duration-200"
                  />
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingLink(null)}
                    className="flex-1 bg-white/6 hover:bg-white/10 text-white/60 hover:text-white py-3 rounded-xl text-sm font-medium transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!editingLink.name || !editingLink.url}
                    className="flex-1 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 disabled:from-white/8 disabled:to-white/8 disabled:text-white/25 text-white py-3 rounded-xl text-sm font-semibold transition cursor-pointer shadow-lg shadow-violet-500/20 disabled:shadow-none"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      {/* ── Email Verification / Linking Modal ── */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={() => setShowRegisterModal(false)} />

          {/* Modal Container */}
          <div className="relative z-10 w-full sm:w-[420px] animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95 duration-300">
            {/* Mobile handle indicator */}
            <div className="flex justify-center mb-2 sm:hidden">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            <div className="bg-[#0f0f0f] sm:bg-[#111]/95 border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden backdrop-blur-2xl">
              
              {/* Header */}
              <div className="relative px-6 pt-6 pb-4">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-px bg-gradient-to-r from-transparent via-violet-500/60 to-transparent" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-violet-500/30">
                      <ShieldCheck className="w-4 h-4 text-white" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-white leading-none">
                        {user && user.isAnonymous ? 'Link Account' : 'Verify Email'}
                      </h2>
                      <p className="text-[11px] text-white/35 mt-0.5">Secure your profile & unlock premium options</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowRegisterModal(false)}
                    className="w-8 h-8 rounded-xl bg-white/6 hover:bg-white/12 flex items-center justify-center text-white/40 hover:text-white transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Form/Content */}
              <div className="px-6 pb-6">
                {user && user.isAnonymous ? (
                  <form onSubmit={handleLinkEmail} className="space-y-4">
                    <p className="text-xs text-white/60 leading-relaxed">
                      Register your email address to save your customized settings, tasks, and shortcut links permanently.
                    </p>

                    <div>
                      <label className="block text-[11px] font-medium text-white/40 uppercase tracking-wider mb-1.5 ml-1">Email Address</label>
                      <input
                        type="email"
                        value={linkEmail}
                        onChange={(e) => setLinkEmail(e.target.value)}
                        required
                        placeholder="you@example.com"
                        className="w-full bg-white/5 border border-white/8 hover:border-white/15 focus:border-violet-500/70 focus:bg-violet-500/5 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-all duration-200"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-white/40 uppercase tracking-wider mb-1.5 ml-1">Choose Password</label>
                      <input
                        type="password"
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                        required
                        placeholder="••••••••"
                        className="w-full bg-white/5 border border-white/8 hover:border-white/15 focus:border-violet-500/70 focus:bg-violet-500/5 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 outline-none transition-all duration-200"
                      />
                    </div>

                    {linkError && (
                      <div className="text-red-400 text-xs text-left px-1 leading-tight animate-in fade-in duration-200">
                        <p>⚠️ {linkError}</p>
                        {linkError.includes("already registered") && (
                          <button
                            type="button"
                            onClick={async () => {
                              setShowRegisterModal(false);
                              await signOut(auth);
                              setAuthStep('email');
                            }}
                            className="text-blue-400 hover:underline block text-[11px] font-semibold mt-2.5 bg-transparent border-none p-0 cursor-pointer text-left"
                          >
                            Click here to Sign In to your existing account →
                          </button>
                        )}
                      </div>
                    )}

                    {linkSuccess && (
                      <p className="text-green-400 text-xs text-left px-1 font-medium leading-tight animate-in fade-in duration-200">
                        ✨ {linkSuccess}
                      </p>
                    )}

                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowRegisterModal(false)}
                        className="flex-1 bg-white/6 hover:bg-white/10 text-white/60 hover:text-white py-3 rounded-xl text-sm font-medium transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isLinking}
                        className="flex-1 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 disabled:from-white/8 disabled:to-white/8 disabled:text-white/25 text-white py-3 rounded-xl text-sm font-semibold transition cursor-pointer shadow-lg shadow-violet-500/20 disabled:shadow-none"
                      >
                        {isLinking ? 'Linking...' : 'Register & Verify'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between mt-4 mb-3">
                      <div className="relative flex-grow border-t border-white/10"></div>
                      <span className="mx-4 text-white/30 text-[9px] uppercase tracking-widest">or</span>
                      <div className="relative flex-grow border-t border-white/10"></div>
                    </div>

                    <button
                      type="button"
                      onClick={handleLinkGoogle}
                      disabled={isLinking}
                      className="w-full py-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs font-semibold tracking-wide transition-colors text-white flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335" />
                      </svg>
                      Link with Google
                    </button>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <p className="text-xs text-white/60 leading-relaxed">
                      We sent a verification link to <strong className="text-white/80">{user?.email}</strong>. 
                      Please check your inbox (and spam folder) and verify your account to unlock premium options.
                    </p>

                    <div className="bg-yellow-500/10 border border-yellow-500/20 p-3 rounded-xl text-left">
                      <p className="text-yellow-300 text-xs font-semibold mb-1">Email Verification Required</p>
                      <p className="text-white/50 text-[10px]">
                        Custom backgrounds, add link shortcuts, clock display formats, and show seconds remain locked until verified.
                      </p>
                    </div>

                    {linkError && (
                      <p className="text-red-400 text-xs text-left px-1 leading-tight animate-in fade-in duration-200">
                        ⚠️ {linkError}
                      </p>
                    )}

                    {linkSuccess && (
                      <p className="text-green-400 text-xs text-left px-1 font-medium leading-tight animate-in fade-in duration-200">
                        ✨ {linkSuccess}
                      </p>
                    )}

                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowRegisterModal(false)}
                        className="flex-1 bg-white/6 hover:bg-white/10 text-white/60 hover:text-white py-3 rounded-xl text-sm font-medium transition cursor-pointer"
                      >
                        Close
                      </button>
                      <button
                        onClick={handleResendVerification}
                        disabled={isResending}
                        className="flex-1 bg-gradient-to-r from-yellow-600 to-amber-600 hover:from-yellow-500 hover:to-amber-500 disabled:from-white/8 disabled:to-white/8 disabled:text-white/25 text-white py-3 rounded-xl text-sm font-semibold transition cursor-pointer shadow-lg shadow-yellow-500/20 disabled:shadow-none"
                      >
                        {isResending ? 'Sending...' : 'Resend Email'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

            </div>
          </div>
        </div>
      )}

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.1); border-radius: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.2); }

        .admin-scrollbar::-webkit-scrollbar { 
          width: 12px; 
          height: 12px;
        }
        .admin-scrollbar::-webkit-scrollbar-track { 
          background: transparent; 
        }
        .admin-scrollbar::-webkit-scrollbar-thumb { 
          background-color: rgba(255, 255, 255, 0.15); 
          border-radius: 20px; 
          border: 4px solid rgba(0, 0, 0, 0); 
          background-clip: padding-box;
        }
        .admin-scrollbar::-webkit-scrollbar-thumb:hover { 
          background-color: rgba(255, 255, 255, 0.3); 
          border: 3px solid rgba(0, 0, 0, 0); 
        }
        .admin-scrollbar {
          scroll-behavior: smooth;
        }
      `}} />
      <UpdatePrompt
        needRefresh={needRefresh}
        updateServiceWorker={updateServiceWorker}
        showTestPrompt={showTestPrompt}
        setShowTestPrompt={setShowTestPrompt}
        isToasterSnoozed={isToasterSnoozed}
        setDismissedAt={setDismissedAt}
      />
      <CelebrationOverlay
        item={activeCelebration}
        onClose={handleCloseCelebration}
      />
      {/* Vercel wake up ping */}
    </div>
  );
  }

  return (
    <>
      {mainContent}
      <MagicLinkModal
        isOpen={showMagicLinkModal}
        email={magicLinkEmail}
        setEmail={setMagicLinkEmail}
        error={magicLinkError}
        isSubmitting={isVerifyingMagicLink}
        onSubmit={handleMagicLinkSubmit}
        onClose={() => {
          setShowMagicLinkModal(false);
          setMagicLinkError('');
        }}
      />
    </>
  );
}

/**
 * Compact glassmorphic modal for verifying email on cross-device Magic Link sign-ins.
 */
function MagicLinkModal({ isOpen, email, setEmail, error, isSubmitting, onSubmit, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={onClose} />

      <div className="relative z-10 w-full max-w-[340px] bg-[#111]/95 border border-white/10 rounded-2xl shadow-2xl backdrop-blur-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-24 h-px bg-gradient-to-r from-transparent via-blue-500/60 to-transparent" />

        <div className="px-5 pt-4 pb-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/25 shrink-0">
              <Mail className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white leading-tight">Verify Email</h2>
              <p className="text-[11px] text-white/40">Confirm email to complete sign-in</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/12 flex items-center justify-center text-white/40 hover:text-white transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="px-5 pb-4 space-y-3">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoFocus
            required
            className="w-full bg-white/5 border border-white/10 hover:border-white/20 focus:border-blue-500/70 focus:bg-blue-500/5 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 outline-none transition-all"
          />

          {error && (
            <p className="text-red-400 text-[11px] leading-snug px-0.5">{error}</p>
          )}

          <div className="flex gap-2 pt-0.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 bg-white/6 hover:bg-white/12 text-white/65 hover:text-white py-2 rounded-xl text-xs font-medium transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white py-2 rounded-xl text-xs font-semibold transition cursor-pointer shadow-md shadow-blue-500/20 flex items-center justify-center gap-1.5"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function UpdatePrompt({
  needRefresh,
  updateServiceWorker,
  showTestPrompt,
  setShowTestPrompt,
  isToasterSnoozed,
  setDismissedAt
}) {
  const active = (needRefresh || showTestPrompt) && !isToasterSnoozed;

  if (!active) return null;

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 sm:top-4 z-[60] max-w-[calc(100vw-2rem)] flex items-center gap-3 px-4 py-2.5 rounded-full border border-white/10 bg-[#161616]/95 backdrop-blur-xl shadow-2xl transition-all duration-300 animate-in fade-in slide-in-from-top-4">
      {/* Pulse Dot */}
      <div className="relative flex h-2 w-2 shrink-0">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
        <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
      </div>
      
      {/* Label */}
      <span className="text-[11px] font-semibold text-white tracking-wide whitespace-nowrap">
        Update available
      </span>

      {/* Divider */}
      <div className="h-4 w-px bg-white/10" />

      {/* Actions */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => {
            try {
              localStorage.removeItem('sw_update_dismissed_at');
            } catch (e) {
              console.error(e);
            }
            updateServiceWorker(true);
          }}
          className="bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white font-semibold text-[10px] px-3 py-1.5 rounded-full transition-all duration-200 active:scale-95 cursor-pointer border-none shadow-md shadow-blue-500/10 whitespace-nowrap"
        >
          Update
        </button>
        <button
          onClick={() => {
            const now = Date.now();
            try {
              localStorage.setItem('sw_update_dismissed_at', now.toString());
            } catch (e) {
              console.error(e);
            }
            setDismissedAt(now);
          }}
          className="bg-white/5 hover:bg-white/10 text-white/60 hover:text-white font-medium text-[10px] px-2.5 py-1.5 rounded-full transition-all duration-200 active:scale-95 cursor-pointer border-none"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
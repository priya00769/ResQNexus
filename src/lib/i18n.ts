import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {translatePhrase} from './i18nTranslations.ts';

export type AppLanguage = 'en' | 'te' | 'ta' | 'hi';

export const LANGUAGE_OPTIONS: Array<{code: AppLanguage; label: string; nativeLabel: string; speechLang: string}> = [
  {code: 'en', label: 'English', nativeLabel: 'English', speechLang: 'en-IN'},
  {code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', speechLang: 'te-IN'},
  {code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', speechLang: 'ta-IN'},
  {code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', speechLang: 'hi-IN'},
];

const LANG_STORAGE_KEY = 'resqnexus.lang.v1';
const CACHE_KEY_PREFIX = 'resqnexus.trCache.';
const CACHE_VERSION = '.v3';

interface TranslationSet {
  sendSos: string;
  getHelp: string;
  map: string;
  weather: string;
  tools: string;
  videos: string;
  profile: string;
  requests: string;
  stations: string;
  batteryMode: string;
  exitBattery: string;
  switchApp: string;
  offlineTest: string;
  exitOffline: string;
  seaKit: string;
  harborCompass: string;
  floatPlan: string;
  lightAndHorn: string;
  tidesAndBorders: string;
  driftEstimator: string;
  speakAloud: string;
  stopAudio: string;
  backSafe: string;
  startTrip: string;
  overdueAlert: string;
  sosSentNote: string;
  splashHeadline: string;
  openSurvivor: string;
  openRescuer: string;
  voiceHelper: string;
}

const TRANSLATIONS: Record<AppLanguage, TranslationSet> = {
  en: {
    sendSos: 'Send SOS',
    getHelp: 'Get Help',
    map: 'Map',
    weather: 'Weather',
    tools: 'Tools',
    videos: 'Videos',
    profile: 'Profile',
    requests: 'Requests',
    stations: 'Stations',
    batteryMode: 'Sea Battery',
    exitBattery: 'Exit Battery',
    switchApp: 'Switch App',
    offlineTest: 'Offline Test',
    exitOffline: 'Exit Offline',
    seaKit: 'Sea Safety Kit',
    harborCompass: 'Harbor Compass',
    floatPlan: 'Float Plan',
    lightAndHorn: 'Light & Horn',
    tidesAndBorders: 'Tides & Borders',
    driftEstimator: 'Drift Estimator',
    speakAloud: 'Read Aloud',
    stopAudio: 'Stop',
    backSafe: "I'm Back Safe",
    startTrip: 'Start Fishing Trip',
    overdueAlert: 'Trip Overdue — Send Alert',
    sosSentNote: 'Emergency alert saved and ready for rescue teams.',
    splashHeadline: 'Marine & Fisherman Rescue — Even Far From Shore',
    openSurvivor: 'Open Fisherman / Survivor App',
    openRescuer: 'Open Marine Rescuer App',
    voiceHelper: 'Voice AI Helper',
  },
  te: {
    sendSos: 'SOS పంపండి',
    getHelp: 'సహాయం',
    map: 'మ్యాప్',
    weather: 'వాతావరణం',
    tools: 'పరికరాలు',
    videos: 'వీడియోలు',
    profile: 'ప్రొఫైల్',
    requests: 'అభ్యర్థనలు',
    stations: 'స్టేషన్లు',
    batteryMode: 'బ్యాటరీ సేవ్',
    exitBattery: 'సాధారణ మోడ్',
    switchApp: 'యాప్ మార్చండి',
    offlineTest: 'ఆఫ్‌లైన్ పరీక్ష',
    exitOffline: 'ఆఫ్‌లైన్ ఆపు',
    seaKit: 'సముద్ర భద్రత కిట్',
    harborCompass: 'ఓడరేవు దిక్సూచి',
    floatPlan: 'ప్రయాణ ప్రణాళిక',
    lightAndHorn: 'లైట్ & హార్న్',
    tidesAndBorders: 'అలలు & సరిహద్దులు',
    driftEstimator: 'బోట్ దిశ అంచనా',
    speakAloud: 'చదివి వినిపించు',
    stopAudio: 'ఆపండి',
    backSafe: 'సురక్షితంగా తిరిగి వచ్చాము',
    startTrip: 'వేట ప్రయాణం ప్రారంభించండి',
    overdueAlert: 'సమయం మించిపోయింది — హెచ్చరిక పంపండి',
    sosSentNote: 'అత్యవసర సందేశం సేవ్ చేయబడింది.',
    splashHeadline: 'తీరానికి దూరంగా ఉన్నా మత్స్యకారుల భద్రత & రక్షణ',
    openSurvivor: 'మత్స్యకారుల / బాధితుల యాప్ తెరవండి',
    openRescuer: 'రెస్క్యూ బృందం యాప్ తెరవండి',
    voiceHelper: 'వాయిస్ AI సహాయం',
  },
  ta: {
    sendSos: 'SOS அனுப்பு',
    getHelp: 'உதவி',
    map: 'வரைபடம்',
    weather: 'வானிலை',
    tools: 'கருவிகள்',
    videos: 'வீடியோ',
    profile: 'சுயவிவரம்',
    requests: 'கோரிக்கைகள்',
    stations: 'நிலையங்கள்',
    batteryMode: 'பேட்டரி சேமிப்பு',
    exitBattery: 'சாதாரண நிலை',
    switchApp: 'செயலி மாற்று',
    offlineTest: 'ஆஃப்லைன் சோதனை',
    exitOffline: 'ஆஃப்லைன் நிறுத்து',
    seaKit: 'கடல் பாதுகாப்பு கிட்',
    harborCompass: 'துறைமுக திசைகாட்டி',
    floatPlan: 'பயணத் திட்டம்',
    lightAndHorn: 'விளக்கு & ஒலிப்பான்',
    tidesAndBorders: 'அலை & எல்லைகள்',
    driftEstimator: 'படகு நகர்வு கணிப்பு',
    speakAloud: 'வாசித்து காட்டு',
    stopAudio: 'நிறுத்து',
    backSafe: 'பாதுகாப்பாக திரும்பினோம்',
    startTrip: 'மீன்பிடி பயணம் தொடங்கு',
    overdueAlert: 'நேரம் கடந்துவிட்டது — எச்சரிக்கை அனுப்பு',
    sosSentNote: 'அவசர செய்தி சேமிக்கப்பட்டது.',
    splashHeadline: 'கரையை விட்டு தொலைவிலும் மீனவர் பாதுகாப்பு & மீட்பு',
    openSurvivor: 'மீனவர் / தப்பிப்பவர் செயலி திற',
    openRescuer: 'மீட்பு குழு செயலி திற',
    voiceHelper: 'குரல் AI உதவி',
  },
  hi: {
    sendSos: 'SOS भेजें',
    getHelp: 'मदद',
    map: 'नक्शा',
    weather: 'मौसम',
    tools: 'टूलकिट',
    videos: 'वीडियो',
    profile: 'प्रोफ़ाइल',
    requests: 'अनुरोध',
    stations: 'स्टेशन',
    batteryMode: 'बैटरी सेवर',
    exitBattery: 'सामान्य मोड',
    switchApp: 'ऐप बदलें',
    offlineTest: 'ऑफ़लाइन टेस्ट',
    exitOffline: 'ऑफ़लाइन बंद',
    seaKit: 'समुद्री सुरक्षा किट',
    harborCompass: 'बंदरगाह कम्पास',
    floatPlan: 'यात्रा योजना',
    lightAndHorn: 'लाइट व हॉर्न',
    tidesAndBorders: 'ज्वार व सीमाएं',
    driftEstimator: 'नाव बहाव अनुमान',
    speakAloud: 'सुनकर समझें',
    stopAudio: 'रोकें',
    backSafe: 'सुरक्षित लौट आए',
    startTrip: 'मछली पकड़ने की यात्रा शुरू करें',
    overdueAlert: 'समय समाप्त — अलर्ट भेजें',
    sosSentNote: 'आपातकालीन अलर्ट सुरक्षित रूप से सहेजा गया।',
    splashHeadline: 'किनारे से दूर भी मछुआरों की सुरक्षा और बचाव',
    openSurvivor: 'मछुआरा / सर्वाइवर ऐप खोलें',
    openRescuer: 'रेस्क्यू टीम ऐप खोलें',
    voiceHelper: 'वॉइस AI सहायक',
  },
};

export function speakMarineText(text: string, lang: AppLanguage): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const meta = LANGUAGE_OPTIONS.find((l) => l.code === lang);
    utterance.lang = meta?.speechLang ?? 'en-IN';
    utterance.rate = 0.92;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const prefix = lang === 'en' ? 'en-IN' : `${lang}-`;
    const matched =
      voices.find((v) => v.lang.toLowerCase() === (meta?.speechLang ?? 'en-IN').toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix.toLowerCase()));
    if (matched) utterance.voice = matched;

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopMarineSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors
  }
}

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  t: TranslationSet;
  speak: (text: string) => void;
  stopSpeaking: () => void;
  isTranslating: boolean;
  translationError: string | null;
  retryTranslation: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => undefined,
  t: TRANSLATIONS.en,
  speak: () => undefined,
  stopSpeaking: () => undefined,
  isTranslating: false,
  translationError: null,
  retryTranslation: () => undefined,
});

function readStoredLang(): AppLanguage {
  try {
    const val = localStorage.getItem(LANG_STORAGE_KEY);
    if (val === 'en' || val === 'te' || val === 'ta' || val === 'hi') return val;
  } catch {
    // Ignore storage issues
  }
  return 'en';
}

type CacheLang = Exclude<AppLanguage, 'en'>;
const RUNTIME_CACHE: Record<CacheLang, Record<string, string>> = {te: {}, ta: {}, hi: {}};
const LOADED_CACHE_LANGS = new Set<CacheLang>();
const HYDRATED_SERVER_LANGS = new Set<CacheLang>();
const IN_FLIGHT = new Map<CacheLang, Set<string>>();
const RETRY_COUNTS = new Map<CacheLang, Map<string, number>>();
const PENDING_QUEUE = new Map<CacheLang, Set<string>>();

function ensureCacheLoaded(lang: CacheLang): Record<string, string> {
  if (LOADED_CACHE_LANGS.has(lang)) return RUNTIME_CACHE[lang];
  LOADED_CACHE_LANGS.add(lang);
  try {
    const raw = localStorage.getItem(`${CACHE_KEY_PREFIX}${lang}${CACHE_VERSION}`);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof v === 'string' && v.trim().length > 0) {
            RUNTIME_CACHE[lang][k] = v;
          }
        }
      }
    }
  } catch {
    // Ignore corrupt cache
  }
  return RUNTIME_CACHE[lang];
}

function persistCache(lang: CacheLang): void {
  try {
    localStorage.setItem(`${CACHE_KEY_PREFIX}${lang}${CACHE_VERSION}`, JSON.stringify(RUNTIME_CACHE[lang]));
  } catch {
    // Ignore storage quota errors
  }
}

const ATTRS_TO_TRANSLATE = ['placeholder', 'aria-label', 'title', 'alt'] as const;
const ORIG_TEXT_MAP = new WeakMap<Text, string>();
const LAST_WRITTEN_TEXT_MAP = new WeakMap<Text, string>();
const ORIG_ATTR_MAP = new WeakMap<Element, Map<string, string>>();
const LAST_WRITTEN_ATTR_MAP = new WeakMap<Element, Map<string, string>>();

const SKIP_STANDALONE_CODES = new Set([
  'SOS',
  'GPS',
  'VHF',
  'SMS',
  'UTC',
  'IST',
  'URL',
  'HTTP',
  'HTTPS',
  'JSON',
  'MMSI',
  'IMO',
  'IMBL',
  'AIS',
  'DSC',
  'EPIRB',
  'INCOIS',
  'IMD',
  'NDMA',
]);

function shouldRequestTranslation(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 2) return false;
  if (!/[A-Za-z]{2,}/.test(trimmed)) return false;
  if (/^(https?:\/\/|mailto:|tel:|data:|\/api\/)/i.test(trimmed)) return false;
  if (/^[0-9A-F]{10,}$/i.test(trimmed)) return false;
  if (/^[A-Z]{2,5}-\d{2,}[A-Z0-9-]*$/.test(trimmed)) return false;
  if (/^\d{1,3}(\.\d+)?°?\s*[NSEW],?\s*\d{1,3}(\.\d+)?°?\s*[NSEW]$/i.test(trimmed)) return false;
  if (/^CH\s*\d{1,2}$/i.test(trimmed)) return false;
  if (/^\d+(\.\d+)?\s*(km\/h|km|nm|kt|kts|kn|m|cm|mm|hPa|mb|°C|°F|%|s)$/i.test(trimmed)) return false;
  if (SKIP_STANDALONE_CODES.has(trimmed.toUpperCase())) return false;
  return true;
}

function lookupTranslation(raw: string, lang: CacheLang): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Check fast AI cache (exact original string from localStorage + server cache)
  const cache = ensureCacheLoaded(lang);
  if (cache[trimmed]) return cache[trimmed];

  // 2. Check fast offline dictionary (exact + dynamic regex patterns)
  const dictHit = translatePhrase(raw, lang);
  if (dictHit) {
    // Only treat as complete when no multi-letter untranslated English words remain (except acronyms like SOS/GPS/VHF)
    const stripped = dictHit
      .replace(/\b(SOS|GPS|VHF|SMS|UTC|IST|MMSI|IMO|IMBL|AIS|DSC|EPIRB|INCOIS|IMD|NDMA|CH|ETA|km|nm|kt|kts|hPa|MHz|AM|PM|FAQ|ID)\b/g, '')
      .trim();
    if (!/[A-Za-z]{3,}/.test(stripped)) {
      return dictHit;
    }
    if (cache[dictHit]) return cache[dictHit];
  }

  return null;
}

function getSet<T>(map: Map<CacheLang, Set<T>>, key: CacheLang): Set<T> {
  let s = map.get(key);
  if (!s) {
    s = new Set<T>();
    map.set(key, s);
  }
  return s;
}

function getRetryMap(lang: CacheLang): Map<string, number> {
  let m = RETRY_COUNTS.get(lang);
  if (!m) {
    m = new Map<string, number>();
    RETRY_COUNTS.set(lang, m);
  }
  return m;
}

export const LanguageProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [lang, setLangState] = useState<AppLanguage>(() => readStoredLang());
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const setLang = useCallback((next: AppLanguage) => {
    setTranslationError(null);
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const retryTranslation = useCallback(() => {
    if (lang !== 'en') {
      RETRY_COUNTS.delete(lang);
      setTranslationError(null);
      setRetryTick((n) => n + 1);
    }
  }, [lang]);

  const speak = useCallback(
    (text: string) => {
      speakMarineText(text, lang);
    },
    [lang]
  );

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const root = document.getElementById('root') ?? document.body;
    let applying = false;
    let cancelled = false;
    let flushTimer: number | null = null;
    let activeWorkers = 0;
    const MAX_WORKERS = 1;
    const BATCH_SIZE = 55;

    const shouldSkipElement = (el: Element | null): boolean => {
      if (!el) return true;
      const tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CODE' || tag === 'TEXTAREA') return true;
      if (el.closest('[data-no-translate="true"]')) return true;
      return false;
    };

    const scheduleFlush = (targetLang: CacheLang, delayMs = 80) => {
      if (cancelled || flushTimer !== null) return;
      flushTimer = window.setTimeout(() => {
        flushTimer = null;
        void pumpWorkers(targetLang);
      }, delayMs);
    };

    const enqueue = (targetLang: CacheLang, raw: string) => {
      const trimmed = raw.trim();
      if (!shouldRequestTranslation(trimmed)) return;
      const cache = ensureCacheLoaded(targetLang);
      if (cache[trimmed]) return;
      if (getSet(IN_FLIGHT, targetLang).has(trimmed)) return;
      const tries = getRetryMap(targetLang).get(trimmed) ?? 0;
      if (tries >= 2) return;
      getSet(PENDING_QUEUE, targetLang).add(trimmed);
      scheduleFlush(targetLang);
    };

    const translateTree = () => {
      if (applying || cancelled) return;
      applying = true;
      try {
        // 1. All text nodes
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null = walker.nextNode();
        while (node) {
          const textNode = node as Text;
          const parent = textNode.parentElement;
          if (!shouldSkipElement(parent)) {
            const current = textNode.nodeValue ?? '';
            const trimmed = current.trim();
            if (trimmed.length >= 2) {
              const lastWritten = LAST_WRITTEN_TEXT_MAP.get(textNode);
              if (!ORIG_TEXT_MAP.has(textNode) || (lastWritten !== undefined && current !== lastWritten)) {
                if (!ORIG_TEXT_MAP.has(textNode) || /[A-Za-z]{2,}/.test(trimmed)) {
                  ORIG_TEXT_MAP.set(textNode, current);
                }
              }
              const orig = ORIG_TEXT_MAP.get(textNode) ?? current;
              if (lang === 'en') {
                if (current !== orig) {
                  textNode.nodeValue = orig;
                  LAST_WRITTEN_TEXT_MAP.set(textNode, orig);
                }
              } else {
                const translated = lookupTranslation(orig, lang);
                if (translated) {
                  const leading = orig.match(/^\s*/)?.[0] ?? '';
                  const trailing = orig.match(/\s*$/)?.[0] ?? '';
                  const nextVal = `${leading}${translated}${trailing}`;
                  if (textNode.nodeValue !== nextVal) {
                    textNode.nodeValue = nextVal;
                    LAST_WRITTEN_TEXT_MAP.set(textNode, nextVal);
                  }
                } else {
                  const dictPartial = translatePhrase(orig, lang);
                  if (dictPartial) {
                    const leading = orig.match(/^\s*/)?.[0] ?? '';
                    const trailing = orig.match(/\s*$/)?.[0] ?? '';
                    const nextVal = `${leading}${dictPartial}${trailing}`;
                    if (textNode.nodeValue !== nextVal) {
                      textNode.nodeValue = nextVal;
                      LAST_WRITTEN_TEXT_MAP.set(textNode, nextVal);
                    }
                  }
                  enqueue(lang, orig);
                }
              }
            }
          }
          node = walker.nextNode();
        }

        // 2. Attributes (placeholder, aria-label, title, alt)
        const elements = root.querySelectorAll('[placeholder], [aria-label], [title], [alt]');
        elements.forEach((el) => {
          if (shouldSkipElement(el)) return;
          let origMap = ORIG_ATTR_MAP.get(el);
          if (!origMap) {
            origMap = new Map<string, string>();
            ORIG_ATTR_MAP.set(el, origMap);
          }
          let writtenMap = LAST_WRITTEN_ATTR_MAP.get(el);
          if (!writtenMap) {
            writtenMap = new Map<string, string>();
            LAST_WRITTEN_ATTR_MAP.set(el, writtenMap);
          }
          for (const attr of ATTRS_TO_TRANSLATE) {
            const cur = el.getAttribute(attr);
            if (!cur) continue;
            const lastWritten = writtenMap.get(attr);
            if (!origMap.has(attr) || (lastWritten !== undefined && cur !== lastWritten && /[A-Za-z]{2,}/.test(cur))) {
              origMap.set(attr, cur);
            }
            const orig = origMap.get(attr) ?? cur;
            if (lang === 'en') {
              if (cur !== orig) {
                el.setAttribute(attr, orig);
                writtenMap.set(attr, orig);
              }
            } else {
              const translated = lookupTranslation(orig, lang);
              if (translated) {
                if (cur !== translated) {
                  el.setAttribute(attr, translated);
                  writtenMap.set(attr, translated);
                }
              } else {
                const dictPartial = translatePhrase(orig, lang);
                if (dictPartial && cur !== dictPartial) {
                  el.setAttribute(attr, dictPartial);
                  writtenMap.set(attr, dictPartial);
                }
                enqueue(lang, orig);
              }
            }
          }
        });
      } finally {
        applying = false;
      }
    };

    const runWorker = async (targetLang: CacheLang) => {
      const pending = getSet(PENDING_QUEUE, targetLang);
      if (pending.size === 0 || cancelled || lang !== targetLang) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

      const batch: string[] = [];
      for (const item of pending) {
        batch.push(item);
        if (batch.length >= BATCH_SIZE) break;
      }
      if (batch.length === 0) return;

      const inFlightSet = getSet(IN_FLIGHT, targetLang);
      for (const item of batch) {
        pending.delete(item);
        inFlightSet.add(item);
      }

      activeWorkers += 1;
      setIsTranslating(true);

      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({targetLang, texts: batch}),
        });
        const data = (await res.json().catch(() => ({}))) as {translations?: unknown; error?: string};
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        if (Array.isArray(data.translations) && data.translations.length === batch.length) {
          const list: unknown[] = data.translations;
          const cache = ensureCacheLoaded(targetLang);
          batch.forEach((src, idx) => {
            const tr = list[idx];
            if (typeof tr === 'string' && tr.trim().length > 0) {
              cache[src] = tr.trim();
            }
          });
          persistCache(targetLang);
          if (!cancelled && lang === targetLang) {
            setTranslationError(null);
            translateTree();
          }
        }
      } catch (err) {
        const retryMap = getRetryMap(targetLang);
        for (const item of batch) {
          const nextTry = (retryMap.get(item) ?? 0) + 1;
          retryMap.set(item, nextTry);
          if (nextTry < 2) {
            pending.add(item);
          }
        }
        if (!cancelled) {
          setTranslationError(err instanceof Error ? err.message : 'Translation service unavailable.');
        }
      } finally {
        for (const item of batch) {
          inFlightSet.delete(item);
        }
        activeWorkers = Math.max(0, activeWorkers - 1);
        if (!cancelled && activeWorkers === 0) {
          setIsTranslating(false);
        }
        if (!cancelled && pending.size > 0 && lang === targetLang) {
          scheduleFlush(targetLang, 1200);
        }
      }
    };

    const pumpWorkers = (targetLang: CacheLang) => {
      const pending = getSet(PENDING_QUEUE, targetLang);
      while (activeWorkers < MAX_WORKERS && pending.size > 0 && !cancelled && lang === targetLang) {
        void runWorker(targetLang);
      }
    };

    const mergeDict = (targetLang: CacheLang, dict: Record<string, unknown> | undefined) => {
      if (!dict || typeof dict !== 'object') return false;
      const cache = ensureCacheLoaded(targetLang);
      let added = false;
      for (const [k, v] of Object.entries(dict)) {
        if (typeof v === 'string' && v.trim() && !cache[k]) {
          cache[k] = v;
          added = true;
        }
      }
      if (added) persistCache(targetLang);
      return added;
    };

    const hydrateAndTranslate = async () => {
      if (lang !== 'en') {
        ensureCacheLoaded(lang);
        if (!HYDRATED_SERVER_LANGS.has(lang)) {
          HYDRATED_SERVER_LANGS.add(lang);
          // 1. Instant local static pre-warmed bundle (~2ms, works 100% offline via PWA!)
          try {
            const staticRes = await fetch(`/translations/${lang}.json`);
            if (staticRes.ok) {
              const staticData = (await staticRes.json()) as Record<string, unknown>;
              mergeDict(lang, staticData);
            }
          } catch {
            // Ignore if static pack not yet present
          }
          // Immediately paint DOM with the static bundle before hitting any API
          if (!cancelled) {
            translateTree();
          }
          // 2. Merge any dynamic runtime entries cached on the server
          if (typeof navigator !== 'undefined' && navigator.onLine !== false) {
            try {
              const res = await fetch(`/api/translation-cache/${lang}`);
              if (res.ok) {
                const data = (await res.json()) as {translations?: Record<string, unknown>};
                if (mergeDict(lang, data.translations) && !cancelled) {
                  translateTree();
                }
              }
            } catch {
              // Ignore cache fetch errors; live batches still work
            }
          }
        }
      }
      if (!cancelled) {
        translateTree();
      }
    };

    void hydrateAndTranslate();

    let mutationTimer: number | null = null;
    const observer = new MutationObserver(() => {
      if (applying || cancelled || lang === 'en') return;
      if (mutationTimer !== null) window.clearTimeout(mutationTimer);
      mutationTimer = window.setTimeout(translateTree, 60);
    });

    observer.observe(root, {childList: true, subtree: true, characterData: true});
    return () => {
      cancelled = true;
      observer.disconnect();
      if (mutationTimer !== null) window.clearTimeout(mutationTimer);
      if (flushTimer !== null) window.clearTimeout(flushTimer);
    };
  }, [lang, retryTick]);

  return React.createElement(
    LanguageContext.Provider,
    {
      value: {
        lang,
        setLang,
        t: TRANSLATIONS[lang],
        speak,
        stopSpeaking: stopMarineSpeech,
        isTranslating,
        translationError,
        retryTranslation,
      },
    },
    children
  );
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

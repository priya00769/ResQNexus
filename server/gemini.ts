import {GoogleGenAI} from '@google/genai';
import fs from 'node:fs';
import path from 'node:path';

export type SupportedLang = 'en' | 'te' | 'ta' | 'hi';
export type TargetLang = Exclude<SupportedLang, 'en'>;

const LANGUAGE_NAMES: Record<SupportedLang, string> = {
  en: 'English',
  te: 'Telugu (తెలుగు)',
  ta: 'Tamil (தமிழ்)',
  hi: 'Hindi (हिन्दी)',
};

// Primary fast free-tier model (sub-second to ~2s) with resilient fallback
const TEXT_MODELS: Array<{model: string; thinkingLevel: 'minimal' | 'low'}> = [
  {model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal'},
  {model: 'gemini-helium', thinkingLevel: 'minimal'},
  {model: 'gemini-4-hydrogen', thinkingLevel: 'low'},
];

const CACHE_FILE = path.resolve(process.cwd(), 'data', 'translation-cache.json');

type DiskCache = Record<TargetLang, Record<string, string>>;

let memoryCache: DiskCache | null = null;
let persistTimer: NodeJS.Timeout | null = null;

function ensureDiskCache(): DiskCache {
  if (memoryCache) return memoryCache;
  memoryCache = {te: {}, ta: {}, hi: {}};
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const raw = fs.readFileSync(CACHE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DiskCache>;
      for (const lang of ['te', 'ta', 'hi'] as const) {
        if (parsed[lang] && typeof parsed[lang] === 'object') {
          memoryCache[lang] = {...parsed[lang]};
        }
      }
    }
  } catch {
    // Ignore malformed cache file
  }
  return memoryCache;
}

function scheduleCachePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const dir = path.dirname(CACHE_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, {recursive: true});
      fs.writeFileSync(CACHE_FILE, JSON.stringify(ensureDiskCache()), 'utf8');
    } catch {
      // Ignore write failures
    }
  }, 500);
}

export function getServerTranslationCache(lang: TargetLang): Record<string, string> {
  return ensureDiskCache()[lang];
}

let sharedAi: GoogleGenAI | null = null;
let sharedAudioAi: GoogleGenAI | null = null;

function getApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is missing on the server. Add GEMINI_API_KEY in Settings > Secrets to enable full-app translation and the Voice Helper.'
    ) as Error & {statusCode?: number};
    err.statusCode = 503;
    throw err;
  }
  return apiKey;
}

function getClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });
  }
  return sharedAi;
}

// Dedicated v1beta client for gemini-3.5-transcribe (audio transcription)
function getAudioClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!sharedAudioAi) {
    sharedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });
  }
  return sharedAudioAi;
}

function mapApiError(error: unknown): {statusCode: number; message: string} {
  if (error && typeof error === 'object') {
    const e = error as {statusCode?: number; status?: number; message?: string};
    if (e.statusCode === 503 && e.message?.includes('GEMINI_API_KEY')) {
      return {statusCode: 503, message: e.message};
    }
    const status = e.status;
    if (status === 401 || status === 403) {
      return {
        statusCode: status,
        message: 'Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
      };
    }
    if (status === 429) {
      return {
        statusCode: 429,
        message: 'Too many AI requests right now. Please wait a few seconds and try again.',
      };
    }
    return {
      statusCode: e.statusCode ?? 502,
      message: e.message || 'Failed to contact the AI service.',
    };
  }
  return {statusCode: 502, message: 'Failed to contact the AI service.'};
}

function isRetryableModelError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {status?: number; message?: string};
  const msg = String(e.message ?? '').toLowerCase();
  if (e.status === 503 || e.status === 502 || e.status === 504 || e.status === 429) return true;
  if (msg.includes('503') || msg.includes('high demand') || msg.includes('unavailable') || msg.includes('overloaded')) {
    return true;
  }
  return false;
}

async function runTextInteractionWithFallback(params: {
  input: string;
  system_instruction: string;
  response_format?: Record<string, unknown>;
}): Promise<string> {
  const ai = getClient();
  let lastErr: unknown = null;

  for (const candidate of TEXT_MODELS) {
    try {
      const interaction = await ai.interactions.create({
        model: candidate.model,
        input: params.input,
        system_instruction: params.system_instruction,
        generation_config: {thinking_level: candidate.thinkingLevel},
        ...(params.response_format ? {response_format: params.response_format as any} : {}),
        store: false,
      });
      const text = (interaction as {output_text?: string}).output_text ?? '';
      if (text.trim().length > 0) return text;
      lastErr = new Error(`Empty response from ${candidate.model}`);
    } catch (err) {
      lastErr = err;
      if (!isRetryableModelError(err)) {
        break;
      }
    }
  }
  throw lastErr ?? new Error('All AI models failed to respond.');
}

export async function translateBatchToLanguage(
  texts: string[],
  targetLang: TargetLang
): Promise<string[]> {
  const cache = ensureDiskCache()[targetLang];
  const results = new Array<string>(texts.length);
  const missingIndices: number[] = [];
  const missingTexts: string[] = [];

  texts.forEach((raw, idx) => {
    const key = raw.trim();
    if (!key) {
      results[idx] = raw;
    } else if (cache[key]) {
      results[idx] = cache[key];
    } else {
      missingIndices.push(idx);
      missingTexts.push(raw);
    }
  });

  if (missingTexts.length === 0) {
    return results;
  }

  const langName = LANGUAGE_NAMES[targetLang];
  const keyed: Record<string, string> = {};
  missingTexts.forEach((txt, i) => {
    keyed[String(i)] = txt;
  });

  const prompt = `Translate EVERY value in this JSON object into natural, everyday spoken ${langName} suitable for coastal fishermen and marine rescue crews.

Strict rules:
1. Return JSON {"items": [{"k": "<index>", "v": "<translated text>"}, ...]} covering ALL ${missingTexts.length} entries.
2. Translate EVERY single English word, heading, button label, tooltip, station label, live help delivery status, boat alert, marine weather label, FAQ question/answer, and sentence into ${langName} script.
3. Keep numbers, decimals, coordinates (e.g., 13.0827°N), phone numbers (112, 1554, 1077), VHF channel numbers (CH 16), callsigns/IDs, and short codes like SOS, GPS, VHF, FAQ intact where helpful — translate ALL surrounding words into ${langName}.
4. Do NOT leave ordinary English words untranslated, and NEVER mix letters from other scripts (e.g., no Latin letters inside Tamil/Telugu/Hindi words and no Malayalam/Kannada characters). Use 100% pure ${langName} Unicode script with simple, friendly words easy to read and hear aloud.
5. Keep punctuation natural and do NOT add explanations.

Input (${missingTexts.length}):
${JSON.stringify(keyed)}`;

  try {
    const rawText = await runTextInteractionWithFallback({
      input: prompt,
      system_instruction: `You are a fast, accurate marine rescue translator translating every visible word of an emergency web app into ${langName}. Return strictly valid JSON {"items": [{"k":"0","v":"..."}]} only.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  k: {type: 'string'},
                  v: {type: 'string'},
                },
                required: ['k', 'v'],
              },
            },
          },
          required: ['items'],
        },
      },
    });

    const parsed = JSON.parse(rawText) as {items?: Array<{k?: string; v?: string}>};
    if (!Array.isArray(parsed.items)) {
      throw new Error('Malformed translation response.');
    }

    // Default to original text if any single key was omitted
    missingIndices.forEach((origIdx, i) => {
      results[origIdx] = missingTexts[i];
    });

    let updated = false;
    for (const item of parsed.items) {
      const i = Number(item?.k);
      const clean = typeof item?.v === 'string' ? item.v.trim() : '';
      if (Number.isInteger(i) && i >= 0 && i < missingTexts.length && clean.length > 0) {
        results[missingIndices[i]] = clean;
        const key = missingTexts[i].trim();
        if (key && clean !== key) {
          cache[key] = clean;
          updated = true;
        }
      }
    }

    if (updated) scheduleCachePersist();
    return results;
  } catch (err) {
    const mapped = mapApiError(err);
    const wrapped = new Error(mapped.message) as Error & {statusCode?: number};
    wrapped.statusCode = mapped.statusCode;
    throw wrapped;
  }
}

export interface TranscribeResult {
  transcript: string;
  detectedLang: SupportedLang;
}

export async function transcribeAudioClip(
  base64Audio: string,
  mimeType: string,
  preferredLang: SupportedLang
): Promise<TranscribeResult> {
  const audioAi = getAudioClient();
  const safeMime = mimeType.split(';')[0].trim() || 'audio/webm';
  const langHint = LANGUAGE_NAMES[preferredLang];

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: base64Audio,
          mime_type: safeMime as any,
        },
        {
          type: 'text',
          text: `Transcribe the speaker's EXACT spoken words in their ORIGINAL spoken language and NATIVE script ONLY.
- If the speaker speaks Telugu (even with English loanwords like SOS, GPS, boat), write Telugu words in Telugu Unicode script (తెలుగు).
- If the speaker speaks Tamil, write Tamil words in Tamil Unicode script (தமிழ்).
- If the speaker speaks Hindi, write Hindi words in Devanagari Unicode script (हिन्दी).
- If the speaker speaks English, write in English.
- App UI hint: ${langHint}.
NEVER translate spoken Telugu, Tamil, or Hindi into English and NEVER write Telugu/Tamil/Hindi in Romanized English letters. Output ONLY the exact transcribed text.`,
        },
      ],
      store: false,
    });

    const transcript = ((interaction as {output_text?: string}).output_text ?? '').trim();
    const detectedLang = detectSpokenLanguage(transcript, preferredLang);
    return {transcript, detectedLang};
  } catch (err) {
    const mapped = mapApiError(err);
    const wrapped = new Error(mapped.message) as Error & {statusCode?: number};
    wrapped.statusCode = mapped.statusCode;
    throw wrapped;
  }
}

const ROMANIZED_TE_WORDS = new Set([
  'ela', 'kavali', 'cheppu', 'cheppandi', 'cheyali', 'cheyyali', 'pampali', 'pampu', 'pampandi',
  'undi', 'unda', 'ledu', 'levu', 'nenu', 'meeru', 'naaku', 'naku', 'maaku', 'maku', 'botu',
  'padava', 'samudram', 'samudramlo', 'varsham', 'gaali', 'ekada', 'ekkada', 'enti', 'emiti',
  'eppudu', 'epudu', 'bagunda', 'bagundi', 'sahayam', 'chudali', 'chupinchu', 'telugu', 'telugulo',
  'eeroju', 'eroju', 'repu', 'danger', 'aapada', 'theera', 'teeram', 'odarevu', 'kadu', 'avunu',
]);

const ROMANIZED_TA_WORDS = new Set([
  'eppadi', 'epdi', 'vendum', 'venum', 'sollunga', 'sollu', 'irukku', 'iruka', 'illai', 'illa',
  'engae', 'enga', 'enna', 'enaku', 'enakku', 'kadal', 'kadalil', 'padagu', 'mazhai', 'kaatru',
  'uthavi', 'paarkka', 'paarkkanum', 'anuppa', 'anuppuvathu', 'tamil', 'tamilil', 'indru',
  'nalai', 'aabaththu', 'thuraimugam', 'poga', 'pogalama', 'aama', 'kudunga',
]);

const ROMANIZED_HI_WORDS = new Set([
  'kaise', 'kaisi', 'kaisa', 'chahiye', 'chahie', 'batao', 'bataiye', 'kahan', 'kaha', 'kya',
  'nahi', 'nahin', 'haan', 'mujhe', 'mera', 'meri', 'hamara', 'samundar', 'naav', 'barish',
  'hawa', 'madad', 'bachao', 'hindi', 'aaj', 'kal', 'khatra', 'bandargah', 'bheje', 'bhejna',
  'dekhe', 'dekhna', 'karna', 'kare', 'karen', 'hai', 'hain', 'mein', 'ko', 'se',
]);

export function detectScriptLanguage(text: string, fallback: SupportedLang): SupportedLang {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return fallback;
}

export function detectSpokenLanguage(text: string, fallback: SupportedLang): SupportedLang {
  const byScript = detectScriptLanguage(text, 'en');
  if (byScript !== 'en') return byScript;

  const words = text.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  let teScore = 0;
  let taScore = 0;
  let hiScore = 0;
  for (const w of words) {
    if (ROMANIZED_TE_WORDS.has(w)) teScore += 1;
    if (ROMANIZED_TA_WORDS.has(w)) taScore += 1;
    if (ROMANIZED_HI_WORDS.has(w)) hiScore += 1;
  }
  const best = Math.max(teScore, taScore, hiScore);
  if (best >= 1) {
    if (teScore === best && teScore > taScore && teScore > hiScore) return 'te';
    if (taScore === best && taScore > teScore && taScore > hiScore) return 'ta';
    if (hiScore === best && hiScore > teScore && hiScore > taScore) return 'hi';
    if (teScore === best) return 'te';
    if (taScore === best) return 'ta';
    if (hiScore === best) return 'hi';
  }
  return fallback;
}

function scriptCharCount(text: string, lang: TargetLang): number {
  const re = lang === 'te' ? /[\u0C00-\u0C7F]/g : lang === 'ta' ? /[\u0B80-\u0BFF]/g : /[\u0900-\u097F]/g;
  return (text.match(re) ?? []).length;
}

function isAnswerInTargetScript(text: string, lang: TargetLang): boolean {
  const targetCount = scriptCharCount(text, lang);
  const latinWords = (text.replace(/\b(SOS|GPS|VHF|SMS|CH|ETA|km|nm|kt|MHz|AM|PM|FAQ|ID|ResQnexus)\b/gi, '').match(/[A-Za-z]{2,}/g) ?? []).length;
  return targetCount >= 12 && latinWords <= 3;
}

export interface AssistantHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface VoiceAssistantInput {
  question: string;
  language: SupportedLang;
  role: 'survivor' | 'rescuer';
  history?: AssistantHistoryTurn[];
  context?: {
    isOnline?: boolean;
    lat?: number;
    lng?: number;
    batterySaver?: boolean;
  };
}

export async function askVoiceAssistant(
  input: VoiceAssistantInput
): Promise<{answer: string; detectedLang: SupportedLang}> {
  const effectiveLang = detectSpokenLanguage(input.question, input.language);
  const langName = LANGUAGE_NAMES[effectiveLang];

  const audience =
    input.role === 'rescuer'
      ? 'a marine rescuer / coast guard / harbor rescue boat volunteer'
      : 'a fisherman or survivor at sea (who may not know how to read well or use technical words)';

  const appGuide =
    input.role === 'rescuer'
      ? `ResQnexus Marine Rescuer App features:
- Requests tab: See active SOS beacons & boat hazard/emergency complaints. Tap "Accept Mission" or "Accept Rescue" (works offline and syncs automatically when signal returns).
- Map tab: See survivor GPS pins, patrol boats, and nearest harbors/stations. Includes Offline Sea Radar when internet is off.
- Drift Estimator: Predicts where a drifting boat moved based on wind speed, direction, and time using cached marine weather.
- Weather tab: Offline cached marine wind in knots, wave height, visibility, pressure, and sea-safety warning.
- Stations tab: Nearest hospitals, police, fire/rescue stations, Coast Guard, and harbor directory. Add/check in your rescue boat.
- Profile tab: Your rescue unit name, boat type, callsign, VHF channel, and animated patrol boat illustration.
- Sea Battery mode: Saves battery during long rescues.`
      : `ResQnexus Fisherman / Survivor App features:
- Big red SOS button ("Send SOS"): Saves your GPS location immediately and alerts Coast Guard, harbors, hospitals, police, and fire stations (works offline & queues for satellite/network sync).
- Marine & Boat Alert / Help Form: Report engine failure, fuel loss, leak, injury, or missing boat even with no mobile signal.
- Live Help Delivery Tracker: Shows 4 live steps (SOS Broadcasted → Agencies Alerted → Rescuer En Route → Survivors Safe), delivery receipts from nearby hospitals/police/rescue bases, and chat with the assigned rescue boat.
- Nearest Station Information: Finds closest hospitals, police stations, fire & rescue stations, and harbors with distance in nautical miles & compass direction (expands up to 100 km automatically).
- Map tab: Live GPS + Offline Sea Radar showing boats and nearby stations with zero signal.
- Weather tab: Shows wind in knots, wave height, Go/Caution/Stay-Ashore warning, and saves forecasts offline for sea trips.
- Tools tab (Sea Safety Kit):
  1. Harbor Compass: Arrow pointing straight back to your saved home harbor with distance & time.
  2. Float Plan: Fishing trip return timer with overdue alert.
  3. Light & Horn: Flashing Morse SOS strobe (··· --- ···) and loud fog horn for night/fog.
  4. Tides & Borders: High/low tide chart and international sea border alert.
- Videos & FAQ tab: Short offline animated how-to videos and plain-language FAQs / common questions (PYQs).
- Profile tab: Skipper name, boat name, home harbor, emergency family phone, animated boat illustration.
- Emergency numbers: Coast Guard 1554, Emergency 112, Disaster Helpline 1077, VHF Marine Channel 16.`;

  const statusLine = `Device status: ${input.context?.isOnline === false ? 'OFFLINE' : 'ONLINE'}${
    typeof input.context?.lat === 'number' && typeof input.context?.lng === 'number'
      ? `, GPS approx ${input.context.lat.toFixed(3)}N, ${input.context.lng.toFixed(3)}E`
      : ''
  }${input.context?.batterySaver ? ', Sea Battery Mode ON' : ''}.`;

  const historyText = (input.history ?? [])
    .slice(-4)
    .map((h) => `${h.role === 'user' ? 'User' : 'Helper'}: ${h.text}`)
    .join('\n');

  const scriptLockRule =
    effectiveLang === 'en'
      ? 'Reply in simple everyday English.'
      : `MANDATORY LANGUAGE RULE: Write your ENTIRE reply ONLY in pure ${langName} Unicode script. Do NOT write English sentences! Only keep short digits/codes like 1554, 112, 16, SOS, GPS, VHF.`;

  const prompt = `${historyText ? `Recent chat:\n${historyText}\n\n` : ''}${statusLine}

User question: "${input.question}"

${scriptLockRule}`;

  const systemInstruction = `You are a kind, calm, patient voice teacher helping ${audience} use the ResQnexus marine rescue app.

CRITICAL RULES:
1. ${scriptLockRule} Even if previous messages were in English or the user wrote Telugu/Tamil/Hindi in English letters (Romanized), you MUST answer in pure ${langName} Unicode script.
2. Assume the listener may NOT be educated or comfortable reading technical words. Speak like a caring experienced harbor elder or friend explaining aloud.
3. Keep every reply SHORT (3 to 5 very short sentences or 3 simple numbered steps) so it sounds natural when read out loud by phone voice.
4. No markdown symbols (*, #, **, \`\`\` or emojis). Plain clean sentences only.
5. If it sounds like a real emergency at sea, FIRST tell them to tap the red SOS button immediately and call Coast Guard 1554 or Emergency 112 or radio VHF Channel 16.
6. Guide accurately using:
${appGuide}`;

  try {
    const rawAnswer = await runTextInteractionWithFallback({
      input: prompt,
      system_instruction: systemInstruction,
    });

    let answer = rawAnswer.replace(/[*_`#]+/g, '').trim();

    // Guaranteed script-lock safety net: if target is Telugu/Tamil/Hindi and answer slipped into English, translate it immediately!
    if (effectiveLang !== 'en' && !isAnswerInTargetScript(answer, effectiveLang)) {
      const [fixed] = await translateBatchToLanguage([answer], effectiveLang);
      if (fixed && fixed.trim().length > 0) {
        answer = fixed.replace(/[*_`#]+/g, '').trim();
      }
    }

    const detectedLang = detectScriptLanguage(answer, effectiveLang);
    return {answer, detectedLang};
  } catch (err) {
    const mapped = mapApiError(err);
    const wrapped = new Error(mapped.message) as Error & {statusCode?: number};
    wrapped.statusCode = mapped.statusCode;
    throw wrapped;
  }
}

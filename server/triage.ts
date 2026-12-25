import {GoogleGenAI} from '@google/genai';

export interface TriageInput {
  title?: string;
  hazard: string;
  severityHint?: string;
  peopleCount: number;
  batteryPct?: number;
  lat: number;
  lng: number;
  notes: string;
  iceSummary?: string;
  windKnots?: number;
  waveMeters?: number;
  language?: 'en' | 'te' | 'ta' | 'hi';
}

export interface TriageOutput {
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  severityScore: number;
  category: string;
  recommendedAssets: string[];
  urgencyMinutes: number;
  safetyAdvice: string;
  rationale: string;
  modelUsed: string;
  analyzedAt: string;
}

const MODELS = [
  {model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' as const},
  {model: 'gemini-helium', thinkingLevel: 'minimal' as const},
];

let aiClient: GoogleGenAI | null = null;

function getAi(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable AI emergency triage.'
    ) as Error & {statusCode?: number};
    err.statusCode = 503;
    throw err;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    });
  }
  return aiClient;
}

export async function runEmergencyTriage(input: TriageInput): Promise<TriageOutput> {
  const ai = getAi();
  const langLabel =
    input.language === 'te'
      ? 'Telugu (తెలుగు)'
      : input.language === 'ta'
      ? 'Tamil (தமிழ்)'
      : input.language === 'hi'
      ? 'Hindi (हिन्दी)'
      : 'English';

  const systemInstruction = `You are a Maritime Search & Rescue (SAR) Duty Officer performing emergency classification and triage prioritization.
Assign strict triage priorities:
- P1 (Score 85-100, 5-20 min): Immediate life threat (sinking, capsizing, fire, MOB, cardiac/severe trauma, severe cyclone, trapped children/elderly, battery <15% offshore).
- P2 (Score 60-84, 20-60 min): High urgency (engine dead in rough seas, hull leak controlled, moderate injury, fuel exhausted far offshore).
- P3 (Score 35-59, 60-180 min): Moderate urgency (calm sea drift, minor gear failure, coastal power/water shortage).
- P4 (Score 0-34, 180-720 min): Low urgency / advisory / non-imminent logistics.
Write safetyAdvice and rationale clearly in ${langLabel}. Keep safetyAdvice practical and actionable. Return strictly valid JSON matching the requested schema.`;

  const prompt = `Incident report:
Title: ${input.title || 'Distress Beacon'}
Hazard: ${input.hazard}
Severity hint: ${input.severityHint || 'unknown'}
People involved: ${input.peopleCount}
Device battery: ${input.batteryPct ?? 'unknown'}%
Coordinates: ${input.lat.toFixed(4)}, ${input.lng.toFixed(4)}
Environment: ${input.windKnots !== undefined ? `Wind ${input.windKnots} kt` : 'Wind unknown'}, ${input.waveMeters !== undefined ? `Waves ${input.waveMeters} m` : 'Waves unknown'}
Medical/ICE notes: ${input.iceSummary || 'None provided'}
Details: ${input.notes}`;

  let lastError: unknown = null;
  for (const candidate of MODELS) {
    try {
      const interaction = await ai.interactions.create({
        model: candidate.model,
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: {thinking_level: candidate.thinkingLevel},
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              priority: {type: 'string', enum: ['P1', 'P2', 'P3', 'P4']},
              severityScore: {type: 'number'},
              category: {type: 'string'},
              recommendedAssets: {type: 'array', items: {type: 'string'}},
              urgencyMinutes: {type: 'number'},
              safetyAdvice: {type: 'string'},
              rationale: {type: 'string'},
            },
            required: [
              'priority',
              'severityScore',
              'category',
              'recommendedAssets',
              'urgencyMinutes',
              'safetyAdvice',
              'rationale',
            ],
          },
        },
        store: false,
      });

      const raw = (interaction as {output_text?: string}).output_text ?? '';
      const parsed = JSON.parse(raw) as Partial<TriageOutput>;
      const priority =
        parsed.priority === 'P1' ||
        parsed.priority === 'P2' ||
        parsed.priority === 'P3' ||
        parsed.priority === 'P4'
          ? parsed.priority
          : 'P2';

      return {
        priority,
        severityScore: Math.max(0, Math.min(100, Math.round(Number(parsed.severityScore ?? 70)))),
        category: String(parsed.category || 'Maritime Distress').slice(0, 80),
        recommendedAssets: Array.isArray(parsed.recommendedAssets) && parsed.recommendedAssets.length > 0
          ? parsed.recommendedAssets.map((a) => String(a).slice(0, 60)).slice(0, 6)
          : ['Coast Guard Patrol Vessel'],
        urgencyMinutes: Math.max(5, Math.min(1440, Math.round(Number(parsed.urgencyMinutes ?? 30)))),
        safetyAdvice: String(parsed.safetyAdvice || 'Wear life jackets, keep VHF Channel 16 open, and conserve battery.').slice(0, 600),
        rationale: String(parsed.rationale || 'Classified from incident details, crew count, and hazard context.').slice(0, 600),
        modelUsed: candidate.model,
        analyzedAt: new Date().toISOString(),
      };
    } catch (err) {
      lastError = err;
    }
  }

  const wrapped = new Error(
    lastError instanceof Error ? lastError.message : 'AI emergency triage service unavailable.'
  ) as Error & {statusCode?: number};
  wrapped.statusCode = 502;
  throw wrapped;
}

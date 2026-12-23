import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  speakMarineText,
  stopMarineSpeech,
  useLanguage,
  type AppLanguage,
} from '../lib/i18n.ts';

interface AiVoiceAssistantProps {
  role: 'survivor' | 'rescuer';
  isOnline: boolean;
  currentFix: {lat: number; lng: number};
  batterySaver: boolean;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  speechLang?: AppLanguage;
  isError?: boolean;
}

interface AssistantCopy {
  buttonLabel: string;
  titleSurvivor: string;
  titleRescuer: string;
  subtitle: string;
  greetingSurvivor: string;
  greetingRescuer: string;
  tapToSpeak: string;
  stopAndAsk: string;
  listening: string;
  transcribing: string;
  thinking: string;
  autoVoiceOn: string;
  autoVoiceOff: string;
  listen: string;
  stop: string;
  placeholder: string;
  quickTitle: string;
  clear: string;
  offlineNote: string;
  micDenied: string;
  emptySpeech: string;
  survivorPrompts: string[];
  rescuerPrompts: string[];
}

const COPY: Record<AppLanguage, AssistantCopy> = {
  en: {
    buttonLabel: 'Voice Helper',
    titleSurvivor: 'Fisherman Voice Helper',
    titleRescuer: 'Rescuer Voice Helper',
    subtitle: 'Speak in Telugu, Tamil, Hindi, or English — I understand & reply aloud',
    greetingSurvivor:
      'Namaste! Tap the big mic button and speak your doubt in any language. I can teach you how to send SOS, read Marine & Boat Alerts, track Live Help Delivery, find Nearest Stations, or check FAQs.',
    greetingRescuer:
      'Welcome! Tap the big mic button and ask in any language how to accept a rescue, read Boat Alerts, track drift, or work offline at sea.',
    tapToSpeak: 'Tap to Speak',
    stopAndAsk: 'Stop & Ask',
    listening: 'Recording your voice... speak now',
    transcribing: 'Understanding your voice...',
    thinking: 'Preparing answer...',
    autoVoiceOn: 'Voice ON',
    autoVoiceOff: 'Voice OFF',
    listen: 'Listen',
    stop: 'Stop',
    placeholder: 'Or type your doubt here...',
    quickTitle: 'Common Doubts (Tap to Ask)',
    clear: 'Clear',
    offlineNote:
      'Internet is off. Voice Helper needs signal to hear and answer new questions. SOS, Harbor Compass, and saved Weather still work offline.',
    micDenied:
      'Microphone permission is blocked. Refresh the preview page (or tap the lock icon next to the URL and allow Microphone), then tap the mic again. You can also tap a quick question or type below.',
    emptySpeech: 'I did not hear anything clearly. Please tap the mic and speak closer to your phone.',
    survivorPrompts: [
      'How do I send SOS in danger?',
      'How do I track Live Help Delivery?',
      'How do I find Nearest Stations?',
      'Is it safe to go fishing today?',
    ],
    rescuerPrompts: [
      'How do I accept a rescue request?',
      'How do I use the boat drift estimator?',
      'What happens when my phone goes offline?',
      'How do I check in my rescue boat?',
    ],
  },
  te: {
    buttonLabel: 'వాయిస్ సహాయం',
    titleSurvivor: 'మత్స్యకారుల వాయిస్ సహాయం',
    titleRescuer: 'రెస్క్యూ వాయిస్ సహాయం',
    subtitle: 'తెలుగు, తమిళం, హిందీ లేదా ఇంగ్లీష్‌లో మాట్లాడండి — నేను అర్థం చేసుకుని వినిపిస్తాను',
    greetingSurvivor:
      'నమస్కారం! పెద్ద మైక్ బటన్ నొక్కి తెలుగులో మాట్లాడండి. SOS పంపడం, సముద్ర హెచ్చరికలు, లైవ్ సహాయ స్థితి, సమీప స్టేషన్లు మరియు ప్రశ్నలను నేను సులభంగా చెబుతాను.',
    greetingRescuer:
      'స్వాగతం! పెద్ద మైక్ బటన్ నొక్కి తెలుగులో రెస్క్యూ అభ్యర్థనలు స్వీకరించడం, బోట్ దిశ అంచనా, ఆఫ్‌లైన్ మోడ్ గురించి అడగండి.',
    tapToSpeak: 'మాట్లాడటానికి నొక్కండి',
    stopAndAsk: 'ఆపి అడగండి',
    listening: 'మీ మాట రికార్డ్ అవుతోంది... మాట్లాడండి',
    transcribing: 'మీ మాటను అర్థం చేసుకుంటున్నాను...',
    thinking: 'సమాధానం సిద్ధం చేస్తున్నాను...',
    autoVoiceOn: 'వాయిస్ ఆన్',
    autoVoiceOff: 'వాయిస్ ఆఫ్',
    listen: 'వినండి',
    stop: 'ఆపండి',
    placeholder: 'లేదా మీ సందేహం ఇక్కడ రాయండి...',
    quickTitle: 'సాధారణ సందేహాలు (నొక్కి అడగండి)',
    clear: 'తొలగించు',
    offlineNote:
      'ఇంటర్నెట్ లేదు. కొత్త ప్రశ్నలకు సిగ్నల్ అవసరం. SOS, ఓడరేవు దిక్సూచి, సేవ్ చేసిన వాతావరణం ఆఫ్‌లైన్‌లో కూడా పనిచేస్తాయి.',
    micDenied:
      'మైక్ అనుమతి ఆపివేయబడింది. దయచేసి పేజీని రీఫ్రెష్ చేసి మైక్ అనుమతి ఇవ్వండి (లేదా URL పక్కన లాక్ గుర్తు నొక్కి Microphone Allow చేయండి). కింది ప్రశ్నలను నొక్కి కూడా అడగవచ్చు.',
    emptySpeech: 'మీ మాట స్పష్టంగా వినిపించలేదు. మళ్లీ మైక్ నొక్కి కొంచెం దగ్గరగా మాట్లాడండి.',
    survivorPrompts: [
      'ఆపదలో SOS ఎలా పంపాలి?',
      'లైవ్ సహాయ డెలివరీ ఎలా చూడాలి?',
      'సమీప ఆసుపత్రి & స్టేషన్ ఎలా కనుగొనాలి?',
      'ఈరోజు వేటకు వెళ్లడం సురక్షితమా?',
    ],
    rescuerPrompts: [
      'రెస్క్యూ అభ్యర్థనను ఎలా స్వీకరించాలి?',
      'బోట్ దిశ అంచనా ఎలా చూడాలి?',
      'ఫోన్ ఆఫ్‌లైన్ అయితే ఏమి జరుగుతుంది?',
      'నా రెస్క్యూ బోట్‌ను ఎలా నమోదు చేయాలి?',
    ],
  },
  ta: {
    buttonLabel: 'குரல் உதவி',
    titleSurvivor: 'மீனவர் குரல் உதவி',
    titleRescuer: 'மீட்பு குரல் உதவி',
    subtitle: 'தமிழ், தெலுங்கு, இந்தி அல்லது ஆங்கிலத்தில் பேசுங்கள் — நான் புரிந்துகொண்டு பதில் சொல்வேன்',
    greetingSurvivor:
      'வணக்கம்! பெரிய மைக் பட்டனை அழுத்தி தமிழில் பேசுங்கள். SOS அனுப்புவது, கடல் எச்சரிக்கைகள், நேரடி உதவி விநியோகம், அருகிலுள்ள நிலையங்கள் பற்றி எளிதாகச் சொல்கிறேன்.',
    greetingRescuer:
      'வரவேற்கிறோம்! பெரிய மைக் பட்டனை அழுத்தி மீட்பு கோரிக்கையை ஏற்பது, படகு நகர்வு கணிப்பு, ஆஃப்லைன் பயன்பாடு பற்றி கேளுங்கள்.',
    tapToSpeak: 'பேச அழுத்தவும்',
    stopAndAsk: 'நிறுத்தி கேள்',
    listening: 'உங்கள் குரல் பதிவாகிறது... பேசுங்கள்',
    transcribing: 'உங்கள் குரலைப் புரிந்துகொள்கிறேன்...',
    thinking: 'பதில் தயாரிக்கிறேன்...',
    autoVoiceOn: 'குரல் ஆன்',
    autoVoiceOff: 'குரல் ஆஃப்',
    listen: 'கேள்',
    stop: 'நிறுத்து',
    placeholder: 'அல்லது இங்கே தட்டச்சு செய்யவும்...',
    quickTitle: 'பொதுவான சந்தேகங்கள் (அழுத்தி கேளுங்கள்)',
    clear: 'அழி',
    offlineNote:
      'இணையம் இல்லை. புதிய கேள்விகளுக்கு சிக்னல் தேவை. SOS, திசைகாட்டி மற்றும் சேமித்த வானிலை ஆஃப்லைனிலும் வேலை செய்யும்.',
    micDenied:
      'மைக் அனுமதி தடுக்கப்பட்டுள்ளது. பக்கத்தை புதுப்பித்து மைக் அனுமதி அளிக்கவும் (அல்லது URL அருகில் உள்ள பூட்டு ஐகானை அழுத்தி Microphone Allow செய்யவும்). கீழே உள்ள கேள்வியையும் அழுத்தி கேட்கலாம்.',
    emptySpeech: 'குரல் தெளிவாகக் கேட்கவில்லை. மீண்டும் மைக் அழுத்தி அருகில் பேசுங்கள்.',
    survivorPrompts: [
      'ஆபத்தில் SOS எப்படி அனுப்புவது?',
      'நேரடி உதவி விநியோகத்தை எப்படி பார்ப்பது?',
      'அருகிலுள்ள நிலையங்களை எப்படி கண்டுபிடிப்பது?',
      'இன்று மீன்பிடிக்கச் செல்ல பாதுகாப்பானதா?',
    ],
    rescuerPrompts: [
      'மீட்பு கோரிக்கையை எப்படி ஏற்பது?',
      'படகு நகர்வு கணிப்பை எப்படி பயன்படுத்துவது?',
      'போன் ஆஃப்லைன் ஆனால் என்ன நடக்கும்?',
      'என் மீட்பு படகை எப்படி பதிவு செய்வது?',
    ],
  },
  hi: {
    buttonLabel: 'वॉइस मदद',
    titleSurvivor: 'मछुआरा वॉइस सहायक',
    titleRescuer: 'रेस्क्यू वॉइस सहायक',
    subtitle: 'हिंदी, तेलुगु, तमिल या अंग्रेज़ी में बोलें — मैं समझकर आवाज़ में जवाब दूँगा',
    greetingSurvivor:
      'नमस्ते! बड़ा माइक बटन दबाएं और अपनी भाषा में बोलें। मैं आपको SOS भेजना, समुद्री व नाव अलर्ट, लाइव मदद डिलीवरी, नज़दीकी स्टेशन और सवालों के जवाब आसानी से समझाऊँगा।',
    greetingRescuer:
      'स्वागत है! बड़ा माइक बटन दबाएं और रेस्क्यू अनुरोध स्वीकार करना, नाव बहाव अनुमान और ऑफ़लाइन मोड के बारे में पूछें।',
    tapToSpeak: 'बोलने के लिए दबाएं',
    stopAndAsk: 'रोकें और पूछें',
    listening: 'आपकी आवाज़ रिकॉर्ड हो रही है... बोलिए',
    transcribing: 'आपकी बात समझ रहा हूँ...',
    thinking: 'जवाब तैयार कर रहा हूँ...',
    autoVoiceOn: 'आवाज़ चालू',
    autoVoiceOff: 'आवाज़ बंद',
    listen: 'सुनें',
    stop: 'रोकें',
    placeholder: 'या अपना सवाल यहाँ लिखें...',
    quickTitle: 'आम सवाल (दबाकर पूछें)',
    clear: 'साफ़ करें',
    offlineNote:
      'इंटरनेट बंद है। नए सवालों के लिए सिग्नल चाहिए। SOS, बंदरगाह कम्पास और सेव किया मौसम ऑफ़लाइन भी चलते हैं।',
    micDenied:
      'माइक की अनुमति बंद है। कृपया पेज रिफ्रेश करके माइक अनुमति दें (या URL के पास लॉक आइकन दबाकर Microphone Allow करें)। आप नीचे दिए सवाल दबाकर भी पूछ सकते हैं।',
    emptySpeech: 'आपकी आवाज़ साफ़ नहीं सुनाई दी। फिर से माइक दबाएं और पास से बोलें।',
    survivorPrompts: [
      'खतरे में SOS कैसे भेजें?',
      'लाइव मदद डिलीवरी कैसे देखें?',
      'नज़दीकी अस्पताल और स्टेशन कैसे खोजें?',
      'क्या आज मछली पकड़ने जाना सुरक्षित है?',
    ],
    rescuerPrompts: [
      'रेस्क्यू अनुरोध कैसे स्वीकार करें?',
      'नाव बहाव अनुमान कैसे देखें?',
      'फोन ऑफ़लाइन हो जाए तो क्या होगा?',
      'अपनी रेस्क्यू नाव कैसे रजिस्टर करें?',
    ],
  },
};

type SpeechRecInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: {results: ArrayLike<{isFinal: boolean; 0: {transcript: string}}>}) => void) | null;
  onerror: ((ev: {error: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecCtor = new () => SpeechRecInstance;

function getSpeechRecognitionCtor(): SpeechRecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecCtor;
    webkitSpeechRecognition?: SpeechRecCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function detectClientScriptLang(text: string, fallback: AppLanguage): AppLanguage {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return fallback;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio recording.'));
    reader.readAsDataURL(blob);
  });
}

function pickAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export const AiVoiceAssistant: React.FC<AiVoiceAssistantProps> = ({
  role,
  isOnline,
  currentFix,
  batterySaver,
}) => {
  const {lang} = useLanguage();
  const [voiceLang, setVoiceLang] = useState<AppLanguage>(lang);
  const copy = COPY[voiceLang];

  // Keep voice language synced whenever user changes the main app language
  useEffect(() => {
    setVoiceLang(lang);
  }, [lang]);

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [listening, setListening] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [interimText, setInterimText] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);

  const recRef = useRef<SpeechRecInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({behavior: 'smooth'});
    }
  }, [messages, open, loading, transcribing]);

  const stopMediaTracks = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      stopMediaTracks();
      stopMarineSpeech();
    };
  }, [stopMediaTracks]);

  const stopAllSpeech = useCallback(() => {
    stopMarineSpeech();
    setSpeakingId(null);
  }, []);

  const playMessageAudio = useCallback(
    (id: string, text: string, overrideLang?: AppLanguage) => {
      if (speakingId === id) {
        stopAllSpeech();
        return;
      }
      const speakLang = overrideLang ?? detectClientScriptLang(text, voiceLang);
      setSpeakingId(id);
      const ok = speakMarineText(text, speakLang);
      if (!ok) {
        setSpeakingId(null);
        return;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const timer = window.setInterval(() => {
          if (!window.speechSynthesis.speaking) {
            setSpeakingId((prev) => (prev === id ? null : prev));
            window.clearInterval(timer);
          }
        }, 350);
      }
    },
    [speakingId, stopAllSpeech, voiceLang]
  );

  const askQuestion = useCallback(
    async (rawQuestion: string, preferredLangOverride?: AppLanguage) => {
      const question = rawQuestion.trim();
      if (!question || loading) return;

      const effectiveLang = preferredLangOverride ?? detectClientScriptLang(question, voiceLang);
      setMicNotice(null);
      setInputText('');
      setInterimText('');
      stopAllSpeech();

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        sender: 'user',
        text: question,
      };
      setMessages((prev) => [...prev, userMsg]);

      if (!isOnline) {
        const offlineMsg: ChatMessage = {
          id: `e-${Date.now()}`,
          sender: 'assistant',
          text: copy.offlineNote,
          speechLang: voiceLang,
          isError: true,
        };
        setMessages((prev) => [...prev, offlineMsg]);
        if (autoSpeak) playMessageAudio(offlineMsg.id, offlineMsg.text, voiceLang);
        return;
      }

      setLoading(true);
      try {
        const history = messages
          .filter((m) => !m.isError)
          .slice(-6)
          .map((m) => ({role: m.sender, text: m.text}));

        const res = await fetch('/api/ai-assistant', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            question,
            language: effectiveLang,
            role,
            history,
            context: {
              isOnline,
              lat: currentFix.lat,
              lng: currentFix.lng,
              batterySaver,
            },
          }),
        });

        const data = (await res.json()) as {
          answer?: string;
          detectedLang?: AppLanguage;
          error?: string;
        };
        if (!res.ok || !data.answer) {
          throw new Error(data.error || 'Voice Helper could not answer right now.');
        }

        const answerLang = data.detectedLang ?? detectClientScriptLang(data.answer, effectiveLang);
        setVoiceLang((prev) => (answerLang !== prev && preferredLangOverride ? answerLang : prev));
        const botMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: data.answer,
          speechLang: answerLang,
        };
        setMessages((prev) => [...prev, botMsg]);
        if (autoSpeak) {
          playMessageAudio(botMsg.id, botMsg.text, answerLang);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to reach Voice Helper.';
        const errMsg: ChatMessage = {
          id: `e-${Date.now()}`,
          sender: 'assistant',
          text: message,
          isError: true,
        };
        setMessages((prev) => [...prev, errMsg]);
      } finally {
        setLoading(false);
      }
    },
    [
      autoSpeak,
      batterySaver,
      copy.offlineNote,
      currentFix.lat,
      currentFix.lng,
      isOnline,
      loading,
      messages,
      playMessageAudio,
      role,
      stopAllSpeech,
      voiceLang,
    ]
  );

  const startSpeechRecognitionFallback = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setMicNotice(copy.micDenied);
      return;
    }
    try {
      const rec = new Ctor();
      const speechMeta = LANGUAGE_OPTIONS.find((l) => l.code === voiceLang);
      rec.lang = speechMeta?.speechLang ?? 'en-IN';
      rec.continuous = false;
      rec.interimResults = true;

      let finalTranscript = '';
      let latestCombined = '';

      rec.onresult = (ev) => {
        let interim = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          const item = ev.results[i];
          const text = item[0]?.transcript ?? '';
          if (item.isFinal) {
            finalTranscript += text;
          } else {
            interim += text;
          }
        }
        latestCombined = `${finalTranscript} ${interim}`.trim();
        setInterimText(latestCombined);
      };

      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setMicNotice(copy.micDenied);
        }
      };

      rec.onend = () => {
        setListening(false);
        const spoken = (finalTranscript.trim() || latestCombined.trim());
        if (spoken) {
          void askQuestion(spoken);
        } else {
          setMicNotice(copy.emptySpeech);
        }
      };

      recRef.current = rec;
      setInterimText('');
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setMicNotice(copy.micDenied);
    }
  }, [askQuestion, copy.emptySpeech, copy.micDenied, voiceLang]);

  const toggleListening = useCallback(async () => {
    // Stop active recording / recognition
    if (listening) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        return;
      }
      if (recRef.current) {
        try {
          recRef.current.stop();
        } catch {
          // Ignore stop errors
        }
      }
      setListening(false);
      return;
    }

    stopAllSpeech();
    setMicNotice(null);
    setInterimText('');

    if (!isOnline) {
      setMicNotice(copy.offlineNote);
      return;
    }

    // Prefer real MediaRecorder + Gemini audio transcription (accurate for Telugu, Tamil, Hindi & English!)
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({audio: true});
        mediaStreamRef.current = stream;
        const mimeType = pickAudioMimeType();
        const recorder = mimeType ? new MediaRecorder(stream, {mimeType}) : new MediaRecorder(stream);
        audioChunksRef.current = [];

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          const usedMime = recorder.mimeType || mimeType || 'audio/webm';
          const chunks = audioChunksRef.current;
          audioChunksRef.current = [];
          stopMediaTracks();
          setListening(false);
          setRecordSeconds(0);

          if (!chunks.length) {
            setMicNotice(copy.emptySpeech);
            return;
          }

          const blob = new Blob(chunks, {type: usedMime});
          if (blob.size < 400) {
            setMicNotice(copy.emptySpeech);
            return;
          }

          setTranscribing(true);
          try {
            const audioBase64 = await blobToBase64(blob);
            const res = await fetch('/api/transcribe-audio', {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({
                audioBase64,
                mimeType: usedMime,
                language: voiceLang,
              }),
            });
            const data = (await res.json()) as {
              transcript?: string;
              detectedLang?: AppLanguage;
              error?: string;
            };
            if (!res.ok) {
              throw new Error(data.error || 'Could not understand audio recording.');
            }
            const transcript = (data.transcript ?? '').trim();
            if (!transcript) {
              setMicNotice(copy.emptySpeech);
              return;
            }
            const spokenLang = data.detectedLang ?? voiceLang;
            setVoiceLang(spokenLang);
            void askQuestion(transcript, spokenLang);
          } catch (err) {
            setMicNotice(err instanceof Error ? err.message : copy.emptySpeech);
          } finally {
            setTranscribing(false);
          }
        };

        mediaRecorderRef.current = recorder;
        setRecordSeconds(0);
        setListening(true);
        recorder.start();
        recordTimerRef.current = window.setInterval(() => {
          setRecordSeconds((s) => s + 1);
        }, 1000);
        return;
      } catch (err) {
        stopMediaTracks();
        const name = (err as {name?: string})?.name;
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setMicNotice(copy.micDenied);
          return;
        }
        // Otherwise fall back to browser SpeechRecognition
      }
    }

    startSpeechRecognitionFallback();
  }, [
    askQuestion,
    copy.emptySpeech,
    copy.micDenied,
    copy.offlineNote,
    isOnline,
    listening,
    startSpeechRecognitionFallback,
    stopAllSpeech,
    stopMediaTracks,
    voiceLang,
  ]);

  const prompts = role === 'rescuer' ? copy.rescuerPrompts : copy.survivorPrompts;
  const greeting = role === 'rescuer' ? copy.greetingRescuer : copy.greetingSurvivor;
  const title = role === 'rescuer' ? copy.titleRescuer : copy.titleSurvivor;
  const busy = loading || transcribing;

  return (
    <div data-no-translate="true">
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={copy.buttonLabel}
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-600 to-teal-600 px-4 py-3 text-white shadow-xl ring-2 ring-white/80 hover:from-sky-500 hover:to-teal-500 active:scale-95 transition-all cursor-pointer"
        >
          <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-white/20">
            <Mic className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold tracking-wide">{copy.buttonLabel}</span>
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-end md:justify-end bg-slate-950/50 backdrop-blur-[2px] p-0 md:p-6">
          <div className="flex w-full max-w-md flex-col overflow-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl border border-slate-200 dark:border-slate-700 max-h-[88vh] md:max-h-[650px]">
            {/* Header */}
            <div className="flex items-center justify-between bg-gradient-to-r from-sky-700 via-cyan-700 to-teal-700 px-4 py-3.5 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/20">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold truncate">{title}</h2>
                  <p className="text-[11px] text-sky-100 truncate">{copy.subtitle}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (autoSpeak) stopAllSpeech();
                    setAutoSpeak((v) => !v);
                  }}
                  title={autoSpeak ? copy.autoVoiceOn : copy.autoVoiceOff}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    autoSpeak ? 'bg-white text-sky-800' : 'bg-white/20 text-white'
                  }`}
                >
                  {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{autoSpeak ? copy.autoVoiceOn : copy.autoVoiceOff}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopAllSpeech();
                    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
                      mediaRecorderRef.current.onstop = null;
                      mediaRecorderRef.current.stop();
                    }
                    stopMediaTracks();
                    try {
                      recRef.current?.abort();
                    } catch {
                      // Ignore
                    }
                    setListening(false);
                    setOpen(false);
                  }}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 hover:bg-white/30 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* One-tap Voice Language Selector */}
            <div className="flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800/70 px-3 py-2 overflow-x-auto">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = voiceLang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      stopAllSpeech();
                      setVoiceLang(opt.code);
                    }}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-sky-400'
                    }`}
                  >
                    {opt.nativeLabel}
                  </button>
                );
              })}
            </div>

            {!isOnline && (
              <div className="flex items-start gap-2 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 py-2 text-xs text-amber-900 dark:text-amber-200">
                <WifiOff className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{copy.offlineNote}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-slate-50 dark:bg-slate-950/40">
              <div className="rounded-2xl bg-white dark:bg-slate-800 border border-sky-100 dark:border-slate-700 p-3.5 shadow-sm">
                <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">{greeting}</p>
                <button
                  type="button"
                  onClick={() => playMessageAudio('greeting', greeting, voiceLang)}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-sky-50 dark:bg-sky-900/50 px-3 py-1.5 text-xs font-bold text-sky-700 dark:text-sky-200 hover:bg-sky-100 cursor-pointer"
                >
                  {speakingId === 'greeting' ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5" />
                      {copy.stop}
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      {copy.listen}
                    </>
                  )}
                </button>
              </div>

              {messages.length === 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {copy.quickTitle}
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {prompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={busy}
                        onClick={() => void askQuestion(prompt, voiceLang)}
                        className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-sky-400 hover:bg-sky-50 dark:hover:bg-slate-700 transition cursor-pointer disabled:opacity-60"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                      msg.sender === 'user'
                        ? 'bg-sky-600 text-white rounded-br-sm'
                        : msg.isError
                          ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 rounded-bl-sm'
                          : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-bl-sm'
                    }`}
                  >
                    {msg.isError && (
                      <div className="flex items-center gap-1.5 text-xs font-bold mb-1">
                        <AlertTriangle className="h-3.5 w-3.5" />
                      </div>
                    )}
                    <p className="whitespace-pre-line">{msg.text}</p>
                    {msg.sender === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => playMessageAudio(msg.id, msg.text, msg.speechLang)}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-sky-50 dark:bg-sky-900/50 px-3 py-1 text-xs font-bold text-sky-700 dark:text-sky-200 hover:bg-sky-100 cursor-pointer"
                      >
                        {speakingId === msg.id ? (
                          <>
                            <VolumeX className="h-3.5 w-3.5" />
                            {copy.stop}
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" />
                            {copy.listen}
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {transcribing && (
                <div className="flex justify-end">
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 px-3.5 py-2.5 text-sm text-sky-800 dark:text-sky-200 shadow-sm">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{copy.transcribing}</span>
                  </div>
                </div>
              )}

              {loading && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-600 dark:text-slate-300 shadow-sm">
                    <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                    <span>{copy.thinking}</span>
                  </div>
                </div>
              )}

              {listening && (
                <div className="rounded-2xl border-2 border-red-400 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-900 dark:text-red-100">
                  <p className="font-bold text-xs uppercase tracking-wide flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-ping" />
                      {copy.listening}
                    </span>
                    <span className="font-mono tabular-nums">
                      0:{String(recordSeconds).padStart(2, '0')}
                    </span>
                  </p>
                  {interimText && <p className="mt-1 text-sm font-medium">{interimText}</p>}
                </div>
              )}

              {micNotice && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                  {micNotice}
                </div>
              )}

              <div ref={listEndRef} />
            </div>

            <div className="border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 space-y-2.5">
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void toggleListening()}
                  className={`flex flex-1 items-center justify-center gap-2.5 rounded-2xl py-3.5 px-4 text-base font-bold text-white shadow-lg transition active:scale-[0.98] cursor-pointer disabled:opacity-60 ${
                    listening
                      ? 'bg-red-600 hover:bg-red-500 ring-4 ring-red-200 dark:ring-red-900/60'
                      : 'bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-500 hover:to-teal-500'
                  }`}
                >
                  {listening ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
                  <span>{listening ? copy.stopAndAsk : copy.tapToSpeak}</span>
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      stopAllSpeech();
                      setMessages([]);
                    }}
                    title={copy.clear}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void askQuestion(inputText);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={copy.placeholder}
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !inputText.trim()}
                  aria-label="Send"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

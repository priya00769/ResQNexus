import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  Compass,
  HelpCircle,
  Play,
  Radio,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {computeSatellitePass, formatCoord} from '../lib/geoSat.ts';
import {useLanguage} from '../lib/i18n.ts';
import {HelpGuideView} from './HelpGuideView.tsx';
import {LanguageSwitcher} from './LanguageSwitcher.tsx';
import {PWAInstallButton} from './PWAInstallButton.tsx';
import {ResQnexusLogo} from './ResQnexusLogo.tsx';
import {FISHERMAN_AVATAR_URL} from './SurvivorProfileView.tsx';
import {RESCUER_AVATAR_URL} from './RescuerProfileView.tsx';

export type SelectedAppMode = 'survivor' | 'rescuer';

const SPLASH_HERO_BG = '/src/assets/images/splash_ocean_hero_1797850307335.jpg';

interface SplashScreenProps {
  currentFix: {lat: number; lng: number; source: string};
  isOnline: boolean;
  onEnterApp: (mode: SelectedAppMode) => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({currentFix, isOnline, onEnterApp}) => {
  const {t} = useLanguage();
  const [showSplashIntro, setShowSplashIntro] = useState(true);
  const [introProgress, setIntroProgress] = useState(25);
  const [readyStage, setReadyStage] = useState<'acquiring' | 'ready'>('acquiring');
  const [showGuide, setShowGuide] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);
  const [fishermanImgFailed, setFishermanImgFailed] = useState(false);
  const [rescuerImgFailed, setRescuerImgFailed] = useState(false);

  const satPass = useMemo(
    () => computeSatellitePass(currentFix.lat, currentFix.lng, Date.now()),
    [currentFix.lat, currentFix.lng]
  );

  useEffect(() => {
    const t1 = window.setTimeout(() => setIntroProgress(68), 320);
    const t2 = window.setTimeout(() => {
      setIntroProgress(100);
      setReadyStage('ready');
    }, 900);
    const t3 = window.setTimeout(() => setShowSplashIntro(false), 1450);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [showSplashIntro]);

  const handleReplaySplash = () => {
    setIntroProgress(25);
    setReadyStage('acquiring');
    setShowSplashIntro(true);
  };

  if (showSplashIntro) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => setShowSplashIntro(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setShowSplashIntro(false);
        }}
        className="relative min-h-screen bg-[#070E1A] text-white flex flex-col items-center justify-center overflow-hidden px-6 cursor-pointer select-none"
      >
        {!bgFailed && (
          <img
            src={SPLASH_HERO_BG}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#070E1A]/85 via-[#070E1A]/65 to-[#070E1A]"
        />

        <div className="relative z-10 flex flex-col items-center text-center max-w-md space-y-6">
          <div className="relative flex items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute h-44 w-44 sm:h-48 sm:w-48 rounded-full border border-sky-400/30"
            />
            <div
              aria-hidden="true"
              className="absolute h-56 w-56 sm:h-60 sm:w-60 rounded-full border border-red-500/15"
            />
            <ResQnexusLogo size="xl" className="shadow-2xl shadow-sky-950/80" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
              ResQnexus
            </h1>
            <p className="text-sm sm:text-base text-slate-300">
              Marine Rescue &amp; Offline Sea Safety
            </p>
          </div>

          <div className="w-56 space-y-2 pt-2">
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-red-500 via-sky-400 to-sky-300 transition-all duration-500"
                style={{width: `${introProgress}%`}}
              />
            </div>
            <div className="text-xs font-mono text-sky-300/90 tabular-nums">
              {readyStage === 'acquiring' ? 'Locking GPS & Satellite...' : 'Ready Offshore'}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowSplashIntro(false);
            }}
            className="mt-2 min-h-[40px] rounded-xl border border-slate-700 bg-slate-900/70 px-5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            Continue Now
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#070E1A] text-slate-100 flex flex-col justify-between overflow-x-hidden">
      {/* Full-bleed atmospheric ocean dusk backdrop */}
      {!bgFailed && (
        <img
          src={SPLASH_HERO_BG}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="fixed inset-0 h-full w-full object-cover opacity-35 pointer-events-none"
        />
      )}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-gradient-to-b from-[#070E1A]/90 via-[#070E1A]/80 to-[#070E1A] pointer-events-none"
      />

      <div className="relative z-10 flex flex-col justify-between min-h-screen px-4 sm:px-8 py-6">
        {/* Clean Brand Header */}
        <header className="mx-auto w-full max-w-6xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <ResQnexusLogo size="sm" />
            <span className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
              ResQnexus
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher dark />
            <button
              type="button"
              onClick={handleReplaySplash}
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              Splash Screen
            </button>
            <PWAInstallButton />
          </div>
        </header>

        {/* Center Hero + Two Separate Apps Chooser */}
        <main className="mx-auto w-full max-w-6xl py-8 sm:py-12 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-5">
              <div className="text-xs font-mono text-sky-300 flex flex-wrap items-center gap-2">
                <span>{isOnline ? 'Satellite + Network Ready' : 'Offline Satellite Mode'}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {formatCoord(currentFix.lat, 'lat')} {formatCoord(currentFix.lng, 'lng')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  {satPass.constellation} ({satPass.elevationDeg}°)
                </span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white [text-wrap:balance] leading-[1.1]">
                {t.splashHeadline}
              </h1>

              <p className="text-base text-slate-200/90 leading-relaxed max-w-2xl">
                Two dedicated apps for fishermen at sea and coastal rescue teams. Send boat SOS alerts without mobile signal, check wind in knots and waves offline, save your personal boat or officer profile, and reach the nearest harbor or station.
              </p>
            </div>

            {/* Hero Brand Emblem Showcase */}
            <div className="lg:col-span-4 flex justify-center lg:justify-end">
              <div className="relative flex flex-col items-center gap-3 rounded-3xl border border-sky-400/20 bg-slate-900/65 backdrop-blur-md p-6">
                <ResQnexusLogo size="xl" />
                <div className="text-center">
                  <div className="font-display text-base font-bold text-white">ResQnexus</div>
                  <div className="text-xs text-slate-300">VHF Ch. 16 · Offshore GPS</div>
                </div>
              </div>
            </div>
          </div>

          {/* Two Separate Apps Chooser with Profile Avatars */}
          <section aria-label="Choose an application" className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* App 1: Survivor / Fisherman App */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/85 backdrop-blur-md p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 shrink-0 rounded-full overflow-hidden border-2 border-red-500/40 bg-slate-800">
                    {!fishermanImgFailed ? (
                      <img
                        src={FISHERMAN_AVATAR_URL}
                        alt="Fisherman boat illustration"
                        referrerPolicy="no-referrer"
                        onError={() => setFishermanImgFailed(true)}
                        className="h-full w-full object-cover scale-115"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-red-400">
                        <UserCheck className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-red-400">
                      For Fishermen &amp; Boats at Sea · Works Offline
                    </div>
                    <h2 className="font-display text-2xl font-bold text-white">
                      ResQnexus Survivor
                    </h2>
                  </div>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed">
                  Send a boat SOS or report engine failure with no mobile signal. Manage your skipper &amp; boat profile, check waves and wind in knots before sailing, and save forecasts offline.
                </p>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>Boat SOS</span>
                  <span aria-hidden="true">·</span>
                  <span>Skipper Profile</span>
                  <span aria-hidden="true">·</span>
                  <span>Wave &amp; Wind Map</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onEnterApp('survivor')}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white hover:bg-red-700 active:scale-[0.99] transition-all cursor-pointer"
              >
                <Radio className="h-4 w-4" aria-hidden="true" />
                {t.openSurvivor}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* App 2: Rescuer App */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/85 backdrop-blur-md p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="h-14 w-14 shrink-0 rounded-full overflow-hidden border-2 border-sky-400/40 bg-slate-800">
                    {!rescuerImgFailed ? (
                      <img
                        src={RESCUER_AVATAR_URL}
                        alt="Rescue patrol boat illustration"
                        referrerPolicy="no-referrer"
                        onError={() => setRescuerImgFailed(true)}
                        className="h-full w-full object-cover scale-110"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-sky-400">
                        <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-sky-400">
                      For Coast Guard &amp; Marine Rescuers · Offline Sync
                    </div>
                    <h2 className="font-display text-2xl font-bold text-white">
                      ResQnexus Rescuer
                    </h2>
                  </div>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed">
                  Receive live distress alerts from boats at sea, view crew count and compass bearing, manage your officer &amp; vessel profile, and accept rescues online or offline.
                </p>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>Live Alerts</span>
                  <span aria-hidden="true">·</span>
                  <span>Officer Profile</span>
                  <span aria-hidden="true">·</span>
                  <span>Offline Queue</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onEnterApp('rescuer')}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white hover:bg-sky-700 active:scale-[0.99] transition-all cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {t.openRescuer}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* Expandable Animated Guides & FAQ */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900/75 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-bold text-white">
                  New Here? Watch Short Video Guides &amp; FAQ
                </h2>
                <p className="text-sm text-slate-300">
                  Step-by-step animated guides for both fishermen and rescuers. Works offline too.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide((v) => !v)}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer whitespace-nowrap"
              >
                <HelpCircle className="h-4 w-4 text-sky-400" aria-hidden="true" />
                {showGuide ? 'Hide Videos & FAQ' : 'Watch Videos & Read FAQ'}
              </button>
            </div>

            {showGuide && (
              <div className="dark rounded-xl bg-slate-950 p-4 sm:p-6 border border-slate-800 text-slate-100">
                <HelpGuideView defaultRole="survivor" showBothHeader />
              </div>
            )}
          </section>
        </main>

        {/* Quiet Footer */}
        <footer className="mx-auto w-full max-w-6xl border-t border-slate-800/80 pt-4 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>ResQnexus · Separate Survivor &amp; Rescuer Apps with Offline Satellite Support</span>
          <span className="flex items-center gap-3">
            <a href="/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-white underline">
              Privacy Policy
            </a>
            <span aria-hidden="true">·</span>
            <a href="/.well-known/assetlinks.json" target="_blank" rel="noopener noreferrer" className="hover:text-white underline">
              Android TWA Links
            </a>
          </span>
        </footer>
      </div>
    </div>
  );
};

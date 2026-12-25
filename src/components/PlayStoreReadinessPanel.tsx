import React, {useMemo, useState} from 'react';
import {CheckCircle2, Download, ExternalLink, FileCheck2, Shield, Smartphone} from 'lucide-react';

export const PlayStoreReadinessPanel: React.FC = () => {
  const [packageId, setPackageId] = useState('app.resqnexus.twa');
  const [copiedCmd, setCopiedCmd] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://resqnexus.app';

  const twaManifestJson = useMemo(
    () =>
      JSON.stringify(
        {
          packageId,
          host: origin.replace(/^https?:\/\//, ''),
          name: 'ResQnexus Emergency Network',
          launcherName: 'ResQnexus',
          display: 'standalone',
          themeColor: '#0F172A',
          navigationColor: '#0F172A',
          backgroundColor: '#0F172A',
          enableNotifications: true,
          startUrl: '/',
          iconUrl: `${origin}/pwa-512x512.png`,
          maskableIconUrl: `${origin}/pwa-maskable-512x512.png`,
          appVersionName: '1.0.0',
          appVersionCode: 1,
          signingKey: {
            path: './android.keystore',
            alias: 'resqnexus',
          },
          features: {
            locationDelegation: {
              enabled: true,
            },
          },
          fallbackType: 'customtabs',
          enableSiteSettingsShortcut: true,
          isChromeOSOnly: false,
          webManifestUrl: `${origin}/manifest.webmanifest`,
        },
        null,
        2
      ),
    [origin, packageId]
  );

  const handleDownloadTwa = () => {
    const blob = new Blob([twaManifestJson], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'twa-manifest.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const bubblewrapCmd = `npx @bubblewrap/cli init --manifest=${origin}/manifest.webmanifest && npx @bubblewrap/cli build`;

  const handleCopyCmd = async () => {
    try {
      await navigator.clipboard.writeText(bubblewrapCmd);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const capacitorConfig = useMemo(
    () => `import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: '${packageId}',
  appName: 'ResQnexus',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  plugins: {
    Geolocation: { permissions: ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION'] },
  },
};

export default config;
`,
    [packageId]
  );

  const androidManifestSnippet = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-permission android:name="android.permission.INTERNET" />
  <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
  <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
  <uses-permission android:name="android.permission.RECORD_AUDIO" />
  <uses-permission android:name="android.permission.BLUETOOTH_SCAN" />
  <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
  <uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />
  <uses-permission android:name="android.permission.NEARBY_WIFI_DEVICES" />
  <uses-permission android:name="android.permission.FOREGROUND_SERVICE_LOCATION" />
</manifest>
`;

  const downloadText = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], {type: mime});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Google Play Store Technical Readiness Checks */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
          <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                Native Android App &amp; Google Play Packaging
              </h2>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Supports both lightweight Trusted Web Activity (TWA / Bubblewrap) and full native Capacitor Android wrapping for Bluetooth LE mesh, Wi-Fi Direct, and USB serial satellite modems.
            </p>
          </div>

          <div className="space-y-3">
            {[
              {
                title: 'Web App Manifest & Play Store Shortcuts',
                detail: 'Standalone display, weather/navigation/utilities categories, SOS & Rescuer launcher shortcuts, and <= 12-char short_name configured.',
              },
              {
                title: 'Adaptive 192px, 512px & Maskable Safe-Zone Icons',
                detail: '/pwa-192x192.png, /pwa-512x512.png, /pwa-maskable-512x512.png, and /apple-touch-icon.png served cleanly.',
              },
              {
                title: 'Offline Service Worker, IndexedDB & Tile Packs',
                detail: 'Workbox service worker caches UI shell; GPS breadcrumbs, ICE profiles, and coastal raster maps persist offline.',
              },
              {
                title: 'Digital Asset Links (/.well-known/assetlinks.json)',
                detail: 'Active endpoint served by Express. Set PLAY_ANDROID_PACKAGE and PLAY_SHA256_FINGERPRINT env vars to bind your Play signing key.',
              },
              {
                title: 'Public Privacy Policy & Data Safety Disclosure (/privacy)',
                detail: 'Mandatory Play Store disclosure covering fine GPS location, ICE medical/vessel data handling, and 112/108/Coast Guard emergency disclaimer.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{item.title}</div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <Shield className="h-3.5 w-3.5" />
              Open Privacy Policy (/privacy)
              <ExternalLink className="h-3 w-3" />
            </a>

            <a
              href="/.well-known/assetlinks.json"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Inspect assetlinks.json
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        {/* Right: Downloadable twa-manifest.json & Play Console Launch Steps */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Build Signed Android App Bundle (.aab)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Use Google&apos;s official Bubblewrap CLI (TWA) or Capacitor (full native BLE/USB hardware access) to build your Android APK/AAB.
          </p>

          <div>
            <label htmlFor="twa-pkg" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Android Application ID (Package Name)
            </label>
            <input
              id="twa-pkg"
              type="text"
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] break-all text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-sky-300">
            {bubblewrapCmd}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadTwa}
              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              twa-manifest.json
            </button>
            <button
              type="button"
              onClick={() => downloadText('capacitor.config.ts', capacitorConfig, 'text/typescript')}
              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              capacitor.config.ts
            </button>
            <button
              type="button"
              onClick={() => downloadText('AndroidManifest.xml', androidManifestSnippet, 'application/xml')}
              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              AndroidManifest.xml
            </button>
            <button
              type="button"
              onClick={() => void handleCopyCmd()}
              className="min-h-[40px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
            >
              {copiedCmd ? 'Copied CLI' : 'Copy CLI'}
            </button>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-400">
            <div className="font-bold text-slate-900 dark:text-white">Native Android Build Commands (Capacitor):</div>
            <pre className="rounded-lg bg-slate-950 p-2.5 font-mono text-[10px] text-emerald-300 overflow-x-auto">
{`npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npm run build && npx cap sync android
npx cap open android`}
            </pre>
            <p className="text-[11px]">
              Native Android compilation requires Android Studio / Gradle locally on your computer with your release signing keystore.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

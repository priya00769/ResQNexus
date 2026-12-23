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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Google Play Store Technical Readiness Checks */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Google Play Store Readiness &amp; TWA Packaging
            </h2>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            ResQnexus implements all web-side requirements for Android Trusted Web Activity (TWA) packaging. Final store approval requires signing an Android App Bundle (.aab) with your Play Console keystore and completing Google Play review.
          </p>
        </div>

        <div className="space-y-3">
          {[
            {
              title: 'Web App Manifest & Play Store Shortcuts',
              detail: 'Standalone display, weather/navigation/utilities categories, SOS & Rescuer launcher shortcuts, and <= 12-char short_name configured.',
              ok: true,
            },
            {
              title: 'Adaptive 192px, 512px & Maskable Safe-Zone Icons',
              detail: '/pwa-192x192.png, /pwa-512x512.png, /pwa-maskable-512x512.png, and /apple-touch-icon.png served cleanly.',
              ok: true,
            },
            {
              title: 'Offline Service Worker & IndexedDB Persistence',
              detail: 'Workbox service worker caches UI shell; GPS breadcrumbs and ICE profiles persist offline without cellular data.',
              ok: true,
            },
            {
              title: 'Digital Asset Links (/.well-known/assetlinks.json)',
              detail: 'Active endpoint served by Express. Set PLAY_ANDROID_PACKAGE and PLAY_SHA256_FINGERPRINT env vars to bind your Play signing key.',
              ok: true,
            },
            {
              title: 'Public Privacy Policy & Data Safety Disclosure (/privacy)',
              detail: 'Mandatory Play Store disclosure covering fine GPS location, ICE medical/vessel data handling, and 112/108/Coast Guard emergency disclaimer.',
              ok: true,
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
          Use Google&apos;s official Bubblewrap CLI on your deployed HTTPS URL to generate the signed <code className="font-mono">.aab</code> upload package for Google Play Console.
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

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleDownloadTwa}
            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Download twa-manifest.json
          </button>

          <button
            type="button"
            onClick={() => void handleCopyCmd()}
            className="min-h-[42px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
          >
            {copiedCmd ? 'Copied CLI' : 'Copy Bubblewrap CLI'}
          </button>
        </div>

        <ol className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs text-slate-600 dark:text-slate-400 list-decimal pl-4">
          <li>Deploy ResQnexus on your HTTPS domain and configure Play signing SHA-256 fingerprint in <code className="font-mono">PLAY_SHA256_FINGERPRINT</code>.</li>
          <li>Run Bubblewrap to build the signed <code className="font-mono">app-release-bundle.aab</code> with location delegation enabled.</li>
          <li>In Google Play Console, link <code className="font-mono">{origin}/privacy</code> and declare Fine Location + Emergency/Health Data Safety disclosures for store review.</li>
        </ol>
      </div>
    </div>
  );
};

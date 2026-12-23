import React, {useState} from 'react';
import {Clock, Compass, Flashlight, Waves} from 'lucide-react';
import {useLanguage} from '../lib/i18n.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import type {
  ComplaintCategory,
  ComplaintRecord,
  EmergencyProfile,
  SafeHaven,
} from '../types/rescue.ts';
import {FloatPlanPanel} from './FloatPlanPanel.tsx';
import {HarborCompassPanel} from './HarborCompassPanel.tsx';
import {SignalStrobeHornPanel} from './SignalStrobeHornPanel.tsx';
import {TideAndBoundaryPanel} from './TideAndBoundaryPanel.tsx';

type SeaKitTool = 'compass' | 'float' | 'signal' | 'tides';

interface SeaSafetyKitProps {
  currentFix: CurrentFix;
  safeHavens: SafeHaven[];
  emergencyProfile: EmergencyProfile;
  isOnline: boolean;
  onSubmitComplaint: (input: {
    title: string;
    category: ComplaintCategory;
    severity: ComplaintRecord['severity'];
    reporterName: string;
    contactInfo?: string;
    locationText: string;
    lat: number;
    lng: number;
    peopleCount?: number;
    description: string;
  }) => Promise<{complaint: ComplaintRecord; queued: boolean}>;
}

export const SeaSafetyKit: React.FC<SeaSafetyKitProps> = ({
  currentFix,
  safeHavens,
  emergencyProfile,
  isOnline,
  onSubmitComplaint,
}) => {
  const {t} = useLanguage();
  const [tool, setTool] = useState<SeaKitTool>('compass');

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
        {(
          [
            {id: 'compass', label: t.harborCompass, icon: <Compass className="h-4 w-4" />},
            {id: 'float', label: t.floatPlan, icon: <Clock className="h-4 w-4" />},
            {id: 'signal', label: t.lightAndHorn, icon: <Flashlight className="h-4 w-4" />},
            {id: 'tides', label: t.tidesAndBorders, icon: <Waves className="h-4 w-4" />},
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTool(item.id)}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              tool === item.id
                ? 'bg-sky-600 text-white'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </div>

      {tool === 'compass' && (
        <HarborCompassPanel currentFix={currentFix} safeHavens={safeHavens} />
      )}
      {tool === 'float' && (
        <FloatPlanPanel
          currentFix={currentFix}
          emergencyProfile={emergencyProfile}
          isOnline={isOnline}
          onSubmitComplaint={onSubmitComplaint}
        />
      )}
      {tool === 'signal' && <SignalStrobeHornPanel />}
      {tool === 'tides' && <TideAndBoundaryPanel currentFix={currentFix} />}
    </div>
  );
};

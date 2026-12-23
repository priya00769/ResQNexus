import React, {useMemo, useState} from 'react';
import {ChevronDown, PlayCircle, Search} from 'lucide-react';
import {
  FAQ_ITEMS,
  GLOSSARY_ITEMS,
  GUIDE_VIDEOS,
  type GuideRole,
} from '../lib/guideContent.ts';
import {AnimatedGuidePlayer} from './AnimatedGuidePlayer.tsx';

interface HelpGuideViewProps {
  defaultRole: GuideRole;
  showBothHeader?: boolean;
}

export const HelpGuideView: React.FC<HelpGuideViewProps> = ({
  defaultRole,
  showBothHeader = false,
}) => {
  const [roleView, setRoleView] = useState<GuideRole>(defaultRole);
  const roleVideos = useMemo(
    () => GUIDE_VIDEOS.filter((v) => v.role === roleView),
    [roleView]
  );
  const [selectedVideoId, setSelectedVideoId] = useState<string>(
    GUIDE_VIDEOS.find((v) => v.role === defaultRole)?.id ?? GUIDE_VIDEOS[0].id
  );
  const [faqQuery, setFaqQuery] = useState('');
  const [faqCategory, setFaqCategory] = useState<string>('All');
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);

  const activeVideo = useMemo(() => {
    const match = roleVideos.find((v) => v.id === selectedVideoId);
    return match ?? roleVideos[0];
  }, [roleVideos, selectedVideoId]);

  const handleSwitchRole = (next: GuideRole) => {
    setRoleView(next);
    const first = GUIDE_VIDEOS.find((v) => v.role === next);
    if (first) setSelectedVideoId(first.id);
    setFaqCategory('All');
  };

  const quickSteps =
    roleView === 'survivor'
      ? [
          {
            num: '1.',
            title: 'Save Sea Weather at Harbor',
            text: 'Check Safe / Caution / Stay Ashore, waves, and wind in knots—then tap "Save for Offline Sea Trip".',
          },
          {
            num: '2.',
            title: 'Lock GPS & Send Boat SOS',
            text: 'Far from shore? GPS still locks from satellites. Tap "Send SOS" or report engine trouble offline.',
          },
          {
            num: '3.',
            title: 'Use Strobe & Watch Updates',
            text: 'Keep VHF Ch. 16 ready, turn on Acoustic/Strobe SOS in fog or night, and see which rescuer accepted.',
          },
        ]
      : [
          {
            num: '1.',
            title: 'Check In Patrol Vessel / Crew',
            text: 'Tap "Add Team", enter your boat/unit name, agency, and vessel type (patrol boat, chopper, co-op).',
          },
          {
            num: '2.',
            title: 'Go On Duty',
            text: 'Turn the green "ON DUTY" button on so you can view and accept real boat distress calls.',
          },
          {
            num: '3.',
            title: 'Follow Bearing & Mark Safe',
            text: 'Check nautical miles & compass bearing, message the captain, then tap "Mark Everyone Safe".',
          },
        ];

  const categories = useMemo(() => {
    const relevant = FAQ_ITEMS.filter((f) => f.role === 'all' || f.role === roleView);
    const uniq = Array.from(new Set(relevant.map((f) => f.category)));
    return ['All', ...uniq];
  }, [roleView]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (item.role !== 'all' && item.role !== roleView) return false;
      if (faqCategory !== 'All' && item.category !== faqCategory) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [faqCategory, faqQuery, roleView]);

  const visibleGlossary = useMemo(
    () => GLOSSARY_ITEMS.filter((g) => g.role === 'all' || g.role === roleView),
    [roleView]
  );

  return (
    <div className="space-y-8">
      {/* Calm Intro + Role Switch */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
        <div className="space-y-1.5 max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
            {showBothHeader
              ? 'Easy Video Guides & Common Questions'
              : roleView === 'survivor'
              ? 'Simple Guide for Survivors'
              : 'Simple Guide for Rescuers'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Short animated walkthrough videos that work offline, plus clear answers in everyday language.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/80 p-1 dark:bg-slate-800 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => handleSwitchRole('survivor')}
            className={`min-h-[40px] rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              roleView === 'survivor'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-950 dark:text-slate-300'
            }`}
          >
            Survivor Guide
          </button>
          <button
            type="button"
            onClick={() => handleSwitchRole('rescuer')}
            className={`min-h-[40px] rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              roleView === 'rescuer'
                ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-950 dark:text-white'
                : 'text-slate-600 hover:text-slate-950 dark:text-slate-300'
            }`}
          >
            Rescuer Guide
          </button>
        </div>
      </section>

      {/* 3-Step Quick Start */}
      <section aria-label="Quick 3-step guide" className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {quickSteps.map((step) => (
          <div
            key={step.num}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-1.5"
          >
            <div className="font-mono text-sm font-bold text-sky-700 dark:text-sky-400 tabular-nums">
              {step.num}
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{step.title}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{step.text}</p>
          </div>
        ))}
      </section>

      {/* Animated Video Walkthroughs (100% Offline Ready) */}
      <section aria-label="Animated walkthrough videos" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Animated How-To Videos ({roleVideos.length})
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Plays offline · No internet or data needed
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Video List */}
          <div className="lg:col-span-4 space-y-2.5">
            {roleVideos.map((vid) => {
              const selected = activeVideo.id === vid.id;
              return (
                <button
                  key={vid.id}
                  type="button"
                  onClick={() => setSelectedVideoId(vid.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors cursor-pointer space-y-1.5 ${
                    selected
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-slate-800'
                      : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono">
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${selected ? 'text-sky-300' : 'text-sky-700 dark:text-sky-400'}`}>
                      <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {selected ? 'Now Playing' : 'Watch Video'}
                    </span>
                    <span className={`tabular-nums ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                      {vid.totalLabel}
                    </span>
                  </div>
                  <div className="text-sm font-bold leading-snug">{vid.title}</div>
                  <p className={`text-xs leading-relaxed ${selected ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                    {vid.shortDesc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Live Canvas Video Player */}
          <div className="lg:col-span-8">
            <AnimatedGuidePlayer video={activeVideo} />
          </div>
        </div>
      </section>

      {/* Plain-English Button Guide */}
      <section aria-label="What each tab means" className="space-y-4">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          What Each Button Means
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
          {visibleGlossary.map((item) => (
            <div key={item.name} className="space-y-1">
              <div className="text-sm font-bold text-slate-900 dark:text-white">{item.name}</div>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {item.meaning}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Searchable FAQ Accordion */}
      <section aria-label="Frequently Asked Questions" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Frequently Asked Questions (FAQ)
          </h3>

          <div className="relative w-full sm:w-80">
            <Search
              className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="Search questions (e.g. offline, weather, GPS)"
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => {
            const active = faqCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFaqCategory(cat)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200 dark:border-slate-800 dark:bg-slate-900 dark:divide-slate-800">
          {filteredFaqs.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
              No matching questions found. Try clearing your search.
            </p>
          ) : (
            filteredFaqs.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    className="w-full min-h-[56px] px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.category}
                      </div>
                      <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                        {item.question}
                      </div>
                    </div>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 pt-0 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};

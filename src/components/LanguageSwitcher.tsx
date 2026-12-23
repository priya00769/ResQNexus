import React from 'react';
import {Globe} from 'lucide-react';
import {LANGUAGE_OPTIONS, useLanguage, type AppLanguage} from '../lib/i18n.ts';

interface LanguageSwitcherProps {
  dark?: boolean;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({dark = false}) => {
  const {lang, setLang, isTranslating, translationError, retryTranslation} = useLanguage();

  return (
    <div data-no-translate="true" className="inline-flex items-center gap-1.5">
      <label
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
          dark
            ? 'border-slate-700/80 bg-slate-900/80 text-slate-100'
            : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
        }`}
      >
        <Globe className={`h-3.5 w-3.5 shrink-0 text-sky-500 ${isTranslating ? 'animate-spin' : ''}`} aria-hidden="true" />
        <select
          aria-label="Language"
          value={lang}
          onChange={(e) => setLang(e.target.value as AppLanguage)}
          className="bg-transparent text-xs font-semibold outline-none cursor-pointer"
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <option key={opt.code} value={opt.code} className="bg-slate-900 text-white">
              {opt.nativeLabel}
            </option>
          ))}
        </select>
      </label>
      {translationError && lang !== 'en' && (
        <button
          type="button"
          onClick={retryTranslation}
          title={translationError}
          className="rounded-md bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-200 cursor-pointer whitespace-nowrap"
        >
          ↻
        </button>
      )}
    </div>
  );
};

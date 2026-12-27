'use client';

import React from 'react';
import { Globe } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 shrink-0"
    >
      {!compact && (
        <Globe
          className="ml-1.5 mr-1 hidden sm:inline h-3.5 w-3.5 text-slate-400 shrink-0"
          aria-hidden="true"
        />
      )}
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`rounded-md px-2 py-1 text-[11px] font-bold leading-none transition-colors whitespace-nowrap ${
          lang === 'en'
            ? 'bg-ncit-navy text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('bn')}
        aria-pressed={lang === 'bn'}
        className={`rounded-md px-2 py-1 text-[11px] font-bold leading-none transition-colors whitespace-nowrap ${
          lang === 'bn'
            ? 'bg-ncit-blue text-white shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        বাংলা
      </button>
    </div>
  );
}

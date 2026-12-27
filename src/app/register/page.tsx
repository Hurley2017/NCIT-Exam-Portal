'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { useLanguage } from '@/components/LanguageProvider';

export default function RegisterDisabledPage() {
  const { t } = useLanguage();

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm text-center">
        <div className="flex flex-col items-center">
          <BrandLogo
            variant="full"
            className="h-20 sm:h-24 w-auto"
            alt="NCIT Official Logo"
          />
          <div className="mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-xl font-bold text-ncit-navy">
            {t('registrationDisabledTitle')}
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {t('registrationDisabledDesc')}
          </p>
        </div>

        <Link
          href="/login"
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ncit-blue px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('backToSignIn')}
        </Link>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  ShieldAlert,
  BookOpen,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { useLanguage } from '@/components/LanguageProvider';

export function LandingContent() {
  const { t } = useLanguage();

  return (
    <div className="bg-slate-50">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(0,119,192,0.08),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(31,36,98,0.06),transparent_40%)]" />
        <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-5 sm:space-y-6">
              <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-ncit-blue/20 bg-ncit-blue/5 px-3 py-1.5 text-[11px] sm:text-xs font-semibold text-ncit-blue">
                <BrandLogo variant="emblem" emblemClassName="h-5 w-5" alt="" />
                <span className="truncate">{t('instituteName')}</span>
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-ncit-navy sm:text-4xl lg:text-5xl leading-[1.15]">
                {t('heroTitlePrefix')}{' '}
                <span className="text-ncit-blue">{t('heroTitleHighlight')}</span>{' '}
                {t('heroTitleSuffix')}
              </h1>

              <p className="max-w-2xl text-sm sm:text-base lg:text-lg text-slate-600 leading-relaxed">
                {t('heroSubtitle')}
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-1">
                <Link
                  href="/login?role=student"
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-ncit-blue px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-ncit-blue-dark transition-colors"
                >
                  <GraduationCap className="h-4 w-4" />
                  {t('studentLogin')}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login?role=teacher"
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-ncit-navy/20 bg-white px-6 py-3 text-sm font-semibold text-ncit-navy shadow-sm hover:bg-slate-50 transition-colors"
                >
                  <BookOpen className="h-4 w-4" />
                  {t('teacherPortal')}
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
                <div className="flex items-center gap-3.5 border-b border-slate-100 pb-4">
                  <BrandLogo
                    variant="full"
                    className="h-16 w-auto"
                    alt="NCIT Official Logo"
                  />
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-ncit-navy">
                      {t('howItWorks')}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {t('howItWorksSub')}
                    </p>
                  </div>
                </div>

                <div className="space-y-3.5 text-sm">
                  <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ncit-navy text-xs font-bold text-white">
                      1
                    </span>
                    <div>
                      <div className="font-semibold text-ncit-navy">
                        {t('step1Title')}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {t('step1Desc')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ncit-blue text-xs font-bold text-white">
                      2
                    </span>
                    <div>
                      <div className="font-semibold text-ncit-navy">
                        {t('step2Title')}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {t('step2Desc')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl border border-ncit-blue/20 bg-ncit-blue/5 p-3.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                      3
                    </span>
                    <div>
                      <div className="font-semibold text-ncit-navy">
                        {t('step3Title')}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {t('step3Desc')}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-ncit-blue/10 text-ncit-blue">
              <FileText className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-ncit-navy">{t('feat1Title')}</h3>
            <p className="mt-1.5 text-sm text-slate-600">{t('feat1Desc')}</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Clock className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-ncit-navy">{t('feat2Title')}</h3>
            <p className="mt-1.5 text-sm text-slate-600">{t('feat2Desc')}</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-ncit-navy">{t('feat3Title')}</h3>
            <p className="mt-1.5 text-sm text-slate-600">{t('feat3Desc')}</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-ncit-navy">{t('feat4Title')}</h3>
            <p className="mt-1.5 text-sm text-slate-600">{t('feat4Desc')}</p>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-6 px-4">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 text-center sm:text-left">
          <BrandLogo
            variant="horizontal"
            emblemClassName="h-6 w-6"
            wordmarkClassName="h-3.5 w-auto"
          />
          <span>{t('footerText')}</span>
        </div>
      </footer>
    </div>
  );
}

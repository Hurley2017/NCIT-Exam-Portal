'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  ShieldAlert,
  BookOpen,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { useLanguage } from '@/components/LanguageProvider';

export function LandingContent() {
  const { t } = useLanguage();
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleStudentEnter(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const cleaned = registrationNumber.trim().toUpperCase();
    if (!cleaned) {
      setError('Please enter your Registration Number.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/student-enter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ registrationNumber: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not find that Registration Number.');
        return;
      }
      // Full navigation guarantees the fresh session cookie is read immediately by SSR
      window.location.replace('/student');
    } catch {
      setError(t('networkError'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-slate-50">
      {/* Hero with Passwordless Student Registration Number Entry */}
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

              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-ncit-navy/20 bg-white px-5 py-2.5 text-sm font-semibold text-ncit-navy shadow-sm hover:bg-slate-50 transition-colors"
                >
                  <BookOpen className="h-4 w-4" />
                  Teacher / Admin Sign In
                </Link>
              </div>
            </div>

            {/* Passwordless Student Exam Entry Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border-2 border-ncit-blue/20 bg-white p-6 sm:p-7 shadow-md space-y-5">
                <div className="flex items-center gap-3.5 border-b border-slate-100 pb-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-ncit-blue/10 text-ncit-blue">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-ncit-navy">
                      Student Exam Portal
                    </h2>
                    <p className="text-xs text-slate-500">
                      No password required — enter your Registration Number to begin
                    </p>
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs sm:text-sm text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleStudentEnter} className="space-y-4">
                  <div>
                    <label
                      htmlFor="reg-no-input"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Registration Number
                    </label>
                    <input
                      id="reg-no-input"
                      type="text"
                      required
                      autoComplete="off"
                      value={registrationNumber}
                      onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                      placeholder="e.g. NCIT100001"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 font-mono text-base uppercase tracking-wider text-slate-900 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-sm focus:border-ncit-blue focus:outline-none focus:ring-2 focus:ring-ncit-blue/20"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-ncit-blue py-3 text-sm font-bold text-white shadow-sm hover:bg-ncit-blue-dark transition-colors disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <GraduationCap className="h-4 w-4" />
                    )}
                    Enter Exam Portal
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                <p className="text-center text-[11px] text-slate-500">
                  Teachers &amp; Admins:{' '}
                  <Link href="/login" className="font-semibold text-ncit-blue hover:underline">
                    Sign in with password →
                  </Link>
                </p>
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

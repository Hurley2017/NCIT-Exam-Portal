'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Loader2,
  Printer,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { useLanguage } from '@/components/LanguageProvider';
import { computeLetterGrade, formatDateTime } from '@/lib/utils';
import type { PracticalSubmission, TheoryAttempt } from '@/lib/ems-types';

export default function StudentFinalResultsPage() {
  const { t } = useLanguage();
  const [theory, setTheory] = useState<TheoryAttempt[]>([]);
  const [practical, setPractical] = useState<PracticalSubmission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/student/results');
        if (res.status === 401) {
          window.location.href = '/login?role=student';
          return;
        }
        const data = await res.json();
        setTheory(data.theory || []);
        setPractical(data.practical || []);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="hidden print:flex items-center justify-between border-b-2 border-ncit-navy pb-4 mb-4">
        <BrandLogo variant="horizontal" emblemClassName="h-12 w-12" wordmarkClassName="h-6 w-auto" />
        <div className="text-right">
          <p className="text-sm font-bold text-ncit-navy">
            National Career Institute of Technology
          </p>
          <p className="text-xs text-slate-500">Examination Result Summary</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/student"
            className="no-print inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-ncit-navy">{t('myExamResults')}</h1>
            <p className="text-xs text-slate-500">
              {t('resultsPublishNotice')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-ncit-navy hover:bg-slate-50"
        >
          <Printer className="h-4 w-4 text-ncit-blue" />
          {t('printResults')}
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
          Loading results...
        </div>
      ) : (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-ncit-navy flex items-center gap-2">
              <Award className="h-5 w-5 text-ncit-blue" /> {t('theoryExamResults')}
            </h2>
            {theory.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No Theory exam results yet.
              </div>
            ) : (
              theory.map((t) => {
                const approved = t.status === 'approved';
                const marks = approved ? t.approvedMarks ?? t.obtainedMarks : t.obtainedMarks;
                const pct = t.totalMarks > 0 ? Math.round((marks / t.totalMarks) * 100) : 0;
                const grade = computeLetterGrade(pct);
                return (
                  <div
                    key={t.id}
                    className="print-card rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                          {t.courseCode} • {t.subjectCode}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            approved
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {approved ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Finalized ({grade.grade})
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" /> Provisional (Pending Approval)
                            </>
                          )}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-ncit-navy">{t.subjectName}</h3>
                      <p className="text-xs text-slate-500">
                        Correct: {t.correctCount} • Wrong: {t.wrongCount} • Submitted{' '}
                        {formatDateTime(t.submittedAt)}
                      </p>
                      {t.adminRemarks && (
                        <p className="text-xs text-ncit-navy pt-0.5">
                          <strong>Remarks:</strong> {t.adminRemarks}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-extrabold text-ncit-navy tabular-nums">
                        {marks} / {t.totalMarks}
                      </p>
                      <p className="text-xs font-semibold text-slate-500">{pct}%</p>
                    </div>
                  </div>
                );
              })
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-ncit-navy flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-600" /> {t('practicalExamResults')}
            </h2>
            {practical.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No Practical submissions yet.
              </div>
            ) : (
              practical.map((p) => {
                const approved = p.status === 'approved';
                return (
                  <div
                    key={p.id}
                    className="print-card rounded-2xl border border-amber-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                          {p.courseCode} • {p.subjectCode}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            approved
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {approved ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" /> Finalized
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" /> Pending Approval
                            </>
                          )}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-ncit-navy">{p.subjectName}</h3>
                      <p className="text-xs text-slate-500">
                        Uploaded {formatDateTime(p.uploadedAt)}
                        {p.filePurgedAt && ' • File auto-deleted (>6 months)'}
                      </p>
                      {p.adminRemarks && (
                        <p className="text-xs text-ncit-navy pt-0.5">
                          <strong>Remarks:</strong> {p.adminRemarks}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-extrabold text-ncit-navy tabular-nums">
                        {approved ? `${p.obtainedMarks} / ${p.maxMarks}` : 'Pending'}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}
    </div>
  );
}

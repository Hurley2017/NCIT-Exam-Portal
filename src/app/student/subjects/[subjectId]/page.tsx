'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  FileQuestion,
  Paperclip,
  Clock,
  Calendar,
  CheckCircle2,
  Loader2,
  Lock,
} from 'lucide-react';
import type { Course, PracticalSubmission, ResolvedSchedule, Subject, TheoryAttempt } from '@/lib/ems-types';
import { useLanguage } from '@/components/LanguageProvider';

export default function ExamModeSelectionPage({
  params,
}: {
  params: Promise<{ subjectId: string }>;
}) {
  const { subjectId } = use(params);
  const { t } = useLanguage();
  const [course, setCourse] = useState<Course | null>(null);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [schedule, setSchedule] = useState<ResolvedSchedule | null>(null);
  const [theoryAttempt, setTheoryAttempt] = useState<TheoryAttempt | null>(null);
  const [practicalSubmission, setPracticalSubmission] = useState<PracticalSubmission | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/student/subjects/${subjectId}`);
        if (res.status === 401) {
          window.location.replace('/');
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Subject unavailable.');
          return;
        }
        setCourse(data.course);
        setSubject(data.subject);
        setSchedule(data.schedule);
        setTheoryAttempt(data.theoryAttempt);
        setPracticalSubmission(data.practicalSubmission);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [subjectId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
        Loading exam modes...
      </div>
    );
  }

  if (error || !subject || !course || !schedule) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-3">
        <p className="text-red-600">{error || 'Subject not found.'}</p>
        <Link href="/student" className="text-ncit-blue underline text-sm">
          Back to Student Portal
        </Link>
      </div>
    );
  }

  const isLockedUpcoming =
    course.enforceSchedule !== false && schedule.windowStatus === 'upcoming' && !theoryAttempt;
  const isLockedEnded =
    course.enforceSchedule !== false && schedule.windowStatus === 'ended' && !theoryAttempt;
  const showTheory = subject.examMode !== 'practical';
  const showPractical = subject.examMode !== 'theory';
  const isTheoryLocked = showTheory && (isLockedUpcoming || isLockedEnded);

  return (
    <div className="mx-auto max-w-4xl px-3 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="flex items-start gap-3">
        <Link
          href="/student"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <p className="font-mono text-xs font-bold text-ncit-blue">
            {course.code} • {subject.code}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-ncit-navy">{subject.name}</h1>
          <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {schedule.examDate || 'Schedule TBA'} {schedule.startTime || ''}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {schedule.durationMinutes} min allotted time
            </span>
          </div>
        </div>
      </div>

      <p className="text-sm font-semibold text-slate-700">
        {t('chooseExamModePrompt')}
      </p>

      {isTheoryLocked && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="font-bold">
              {isLockedUpcoming ? t('examLockedUpcoming') : t('examLockedEnded')}
            </p>
            <p className="text-xs mt-0.5">
              Scheduled window: {schedule.examDate} {schedule.startTime} IST ({schedule.durationMinutes} min).
            </p>
          </div>
        </div>
      )}

      <div className={`grid gap-5 ${showTheory && showPractical ? 'sm:grid-cols-2' : 'max-w-xl'}`}>
        {/* Theory Exam Card */}
        {showTheory && (
        <div className="flex flex-col justify-between rounded-2xl border-2 border-ncit-blue/25 bg-white p-6 shadow-sm hover:border-ncit-blue transition-colors">
          <div className="space-y-3">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-ncit-blue/10 text-ncit-blue">
              <FileQuestion className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-bold text-ncit-navy">{t('theoryExamTitle')}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {t('theoryExamDesc')}
            </p>
            <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-700 pt-1">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                {subject.mcqCount ?? 0} Questions
              </span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                {subject.mcqTotalMarks ?? 0} Marks
              </span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                {schedule.durationMinutes} Min
              </span>
            </div>

            {theoryAttempt && theoryAttempt.status !== 'in_progress' && (
              <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {theoryAttempt.status === 'approved'
                  ? `Approved: ${theoryAttempt.approvedMarks ?? theoryAttempt.obtainedMarks}/${theoryAttempt.totalMarks} marks`
                  : `Submitted: ${theoryAttempt.obtainedMarks}/${theoryAttempt.totalMarks} (Provisional)`}
              </div>
            )}
          </div>

          <div className="mt-6">
            {isTheoryLocked ? (
              <button
                type="button"
                disabled
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-200 py-3 text-sm font-bold text-slate-500 cursor-not-allowed"
              >
                <Lock className="h-4 w-4" />
                {isLockedUpcoming ? t('examLockedUpcoming') : t('examLockedEnded')}
              </button>
            ) : (
              <Link
                href={`/student/subjects/${subject.id}/theory`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ncit-blue py-3 text-sm font-bold text-white hover:bg-ncit-blue-dark"
              >
                {theoryAttempt?.status === 'in_progress'
                  ? t('resumeTheoryExam')
                  : theoryAttempt
                  ? t('viewTheoryResult')
                  : t('startTheoryExam')}
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
        )}

        {/* Practical Exam Card */}
        {showPractical && (
        <div className="flex flex-col justify-between rounded-2xl border-2 border-amber-200 bg-white p-6 shadow-sm hover:border-amber-400 transition-colors">
          <div className="space-y-3">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Paperclip className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-bold text-ncit-navy">{t('practicalExamTitle')}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {t('practicalExamDesc')}
            </p>
            <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-700 pt-1">
              <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-900">
                {subject.practicalCount ?? 0} Assignment(s)
              </span>
              <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-900">
                Max {subject.practicalMaxMarks} Marks
              </span>
              <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-900">
                Up to 10 MB
              </span>
            </div>

            {practicalSubmission && (
              <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {practicalSubmission.status === 'approved'
                  ? `Approved: ${practicalSubmission.obtainedMarks}/${practicalSubmission.maxMarks} marks`
                  : `Uploaded: ${practicalSubmission.fileName || 'Answer Sheet'}`}
              </div>
            )}
          </div>

          <div className="mt-6">
            <Link
              href={`/student/subjects/${subject.id}/practical`}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 py-3 text-sm font-bold text-white hover:bg-amber-700"
            >
              {practicalSubmission ? t('viewUpdateSubmission') : t('openPracticalExam')}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}

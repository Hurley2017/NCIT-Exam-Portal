'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  Clock,
  BookOpen,
  Award,
  User as UserIcon,
  Loader2,
  FileQuestion,
  Paperclip,
  CheckCircle2,
} from 'lucide-react';
import type { Course, PracticalSubmission, ResolvedSchedule, Subject, TheoryAttempt } from '@/lib/ems-types';
import { useLanguage } from '@/components/LanguageProvider';

interface SubjectWithState extends Subject {
  schedule: ResolvedSchedule;
  theoryAttempt: TheoryAttempt | null;
  practicalSubmission: PracticalSubmission | null;
}

interface CourseWithSubjects extends Course {
  subjects: SubjectWithState[];
}

export default function StudentPortalPage() {
  const { t } = useLanguage();
  const [courses, setCourses] = useState<CourseWithSubjects[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [profRes, courseRes] = await Promise.all([
          fetch('/api/profile'),
          fetch('/api/student/courses'),
        ]);
        if (profRes.status === 401) {
          window.location.href = '/login?role=student';
          return;
        }
        const profData = await profRes.json();
        if (profData.user?.role === 'student' && profData.user?.mustChangePassword) {
          window.location.href = '/profile?force=1';
          return;
        }
        if (courseRes.status === 403) {
          window.location.href = '/admin';
          return;
        }
        const data = await courseRes.json();
        setCourses(data.courses || []);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-ncit-navy">
            {t('studentDashTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {t('studentDashSub')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/student/results"
            className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-navy px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-ncit-navy/90"
          >
            <Award className="h-4 w-4 text-amber-300" />
            {t('finalizedResults')}
          </Link>
          <Link
            href="/profile"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <UserIcon className="h-4 w-4 text-ncit-blue" />
            {t('profileAndPassword')}
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
          Loading your enrolled courses...
        </div>
      ) : courses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-2">
          <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="text-lg font-bold text-ncit-navy">{t('noCoursesEnrolled')}</h2>
          <p className="text-sm text-slate-500">
            {t('noCoursesEnrolledSub')}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {courses.map((course) => (
            <section
              key={course.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="rounded bg-ncit-blue/10 px-2 py-0.5 font-mono text-xs font-bold text-ncit-blue">
                    {course.code}
                  </span>
                  <h2 className="mt-1 text-xl font-bold text-ncit-navy">
                    {course.name}
                  </h2>
                  {course.description && (
                    <p className="mt-0.5 text-xs text-slate-600">{course.description}</p>
                  )}
                </div>
                <div className="text-xs text-slate-500 space-y-0.5 sm:text-right">
                  <p className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {course.examDate || 'Schedule TBA'} {course.startTime || ''}
                  </p>
                  <p className="flex sm:justify-end items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {course.durationMinutes} min default duration
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {course.subjects.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 hover:border-ncit-blue/40 hover:bg-white transition-all"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-slate-700">
                          {s.code}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            s.schedule.windowStatus === 'live'
                              ? 'bg-emerald-100 text-emerald-700'
                              : s.schedule.windowStatus === 'upcoming'
                              ? 'bg-blue-100 text-ncit-blue'
                              : s.schedule.windowStatus === 'ended'
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {s.schedule.windowStatus === 'live'
                            ? t('statusLive')
                            : s.schedule.windowStatus === 'upcoming'
                            ? t('statusUpcoming')
                            : s.schedule.windowStatus === 'ended'
                            ? t('statusClosed')
                            : t('statusOpen')}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-ncit-navy">{s.name}</h3>

                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {s.schedule.durationMinutes} min
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <FileQuestion className="h-3 w-3 text-ncit-blue" />
                          {s.mcqCount ?? 0} MCQ
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Paperclip className="h-3 w-3 text-amber-600" />
                          Practical ({s.practicalMaxMarks}m)
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-bold">
                        {s.theoryAttempt && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                              s.theoryAttempt.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-blue-100 text-ncit-blue'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Theory:{' '}
                            {s.theoryAttempt.status === 'approved'
                              ? `Approved (${s.theoryAttempt.approvedMarks ?? s.theoryAttempt.obtainedMarks}/${s.theoryAttempt.totalMarks})`
                              : s.theoryAttempt.status === 'submitted'
                              ? 'Submitted'
                              : 'In Progress'}
                          </span>
                        )}
                        {s.practicalSubmission && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                              s.practicalSubmission.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Practical:{' '}
                            {s.practicalSubmission.status === 'approved'
                              ? `Approved (${s.practicalSubmission.obtainedMarks}/${s.practicalSubmission.maxMarks})`
                              : 'Submitted'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex justify-end">
                      <Link
                        href={`/student/subjects/${s.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2 text-xs font-semibold text-white hover:bg-ncit-blue-dark"
                      >
                        {t('selectExamMode')}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

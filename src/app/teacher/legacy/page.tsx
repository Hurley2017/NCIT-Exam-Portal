'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Users, Edit3, ExternalLink, Loader2 } from 'lucide-react';
import { AdminNav } from '@/components/AdminNav';

interface LegacyExam {
  id: string;
  code: string;
  title: string;
  subject: string;
  durationMinutes: number;
  isPublished: boolean;
  totalMarks: number;
  submissionCount: number;
}

export default function LegacyQuickExamsPage() {
  const [exams, setExams] = useState<LegacyExam[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/teacher/exams')
      .then((r) => (r.ok ? r.json() : { exams: [] }))
      .then((d) => setExams(d.exams || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6 sm:py-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ncit-navy">Quick Exams (Join-Code Mode)</h1>
          <p className="text-sm text-slate-600">
            Standalone join-code exams (kept alongside the new Course → Subject EMS workflow).
          </p>
        </div>
        <Link
          href="/teacher/exams/new"
          className="inline-flex items-center gap-1.5 rounded-xl bg-ncit-blue px-4 py-2 text-sm font-semibold text-white hover:bg-ncit-blue-dark"
        >
          <Plus className="h-4 w-4" /> New Quick Exam
        </Link>
      </div>
      <AdminNav />
      {loading ? (
        <div className="flex items-center justify-center py-12 text-slate-500 gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" /> Loading...
        </div>
      ) : (
        <div className="grid gap-3">
          {exams.map((e) => (
            <div
              key={e.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <span className="font-mono text-xs font-bold text-ncit-blue">{e.code}</span>
                <h2 className="font-bold text-ncit-navy">{e.title}</h2>
                <p className="text-xs text-slate-500">
                  {e.durationMinutes} min • {e.totalMarks} marks • {e.submissionCount} submission(s)
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/teacher/exams/${e.id}/submissions`}
                  className="inline-flex items-center gap-1 rounded-lg bg-ncit-navy px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Users className="h-3.5 w-3.5" /> Submissions
                </Link>
                <Link
                  href={`/teacher/exams/${e.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </Link>
                <Link
                  href={`/exam/${e.code}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

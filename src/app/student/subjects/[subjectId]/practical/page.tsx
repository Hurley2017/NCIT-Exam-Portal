'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Download,
  Upload,
  CheckCircle2,
  Loader2,
  Paperclip,
  AlertCircle,
} from 'lucide-react';
import { useToast } from '@/components/ToastProvider';
import { formatDateTime } from '@/lib/utils';
import type { BankQuestion, Course, PracticalSubmission, Subject } from '@/lib/ems-types';

export default function PracticalExamPage({
  params,
}: {
  params: Promise<{ subjectId: string }>;
}) {
  const { subjectId } = use(params);
  const { notify } = useToast();

  const [course, setCourse] = useState<Course | null>(null);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [items, setItems] = useState<BankQuestion[]>([]);
  const [submission, setSubmission] = useState<PracticalSubmission | null>(null);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/student/subjects/${subjectId}`);
        if (res.status === 401) {
          window.location.href = '/login?role=student';
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Could not load practical exam.');
          return;
        }
        setCourse(data.course);
        setSubject(data.subject);
        setItems(data.practicalItems || []);
        setSubmission(data.practicalSubmission);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [subjectId]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!file) {
      setError('Please select a completed answer sheet file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('File exceeds the 10 MB upload limit.');
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`/api/student/subjects/${subjectId}/practical/submit`, {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Upload failed.');
        notify(data.error || 'Upload failed.', 'error');
        return;
      }
      setSubmission(data.submission);
      setFile(null);
      notify('Answer sheet uploaded successfully!', 'success');
    } finally {
      setUploading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-ncit-blue" />
        Loading practical exam...
      </div>
    );
  }

  if (!subject || !course) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-3">
        <p className="text-red-600">{error || 'Subject not found.'}</p>
        <Link href="/student" className="text-ncit-blue underline text-sm">
          Back to Student Portal
        </Link>
      </div>
    );
  }

  const isApproved = submission?.status === 'approved';

  return (
    <div className="mx-auto max-w-4xl px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex items-start gap-3">
        <Link
          href={`/student/subjects/${subjectId}`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <p className="font-mono text-xs font-bold text-amber-700">
            {course.code} • {subject.code} • PRACTICAL
          </p>
          <h1 className="text-2xl font-bold text-ncit-navy">
            {subject.name} — Practical Exam
          </h1>
          <p className="text-xs text-slate-500">
            Max Marks: {subject.practicalMaxMarks} • Allowed formats: PDF, Word, Excel, Images (max 10 MB)
          </p>
        </div>
      </div>

      {subject.practicalInstructions && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <strong className="block mb-1">Instructions:</strong>
          <p className="whitespace-pre-wrap">{subject.practicalInstructions}</p>
        </div>
      )}

      {/* Question Papers / Assignments */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-ncit-navy flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-amber-600" />
          Practical Assignments &amp; Question Papers
        </h2>
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No practical assignments uploaded yet.
          </div>
        ) : (
          items.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold text-slate-900 text-sm whitespace-pre-wrap">
                  Task {idx + 1}. {item.prompt}
                </p>
                <span className="shrink-0 rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                  {item.marks}m
                </span>
              </div>
              {item.attachmentPathname && (
                <a
                  href={`/api/files/question/${item.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-ncit-blue/30 bg-ncit-blue/5 px-3.5 py-2 text-xs font-semibold text-ncit-blue hover:bg-ncit-blue/10"
                >
                  <Download className="h-4 w-4" />
                  Download {item.attachmentName || 'Question Paper'}
                </a>
              )}
            </div>
          ))
        )}
      </section>

      {/* Current Submission Status */}
      {submission && (
        <div
          className={`rounded-2xl border p-5 space-y-2 ${
            isApproved
              ? 'border-emerald-200 bg-emerald-50'
              : 'border-ncit-blue/20 bg-ncit-blue/5'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-sm text-ncit-navy">
              <CheckCircle2
                className={`h-5 w-5 ${
                  isApproved ? 'text-emerald-600' : 'text-ncit-blue'
                }`}
              />
              {isApproved ? 'Approved & Graded' : 'Answer Sheet Uploaded (Pending Admin Review)'}
            </div>
            {isApproved && (
              <span className="text-lg font-extrabold text-emerald-700 tabular-nums">
                {submission.obtainedMarks} / {submission.maxMarks} marks
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600">
            File: <strong>{submission.fileName}</strong>
            {submission.fileSize ? ` (${(submission.fileSize / 1024).toFixed(0)} KB)` : ''} • Uploaded{' '}
            {formatDateTime(submission.uploadedAt)}
          </p>
          {submission.filePurgedAt ? (
            <p className="text-xs text-slate-500 italic">
              Stored file was automatically deleted after the 6-month retention period; your marks remain permanently saved.
            </p>
          ) : (
            submission.filePathname && (
              <a
                href={`/api/files/submission/${submission.id}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-ncit-blue hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                Download my uploaded file
              </a>
            )
          )}
          {submission.adminRemarks && (
            <p className="text-xs text-ncit-navy pt-1">
              <strong>Remarks:</strong> {submission.adminRemarks}
            </p>
          )}
        </div>
      )}

      {/* Upload Form */}
      {!isApproved && (
        <form
          onSubmit={handleUpload}
          className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-ncit-navy">
            {submission ? 'Replace Uploaded Answer Sheet' : 'Upload Completed Answer Sheet'}
          </h2>

          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center cursor-pointer hover:border-ncit-blue hover:bg-ncit-blue/5 transition-colors">
            <Upload className="h-8 w-8 text-ncit-blue mb-2" />
            <span className="text-sm font-semibold text-ncit-navy">
              {file ? file.name : 'Click to select your answer sheet file'}
            </span>
            <span className="mt-1 text-xs text-slate-500">
              PDF, DOC, DOCX, XLS, XLSX, JPG, PNG, WEBP • Maximum 10 MB
            </span>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setError('');
              }}
              className="hidden"
            />
          </label>

          <p className="text-[11px] text-slate-500">
            Note: Uploaded practical files are automatically deleted 6 months after upload to optimize storage. Your final marks remain permanently available in your portal.
          </p>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={uploading || !file}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {submission ? 'Upload Replacement' : 'Submit Answer Sheet'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

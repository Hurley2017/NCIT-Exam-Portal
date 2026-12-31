import type { McqOption } from './types';

export interface Course {
  id: string;
  code: string;
  name: string;
  description?: string;
  examDate?: string; // YYYY-MM-DD
  startTime?: string; // HH:MM (24h)
  durationMinutes: number;
  enforceSchedule?: boolean;
  isActive: boolean;
  createdBy: string;
  createdByName?: string;
  createdByLoginId?: string;
  canEdit?: boolean;
  createdAt: string;
  updatedAt: string;
  subjectCount?: number;
  enrollmentCount?: number;
}

export type SubjectExamMode = 'theory' | 'practical' | 'both';

export interface Subject {
  id: string;
  courseId: string;
  code: string;
  name: string;
  examMode?: SubjectExamMode;
  totalMarks: number;
  passingMarks: number;
  overrideExamDate?: string; // YYYY-MM-DD
  overrideStartTime?: string; // HH:MM (24h)
  overrideDurationMinutes?: number;
  practicalMaxMarks: number;
  practicalInstructions?: string;
  createdBy?: string;
  createdByName?: string;
  canEdit?: boolean;
  createdAt: string;
  updatedAt: string;
  mcqCount?: number;
  practicalCount?: number;
  mcqTotalMarks?: number;
}

export type BankQuestionType = 'MCQ' | 'PRACTICAL';

export interface BankQuestion {
  id: string;
  subjectId: string;
  type: BankQuestionType;
  prompt: string;
  marks: number;
  options?: McqOption[];
  correctOptionId?: string;
  attachmentPathname?: string;
  attachmentName?: string;
  attachmentSize?: number;
  attachmentType?: string;
  createdBy?: string;
  canEdit?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StudentBankMcq {
  id: string;
  prompt: string;
  marks: number;
  options: McqOption[];
}

export interface TheoryAnswer {
  questionId: string;
  selectedOptionId?: string;
}

export type TheoryAttemptStatus = 'in_progress' | 'submitted' | 'approved';

export interface TheoryAttempt {
  id: string;
  subjectId: string;
  courseId: string;
  studentId: string;
  studentName?: string;
  enrollmentNumber?: string;
  courseCode?: string;
  courseName?: string;
  subjectCode?: string;
  subjectName?: string;
  passingMarks?: number;
  questionOrder: string[];
  optionOrderMap: Record<string, string[]>;
  answers: TheoryAnswer[];
  flaggedQuestionIds: string[];
  startedAt: string;
  expiresAt: string;
  submittedAt?: string;
  autoSubmitted: boolean;
  tabSwitchCount: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  obtainedMarks: number;
  totalMarks: number;
  status: TheoryAttemptStatus;
  approvedMarks?: number;
  adminRemarks?: string;
  approvedBy?: string;
  approvedAt?: string;
}

export type PracticalSubmissionStatus = 'submitted' | 'approved';

export interface PracticalSubmission {
  id: string;
  subjectId: string;
  courseId: string;
  studentId: string;
  studentName?: string;
  enrollmentNumber?: string;
  courseCode?: string;
  courseName?: string;
  subjectCode?: string;
  subjectName?: string;
  filePathname?: string;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  uploadedAt?: string;
  filePurgedAt?: string;
  status: PracticalSubmissionStatus;
  obtainedMarks?: number;
  maxMarks: number;
  adminRemarks?: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface ResolvedSchedule {
  examDate?: string;
  startTime?: string;
  durationMinutes: number;
  isOverride: boolean;
  windowStatus: 'unscheduled' | 'upcoming' | 'live' | 'ended';
  startsAtIso?: string;
  endsAtIso?: string;
}

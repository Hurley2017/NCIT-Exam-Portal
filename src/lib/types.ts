export type Role = 'admin' | 'teacher' | 'student';

export interface User {
  id: string;
  loginId: string; // Enrollment # for students (e.g. NCIT100001), Staff ID for admin/teacher (e.g. NCIT-T001)
  name: string;
  email?: string;
  role: Role;
  studentId?: string;
  department?: string;
  mobile?: string;
  address?: string;
  franchiseName?: string;
  mustChangePassword?: boolean;
  passwordHash: string;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  loginId: string;
  name: string;
  email?: string;
  role: Role;
  studentId?: string;
  department?: string;
  mobile?: string;
  address?: string;
  franchiseName?: string;
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface McqOption {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  type: 'MCQ' | 'SAQ';
  prompt: string;
  marks: number;
  options?: McqOption[];
  correctOptionId?: string;
  modelAnswer?: string;
}

export interface StudentQuestion {
  id: string;
  type: 'MCQ' | 'SAQ';
  prompt: string;
  marks: number;
  options?: McqOption[];
}

export interface Exam {
  id: string;
  code: string;
  title: string;
  subject: string;
  description?: string;
  teacherId: string;
  durationMinutes: number;
  passingMarks: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  maxTabSwitches: number;
  autoSubmitOnTabLimit?: boolean;
  isPublished: boolean;
  questions: Question[];
  createdAt: string;
  updatedAt: string;
}

export interface AnswerItem {
  questionId: string;
  selectedOptionId?: string;
  textAnswer?: string;
  marksAwarded?: number;
  feedback?: string;
  isCorrect?: boolean;
}

export type AttemptStatus = 'in_progress' | 'submitted' | 'graded';

export interface Attempt {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  studentRoll?: string;
  questionOrder: string[];
  optionOrderMap: Record<string, string[]>;
  answers: AnswerItem[];
  flaggedQuestionIds?: string[];
  startedAt: string;
  expiresAt: string;
  submittedAt?: string;
  autoSubmitted?: boolean;
  autoSubmitReason?: 'timeout' | 'tab_limit';
  tabSwitchCount: number;
  status: AttemptStatus;
  mcqScore: number;
  mcqTotal: number;
  saqScore: number;
  saqTotal: number;
  totalScore: number;
  totalMarks: number;
}

export interface StoreData {
  users: User[];
  exams: Exam[];
  attempts: Attempt[];
}

import type { Course, ResolvedSchedule, Subject } from './ems-types';

/**
 * Resolves effective exam schedule for a subject.
 * Subject-level overrides take priority over course-level scheduling.
 * Times are interpreted in IST (UTC+05:30) when checking window bounds.
 */
export function resolveSubjectSchedule(
  course: Pick<Course, 'examDate' | 'startTime' | 'durationMinutes'>,
  subject: Pick<
    Subject,
    'overrideExamDate' | 'overrideStartTime' | 'overrideDurationMinutes'
  >,
  nowMs = Date.now()
): ResolvedSchedule {
  const isOverride = Boolean(
    subject.overrideExamDate ||
      subject.overrideStartTime ||
      (typeof subject.overrideDurationMinutes === 'number' &&
        subject.overrideDurationMinutes > 0)
  );

  const examDate = subject.overrideExamDate || course.examDate;
  const startTime = subject.overrideStartTime || course.startTime;
  const durationMinutes =
    subject.overrideDurationMinutes && subject.overrideDurationMinutes > 0
      ? subject.overrideDurationMinutes
      : course.durationMinutes || 60;

  if (!examDate || !startTime) {
    return {
      examDate,
      startTime,
      durationMinutes,
      isOverride,
      windowStatus: 'unscheduled',
    };
  }

  const startIsoCandidate = `${examDate}T${startTime}:00+05:30`;
  const startDate = new Date(startIsoCandidate);
  if (Number.isNaN(startDate.getTime())) {
    return {
      examDate,
      startTime,
      durationMinutes,
      isOverride,
      windowStatus: 'unscheduled',
    };
  }

  const startMs = startDate.getTime();
  const endMs = startMs + durationMinutes * 60 * 1000;

  let windowStatus: ResolvedSchedule['windowStatus'] = 'live';
  if (nowMs < startMs) windowStatus = 'upcoming';
  else if (nowMs > endMs) windowStatus = 'ended';

  return {
    examDate,
    startTime,
    durationMinutes,
    isOverride,
    windowStatus,
    startsAtIso: new Date(startMs).toISOString(),
    endsAtIso: new Date(endMs).toISOString(),
  };
}

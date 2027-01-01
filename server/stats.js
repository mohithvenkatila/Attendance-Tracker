function round2(n) {
  return Math.round(n * 100) / 100;
}

function toNullableScore(val, maxVal) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return round2(Math.max(0, Math.min(maxVal, num)));
}

/**
 * Standard 10-point grading scale on total 100 marks (30 internal + 70 external).
 */
export function getGradeFromTotal(totalMarks) {
  if (totalMarks === null || totalMarks === undefined || !Number.isFinite(totalMarks)) {
    return null;
  }
  if (totalMarks >= 90) return { grade: 'O', gradePoints: 10, label: 'Outstanding' };
  if (totalMarks >= 80) return { grade: 'A+', gradePoints: 9, label: 'Excellent' };
  if (totalMarks >= 70) return { grade: 'A', gradePoints: 8, label: 'Very Good' };
  if (totalMarks >= 60) return { grade: 'B+', gradePoints: 7, label: 'Good' };
  if (totalMarks >= 50) return { grade: 'B', gradePoints: 6, label: 'Above Average' };
  if (totalMarks >= 40) return { grade: 'C', gradePoints: 5, label: 'Pass' };
  return { grade: 'F', gradePoints: 0, label: 'Fail' };
}

/**
 * Compute internal marks (80% best + 20% other, each out of 30 -> out of 30),
 * external marks (out of 70), total (out of 100), grade, and target grade requirements.
 */
export function computeSubjectMarks({
  internal1 = null,
  internal2 = null,
  externalMarks = null,
  externalIsExpected = true,
  credits = 3,
}) {
  const i1 = toNullableScore(internal1, 30);
  const i2 = toNullableScore(internal2, 30);
  const ext = toNullableScore(externalMarks, 70);
  const validCredits = Math.max(0.5, Math.min(20, Number(credits) || 3));

  let finalInternal = null;
  let internalMode = 'none';
  let bestInternal = null;
  let otherInternal = null;

  if (i1 !== null && i2 !== null) {
    bestInternal = Math.max(i1, i2);
    otherInternal = Math.min(i1, i2);
    finalInternal = round2(0.8 * bestInternal + 0.2 * otherInternal);
    internalMode = 'weighted_80_20';
  } else if (i1 !== null) {
    finalInternal = i1;
    internalMode = 'tentative_i1_only';
  } else if (i2 !== null) {
    finalInternal = i2;
    internalMode = 'tentative_i2_only';
  }

  const totalMarks =
    finalInternal !== null && ext !== null ? round2(finalInternal + ext) : null;
  const gradeInfo = getGradeFromTotal(totalMarks);

  // External marks needed out of 70 for key grades given current finalInternal
  const gradeTargets =
    finalInternal !== null
      ? [
          { grade: 'O', minTotal: 90 },
          { grade: 'A+', minTotal: 80 },
          { grade: 'A', minTotal: 70 },
          { grade: 'B+', minTotal: 60 },
          { grade: 'C', minTotal: 40 },
        ].map((t) => {
          const needed = round2(t.minTotal - finalInternal);
          return {
            grade: t.grade,
            neededExternal: needed <= 0 ? 0 : needed > 70 ? null : needed,
          };
        })
      : [];

  return {
    credits: validCredits,
    internal1: i1,
    internal2: i2,
    bestInternal,
    otherInternal,
    finalInternal,
    internalMode,
    externalMarks: ext,
    externalIsExpected: Boolean(externalIsExpected),
    totalMarks,
    grade: gradeInfo?.grade ?? null,
    gradePoints: gradeInfo?.gradePoints ?? null,
    gradeLabel: gradeInfo?.label ?? null,
    gradeTargets,
  };
}

/**
 * Compute current semester SGPA from subjects that have both internal & external marks.
 */
export function computeSemesterGpa(subjects = []) {
  let totalCredits = 0;
  let gradedCredits = 0;
  let weightedPoints = 0;
  let gradedCount = 0;

  for (const sub of subjects) {
    const m = sub.marks;
    const credits = Number(sub.credits ?? m?.credits ?? 0);
    if (credits > 0) totalCredits += credits;
    if (m && m.gradePoints !== null && m.gradePoints !== undefined && credits > 0) {
      gradedCredits += credits;
      weightedPoints += credits * m.gradePoints;
      gradedCount += 1;
    }
  }

  return {
    gpa: gradedCredits > 0 ? round2(weightedPoints / gradedCredits) : null,
    totalCredits: round2(totalCredits),
    gradedCredits: round2(gradedCredits),
    gradedCount,
    totalSubjects: subjects.length,
  };
}

/**
 * Compute cumulative CGPA across completed semesters.
 */
export function computeCgpa(semesters = []) {
  if (!semesters.length) {
    return { cgpa: null, completedSemesters: 0, totalCredits: 0 };
  }
  let weightedSum = 0;
  let creditSum = 0;
  let simpleSum = 0;

  for (const sem of semesters) {
    const gpa = Number(sem.gpa);
    const credits = Number(sem.totalCredits ?? sem.total_credits ?? 0);
    if (!Number.isFinite(gpa)) continue;
    simpleSum += gpa;
    if (credits > 0) {
      weightedSum += gpa * credits;
      creditSum += credits;
    }
  }

  const cgpa =
    creditSum > 0
      ? round2(weightedSum / creditSum)
      : round2(simpleSum / semesters.length);

  return {
    cgpa,
    completedSemesters: semesters.length,
    totalCredits: round2(creditSum),
  };
}

/**
 * Calculate attendance statistics and bunk/recovery guidance for a subject.
 */
export function computeAttendanceStats({
  present = 0,
  absent = 0,
  notWorking = 0,
  targetPercent = 75,
}) {
  const held = present + absent;
  const clampedTarget = Math.max(1, Math.min(100, Number(targetPercent) || 75));
  const targetRatio = clampedTarget / 100;

  if (held === 0) {
    return {
      present,
      absent,
      notWorking,
      held: 0,
      targetPercent: clampedTarget,
      percentage: null,
      canSkip: 0,
      needToAttend: 0,
      health: 'neutral',
    };
  }

  const rawRatio = present / held;
  const percentage = Math.round(rawRatio * 1000) / 10;

  let canSkip = 0;
  let needToAttend = 0;
  let health = 'safe';

  if (rawRatio + 1e-9 >= targetRatio) {
    canSkip = Math.max(0, Math.floor((present - targetRatio * held) / targetRatio + 1e-9));
    health = canSkip === 0 ? 'borderline' : 'safe';
  } else {
    if (targetRatio >= 1) {
      needToAttend = null;
    } else {
      needToAttend = Math.max(
        1,
        Math.ceil((targetRatio * held - present) / (1 - targetRatio) - 1e-9)
      );
    }
    health = percentage >= clampedTarget - 10 ? 'warning' : 'danger';
  }

  return {
    present,
    absent,
    notWorking,
    held,
    targetPercent: clampedTarget,
    percentage,
    canSkip,
    needToAttend,
    health,
  };
}

/**
 * Parse YYYY-MM-DD safely in UTC to get day of week (0 = Sun .. 6 = Sat).
 */
export function getDayOfWeek(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d.getUTCDay();
}

export function isValidDateStr(dateStr) {
  return getDayOfWeek(dateStr) !== null;
}

export function getTodayLocalStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

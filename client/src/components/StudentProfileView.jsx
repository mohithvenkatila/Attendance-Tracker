import React, { useEffect, useState } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  GraduationCap,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { api } from '../api.js';

function SubjectMarksCard({ subject, onSaveMarks }) {
  const [credits, setCredits] = useState(String(subject.credits ?? 3));
  const [internal1, setInternal1] = useState(
    subject.marks?.internal1 !== null && subject.marks?.internal1 !== undefined
      ? String(subject.marks.internal1)
      : ''
  );
  const [internal2, setInternal2] = useState(
    subject.marks?.internal2 !== null && subject.marks?.internal2 !== undefined
      ? String(subject.marks.internal2)
      : ''
  );
  const [externalMarks, setExternalMarks] = useState(
    subject.marks?.externalMarks !== null && subject.marks?.externalMarks !== undefined
      ? String(subject.marks.externalMarks)
      : ''
  );
  const [externalIsExpected, setExternalIsExpected] = useState(
    subject.marks?.externalIsExpected !== false
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCredits(String(subject.credits ?? 3));
    setInternal1(
      subject.marks?.internal1 !== null && subject.marks?.internal1 !== undefined
        ? String(subject.marks.internal1)
        : ''
    );
    setInternal2(
      subject.marks?.internal2 !== null && subject.marks?.internal2 !== undefined
        ? String(subject.marks.internal2)
        : ''
    );
    setExternalMarks(
      subject.marks?.externalMarks !== null && subject.marks?.externalMarks !== undefined
        ? String(subject.marks.externalMarks)
        : ''
    );
    setExternalIsExpected(subject.marks?.externalIsExpected !== false);
  }, [subject]);

  // Live preview of 80/20 internal + total + grade while typing
  const i1Num = internal1 === '' ? null : Math.max(0, Math.min(30, Number(internal1)));
  const i2Num = internal2 === '' ? null : Math.max(0, Math.min(30, Number(internal2)));
  const extNum = externalMarks === '' ? null : Math.max(0, Math.min(70, Number(externalMarks)));

  const hasBothInternals =
    i1Num !== null && Number.isFinite(i1Num) && i2Num !== null && Number.isFinite(i2Num);

  let previewInternal = null;
  let bestVal = null;
  let otherVal = null;
  if (hasBothInternals) {
    bestVal = Math.max(i1Num, i2Num);
    otherVal = Math.min(i1Num, i2Num);
    previewInternal = Math.round((0.8 * bestVal + 0.2 * otherVal) * 100) / 100;
  } else if (i1Num !== null && Number.isFinite(i1Num)) {
    previewInternal = Math.round(i1Num * 100) / 100;
  } else if (i2Num !== null && Number.isFinite(i2Num)) {
    previewInternal = Math.round(i2Num * 100) / 100;
  }

  const previewTotal =
    previewInternal !== null && extNum !== null && Number.isFinite(extNum)
      ? Math.round((previewInternal + extNum) * 100) / 100
      : null;

  let previewGrade = null;
  let previewPoints = null;
  if (previewTotal !== null) {
    if (previewTotal >= 90) { previewGrade = 'O'; previewPoints = 10; }
    else if (previewTotal >= 80) { previewGrade = 'A+'; previewPoints = 9; }
    else if (previewTotal >= 70) { previewGrade = 'A'; previewPoints = 8; }
    else if (previewTotal >= 60) { previewGrade = 'B+'; previewPoints = 7; }
    else if (previewTotal >= 50) { previewGrade = 'B'; previewPoints = 6; }
    else if (previewTotal >= 40) { previewGrade = 'C'; previewPoints = 5; }
    else { previewGrade = 'F'; previewPoints = 0; }
  }

  const isDirty =
    String(credits) !== String(subject.credits ?? 3) ||
    internal1 !== (subject.marks?.internal1 ?? '' ? String(subject.marks.internal1) : '') ||
    internal2 !== (subject.marks?.internal2 ?? '' ? String(subject.marks.internal2) : '') ||
    externalMarks !==
      (subject.marks?.externalMarks ?? '' ? String(subject.marks.externalMarks) : '') ||
    externalIsExpected !== (subject.marks?.externalIsExpected !== false);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveMarks(subject.id, {
        credits: Number(credits) || 3,
        internal1: internal1 === '' ? null : Number(internal1),
        internal2: internal2 === '' ? null : Number(internal2),
        externalMarks: externalMarks === '' ? null : Number(externalMarks),
        externalIsExpected,
      });
    } finally {
      setSaving(false);
    }
  };

  const gradeClass =
    previewGrade === 'O' || previewGrade === 'A+' || previewGrade === 'A'
      ? 'safe'
      : previewGrade === 'F'
      ? 'danger'
      : previewGrade
      ? 'warning'
      : 'neutral';

  return (
    <form onSubmit={handleSave} className="card marks-card">
      <div className="marks-card-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="color-dot" style={{ backgroundColor: subject.color, marginTop: 0 }} />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>{subject.name}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
              {subject.code && <span className="code-chip">{subject.code}</span>}
              <span className="code-chip">
                Attendance: {subject.stats?.percentage === null ? '—' : `${subject.stats.percentage}%`}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {previewGrade ? (
            <div className={`grade-pill ${gradeClass} tabular`}>
              <span>{previewTotal}/100</span>
              <strong>{previewGrade}</strong>
              <span style={{ opacity: 0.8 }}>({previewPoints} pt)</span>
            </div>
          ) : (
            <span className="code-chip">Grade pending</span>
          )}
        </div>
      </div>

      <div className="marks-inputs-grid">
        <div>
          <label className="field-label">Credits</label>
          <input
            type="number"
            step="0.5"
            min="0.5"
            max="20"
            className="text-input tabular"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
          />
        </div>

        <div>
          <label className="field-label">Internal 1 (/30)</label>
          <input
            type="number"
            step="0.5"
            min="0"
            max="30"
            placeholder="0 - 30"
            className="text-input tabular"
            value={internal1}
            onChange={(e) => setInternal1(e.target.value)}
          />
        </div>

        <div>
          <label className="field-label">Internal 2 (/30)</label>
          <input
            type="number"
            step="0.5"
            min="0"
            max="30"
            placeholder="0 - 30"
            className="text-input tabular"
            value={internal2}
            onChange={(e) => setInternal2(e.target.value)}
          />
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <label className="field-label" style={{ marginBottom: 0 }}>
              External (/70)
            </label>
            <button
              type="button"
              className="mini-toggle"
              onClick={() => setExternalIsExpected((v) => !v)}
              title="Switch between Expected (projected) and Actual exam marks"
            >
              {externalIsExpected ? 'Expected' : 'Actual'}
            </button>
          </div>
          <input
            type="number"
            step="0.5"
            min="0"
            max="70"
            placeholder="0 - 70"
            className="text-input tabular"
            value={externalMarks}
            onChange={(e) => setExternalMarks(e.target.value)}
          />
        </div>
      </div>

      <div className="marks-footer">
        <div className="marks-formula tabular">
          {hasBothInternals ? (
            <span>
              Final Internal: <strong>{previewInternal}/30</strong>{' '}
              <span style={{ color: 'var(--text-soft)' }}>
                (80% of {bestVal} + 20% of {otherVal})
              </span>
            </span>
          ) : previewInternal !== null ? (
            <span>
              Tentative Internal: <strong>{previewInternal}/30</strong>{' '}
              <span style={{ color: 'var(--text-soft)' }}>(waiting for 2nd internal for 80/20)</span>
            </span>
          ) : (
            <span style={{ color: 'var(--text-soft)' }}>
              Enter Internal 1 &amp; 2 (out of 30) to calculate 80/20 weighted internal.
            </span>
          )}

          {previewInternal !== null && (
            <div style={{ fontSize: '0.76rem', color: 'var(--text-soft)', marginTop: 4 }}>
              External needed for:{' '}
              {[
                { g: 'O', min: 90 },
                { g: 'A+', min: 80 },
                { g: 'A', min: 70 },
                { g: 'B+', min: 60 },
              ]
                .map((t) => {
                  const need = Math.round((t.min - previewInternal) * 100) / 100;
                  if (need <= 0) return `${t.g}: 0`;
                  if (need > 70) return `${t.g}: >70`;
                  return `${t.g}: ${need}`;
                })
                .join(' · ')}
            </div>
          )}
        </div>

        <button
          type="submit"
          className={`btn btn-sm ${isDirty ? 'btn-primary' : 'btn-secondary'}`}
          disabled={saving}
        >
          <Save size={14} /> {saving ? 'Saving...' : isDirty ? 'Save Marks' : 'Saved'}
        </button>
      </div>
    </form>
  );
}

export function StudentProfileView({
  profile,
  semesters,
  cgpa,
  currentSemesterGpa,
  overallAttendance,
  subjects,
  onRefresh,
  onAddSubject,
  onNotify,
}) {
  const [form, setForm] = useState({
    name: '',
    rollNumber: '',
    college: '',
    branch: '',
    currentSemester: 'Semester 1',
    academicYear: '',
    email: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Add past semester GPA modal/form
  const [showAddSem, setShowAddSem] = useState(false);
  const [pastSem, setPastSem] = useState({
    semesterName: '',
    academicYear: '',
    gpa: '',
    totalCredits: '',
    overallAttendance: '',
  });

  // Restart semester modal
  const [restartOpen, setRestartOpen] = useState(false);
  const [restartCfg, setRestartCfg] = useState({
    archiveCurrent: true,
    semesterName: '',
    nextSemesterName: '',
  });
  const [restarting, setRestarting] = useState(false);
  const [expandedSemId, setExpandedSemId] = useState(null);

  // Network URLs for mobile access
  const [netInfo, setNetInfo] = useState(null);

  useEffect(() => {
    if (profile) {
      setForm({
        name: profile.name || '',
        rollNumber: profile.rollNumber || '',
        college: profile.college || '',
        branch: profile.branch || '',
        currentSemester: profile.currentSemester || 'Semester 1',
        academicYear: profile.academicYear || '',
        email: profile.email || '',
      });
    }
  }, [profile]);

  useEffect(() => {
    api.getNetworkInfo().then(setNetInfo).catch(() => {});
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.updateProfile(form);
      await onRefresh();
      onNotify('Student profile saved');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveMarks = async (subjectId, payload) => {
    await api.updateSubjectMarks(subjectId, payload);
    await onRefresh();
    onNotify('Subject marks & grade updated');
  };

  const handleAddPastSemester = async (e) => {
    e.preventDefault();
    await api.addSemester({
      semesterName: pastSem.semesterName.trim(),
      academicYear: pastSem.academicYear.trim(),
      gpa: Number(pastSem.gpa),
      totalCredits: Number(pastSem.totalCredits) || 0,
      overallAttendance:
        pastSem.overallAttendance === '' ? null : Number(pastSem.overallAttendance),
    });
    setPastSem({
      semesterName: '',
      academicYear: '',
      gpa: '',
      totalCredits: '',
      overallAttendance: '',
    });
    setShowAddSem(false);
    await onRefresh();
    onNotify('Semester GPA added');
  };

  const handleDeleteSemester = async (id) => {
    await api.deleteSemester(id);
    await onRefresh();
    onNotify('Semester entry removed');
  };

  const openRestartModal = () => {
    const cur = form.currentSemester || 'Semester 1';
    const match = /^(.*?)(\d+)$/.exec(cur);
    const nextSuggested = match ? `${match[1]}${Number(match[2]) + 1}` : 'Next Semester';
    setRestartCfg({
      archiveCurrent: currentSemesterGpa?.gpa !== null,
      semesterName: cur,
      nextSemesterName: nextSuggested,
    });
    setRestartOpen(true);
  };

  const handleRestartSemester = async (e) => {
    e.preventDefault();
    setRestarting(true);
    try {
      await api.restartSemester({
        archiveCurrent: restartCfg.archiveCurrent,
        semesterName: restartCfg.semesterName,
        nextSemesterName: restartCfg.nextSemesterName,
        academicYear: form.academicYear,
      });
      setRestartOpen(false);
      await onRefresh();
      onNotify(
        restartCfg.archiveCurrent
          ? 'Semester archived & attendance/subjects restarted!'
          : 'Attendance & subjects restarted for the new semester!'
      );
    } catch (err) {
      onNotify(err.message);
    } finally {
      setRestarting(false);
    }
  };

  const copyUrl = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      onNotify(`Copied ${url}`);
    } catch {
      onNotify(`URL: ${url}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Overview KPI Strip */}
      <div className="kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-label">Current Semester SGPA</div>
          <div className="kpi-value tabular" style={{ color: 'var(--primary)' }}>
            {currentSemesterGpa?.gpa === null || currentSemesterGpa?.gpa === undefined
              ? '—'
              : currentSemesterGpa.gpa.toFixed(2)}
          </div>
          <div className="kpi-sub">
            {currentSemesterGpa?.gradedCount || 0}/{currentSemesterGpa?.totalSubjects || 0} subjects graded
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-label">Cumulative CGPA</div>
          <div className="kpi-value tabular" style={{ color: 'var(--emerald)' }}>
            {cgpa?.cgpa === null || cgpa?.cgpa === undefined ? '—' : cgpa.cgpa.toFixed(2)}
          </div>
          <div className="kpi-sub">
            {cgpa?.completedSemesters || 0} completed{' '}
            {(cgpa?.completedSemesters || 0) === 1 ? 'semester' : 'semesters'}
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-label">Semester Credits</div>
          <div className="kpi-value tabular">{currentSemesterGpa?.totalCredits || 0}</div>
          <div className="kpi-sub">Across {subjects.length} subjects</div>
        </div>

        <div className="card kpi-card">
          <div className="kpi-label">Overall Attendance</div>
          <div className="kpi-value tabular">
            {overallAttendance === null || overallAttendance === undefined
              ? '—'
              : `${overallAttendance}%`}
          </div>
          <div className="kpi-sub">{form.currentSemester || 'Current Semester'}</div>
        </div>
      </div>

      {/* Student Profile Details */}
      <div className="card" style={{ padding: 20 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="holiday-badge" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
              <User size={19} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Student Profile</h2>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-soft)' }}>
                Personal college details and semester lifecycle management
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ color: 'var(--rose)', borderColor: 'var(--rose-border)' }}
            onClick={openRestartModal}
          >
            <RotateCcw size={15} /> Start New Semester
          </button>
        </div>

        <form onSubmit={handleSaveProfile} className="form-grid">
          <div className="form-row-3">
            <div>
              <label className="field-label">Full Name</label>
              <input
                className="text-input"
                placeholder="e.g., Mohit Kumar"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">Roll Number / ID</label>
              <input
                className="text-input"
                placeholder="e.g., 23CS1042"
                value={form.rollNumber}
                onChange={(e) => setForm((f) => ({ ...f, rollNumber: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">Current Semester</label>
              <input
                className="text-input"
                placeholder="e.g., Semester 4"
                value={form.currentSemester}
                onChange={(e) => setForm((f) => ({ ...f, currentSemester: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-row-3">
            <div>
              <label className="field-label">College / University</label>
              <input
                className="text-input"
                placeholder="e.g., ABC Institute of Technology"
                value={form.college}
                onChange={(e) => setForm((f) => ({ ...f, college: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">Branch / Department</label>
              <input
                className="text-input"
                placeholder="e.g., B.Tech CSE"
                value={form.branch}
                onChange={(e) => setForm((f) => ({ ...f, branch: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">Academic Year</label>
              <input
                className="text-input"
                placeholder="e.g., 2026-2027"
                value={form.academicYear}
                onChange={(e) => setForm((f) => ({ ...f, academicYear: e.target.value }))}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingProfile}>
              <Save size={15} /> {savingProfile ? 'Saving...' : 'Save Student Details'}
            </button>
          </div>
        </form>
      </div>

      {/* Subject Marks, Credits & Grade Predictor */}
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>
              Subject Marks, Credits &amp; Grade Calculator
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '0.83rem', color: 'var(--text-soft)' }}>
              Internals use <strong>80% of Best + 20% of Other</strong> (each /30) + External (/70) → Total 100 &amp; Grade.
            </p>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddSubject}>
            <Plus size={15} /> Add Subject
          </button>
        </div>

        {subjects.length === 0 ? (
          <div className="card empty-state">
            <GraduationCap size={32} color="#4f46e5" />
            <p style={{ margin: 0, color: 'var(--text-soft)' }}>
              No subjects in this semester yet. Add a subject to track attendance, credits, and marks.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={onAddSubject}>
              <Plus size={15} /> Add Subject
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {subjects.map((sub) => (
              <SubjectMarksCard
                key={sub.id}
                subject={sub}
                onSaveMarks={handleSaveMarks}
              />
            ))}
          </div>
        )}
      </div>

      {/* All Semesters GPA History */}
      <div className="card" style={{ padding: 20 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="holiday-badge" style={{ background: 'var(--emerald-soft)', color: 'var(--emerald)' }}>
              <Award size={19} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>All Semesters GPA History</h2>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-soft)' }}>
                Record completed semesters or archive the current semester when exams finish.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowAddSem((v) => !v)}
          >
            <Plus size={15} /> Add Past Semester GPA
          </button>
        </div>

        {showAddSem && (
          <form
            onSubmit={handleAddPastSemester}
            style={{
              padding: 14,
              background: 'var(--surface-subtle)',
              borderRadius: 12,
              border: '1px solid var(--border)',
              marginBottom: 14,
            }}
          >
            <div className="marks-inputs-grid">
              <div>
                <label className="field-label">Semester *</label>
                <input
                  className="text-input"
                  required
                  placeholder="e.g., Semester 1"
                  value={pastSem.semesterName}
                  onChange={(e) => setPastSem((s) => ({ ...s, semesterName: e.target.value }))}
                />
              </div>
              <div>
                <label className="field-label">GPA (0 - 10) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  required
                  className="text-input tabular"
                  placeholder="e.g., 8.75"
                  value={pastSem.gpa}
                  onChange={(e) => setPastSem((s) => ({ ...s, gpa: e.target.value }))}
                />
              </div>
              <div>
                <label className="field-label">Total Credits</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  className="text-input tabular"
                  placeholder="e.g., 22"
                  value={pastSem.totalCredits}
                  onChange={(e) => setPastSem((s) => ({ ...s, totalCredits: e.target.value }))}
                />
              </div>
              <div>
                <label className="field-label">Attendance % (opt.)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  className="text-input tabular"
                  placeholder="e.g., 86.5"
                  value={pastSem.overallAttendance}
                  onChange={(e) =>
                    setPastSem((s) => ({ ...s, overallAttendance: e.target.value }))
                  }
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAddSem(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                <Check size={14} /> Save Semester
              </button>
            </div>
          </form>
        )}

        {semesters.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-soft)', fontSize: '0.88rem' }}>
            No completed semesters recorded yet. Add your previous semesters above, or archive the current semester via &ldquo;Start New Semester&rdquo;.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {semesters.map((sem) => {
              const hasSnap = sem.subjectsSnapshot && sem.subjectsSnapshot.length > 0;
              const isOpen = expandedSemId === sem.id;
              return (
                <div
                  key={sem.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: '12px 14px',
                    background: 'var(--surface-subtle)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: '0.96rem' }}>{sem.semesterName}</strong>
                      {sem.academicYear && (
                        <span className="code-chip" style={{ marginLeft: 8 }}>
                          {sem.academicYear}
                        </span>
                      )}
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)', marginTop: 3 }}>
                        {sem.totalCredits > 0 ? `${sem.totalCredits} credits` : 'Credits not set'}
                        {sem.overallAttendance !== null &&
                          ` · Attendance: ${sem.overallAttendance}%`}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="grade-pill safe tabular">
                        GPA <strong>{sem.gpa.toFixed(2)}</strong>
                      </span>
                      {hasSnap && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setExpandedSemId(isOpen ? null : sem.id)}
                        >
                          {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          Subjects
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--rose)' }}
                        onClick={() => handleDeleteSemester(sem.id)}
                        title="Delete semester entry"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {isOpen && hasSnap && (
                    <div
                      style={{
                        marginTop: 10,
                        paddingTop: 10,
                        borderTop: '1px solid var(--border)',
                        display: 'grid',
                        gap: 6,
                      }}
                    >
                      {sem.subjectsSnapshot.map((s, idx) => (
                        <div
                          key={idx}
                          className="tabular"
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.82rem',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span>
                            <strong>{s.name}</strong> ({s.credits} cr)
                          </span>
                          <span style={{ color: 'var(--text-muted)' }}>
                            Int: {s.finalInternal ?? '—'}/30 · Ext: {s.externalMarks ?? '—'}/70 ·{' '}
                            <strong>{s.grade ?? '—'}</strong>
                            {s.attendancePercentage !== null && ` · Att: ${s.attendancePercentage}%`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Mobile Access & Publish Card */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <div className="holiday-badge" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
            <Smartphone size={19} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Mobile Access &amp; Publishing</h2>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-soft)' }}>
              Update attendance directly from your phone on Wi-Fi, or deploy to the cloud for access anywhere.
            </p>
          </div>
        </div>

        {netInfo?.lanUrls?.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              Same Wi-Fi Mobile URLs (run <code>npm start</code> and open on your phone):
            </div>
            {netInfo.lanUrls.map((url) => (
              <div
                key={url}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 10,
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                  gap: 10,
                }}
              >
                <code style={{ fontSize: '0.88rem', fontWeight: 600 }}>{url}</code>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyUrl(url)}
                >
                  <Copy size={14} /> Copy
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ fontSize: '0.84rem', color: 'var(--text-soft)' }}>
            Run <code>npm start</code> to serve the mobile PWA on your local Wi-Fi network.
          </p>
        )}

        <div style={{ fontSize: '0.82rem', color: 'var(--text-soft)', lineHeight: 1.5 }}>
          <strong>Install as Phone App (PWA):</strong> Open the URL in Chrome (Android) or Safari (iPhone) and tap{' '}
          <strong>Add to Home Screen</strong>.
          <br />
          <strong>Publish Online (24/7 Mobile Data Access):</strong> A <code>Dockerfile</code> and{' '}
          <code>render.yaml</code> blueprint are included in the project root so you can deploy directly to Render or any Docker host with persistent SQLite storage.
        </div>
      </div>

      {/* Restart New Semester Modal */}
      {restartOpen && (
        <div className="modal-backdrop" onClick={() => setRestartOpen(false)}>
          <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <RotateCcw size={18} /> Start New Semester
              </h2>
              <button
                type="button"
                className="btn btn-ghost icon-btn"
                onClick={() => setRestartOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRestartSemester} className="form-grid">
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                This restarts all attendance records, holidays, timetable slots, and subjects for your upcoming semester.
              </p>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: 10,
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--surface-subtle)',
                  cursor: currentSemesterGpa?.gpa === null ? 'not-allowed' : 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={restartCfg.archiveCurrent}
                  disabled={currentSemesterGpa?.gpa === null}
                  onChange={(e) =>
                    setRestartCfg((c) => ({ ...c, archiveCurrent: e.target.checked }))
                  }
                />
                <span style={{ fontSize: '0.85rem' }}>
                  <strong>Archive current semester GPA</strong>{' '}
                  {currentSemesterGpa?.gpa !== null
                    ? `(${currentSemesterGpa.gpa.toFixed(2)} GPA, ${currentSemesterGpa.gradedCredits} credits)`
                    : '(enter internal & external marks on at least 1 subject to archive)'}
                </span>
              </label>

              {restartCfg.archiveCurrent && (
                <div>
                  <label className="field-label">Completed Semester Label</label>
                  <input
                    className="text-input"
                    required
                    value={restartCfg.semesterName}
                    onChange={(e) =>
                      setRestartCfg((c) => ({ ...c, semesterName: e.target.value }))
                    }
                  />
                </div>
              )}

              <div>
                <label className="field-label">New Semester Label</label>
                <input
                  className="text-input"
                  required
                  placeholder="e.g., Semester 5"
                  value={restartCfg.nextSemesterName}
                  onChange={(e) =>
                    setRestartCfg((c) => ({ ...c, nextSemesterName: e.target.value }))
                  }
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setRestartOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-danger" disabled={restarting}>
                  {restarting ? 'Restarting...' : 'Restart Semester'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

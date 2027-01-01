import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar as CalendarIcon,
  CalendarOff,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  History,
  LayoutGrid,
  Pencil,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  api,
  DAY_NAMES_SHORT,
  formatReadableDate,
  getTodayStr,
  shiftDateStr,
} from './api.js';
import { SubjectModal } from './components/SubjectModal.jsx';
import { TimetableView } from './components/TimetableView.jsx';
import { CalendarView } from './components/CalendarView.jsx';
import { StudentProfileView } from './components/StudentProfileView.jsx';
import {
  ConfirmDeleteModal,
  ExtraClassModal,
  HolidayModal,
  SettingsModal,
  SubjectHistoryModal,
} from './components/Modals.jsx';

function InsightMessage({ stats }) {
  if (!stats || stats.held === 0) {
    return (
      <div className="insight-box neutral">
        No classes held yet. Mark Present or Absent to start tracking.
      </div>
    );
  }
  if (stats.health === 'safe') {
    return (
      <div className="insight-box safe">
        <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
        <span>
          On track! You can safely skip <strong>{stats.canSkip}</strong>{' '}
          {stats.canSkip === 1 ? 'class' : 'classes'} and stay ≥ {stats.targetPercent}%.
        </span>
      </div>
    );
  }
  if (stats.health === 'borderline') {
    return (
      <div className="insight-box borderline">
        <Clock size={16} style={{ flexShrink: 0 }} />
        <span>
          Right at the edge ({stats.percentage}%). Don&apos;t miss the next class.
        </span>
      </div>
    );
  }
  return (
    <div className={`insight-box ${stats.health}`}>
      <span>
        {stats.needToAttend === null ? (
          <>Below {stats.targetPercent}% target.</>
        ) : (
          <>
            Attend <strong>{stats.needToAttend}</strong> consecutive{' '}
            {stats.needToAttend === 1 ? 'class' : 'classes'} to reach {stats.targetPercent}%.
          </>
        )}
      </span>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState('today');
  const [selectedDate, setSelectedDate] = useState(() => getTodayStr());
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [refreshToken, setRefreshToken] = useState(0);

  // Modals
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);
  const [deletingSubject, setDeletingSubject] = useState(null);
  const [historySubject, setHistorySubject] = useState(null);
  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const notify = useCallback((msg) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const loadDashboard = useCallback(async (dateStr = selectedDate) => {
    try {
      setError('');
      const data = await api.getDashboard(dateStr);
      setDashboard(data);
      setRefreshToken((n) => n + 1);
    } catch (err) {
      setError(err.message || 'Failed to load attendance data.');
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadDashboard(selectedDate);
  }, [selectedDate, loadDashboard]);

  const subjects = dashboard?.subjects || [];
  const overall = dashboard?.overall;
  const dayEntries = dashboard?.dayEntries || [];
  const holiday = dashboard?.holiday;
  const profile = dashboard?.profile;
  const semesters = dashboard?.semesters || [];
  const cgpa = dashboard?.cgpa;
  const currentSemesterGpa = dashboard?.currentSemesterGpa;
  const defaultTarget = dashboard?.settings?.defaultTargetPercent || 75;
  const isToday = selectedDate === getTodayStr();

  const handleSaveSubject = async (payload) => {
    if (editingSubject) {
      await api.updateSubject(editingSubject.id, payload);
      notify(`Updated "${payload.name}"`);
    } else {
      await api.createSubject(payload);
      notify(`Added "${payload.name}"`);
    }
    await loadDashboard(selectedDate);
  };

  const handleDeleteSubject = async (id) => {
    await api.deleteSubject(id);
    notify('Subject removed');
    await loadDashboard(selectedDate);
  };

  const handleMarkStatus = async (entry, clickedStatus) => {
    const nextStatus = entry.status === clickedStatus ? null : clickedStatus;
    await api.markAttendance({
      subjectId: entry.subjectId,
      date: selectedDate,
      slotKey: entry.slotKey,
      status: nextStatus,
      units: entry.units || 1,
      note: entry.note || '',
    });
    await loadDashboard(selectedDate);
  };

  const handleMarkAllPresent = async () => {
    if (dayEntries.length === 0) return;
    await api.markBulkAttendance({
      date: selectedDate,
      entries: dayEntries.map((e) => ({
        subjectId: e.subjectId,
        slotKey: e.slotKey,
        status: 'present',
        units: e.units || 1,
      })),
    });
    notify('Marked all scheduled classes as Present');
    await loadDashboard(selectedDate);
  };

  const handleMarkHoliday = async (reason) => {
    await api.markHoliday({ date: selectedDate, reason });
    notify(`Marked ${selectedDate} as Not Working Day`);
    await loadDashboard(selectedDate);
  };

  const handleUndoHoliday = async () => {
    await api.removeHoliday(selectedDate);
    notify('Restored as a regular working day');
    await loadDashboard(selectedDate);
  };

  const handleSaveExtraClass = async (payload) => {
    await api.markAttendance(payload);
    notify('Extra class logged');
    await loadDashboard(selectedDate);
  };

  const handleLoadDemo = async () => {
    await api.loadDemo();
    notify('Loaded sample college subjects & timetable');
    await loadDashboard(selectedDate);
  };

  const safeSubjectsCount = subjects.filter(
    (s) => s.stats.held > 0 && s.stats.percentage >= s.stats.targetPercent
  ).length;
  const trackedSubjectsCount = subjects.filter((s) => s.stats.held > 0).length;

  return (
    <div className="app-shell">
      {/* Header */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-icon">
              <GraduationCap size={22} />
            </div>
            <div>
              <h1 className="brand-title">AttendTrack</h1>
              <p className="brand-sub">
                {profile?.name
                  ? `${profile.name}${profile.currentSemester ? ` · ${profile.currentSemester}` : ''}`
                  : 'College Attendance, Marks & Timetable'}
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            {overall && (
              <div className={`overall-pill tabular ${overall.health}`}>
                <span>Overall:</span>
                <strong>
                  {overall.percentage === null ? '—' : `${overall.percentage}%`}
                </strong>
                {overall.held > 0 && (
                  <span style={{ opacity: 0.85 }}>
                    ({overall.present}/{overall.held})
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingSubject(null);
                setSubjectModalOpen(true);
              }}
            >
              <Plus size={16} /> <span className="hide-xs">Add Subject</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary icon-btn"
              title="Settings & Backup"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings size={17} />
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Navigation Tabs */}
      <nav className="nav-wrap">
        <div className="nav-tabs">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'today' ? 'active' : ''}`}
            onClick={() => setActiveTab('today')}
          >
            <CheckCircle2 size={16} /> Today &amp; Daily Log
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'subjects' ? 'active' : ''}`}
            onClick={() => setActiveTab('subjects')}
          >
            <BookOpen size={16} /> Subjects ({subjects.length})
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'timetable' ? 'active' : ''}`}
            onClick={() => setActiveTab('timetable')}
          >
            <LayoutGrid size={16} /> Timetable
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'calendar' ? 'active' : ''}`}
            onClick={() => setActiveTab('calendar')}
          >
            <CalendarIcon size={16} /> Calendar
          </button>
          <button
            type="button"
            className={`nav-tab ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            <User size={16} /> Profile &amp; Marks
          </button>
        </div>
      </nav>

      {/* Main Container */}
      <main className="main-container">
        {error && (
          <div className="insight-box danger" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        {loading && !dashboard ? (
          <div className="card empty-state">Loading your attendance tracker...</div>
        ) : (
          <>
            {/* TAB 1: TODAY & DAILY LOG */}
            {activeTab === 'today' && (
              <div>
                <div className="card date-bar">
                  <div className="date-nav">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelectedDate((d) => shiftDateStr(d, -1))}
                      aria-label="Previous day"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${isToday ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setSelectedDate(getTodayStr())}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelectedDate((d) => shiftDateStr(d, 1))}
                      aria-label="Next day"
                    >
                      <ChevronRight size={16} />
                    </button>

                    <div style={{ marginLeft: 4 }}>
                      <h2 className="date-heading">{formatReadableDate(selectedDate)}</h2>
                    </div>

                    <input
                      type="date"
                      className="date-input"
                      value={selectedDate}
                      onChange={(e) => {
                        if (e.target.value) setSelectedDate(e.target.value);
                      }}
                    />
                  </div>

                  <div className="day-actions">
                    {subjects.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setExtraModalOpen(true)}
                      >
                        <Plus size={15} /> Extra Class
                      </button>
                    )}

                    {!holiday && dayEntries.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleMarkAllPresent}
                      >
                        <Check size={15} /> Mark All Present
                      </button>
                    )}

                    {holiday ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleUndoHoliday}
                      >
                        Undo Not Working Day
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setHolidayModalOpen(true)}
                      >
                        <CalendarOff size={15} /> Mark Day Not Working
                      </button>
                    )}
                  </div>
                </div>

                {holiday && (
                  <div className="holiday-banner">
                    <div className="holiday-banner-info">
                      <div className="holiday-badge">
                        <CalendarOff size={18} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                          Not Working Day — {holiday.reason}
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-soft)' }}>
                          Classes on this date are excluded from your total held attendance.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleUndoHoliday}
                    >
                      Resume Working Day
                    </button>
                  </div>
                )}

                {subjects.length === 0 ? (
                  <div className="card empty-state">
                    <GraduationCap size={40} color="#4f46e5" />
                    <h2 style={{ margin: 0, fontSize: '1.25rem' }}>
                      Welcome to Your College Attendance Tracker
                    </h2>
                    <p style={{ margin: 0, color: 'var(--text-soft)', maxWidth: 480 }}>
                      Add your subjects and weekly timetable to start tracking Present, Absent, and Not Working Days with automatic {defaultTarget}% alerts.
                    </p>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          setEditingSubject(null);
                          setSubjectModalOpen(true);
                        }}
                      >
                        <Plus size={16} /> Add Your First Subject
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={handleLoadDemo}
                      >
                        <Sparkles size={16} /> Load Sample Timetable
                      </button>
                    </div>
                  </div>
                ) : dayEntries.length === 0 ? (
                  <div className="card empty-state">
                    <CalendarOff size={34} color="#64748b" />
                    <h3 style={{ margin: 0 }}>No Classes Scheduled</h3>
                    <p style={{ margin: 0, color: 'var(--text-soft)', maxWidth: 440 }}>
                      None of your subjects are scheduled for this day of the week. You can still log an extra class or mark this date as a Not Working Day.
                    </p>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setExtraModalOpen(true)}
                    >
                      <Plus size={15} /> Log Extra Class
                    </button>
                  </div>
                ) : (
                  <div className="day-list">
                    {dayEntries.map((entry) => {
                      const pct = entry.stats?.percentage;
                      return (
                        <div
                          key={`${entry.subjectId}-${entry.slotKey}`}
                          className="card class-row"
                        >
                          <div
                            className="class-accent"
                            style={{ backgroundColor: entry.subjectColor }}
                          />
                          <div className="class-meta">
                            <div className="class-title-line">
                              <h3 className="class-name">{entry.subjectName}</h3>
                              {entry.subjectCode && (
                                <span className="code-chip">{entry.subjectCode}</span>
                              )}
                              {entry.kind === 'extra' && (
                                <span className="extra-chip">Extra Class</span>
                              )}
                              {entry.units > 1 && (
                                <span className="code-chip">{entry.units} hrs</span>
                              )}
                            </div>
                            <div className="class-subline">
                              {entry.startTime && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  <Clock size={13} /> {entry.startTime}
                                </span>
                              )}
                              <span className="tabular">
                                Overall:{' '}
                                <strong>{pct === null ? '—' : `${pct}%`}</strong>
                                {entry.stats?.held > 0 &&
                                  ` (${entry.stats.present}/${entry.stats.held})`}
                              </span>
                              {entry.stats?.held > 0 && entry.stats.health === 'safe' && (
                                <span style={{ color: 'var(--emerald)', fontWeight: 600 }}>
                                  Can skip {entry.stats.canSkip}
                                </span>
                              )}
                              {entry.stats?.held > 0 &&
                                (entry.stats.health === 'warning' ||
                                  entry.stats.health === 'danger') &&
                                entry.stats.needToAttend > 0 && (
                                  <span style={{ color: 'var(--rose)', fontWeight: 600 }}>
                                    Need {entry.stats.needToAttend} more
                                  </span>
                                )}
                            </div>
                          </div>

                          <div className="status-pills">
                            <button
                              type="button"
                              className={`status-btn ${
                                entry.status === 'present' ? 'active-present' : ''
                              }`}
                              onClick={() => handleMarkStatus(entry, 'present')}
                            >
                              <Check size={15} /> Present
                            </button>
                            <button
                              type="button"
                              className={`status-btn ${
                                entry.status === 'absent' ? 'active-absent' : ''
                              }`}
                              onClick={() => handleMarkStatus(entry, 'absent')}
                            >
                              <X size={15} /> Absent
                            </button>
                            <button
                              type="button"
                              className={`status-btn ${
                                entry.status === 'not_working' ? 'active-not_working' : ''
                              }`}
                              onClick={() => handleMarkStatus(entry, 'not_working')}
                            >
                              <CalendarOff size={15} /> Not Working
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: SUBJECTS & ANALYTICS */}
            {activeTab === 'subjects' && (
              <div>
                <div className="kpi-grid">
                  <div className="card kpi-card">
                    <div className="kpi-label">Overall Attendance</div>
                    <div className="kpi-value tabular">
                      {overall?.percentage === null ? '—' : `${overall.percentage}%`}
                    </div>
                    <div className="kpi-sub">Target: {defaultTarget}% minimum</div>
                  </div>
                  <div className="card kpi-card">
                    <div className="kpi-label">Classes Attended / Held</div>
                    <div className="kpi-value tabular">
                      {overall ? `${overall.present} / ${overall.held}` : '0 / 0'}
                    </div>
                    <div className="kpi-sub">
                      {overall?.absent || 0} absent across all subjects
                    </div>
                  </div>
                  <div className="card kpi-card">
                    <div className="kpi-label">Subjects On Track</div>
                    <div className="kpi-value tabular">
                      {safeSubjectsCount} / {trackedSubjectsCount}
                    </div>
                    <div className="kpi-sub">Meeting target percentage</div>
                  </div>
                  <div className="card kpi-card">
                    <div className="kpi-label">Not Working Classes</div>
                    <div className="kpi-value tabular">{overall?.notWorking || 0}</div>
                    <div className="kpi-sub">Excluded from totals</div>
                  </div>
                </div>

                {subjects.length === 0 ? (
                  <div className="card empty-state">
                    <BookOpen size={36} color="#4f46e5" />
                    <h3 style={{ margin: 0 }}>No Subjects Added Yet</h3>
                    <p style={{ margin: 0, color: 'var(--text-soft)' }}>
                      Add your college subjects to customize your timetable and track attendance.
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setEditingSubject(null);
                        setSubjectModalOpen(true);
                      }}
                    >
                      <Plus size={16} /> Add Subject
                    </button>
                  </div>
                ) : (
                  <div className="subjects-grid">
                    {subjects.map((sub) => {
                      const st = sub.stats;
                      const barColor =
                        st.health === 'safe'
                          ? 'var(--emerald)'
                          : st.health === 'danger'
                          ? 'var(--rose)'
                          : st.health === 'neutral'
                          ? '#94a3b8'
                          : 'var(--amber)';

                      return (
                        <div key={sub.id} className="card subject-card">
                          <div className="subject-card-top">
                            <div className="subject-title-group">
                              <span
                                className="color-dot"
                                style={{ backgroundColor: sub.color }}
                              />
                              <div>
                                <h3 className="subject-name">{sub.name}</h3>
                                <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                                  {sub.code && <span className="code-chip">{sub.code}</span>}
                                  <span className="code-chip">{sub.credits} cr</span>
                                  <span className="code-chip">Target {sub.targetPercent}%</span>
                                  {sub.marks?.grade && (
                                    <span className="extra-chip">
                                      Grade {sub.marks.grade} ({sub.marks.totalMarks}/100)
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className={`pct-big tabular ${st.health}`}>
                              {st.percentage === null ? '—' : `${st.percentage}%`}
                            </div>
                          </div>

                          <div className="progress-track">
                            <div
                              className="progress-fill"
                              style={{
                                width: `${st.percentage === null ? 0 : Math.min(100, st.percentage)}%`,
                                backgroundColor: barColor,
                              }}
                            />
                          </div>

                          <div className="counts-row tabular">
                            <div className="count-box">
                              <div className="count-num" style={{ color: 'var(--emerald)' }}>
                                {st.present}
                              </div>
                              <div className="count-lbl">Present</div>
                            </div>
                            <div className="count-box">
                              <div className="count-num" style={{ color: 'var(--rose)' }}>
                                {st.absent}
                              </div>
                              <div className="count-lbl">Absent</div>
                            </div>
                            <div className="count-box">
                              <div className="count-num" style={{ color: '#475569' }}>
                                {st.notWorking}
                              </div>
                              <div className="count-lbl">Not Working</div>
                            </div>
                            <div className="count-box">
                              <div className="count-num">{st.held}</div>
                              <div className="count-lbl">Total Held</div>
                            </div>
                          </div>

                          <InsightMessage stats={st} />

                          <div className="schedule-chips">
                            {sub.slots.length === 0 ? (
                              <span className="schedule-chip">No weekly schedule set</span>
                            ) : (
                              sub.slots.map((sl) => (
                                <span key={sl.id} className="schedule-chip">
                                  {DAY_NAMES_SHORT[sl.dayOfWeek]}
                                  {sl.startTime ? ` ${sl.startTime}` : ''}
                                  {sl.weight > 1 ? ` (${sl.weight}h)` : ''}
                                </span>
                              ))
                            )}
                          </div>

                          <div className="subject-card-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setHistorySubject(sub)}
                            >
                              <History size={14} /> Log
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setEditingSubject(sub);
                                setSubjectModalOpen(true);
                              }}
                            >
                              <Pencil size={14} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: 'var(--rose)' }}
                              onClick={() => setDeletingSubject(sub)}
                            >
                              <Trash2 size={14} /> Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: WEEKLY TIMETABLE */}
            {activeTab === 'timetable' && (
              <TimetableView
                subjects={subjects}
                onEditSubject={(sub) => {
                  setEditingSubject(sub);
                  setSubjectModalOpen(true);
                }}
                onAddSubject={() => {
                  setEditingSubject(null);
                  setSubjectModalOpen(true);
                }}
              />
            )}

            {/* TAB 4: CALENDAR */}
            {activeTab === 'calendar' && (
              <CalendarView
                refreshToken={refreshToken}
                onSelectDate={(dateStr) => {
                  setSelectedDate(dateStr);
                  setActiveTab('today');
                }}
              />
            )}

            {/* TAB 5: STUDENT PROFILE & MARKS */}
            {activeTab === 'profile' && (
              <StudentProfileView
                profile={profile}
                semesters={semesters}
                cgpa={cgpa}
                currentSemesterGpa={currentSemesterGpa}
                overallAttendance={overall?.percentage}
                subjects={subjects}
                onRefresh={() => loadDashboard(selectedDate)}
                onAddSubject={() => {
                  setEditingSubject(null);
                  setSubjectModalOpen(true);
                }}
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'today' ? 'active' : ''}`}
          onClick={() => setActiveTab('today')}
        >
          <CheckCircle2 size={18} />
          <span>Today</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'subjects' ? 'active' : ''}`}
          onClick={() => setActiveTab('subjects')}
        >
          <BookOpen size={18} />
          <span>Subjects</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'timetable' ? 'active' : ''}`}
          onClick={() => setActiveTab('timetable')}
        >
          <LayoutGrid size={18} />
          <span>Timetable</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'calendar' ? 'active' : ''}`}
          onClick={() => setActiveTab('calendar')}
        >
          <CalendarIcon size={18} />
          <span>Calendar</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          <User size={18} />
          <span>Profile</span>
        </button>
      </nav>

      {/* Modals */}
      <SubjectModal
        isOpen={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        onSave={handleSaveSubject}
        initialSubject={editingSubject}
        defaultTargetPercent={defaultTarget}
      />

      <ExtraClassModal
        isOpen={extraModalOpen}
        onClose={() => setExtraModalOpen(false)}
        subjects={subjects}
        date={selectedDate}
        onSave={handleSaveExtraClass}
      />

      <HolidayModal
        isOpen={holidayModalOpen}
        onClose={() => setHolidayModalOpen(false)}
        date={selectedDate}
        onConfirm={handleMarkHoliday}
      />

      <ConfirmDeleteModal
        subject={deletingSubject}
        onClose={() => setDeletingSubject(null)}
        onConfirm={handleDeleteSubject}
      />

      <SubjectHistoryModal
        subject={historySubject}
        onClose={() => setHistorySubject(null)}
        onJumpToDate={(dateStr) => {
          setSelectedDate(dateStr);
          setActiveTab('today');
        }}
      />

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        defaultTargetPercent={defaultTarget}
        onSaved={() => loadDashboard(selectedDate)}
        onNotify={notify}
      />

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

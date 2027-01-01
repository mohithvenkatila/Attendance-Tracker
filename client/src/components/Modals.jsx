import React, { useEffect, useState } from 'react';
import { Download, Upload, X, CalendarOff, AlertTriangle } from 'lucide-react';
import { api } from '../api.js';

export function ExtraClassModal({ isOpen, onClose, subjects, date, onSave }) {
  const [subjectId, setSubjectId] = useState('');
  const [status, setStatus] = useState('present');
  const [units, setUnits] = useState(1);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && subjects.length > 0) {
      setSubjectId(String(subjects[0].id));
      setStatus('present');
      setUnits(1);
      setNote('Extra class');
    }
  }, [isOpen, subjects]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!subjectId) return;
    setSaving(true);
    try {
      await onSave({
        subjectId: Number(subjectId),
        date,
        slotKey: `extra-${Date.now()}`,
        status,
        units: Number(units) || 1,
        note: note.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Log Extra / Unscheduled Class</h2>
          <button type="button" className="btn btn-ghost icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-grid">
          <div>
            <label className="field-label" htmlFor="extra-sub">
              Subject
            </label>
            <select
              id="extra-sub"
              className="text-input"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.code ? `(${s.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="form-row-2">
            <div>
              <label className="field-label" htmlFor="extra-status">
                Status
              </label>
              <select
                id="extra-status"
                className="text-input"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="not_working">Not Working</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="extra-units">
                Periods / Hours
              </label>
              <select
                id="extra-units"
                className="text-input"
                value={units}
                onChange={(e) => setUnits(Number(e.target.value))}
              >
                <option value={1}>1 class</option>
                <option value={2}>2 classes</option>
                <option value={3}>3 classes</option>
              </select>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="extra-note">
              Note (optional)
            </label>
            <input
              id="extra-note"
              className="text-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Makeup lecture"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !subjectId}>
              {saving ? 'Saving...' : 'Log Class'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function HolidayModal({ isOpen, onClose, date, onConfirm }) {
  const [reason, setReason] = useState('College Holiday');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) setReason('College Holiday');
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirm(reason.trim() || 'Not Working Day');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarOff size={18} /> Mark Not Working Day
          </h2>
          <button type="button" className="btn btn-ghost icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-grid">
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            All scheduled classes on <strong>{date}</strong> will be marked as{' '}
            <strong>Not Working Day</strong> and excluded from your total held classes.
          </p>
          <div>
            <label className="field-label" htmlFor="hol-reason">
              Reason
            </label>
            <input
              id="hol-reason"
              className="text-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Public Holiday, Tech Fest, Weekend"
              autoFocus
            />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {['Public Holiday', 'College Fest', 'Exam Prep Break', 'Sunday / Weekend'].map((preset) => (
              <button
                key={preset}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setReason(preset)}
              >
                {preset}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Applying...' : 'Mark Not Working Day'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ConfirmDeleteModal({ subject, onClose, onConfirm }) {
  const [deleting, setDeleting] = useState(false);
  if (!subject) return null;

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onConfirm(subject.id);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--rose)' }}>
            <AlertTriangle size={18} /> Remove Subject
          </h2>
          <button type="button" className="btn btn-ghost icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <p style={{ margin: '0 0 18px', fontSize: '0.92rem', color: 'var(--text-muted)' }}>
          Are you sure you want to remove <strong>{subject.name}</strong>? This will also delete its timetable slots and attendance history.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Removing...' : 'Remove Subject'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SubjectHistoryModal({ subject, onClose, onJumpToDate }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!subject) return;
    setLoading(true);
    api
      .getSubjectRecords(subject.id)
      .then((res) => setRecords(res.records || []))
      .finally(() => setLoading(false));
  }, [subject]);

  if (!subject) return null;

  const badgeStyle = {
    present: { bg: 'var(--emerald-soft)', fg: 'var(--emerald)', label: 'Present' },
    absent: { bg: 'var(--rose-soft)', fg: 'var(--rose)', label: 'Absent' },
    not_working: { bg: 'var(--slate-soft)', fg: '#334155', label: 'Not Working' },
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{subject.name} — Attendance Log</h2>
            <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--text-soft)' }}>
              Click any record date to edit it on the Daily Tracker.
            </p>
          </div>
          <button type="button" className="btn btn-ghost icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <p style={{ color: 'var(--text-soft)' }}>Loading history...</p>
        ) : records.length === 0 ? (
          <p style={{ color: 'var(--text-soft)' }}>No attendance records logged for this subject yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {records.map((r) => {
              const st = badgeStyle[r.status] || badgeStyle.not_working;
              return (
                <div
                  key={r.id}
                  onClick={() => {
                    onJumpToDate(r.date);
                    onClose();
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    cursor: 'pointer',
                  }}
                >
                  <div>
                    <div className="tabular" style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      {r.date} {r.units > 1 ? `(${r.units} hrs)` : ''}
                    </div>
                    {r.note && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)' }}>{r.note}</div>
                    )}
                  </div>
                  <span
                    style={{
                      background: st.bg,
                      color: st.fg,
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      padding: '4px 10px',
                      borderRadius: 999,
                    }}
                  >
                    {st.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function SettingsModal({ isOpen, onClose, defaultTargetPercent, onSaved, onNotify }) {
  const [target, setTarget] = useState(defaultTargetPercent || 75);
  const [applyAll, setApplyAll] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTarget(defaultTargetPercent || 75);
      setApplyAll(false);
    }
  }, [isOpen, defaultTargetPercent]);

  if (!isOpen) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateSettings({
        defaultTargetPercent: Number(target) || 75,
        applyToAllSubjects: applyAll,
      });
      await onSaved();
      onNotify('Settings updated');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    const data = await api.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Backup exported as JSON');
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      await api.importBackup(json);
      await onSaved();
      onNotify('Backup imported successfully');
      onClose();
    } catch (err) {
      onNotify(`Import failed: ${err.message}`);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Settings &amp; Backup</h2>
          <button type="button" className="btn btn-ghost icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} className="form-grid">
          <div>
            <label className="field-label" htmlFor="global-target">
              Default College Minimum Attendance (%)
            </label>
            <input
              id="global-target"
              type="number"
              min={1}
              max={100}
              className="text-input tabular"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={applyAll}
              onChange={(e) => setApplyAll(e.target.checked)}
            />
            Apply {target}% requirement to all existing subjects
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>

        <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '18px 0' }} />

        <div className="form-grid">
          <span className="field-label" style={{ marginBottom: 0 }}>
            SQLite Data Backup (JSON)
          </span>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={handleExport}>
              <Download size={15} /> Export JSON
            </button>
            <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
              <Upload size={15} /> Import JSON
              <input
                type="file"
                accept="application/json"
                onChange={handleImport}
                style={{ display: 'none' }}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

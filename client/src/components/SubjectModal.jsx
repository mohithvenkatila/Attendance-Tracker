import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { DAY_NAMES_FULL, WEEKDAY_ORDER } from '../api.js';

const PALETTE = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
];

function buildDayMap(slots = []) {
  const map = {};
  for (const day of WEEKDAY_ORDER) {
    const existing = slots.find((s) => s.dayOfWeek === day);
    map[day] = existing
      ? { enabled: true, startTime: existing.startTime || '', weight: existing.weight || 1 }
      : { enabled: false, startTime: '', weight: 1 };
  }
  return map;
}

export function SubjectModal({ isOpen, onClose, onSave, initialSubject, defaultTargetPercent }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [credits, setCredits] = useState(3);
  const [color, setColor] = useState(PALETTE[0]);
  const [targetPercent, setTargetPercent] = useState(defaultTargetPercent || 75);
  const [dayMap, setDayMap] = useState(() => buildDayMap([]));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialSubject) {
      setName(initialSubject.name || '');
      setCode(initialSubject.code || '');
      setCredits(initialSubject.credits ?? 3);
      setColor(initialSubject.color || PALETTE[0]);
      setTargetPercent(initialSubject.targetPercent || defaultTargetPercent || 75);
      setDayMap(buildDayMap(initialSubject.slots || []));
    } else {
      setName('');
      setCode('');
      setCredits(3);
      setColor(PALETTE[Math.floor(Math.random() * PALETTE.length)]);
      setTargetPercent(defaultTargetPercent || 75);
      setDayMap(buildDayMap([]));
    }
    setError('');
  }, [isOpen, initialSubject, defaultTargetPercent]);

  if (!isOpen) return null;

  const toggleDay = (day) => {
    setDayMap((prev) => ({
      ...prev,
      [day]: { ...prev[day], enabled: !prev[day].enabled },
    }));
  };

  const updateDayField = (day, field, value) => {
    setDayMap((prev) => ({
      ...prev,
      [day]: { ...prev[day], [field]: value },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a subject name.');
      return;
    }

    const slots = WEEKDAY_ORDER.filter((d) => dayMap[d]?.enabled).map((d) => ({
      dayOfWeek: d,
      startTime: dayMap[d].startTime || '',
      weight: Number(dayMap[d].weight) || 1,
    }));

    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        code: code.trim(),
        credits: Number(credits) || 3,
        color,
        targetPercent: Number(targetPercent) || 75,
        slots,
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {initialSubject ? 'Edit Subject' : 'Add New Subject'}
          </h2>
          <button type="button" className="btn btn-ghost icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-grid">
          {error && (
            <div className="insight-box danger" role="alert">
              {error}
            </div>
          )}

          <div>
            <label className="field-label" htmlFor="sub-name">
              Subject Name *
            </label>
            <input
              id="sub-name"
              className="text-input"
              placeholder="e.g., Data Structures & Algorithms"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>

          <div className="form-row-3">
            <div>
              <label className="field-label" htmlFor="sub-code">
                Code (optional)
              </label>
              <input
                id="sub-code"
                className="text-input"
                placeholder="e.g., CS201"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="sub-credits">
                Credits
              </label>
              <input
                id="sub-credits"
                type="number"
                step="0.5"
                min={0.5}
                max={20}
                className="text-input tabular"
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="sub-target">
                Min Attendance (%)
              </label>
              <input
                id="sub-target"
                type="number"
                min={1}
                max={100}
                className="text-input tabular"
                value={targetPercent}
                onChange={(e) => setTargetPercent(e.target.value)}
              />
            </div>
          </div>

          <div>
            <span className="field-label">Color Tag</span>
            <div className="color-swatches">
              {PALETTE.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Select color ${swatch}`}
                  className={`swatch-btn ${color === swatch ? 'selected' : ''}`}
                  style={{ backgroundColor: swatch }}
                  onClick={() => setColor(swatch)}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="field-label">
              Weekly Timetable Schedule (auto-shows on Today&apos;s View)
            </span>
            <div className="slot-builder">
              {WEEKDAY_ORDER.map((day) => {
                const cfg = dayMap[day];
                return (
                  <div
                    key={day}
                    className={`slot-day-row ${cfg.enabled ? 'enabled' : ''}`}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 600, fontSize: '0.88rem' }}>
                      <input
                        type="checkbox"
                        checked={cfg.enabled}
                        onChange={() => toggleDay(day)}
                      />
                      {DAY_NAMES_FULL[day]}
                    </label>

                    <input
                      type="time"
                      className="text-input"
                      disabled={!cfg.enabled}
                      value={cfg.startTime}
                      onChange={(e) => updateDayField(day, 'startTime', e.target.value)}
                      title="Optional class start time"
                      style={{ padding: '6px 10px', fontSize: '0.83rem' }}
                    />

                    <select
                      className="text-input"
                      disabled={!cfg.enabled}
                      value={cfg.weight}
                      onChange={(e) => updateDayField(day, 'weight', Number(e.target.value))}
                      title="Number of class periods"
                      style={{ padding: '6px 8px', fontSize: '0.82rem' }}
                    >
                      <option value={1}>1 hr</option>
                      <option value={2}>2 hrs</option>
                      <option value={3}>3 hrs</option>
                      <option value={4}>4 hrs</option>
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : initialSubject ? 'Save Changes' : 'Add Subject'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

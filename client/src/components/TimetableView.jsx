import React from 'react';
import { Clock, Plus } from 'lucide-react';
import { DAY_NAMES_FULL, WEEKDAY_ORDER } from '../api.js';

export function TimetableView({ subjects, onEditSubject, onAddSubject }) {
  const todayDow = new Date().getDay();

  const slotsByDay = new Map();
  for (const d of WEEKDAY_ORDER) {
    slotsByDay.set(d, []);
  }

  for (const sub of subjects) {
    for (const sl of sub.slots || []) {
      const list = slotsByDay.get(sl.dayOfWeek);
      if (list) {
        list.push({
          ...sl,
          subject: sub,
        });
      }
    }
  }

  for (const list of slotsByDay.values()) {
    list.sort((a, b) => {
      if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime);
      if (a.startTime) return -1;
      if (b.startTime) return 1;
      return a.subject.name.localeCompare(b.subject.name);
    });
  }

  if (subjects.length === 0) {
    return (
      <div className="card empty-state">
        <h3 style={{ margin: 0 }}>Your Weekly Timetable is Empty</h3>
        <p style={{ margin: 0, color: 'var(--text-soft)', maxWidth: 420 }}>
          Add your college subjects and select which days they meet to see your full weekly timetable here.
        </p>
        <button type="button" className="btn btn-primary" onClick={onAddSubject}>
          <Plus size={16} /> Add First Subject
        </button>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Weekly Timetable</h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: 'var(--text-soft)' }}>
            Click any class card to edit its schedule or target attendance.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onAddSubject}>
          <Plus size={15} /> Add Subject
        </button>
      </div>

      <div className="timetable-grid">
        {WEEKDAY_ORDER.map((day) => {
          const items = slotsByDay.get(day) || [];
          const isToday = day === todayDow;
          return (
            <div key={day} className={`card tt-col ${isToday ? 'today-col' : ''}`}>
              <div className="tt-day-header">
                <span>{DAY_NAMES_FULL[day]}</span>
                {isToday && (
                  <span className="extra-chip" style={{ fontSize: '0.68rem' }}>
                    Today
                  </span>
                )}
              </div>

              {items.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-soft)', padding: '12px 0' }}>
                  No classes
                </div>
              ) : (
                items.map((item) => {
                  const pct = item.subject.stats?.percentage;
                  return (
                    <div
                      key={item.id}
                      className="tt-slot-card"
                      style={{ borderLeftColor: item.subject.color }}
                      onClick={() => onEditSubject(item.subject)}
                    >
                      <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 4 }}>
                        {item.subject.name}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontSize: '0.74rem', color: 'var(--text-soft)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Clock size={12} />
                          {item.startTime || 'Scheduled'}
                          {item.weight > 1 ? ` · ${item.weight}h` : ''}
                        </span>
                        <span className="tabular" style={{ fontWeight: 700, color: 'var(--text-muted)' }}>
                          {pct === null ? '—' : `${pct}%`}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api, getTodayStr } from '../api.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function CalendarView({ onSelectDate, refreshToken }) {
  const todayStr = getTodayStr();
  const [month, setMonth] = useState(() => todayStr.slice(0, 7));
  const [daysData, setDaysData] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getCalendar(month)
      .then((res) => {
        if (active) setDaysData(res.days || {});
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [month, refreshToken]);

  const [yearNum, monthNum] = month.split('-').map(Number);
  const firstDayUtc = new Date(Date.UTC(yearNum, monthNum - 1, 1));
  const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const leadingEmpty = (firstDayUtc.getUTCDay() + 6) % 7;

  const shiftMonth = (delta) => {
    const dt = new Date(Date.UTC(yearNum, monthNum - 1 + delta, 1));
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    setMonth(`${y}-${m}`);
  };

  const monthLabel = firstDayUtc.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const cells = [];
  for (let i = 0; i < leadingEmpty; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div>
      <div className="card cal-header">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{monthLabel}</h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: 'var(--text-soft)' }}>
            Click any date to view or update attendance &amp; Not Working Days.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => shiftMonth(-1)}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setMonth(todayStr.slice(0, 7))}
          >
            This Month
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => shiftMonth(1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {loading && (
        <div style={{ fontSize: '0.82rem', color: 'var(--text-soft)', marginBottom: 8 }}>
          Updating calendar...
        </div>
      )}

      <div className="cal-grid">
        {WEEKDAYS.map((w) => (
          <div key={w} className="cal-weekday">
            {w}
          </div>
        ))}

        {cells.map((dayNum, idx) => {
          if (dayNum === null) {
            return <div key={`empty-${idx}`} className="cal-cell empty" />;
          }
          const dateStr = `${month}-${String(dayNum).padStart(2, '0')}`;
          const info = daysData[dateStr];
          const isToday = dateStr === todayStr;

          return (
            <button
              key={dateStr}
              type="button"
              className={`cal-cell ${isToday ? 'is-today' : ''} ${
                info?.isHoliday ? 'is-holiday' : ''
              }`}
              onClick={() => onSelectDate(dateStr)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <span className="tabular" style={{ fontWeight: isToday ? 800 : 600, fontSize: '0.88rem', color: isToday ? 'var(--primary)' : 'var(--text)' }}>
                  {dayNum}
                </span>
                {info?.isHoliday && (
                  <span className="cal-tag nw" title={info.holidayReason || 'Not Working Day'}>
                    Off
                  </span>
                )}
              </div>

              <div className="cal-dots">
                {info?.presentCount > 0 && (
                  <span className="cal-tag p">{info.presentCount} P</span>
                )}
                {info?.absentCount > 0 && (
                  <span className="cal-tag a">{info.absentCount} A</span>
                )}
                {!info?.isHoliday && info?.notWorkingCount > 0 && (
                  <span className="cal-tag nw">{info.notWorkingCount} NW</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

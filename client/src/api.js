async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getDashboard: (date) => request(`/api/dashboard?date=${encodeURIComponent(date)}`),
  getSubjects: () => request('/api/subjects'),
  createSubject: (payload) =>
    request('/api/subjects', { method: 'POST', body: JSON.stringify(payload) }),
  updateSubject: (id, payload) =>
    request(`/api/subjects/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  updateSubjectMarks: (id, payload) =>
    request(`/api/subjects/${id}/marks`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteSubject: (id) => request(`/api/subjects/${id}`, { method: 'DELETE' }),
  getSubjectRecords: (id) => request(`/api/subjects/${id}/records`),
  markAttendance: (payload) =>
    request('/api/attendance', { method: 'POST', body: JSON.stringify(payload) }),
  markBulkAttendance: (payload) =>
    request('/api/attendance/bulk', { method: 'POST', body: JSON.stringify(payload) }),
  markHoliday: (payload) =>
    request('/api/holidays', { method: 'POST', body: JSON.stringify(payload) }),
  removeHoliday: (date) => request(`/api/holidays/${encodeURIComponent(date)}`, { method: 'DELETE' }),
  getCalendar: (month) => request(`/api/calendar?month=${encodeURIComponent(month)}`),
  updateSettings: (payload) =>
    request('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  getProfile: () => request('/api/profile'),
  updateProfile: (payload) =>
    request('/api/profile', { method: 'PUT', body: JSON.stringify(payload) }),
  addSemester: (payload) =>
    request('/api/semesters', { method: 'POST', body: JSON.stringify(payload) }),
  deleteSemester: (id) => request(`/api/semesters/${id}`, { method: 'DELETE' }),
  restartSemester: (payload) =>
    request('/api/semester/restart', { method: 'POST', body: JSON.stringify(payload) }),
  getNetworkInfo: () => request('/api/network-info'),
  exportBackup: () => request('/api/export'),
  importBackup: (payload) =>
    request('/api/import', { method: 'POST', body: JSON.stringify(payload) }),
  loadDemo: () => request('/api/demo', { method: 'POST' }),
};

export const DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_NAMES_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateStr(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatReadableDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

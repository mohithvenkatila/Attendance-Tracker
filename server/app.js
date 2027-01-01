import os from 'node:os';
import {
  computeAttendanceStats,
  computeCgpa,
  computeSemesterGpa,
  computeSubjectMarks,
  getDayOfWeek,
  getTodayLocalStr,
  isValidDateStr,
} from './stats.js';

const VALID_STATUSES = new Set(['present', 'absent', 'not_working']);

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function runInTransaction(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

function getDefaultTargetPercent(db) {
  const row = db
    .prepare(`SELECT value FROM settings WHERE key = 'default_target_percent'`)
    .get();
  const parsed = Number(row?.value);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 100 ? parsed : 75;
}

function parseOptionalScore(val, max) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return Math.round(Math.max(0, Math.min(max, num)) * 100) / 100;
}

function parseCredits(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 3;
  return Math.round(Math.max(0.5, Math.min(20, num)) * 10) / 10;
}

function getStudentProfileRow(db) {
  const row = db.prepare(`SELECT * FROM student_profile WHERE id = 1`).get();
  return {
    name: row?.name || '',
    rollNumber: row?.roll_number || '',
    college: row?.college || '',
    branch: row?.branch || '',
    currentSemester: row?.current_semester || 'Semester 1',
    academicYear: row?.academic_year || '',
    email: row?.email || '',
    updatedAt: row?.updated_at || null,
  };
}

function getSemesterHistory(db) {
  const rows = db
    .prepare(
      `SELECT id, semester_name, academic_year, gpa, total_credits, overall_attendance, subjects_snapshot, completed_at
       FROM semester_history
       ORDER BY id ASC`
    )
    .all();

  return rows.map((r) => {
    let subjectsSnapshot = [];
    try {
      subjectsSnapshot = JSON.parse(r.subjects_snapshot || '[]');
    } catch {
      subjectsSnapshot = [];
    }
    return {
      id: r.id,
      semesterName: r.semester_name,
      academicYear: r.academic_year,
      gpa: Number(r.gpa),
      totalCredits: Number(r.total_credits || 0),
      overallAttendance: r.overall_attendance === null ? null : Number(r.overall_attendance),
      subjectsSnapshot,
      completedAt: r.completed_at,
    };
  });
}

function getAllSubjectsWithStats(db) {
  const subjects = db
    .prepare(
      `SELECT id, name, code, color, target_percent, credits, internal1, internal2, external_marks, external_is_expected, created_at
       FROM subjects
       ORDER BY id ASC`
    )
    .all();

  const slots = db
    .prepare(
      `SELECT id, subject_id, day_of_week, start_time, weight
       FROM timetable_slots
       ORDER BY day_of_week ASC, start_time ASC, id ASC`
    )
    .all();

  const aggRows = db
    .prepare(
      `SELECT
         subject_id,
         SUM(CASE WHEN status = 'present' THEN units ELSE 0 END) AS present_units,
         SUM(CASE WHEN status = 'absent' THEN units ELSE 0 END) AS absent_units,
         SUM(CASE WHEN status = 'not_working' THEN units ELSE 0 END) AS not_working_units
       FROM attendance_records
       GROUP BY subject_id`
    )
    .all();

  const slotsBySubject = new Map();
  for (const s of slots) {
    if (!slotsBySubject.has(s.subject_id)) slotsBySubject.set(s.subject_id, []);
    slotsBySubject.get(s.subject_id).push({
      id: s.id,
      subjectId: s.subject_id,
      dayOfWeek: s.day_of_week,
      startTime: s.start_time,
      weight: s.weight,
    });
  }

  const aggBySubject = new Map();
  for (const r of aggRows) {
    aggBySubject.set(r.subject_id, {
      present: Number(r.present_units || 0),
      absent: Number(r.absent_units || 0),
      notWorking: Number(r.not_working_units || 0),
    });
  }

  let totalPresent = 0;
  let totalAbsent = 0;
  let totalNotWorking = 0;

  const enriched = subjects.map((sub) => {
    const counts = aggBySubject.get(sub.id) || { present: 0, absent: 0, notWorking: 0 };
    totalPresent += counts.present;
    totalAbsent += counts.absent;
    totalNotWorking += counts.notWorking;

    const credits = Number(sub.credits ?? 3);
    const marks = computeSubjectMarks({
      internal1: sub.internal1,
      internal2: sub.internal2,
      externalMarks: sub.external_marks,
      externalIsExpected: sub.external_is_expected !== 0,
      credits,
    });

    return {
      id: sub.id,
      name: sub.name,
      code: sub.code,
      color: sub.color,
      targetPercent: sub.target_percent,
      credits,
      createdAt: sub.created_at,
      slots: slotsBySubject.get(sub.id) || [],
      stats: computeAttendanceStats({
        present: counts.present,
        absent: counts.absent,
        notWorking: counts.notWorking,
        targetPercent: sub.target_percent,
      }),
      marks,
    };
  });

  const defaultTarget = getDefaultTargetPercent(db);
  const overall = computeAttendanceStats({
    present: totalPresent,
    absent: totalAbsent,
    notWorking: totalNotWorking,
    targetPercent: defaultTarget,
  });

  const currentSemesterGpa = computeSemesterGpa(enriched);

  return {
    subjects: enriched,
    overall,
    defaultTargetPercent: defaultTarget,
    currentSemesterGpa,
  };
}

function getDayDetails(db, dateStr, subjects) {
  const dayOfWeek = getDayOfWeek(dateStr);
  const holidayRow = db
    .prepare(`SELECT date, reason FROM day_holidays WHERE date = ?`)
    .get(dateStr);

  const records = db
    .prepare(
      `SELECT id, subject_id, date, slot_key, status, units, note, updated_at
       FROM attendance_records
       WHERE date = ?
       ORDER BY id ASC`
    )
    .all(dateStr);

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const recordByKey = new Map();
  for (const r of records) {
    recordByKey.set(`${r.subject_id}::${r.slot_key}`, r);
  }

  const dayEntries = [];
  const consumedKeys = new Set();

  for (const sub of subjects) {
    const daySlots = sub.slots.filter((sl) => sl.dayOfWeek === dayOfWeek);
    for (const slot of daySlots) {
      const slotKey = `slot-${slot.id}`;
      const lookup = `${sub.id}::${slotKey}`;
      const rec = recordByKey.get(lookup);
      consumedKeys.add(lookup);
      dayEntries.push({
        kind: 'scheduled',
        subjectId: sub.id,
        subjectName: sub.name,
        subjectCode: sub.code,
        subjectColor: sub.color,
        targetPercent: sub.targetPercent,
        slotId: slot.id,
        slotKey,
        startTime: slot.startTime,
        units: rec ? rec.units : slot.weight,
        status: rec ? rec.status : holidayRow ? 'not_working' : null,
        note: rec ? rec.note : holidayRow ? holidayRow.reason : '',
        stats: sub.stats,
      });
    }
  }

  dayEntries.sort((a, b) => {
    if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime);
    if (a.startTime) return -1;
    if (b.startTime) return 1;
    return a.subjectName.localeCompare(b.subjectName);
  });

  for (const rec of records) {
    const lookup = `${rec.subject_id}::${rec.slot_key}`;
    if (consumedKeys.has(lookup)) continue;
    const sub = subjectMap.get(rec.subject_id);
    if (!sub) continue;
    dayEntries.push({
      kind: rec.slot_key.startsWith('extra-') ? 'extra' : 'historical',
      subjectId: sub.id,
      subjectName: sub.name,
      subjectCode: sub.code,
      subjectColor: sub.color,
      targetPercent: sub.targetPercent,
      slotId: null,
      slotKey: rec.slot_key,
      startTime: '',
      units: rec.units,
      status: rec.status,
      note: rec.note,
      stats: sub.stats,
    });
  }

  return {
    date: dateStr,
    dayOfWeek,
    holiday: holidayRow ? { date: holidayRow.date, reason: holidayRow.reason } : null,
    dayEntries,
  };
}

function normalizeSlots(rawSlots) {
  if (!Array.isArray(rawSlots)) return [];
  const cleaned = [];
  for (const s of rawSlots) {
    const dayOfWeek = Number(s.dayOfWeek);
    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) continue;
    const startTime = typeof s.startTime === 'string' ? s.startTime.trim().slice(0, 16) : '';
    const weight = Math.max(1, Math.min(10, Math.round(Number(s.weight) || 1)));
    cleaned.push({ dayOfWeek, startTime, weight });
  }
  return cleaned;
}

function getLanUrls(port) {
  const nets = os.networkInterfaces();
  const urls = [];
  for (const ifaceList of Object.values(nets)) {
    if (!ifaceList) continue;
    for (const iface of ifaceList) {
      if (iface.family === 'IPv4' && !iface.internal) {
        urls.push(`http://${iface.address}:${port}`);
      }
    }
  }
  return urls;
}

export function createApiHandler(db, options = {}) {
  const serverPort = options.port || Number(process.env.PORT) || 3001;

  return async function handleApi(req, res) {
    const urlObj = new URL(req.url, 'http://localhost');
    const pathname = urlObj.pathname;
    const method = req.method || 'GET';

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return true;
    }

    if (!pathname.startsWith('/api')) {
      return false;
    }

    try {
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { ok: true });
        return true;
      }

      if (method === 'GET' && pathname === '/api/network-info') {
        const lanUrls = getLanUrls(serverPort);
        sendJson(res, 200, {
          port: serverPort,
          lanUrls,
          localUrl: `http://localhost:${serverPort}`,
        });
        return true;
      }

      if (method === 'GET' && pathname === '/api/dashboard') {
        const dateParam = urlObj.searchParams.get('date') || getTodayLocalStr();
        if (!isValidDateStr(dateParam)) {
          sendJson(res, 400, { error: 'Invalid date format. Use YYYY-MM-DD.' });
          return true;
        }
        const { subjects, overall, defaultTargetPercent, currentSemesterGpa } =
          getAllSubjectsWithStats(db);
        const day = getDayDetails(db, dateParam, subjects);
        const profile = getStudentProfileRow(db);
        const semesters = getSemesterHistory(db);
        const cgpa = computeCgpa(semesters);

        sendJson(res, 200, {
          ...day,
          settings: { defaultTargetPercent },
          profile,
          semesters,
          cgpa,
          currentSemesterGpa,
          subjects,
          overall,
        });
        return true;
      }

      if (method === 'GET' && pathname === '/api/subjects') {
        const data = getAllSubjectsWithStats(db);
        sendJson(res, 200, data);
        return true;
      }

      if (method === 'POST' && pathname === '/api/subjects') {
        const body = await parseJsonBody(req);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name) {
          sendJson(res, 400, { error: 'Subject name is required.' });
          return true;
        }
        const code = typeof body.code === 'string' ? body.code.trim().slice(0, 24) : '';
        const color =
          typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color.trim())
            ? body.color.trim()
            : '#6366f1';
        const defaultTarget = getDefaultTargetPercent(db);
        const targetPercent = Math.max(
          1,
          Math.min(100, Math.round(Number(body.targetPercent) || defaultTarget))
        );
        const credits = parseCredits(body.credits);
        const internal1 = parseOptionalScore(body.internal1, 30);
        const internal2 = parseOptionalScore(body.internal2, 30);
        const externalMarks = parseOptionalScore(body.externalMarks, 70);
        const externalIsExpected = body.externalIsExpected === false ? 0 : 1;
        const slots = normalizeSlots(body.slots);
        const now = new Date().toISOString();

        const newId = runInTransaction(db, () => {
          const info = db
            .prepare(
              `INSERT INTO subjects (name, code, color, target_percent, credits, internal1, internal2, external_marks, external_is_expected, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              name,
              code,
              color,
              targetPercent,
              credits,
              internal1,
              internal2,
              externalMarks,
              externalIsExpected,
              now
            );
          const id = Number(info.lastInsertRowid);
          const insertSlot = db.prepare(
            `INSERT INTO timetable_slots (subject_id, day_of_week, start_time, weight)
             VALUES (?, ?, ?, ?)`
          );
          for (const sl of slots) {
            insertSlot.run(id, sl.dayOfWeek, sl.startTime, sl.weight);
          }
          return id;
        });

        const { subjects } = getAllSubjectsWithStats(db);
        const created = subjects.find((s) => s.id === newId);
        sendJson(res, 201, { subject: created });
        return true;
      }

      const subjectMarksMatch = /^\/api\/subjects\/(\d+)\/marks$/.exec(pathname);
      if (method === 'PATCH' && subjectMarksMatch) {
        const subjectId = Number(subjectMarksMatch[1]);
        const existing = db.prepare(`SELECT * FROM subjects WHERE id = ?`).get(subjectId);
        if (!existing) {
          sendJson(res, 404, { error: 'Subject not found.' });
          return true;
        }
        const body = await parseJsonBody(req);
        const credits =
          body.credits !== undefined ? parseCredits(body.credits) : Number(existing.credits ?? 3);
        const internal1 =
          body.internal1 !== undefined
            ? parseOptionalScore(body.internal1, 30)
            : existing.internal1;
        const internal2 =
          body.internal2 !== undefined
            ? parseOptionalScore(body.internal2, 30)
            : existing.internal2;
        const externalMarks =
          body.externalMarks !== undefined
            ? parseOptionalScore(body.externalMarks, 70)
            : existing.external_marks;
        const externalIsExpected =
          body.externalIsExpected !== undefined
            ? body.externalIsExpected
              ? 1
              : 0
            : existing.external_is_expected;

        db.prepare(
          `UPDATE subjects
           SET credits = ?, internal1 = ?, internal2 = ?, external_marks = ?, external_is_expected = ?
           WHERE id = ?`
        ).run(credits, internal1, internal2, externalMarks, externalIsExpected, subjectId);

        const { subjects, currentSemesterGpa } = getAllSubjectsWithStats(db);
        sendJson(res, 200, {
          subject: subjects.find((s) => s.id === subjectId),
          currentSemesterGpa,
        });
        return true;
      }

      const subjectMatch = /^\/api\/subjects\/(\d+)$/.exec(pathname);
      if (subjectMatch) {
        const subjectId = Number(subjectMatch[1]);
        const existing = db.prepare(`SELECT * FROM subjects WHERE id = ?`).get(subjectId);
        if (!existing) {
          sendJson(res, 404, { error: 'Subject not found.' });
          return true;
        }

        if (method === 'PUT') {
          const body = await parseJsonBody(req);
          const name = typeof body.name === 'string' ? body.name.trim() : '';
          if (!name) {
            sendJson(res, 400, { error: 'Subject name is required.' });
            return true;
          }
          const code = typeof body.code === 'string' ? body.code.trim().slice(0, 24) : '';
          const color =
            typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color.trim())
              ? body.color.trim()
              : '#6366f1';
          const defaultTarget = getDefaultTargetPercent(db);
          const targetPercent = Math.max(
            1,
            Math.min(100, Math.round(Number(body.targetPercent) || defaultTarget))
          );
          const credits =
            body.credits !== undefined ? parseCredits(body.credits) : Number(existing.credits ?? 3);
          const internal1 =
            body.internal1 !== undefined
              ? parseOptionalScore(body.internal1, 30)
              : existing.internal1;
          const internal2 =
            body.internal2 !== undefined
              ? parseOptionalScore(body.internal2, 30)
              : existing.internal2;
          const externalMarks =
            body.externalMarks !== undefined
              ? parseOptionalScore(body.externalMarks, 70)
              : existing.external_marks;
          const externalIsExpected =
            body.externalIsExpected !== undefined
              ? body.externalIsExpected
                ? 1
                : 0
              : existing.external_is_expected;

          runInTransaction(db, () => {
            db.prepare(
              `UPDATE subjects
               SET name = ?, code = ?, color = ?, target_percent = ?, credits = ?,
                   internal1 = ?, internal2 = ?, external_marks = ?, external_is_expected = ?
               WHERE id = ?`
            ).run(
              name,
              code,
              color,
              targetPercent,
              credits,
              internal1,
              internal2,
              externalMarks,
              externalIsExpected,
              subjectId
            );

            if (Array.isArray(body.slots)) {
              const slots = normalizeSlots(body.slots);
              const oldSlots = db
                .prepare(
                  `SELECT id, day_of_week, start_time, weight FROM timetable_slots WHERE subject_id = ?`
                )
                .all(subjectId);

              const usedOldIds = new Set();
              const updateSlot = db.prepare(
                `UPDATE timetable_slots SET day_of_week = ?, start_time = ?, weight = ? WHERE id = ?`
              );
              const insertSlot = db.prepare(
                `INSERT INTO timetable_slots (subject_id, day_of_week, start_time, weight) VALUES (?, ?, ?, ?)`
              );

              for (const sl of slots) {
                const matchOld = oldSlots.find(
                  (o) => !usedOldIds.has(o.id) && o.day_of_week === sl.dayOfWeek
                );
                if (matchOld) {
                  usedOldIds.add(matchOld.id);
                  updateSlot.run(sl.dayOfWeek, sl.startTime, sl.weight, matchOld.id);
                } else {
                  insertSlot.run(subjectId, sl.dayOfWeek, sl.startTime, sl.weight);
                }
              }

              for (const old of oldSlots) {
                if (!usedOldIds.has(old.id)) {
                  db.prepare(`DELETE FROM timetable_slots WHERE id = ?`).run(old.id);
                }
              }
            }
          });

          const { subjects } = getAllSubjectsWithStats(db);
          sendJson(res, 200, { subject: subjects.find((s) => s.id === subjectId) });
          return true;
        }

        if (method === 'DELETE') {
          db.prepare(`DELETE FROM subjects WHERE id = ?`).run(subjectId);
          sendJson(res, 200, { deleted: true, id: subjectId });
          return true;
        }
      }

      const subjectRecordsMatch = /^\/api\/subjects\/(\d+)\/records$/.exec(pathname);
      if (method === 'GET' && subjectRecordsMatch) {
        const subjectId = Number(subjectRecordsMatch[1]);
        const subject = db
          .prepare(`SELECT id, name, code, color FROM subjects WHERE id = ?`)
          .get(subjectId);
        if (!subject) {
          sendJson(res, 404, { error: 'Subject not found.' });
          return true;
        }
        const records = db
          .prepare(
            `SELECT id, subject_id, date, slot_key, status, units, note, updated_at
             FROM attendance_records
             WHERE subject_id = ?
             ORDER BY date DESC, id DESC`
          )
          .all(subjectId);
        sendJson(res, 200, { subject, records });
        return true;
      }

      // Student Profile & Semester History
      if (method === 'GET' && pathname === '/api/profile') {
        const profile = getStudentProfileRow(db);
        const semesters = getSemesterHistory(db);
        const cgpa = computeCgpa(semesters);
        const { subjects, currentSemesterGpa, overall } = getAllSubjectsWithStats(db);
        sendJson(res, 200, {
          profile,
          semesters,
          cgpa,
          currentSemesterGpa,
          overallAttendance: overall.percentage,
          subjectCount: subjects.length,
        });
        return true;
      }

      if (method === 'PUT' && pathname === '/api/profile') {
        const body = await parseJsonBody(req);
        const now = new Date().toISOString();
        const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
        const rollNumber =
          typeof body.rollNumber === 'string' ? body.rollNumber.trim().slice(0, 40) : '';
        const college = typeof body.college === 'string' ? body.college.trim().slice(0, 140) : '';
        const branch = typeof body.branch === 'string' ? body.branch.trim().slice(0, 100) : '';
        const currentSemester =
          typeof body.currentSemester === 'string' && body.currentSemester.trim()
            ? body.currentSemester.trim().slice(0, 40)
            : 'Semester 1';
        const academicYear =
          typeof body.academicYear === 'string' ? body.academicYear.trim().slice(0, 30) : '';
        const email = typeof body.email === 'string' ? body.email.trim().slice(0, 120) : '';

        db.prepare(
          `INSERT INTO student_profile (id, name, roll_number, college, branch, current_semester, academic_year, email, updated_at)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             roll_number = excluded.roll_number,
             college = excluded.college,
             branch = excluded.branch,
             current_semester = excluded.current_semester,
             academic_year = excluded.academic_year,
             email = excluded.email,
             updated_at = excluded.updated_at`
        ).run(name, rollNumber, college, branch, currentSemester, academicYear, email, now);

        sendJson(res, 200, { profile: getStudentProfileRow(db) });
        return true;
      }

      if (method === 'POST' && pathname === '/api/semesters') {
        const body = await parseJsonBody(req);
        const semesterName =
          typeof body.semesterName === 'string' ? body.semesterName.trim().slice(0, 50) : '';
        const gpa = Number(body.gpa);
        if (!semesterName || !Number.isFinite(gpa) || gpa < 0 || gpa > 10) {
          sendJson(res, 400, {
            error: 'Semester name and valid GPA (0.00 - 10.00) are required.',
          });
          return true;
        }
        const academicYear =
          typeof body.academicYear === 'string' ? body.academicYear.trim().slice(0, 30) : '';
        const totalCredits = Math.max(0, Math.round((Number(body.totalCredits) || 0) * 10) / 10);
        const overallAttendance =
          body.overallAttendance !== undefined &&
          body.overallAttendance !== null &&
          body.overallAttendance !== ''
            ? Math.max(0, Math.min(100, Number(body.overallAttendance)))
            : null;
        const completedAt = new Date().toISOString();

        const info = db
          .prepare(
            `INSERT INTO semester_history (semester_name, academic_year, gpa, total_credits, overall_attendance, subjects_snapshot, completed_at)
             VALUES (?, ?, ?, ?, ?, '[]', ?)`
          )
          .run(
            semesterName,
            academicYear,
            Math.round(gpa * 100) / 100,
            totalCredits,
            overallAttendance,
            completedAt
          );

        const semesters = getSemesterHistory(db);
        sendJson(res, 201, {
          id: Number(info.lastInsertRowid),
          semesters,
          cgpa: computeCgpa(semesters),
        });
        return true;
      }

      const semDeleteMatch = /^\/api\/semesters\/(\d+)$/.exec(pathname);
      if (method === 'DELETE' && semDeleteMatch) {
        const id = Number(semDeleteMatch[1]);
        db.prepare(`DELETE FROM semester_history WHERE id = ?`).run(id);
        const semesters = getSemesterHistory(db);
        sendJson(res, 200, { deleted: true, semesters, cgpa: computeCgpa(semesters) });
        return true;
      }

      if (method === 'POST' && pathname === '/api/semester/restart') {
        const body = await parseJsonBody(req);
        const archiveCurrent = Boolean(body.archiveCurrent);
        const profile = getStudentProfileRow(db);
        const semesterName =
          typeof body.semesterName === 'string' && body.semesterName.trim()
            ? body.semesterName.trim().slice(0, 50)
            : profile.currentSemester || 'Completed Semester';
        const nextSemesterName =
          typeof body.nextSemesterName === 'string' && body.nextSemesterName.trim()
            ? body.nextSemesterName.trim().slice(0, 50)
            : '';
        const academicYear =
          typeof body.academicYear === 'string'
            ? body.academicYear.trim().slice(0, 30)
            : profile.academicYear;

        const { subjects, overall, currentSemesterGpa } = getAllSubjectsWithStats(db);
        const now = new Date().toISOString();

        if (archiveCurrent && currentSemesterGpa.gpa === null) {
          sendJson(res, 400, {
            error:
              'Cannot archive GPA: enter internal and external marks for at least one subject first, or restart without archiving.',
          });
          return true;
        }

        runInTransaction(db, () => {
          if (archiveCurrent && currentSemesterGpa.gpa !== null) {
            const snapshot = subjects.map((s) => ({
              name: s.name,
              code: s.code,
              credits: s.credits,
              finalInternal: s.marks.finalInternal,
              externalMarks: s.marks.externalMarks,
              totalMarks: s.marks.totalMarks,
              grade: s.marks.grade,
              attendancePercentage: s.stats.percentage,
            }));

            db.prepare(
              `INSERT INTO semester_history (semester_name, academic_year, gpa, total_credits, overall_attendance, subjects_snapshot, completed_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`
            ).run(
              semesterName,
              academicYear,
              currentSemesterGpa.gpa,
              currentSemesterGpa.gradedCredits,
              overall.percentage,
              JSON.stringify(snapshot),
              now
            );
          }

          db.exec(`
            DELETE FROM attendance_records;
            DELETE FROM timetable_slots;
            DELETE FROM day_holidays;
            DELETE FROM subjects;
          `);

          if (nextSemesterName) {
            db.prepare(
              `UPDATE student_profile SET current_semester = ?, updated_at = ? WHERE id = 1`
            ).run(nextSemesterName, now);
          }
        });

        const semesters = getSemesterHistory(db);
        sendJson(res, 200, {
          ok: true,
          archived: archiveCurrent,
          profile: getStudentProfileRow(db),
          semesters,
          cgpa: computeCgpa(semesters),
        });
        return true;
      }

      if (method === 'POST' && pathname === '/api/attendance') {
        const body = await parseJsonBody(req);
        const subjectId = Number(body.subjectId);
        const date = typeof body.date === 'string' ? body.date.trim() : '';
        const slotKey =
          typeof body.slotKey === 'string' && body.slotKey.trim()
            ? body.slotKey.trim().slice(0, 64)
            : 'default';
        const status = body.status;
        const units = Math.max(1, Math.min(10, Math.round(Number(body.units) || 1)));
        const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';

        if (!Number.isInteger(subjectId) || !isValidDateStr(date)) {
          sendJson(res, 400, { error: 'Valid subjectId and date (YYYY-MM-DD) are required.' });
          return true;
        }

        const sub = db.prepare(`SELECT id FROM subjects WHERE id = ?`).get(subjectId);
        if (!sub) {
          sendJson(res, 404, { error: 'Subject not found.' });
          return true;
        }

        if (status === null || status === 'unmarked' || status === '') {
          db.prepare(
            `DELETE FROM attendance_records WHERE subject_id = ? AND date = ? AND slot_key = ?`
          ).run(subjectId, date, slotKey);
          sendJson(res, 200, { cleared: true });
          return true;
        }

        if (!VALID_STATUSES.has(status)) {
          sendJson(res, 400, { error: 'Status must be present, absent, or not_working.' });
          return true;
        }

        const now = new Date().toISOString();
        db.prepare(
          `INSERT INTO attendance_records (subject_id, date, slot_key, status, units, note, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(subject_id, date, slot_key)
           DO UPDATE SET status = excluded.status, units = excluded.units, note = excluded.note, updated_at = excluded.updated_at`
        ).run(subjectId, date, slotKey, status, units, note, now);

        sendJson(res, 200, { ok: true, subjectId, date, slotKey, status, units, note });
        return true;
      }

      if (method === 'POST' && pathname === '/api/attendance/bulk') {
        const body = await parseJsonBody(req);
        const date = typeof body.date === 'string' ? body.date.trim() : '';
        const entries = Array.isArray(body.entries) ? body.entries : [];
        if (!isValidDateStr(date) || entries.length === 0) {
          sendJson(res, 400, { error: 'Valid date and non-empty entries array required.' });
          return true;
        }

        const now = new Date().toISOString();
        runInTransaction(db, () => {
          const upsert = db.prepare(
            `INSERT INTO attendance_records (subject_id, date, slot_key, status, units, note, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(subject_id, date, slot_key)
             DO UPDATE SET status = excluded.status, units = excluded.units, note = excluded.note, updated_at = excluded.updated_at`
          );
          const del = db.prepare(
            `DELETE FROM attendance_records WHERE subject_id = ? AND date = ? AND slot_key = ?`
          );

          for (const item of entries) {
            const subjectId = Number(item.subjectId);
            const slotKey =
              typeof item.slotKey === 'string' && item.slotKey.trim()
                ? item.slotKey.trim().slice(0, 64)
                : 'default';
            if (!Number.isInteger(subjectId)) continue;
            if (item.status === null || item.status === 'unmarked' || item.status === '') {
              del.run(subjectId, date, slotKey);
            } else if (VALID_STATUSES.has(item.status)) {
              const units = Math.max(1, Math.min(10, Math.round(Number(item.units) || 1)));
              const note = typeof item.note === 'string' ? item.note.trim().slice(0, 200) : '';
              upsert.run(subjectId, date, slotKey, item.status, units, note, now);
            }
          }
        });

        sendJson(res, 200, { ok: true });
        return true;
      }

      if (method === 'POST' && pathname === '/api/holidays') {
        const body = await parseJsonBody(req);
        const date = typeof body.date === 'string' ? body.date.trim() : '';
        const reason =
          typeof body.reason === 'string' && body.reason.trim()
            ? body.reason.trim().slice(0, 100)
            : 'Not Working Day';
        if (!isValidDateStr(date)) {
          sendJson(res, 400, { error: 'Valid date (YYYY-MM-DD) is required.' });
          return true;
        }

        const dayOfWeek = getDayOfWeek(date);
        const now = new Date().toISOString();

        runInTransaction(db, () => {
          db.prepare(
            `INSERT INTO day_holidays (date, reason) VALUES (?, ?)
             ON CONFLICT(date) DO UPDATE SET reason = excluded.reason`
          ).run(date, reason);

          const scheduledSlots = db
            .prepare(`SELECT id, subject_id, weight FROM timetable_slots WHERE day_of_week = ?`)
            .all(dayOfWeek);

          const upsert = db.prepare(
            `INSERT INTO attendance_records (subject_id, date, slot_key, status, units, note, updated_at)
             VALUES (?, ?, ?, 'not_working', ?, ?, ?)
             ON CONFLICT(subject_id, date, slot_key)
             DO UPDATE SET status = 'not_working', note = excluded.note, updated_at = excluded.updated_at`
          );

          for (const sl of scheduledSlots) {
            upsert.run(sl.subject_id, date, `slot-${sl.id}`, sl.weight, reason, now);
          }
        });

        sendJson(res, 200, { ok: true, date, reason });
        return true;
      }

      const holidayDeleteMatch = /^\/api\/holidays\/(\d{4}-\d{2}-\d{2})$/.exec(pathname);
      if (method === 'DELETE' && holidayDeleteMatch) {
        const date = holidayDeleteMatch[1];
        if (!isValidDateStr(date)) {
          sendJson(res, 400, { error: 'Invalid date.' });
          return true;
        }
        runInTransaction(db, () => {
          db.prepare(`DELETE FROM day_holidays WHERE date = ?`).run(date);
          db.prepare(
            `DELETE FROM attendance_records WHERE date = ? AND status = 'not_working' AND slot_key LIKE 'slot-%'`
          ).run(date);
        });
        sendJson(res, 200, { ok: true, date });
        return true;
      }

      if (method === 'GET' && pathname === '/api/calendar') {
        const month = urlObj.searchParams.get('month') || getTodayLocalStr().slice(0, 7);
        if (!/^\d{4}-\d{2}$/.test(month)) {
          sendJson(res, 400, { error: 'Invalid month format. Use YYYY-MM.' });
          return true;
        }
        const prefix = `${month}-%`;
        const recordRows = db
          .prepare(
            `SELECT
               date,
               SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_count,
               SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
               SUM(CASE WHEN status = 'not_working' THEN 1 ELSE 0 END) AS not_working_count
             FROM attendance_records
             WHERE date LIKE ?
             GROUP BY date`
          )
          .all(prefix);

        const holidays = db
          .prepare(`SELECT date, reason FROM day_holidays WHERE date LIKE ?`)
          .all(prefix);

        const days = {};
        for (const r of recordRows) {
          days[r.date] = {
            presentCount: Number(r.present_count || 0),
            absentCount: Number(r.absent_count || 0),
            notWorkingCount: Number(r.not_working_count || 0),
            isHoliday: false,
            holidayReason: null,
          };
        }
        for (const h of holidays) {
          if (!days[h.date]) {
            days[h.date] = {
              presentCount: 0,
              absentCount: 0,
              notWorkingCount: 0,
              isHoliday: true,
              holidayReason: h.reason,
            };
          } else {
            days[h.date].isHoliday = true;
            days[h.date].holidayReason = h.reason;
          }
        }

        sendJson(res, 200, { month, days });
        return true;
      }

      if (method === 'PUT' && pathname === '/api/settings') {
        const body = await parseJsonBody(req);
        const target = Math.max(1, Math.min(100, Math.round(Number(body.defaultTargetPercent) || 75)));
        const applyToAll = Boolean(body.applyToAllSubjects);

        runInTransaction(db, () => {
          db.prepare(
            `INSERT INTO settings (key, value) VALUES ('default_target_percent', ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value`
          ).run(String(target));
          if (applyToAll) {
            db.prepare(`UPDATE subjects SET target_percent = ?`).run(target);
          }
        });

        sendJson(res, 200, { defaultTargetPercent: target, applyToAllSubjects: applyToAll });
        return true;
      }

      if (method === 'GET' && pathname === '/api/export') {
        const data = {
          version: 2,
          exportedAt: new Date().toISOString(),
          settings: db.prepare(`SELECT key, value FROM settings`).all(),
          student_profile: db.prepare(`SELECT * FROM student_profile WHERE id = 1`).get(),
          semester_history: db.prepare(`SELECT * FROM semester_history ORDER BY id ASC`).all(),
          subjects: db.prepare(`SELECT * FROM subjects ORDER BY id ASC`).all(),
          timetable_slots: db.prepare(`SELECT * FROM timetable_slots ORDER BY id ASC`).all(),
          day_holidays: db.prepare(`SELECT * FROM day_holidays ORDER BY date ASC`).all(),
          attendance_records: db.prepare(`SELECT * FROM attendance_records ORDER BY id ASC`).all(),
        };
        sendJson(res, 200, data);
        return true;
      }

      if (method === 'POST' && pathname === '/api/import') {
        const body = await parseJsonBody(req);
        if (!Array.isArray(body.subjects)) {
          sendJson(res, 400, { error: 'Invalid backup file: missing subjects array.' });
          return true;
        }

        runInTransaction(db, () => {
          db.exec(`
            DELETE FROM attendance_records;
            DELETE FROM timetable_slots;
            DELETE FROM day_holidays;
            DELETE FROM subjects;
          `);

          if (Array.isArray(body.settings)) {
            const setStmt = db.prepare(
              `INSERT INTO settings (key, value) VALUES (?, ?)
               ON CONFLICT(key) DO UPDATE SET value = excluded.value`
            );
            for (const st of body.settings) {
              if (st.key && st.value !== undefined) {
                setStmt.run(String(st.key), String(st.value));
              }
            }
          }

          if (body.student_profile && typeof body.student_profile === 'object') {
            const p = body.student_profile;
            db.prepare(
              `INSERT INTO student_profile (id, name, roll_number, college, branch, current_semester, academic_year, email, updated_at)
               VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET
                 name = excluded.name,
                 roll_number = excluded.roll_number,
                 college = excluded.college,
                 branch = excluded.branch,
                 current_semester = excluded.current_semester,
                 academic_year = excluded.academic_year,
                 email = excluded.email,
                 updated_at = excluded.updated_at`
            ).run(
              String(p.name || ''),
              String(p.roll_number || ''),
              String(p.college || ''),
              String(p.branch || ''),
              String(p.current_semester || 'Semester 1'),
              String(p.academic_year || ''),
              String(p.email || ''),
              String(p.updated_at || new Date().toISOString())
            );
          }

          if (Array.isArray(body.semester_history)) {
            db.exec(`DELETE FROM semester_history;`);
            const insertSem = db.prepare(
              `INSERT INTO semester_history (semester_name, academic_year, gpa, total_credits, overall_attendance, subjects_snapshot, completed_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`
            );
            for (const s of body.semester_history) {
              insertSem.run(
                String(s.semester_name || 'Semester'),
                String(s.academic_year || ''),
                Number(s.gpa || 0),
                Number(s.total_credits || 0),
                s.overall_attendance === null || s.overall_attendance === undefined
                  ? null
                  : Number(s.overall_attendance),
                typeof s.subjects_snapshot === 'string'
                  ? s.subjects_snapshot
                  : JSON.stringify(s.subjects_snapshot || []),
                String(s.completed_at || new Date().toISOString())
              );
            }
          }

          const idMap = new Map();
          const insertSub = db.prepare(
            `INSERT INTO subjects (name, code, color, target_percent, credits, internal1, internal2, external_marks, external_is_expected, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          );
          for (const sub of body.subjects) {
            const info = insertSub.run(
              String(sub.name || 'Untitled'),
              String(sub.code || ''),
              String(sub.color || '#6366f1'),
              Number(sub.target_percent || 75),
              parseCredits(sub.credits),
              parseOptionalScore(sub.internal1, 30),
              parseOptionalScore(sub.internal2, 30),
              parseOptionalScore(sub.external_marks, 70),
              sub.external_is_expected === 0 ? 0 : 1,
              String(sub.created_at || new Date().toISOString())
            );
            idMap.set(sub.id, Number(info.lastInsertRowid));
          }

          const slotIdMap = new Map();
          if (Array.isArray(body.timetable_slots)) {
            const insertSlot = db.prepare(
              `INSERT INTO timetable_slots (subject_id, day_of_week, start_time, weight)
               VALUES (?, ?, ?, ?)`
            );
            for (const sl of body.timetable_slots) {
              const newSubId = idMap.get(sl.subject_id);
              if (!newSubId) continue;
              const info = insertSlot.run(
                newSubId,
                Number(sl.day_of_week),
                String(sl.start_time || ''),
                Number(sl.weight || 1)
              );
              slotIdMap.set(sl.id, Number(info.lastInsertRowid));
            }
          }

          if (Array.isArray(body.day_holidays)) {
            const insertHol = db.prepare(
              `INSERT OR REPLACE INTO day_holidays (date, reason) VALUES (?, ?)`
            );
            for (const h of body.day_holidays) {
              if (isValidDateStr(h.date)) {
                insertHol.run(h.date, String(h.reason || 'Not Working Day'));
              }
            }
          }

          if (Array.isArray(body.attendance_records)) {
            const insertRec = db.prepare(
              `INSERT OR REPLACE INTO attendance_records
               (subject_id, date, slot_key, status, units, note, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`
            );
            for (const rec of body.attendance_records) {
              const newSubId = idMap.get(rec.subject_id);
              if (!newSubId || !isValidDateStr(rec.date) || !VALID_STATUSES.has(rec.status)) {
                continue;
              }
              let slotKey = String(rec.slot_key || 'default');
              if (slotKey.startsWith('slot-')) {
                const oldSlotId = Number(slotKey.slice(5));
                const mappedSlotId = slotIdMap.get(oldSlotId);
                if (mappedSlotId) slotKey = `slot-${mappedSlotId}`;
              }
              insertRec.run(
                newSubId,
                rec.date,
                slotKey,
                rec.status,
                Math.max(1, Number(rec.units || 1)),
                String(rec.note || ''),
                String(rec.updated_at || new Date().toISOString())
              );
            }
          }
        });

        sendJson(res, 200, { ok: true });
        return true;
      }

      if (method === 'POST' && pathname === '/api/demo') {
        const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM subjects`).get();
        if (countRow.cnt > 0) {
          sendJson(res, 400, { error: 'Subjects already exist. Clear or manage existing subjects.' });
          return true;
        }

        const now = new Date().toISOString();
        const sampleSubjects = [
          {
            name: 'Data Structures & Algorithms',
            code: 'CS201',
            color: '#6366f1',
            credits: 4,
            internal1: 26,
            internal2: 21,
            externalMarks: 56,
            slots: [
              { dayOfWeek: 1, startTime: '09:00', weight: 1 },
              { dayOfWeek: 3, startTime: '09:00', weight: 1 },
              { dayOfWeek: 5, startTime: '10:00', weight: 1 },
            ],
          },
          {
            name: 'Operating Systems',
            code: 'CS204',
            color: '#0ea5e9',
            credits: 4,
            internal1: 22,
            internal2: 27,
            externalMarks: 58,
            slots: [
              { dayOfWeek: 1, startTime: '11:00', weight: 1 },
              { dayOfWeek: 2, startTime: '10:00', weight: 1 },
              { dayOfWeek: 4, startTime: '11:00', weight: 1 },
            ],
          },
          {
            name: 'Database Management Systems',
            code: 'CS207',
            color: '#10b981',
            credits: 3,
            internal1: 24,
            internal2: null,
            externalMarks: null,
            slots: [
              { dayOfWeek: 2, startTime: '14:00', weight: 2 },
              { dayOfWeek: 4, startTime: '09:00', weight: 1 },
            ],
          },
          {
            name: 'Discrete Mathematics',
            code: 'MA202',
            color: '#f59e0b',
            credits: 3,
            internal1: 20,
            internal2: 25,
            externalMarks: 49,
            slots: [
              { dayOfWeek: 1, startTime: '14:00', weight: 1 },
              { dayOfWeek: 3, startTime: '11:00', weight: 1 },
              { dayOfWeek: 5, startTime: '09:00', weight: 1 },
            ],
          },
          {
            name: 'Computer Networks',
            code: 'CS210',
            color: '#ec4899',
            credits: 3,
            internal1: null,
            internal2: null,
            externalMarks: null,
            slots: [
              { dayOfWeek: 3, startTime: '14:00', weight: 1 },
              { dayOfWeek: 5, startTime: '11:00', weight: 1 },
              { dayOfWeek: 6, startTime: '10:00', weight: 1 },
            ],
          },
        ];

        runInTransaction(db, () => {
          const insertSub = db.prepare(
            `INSERT INTO subjects (name, code, color, target_percent, credits, internal1, internal2, external_marks, external_is_expected, created_at)
             VALUES (?, ?, ?, 75, ?, ?, ?, ?, 1, ?)`
          );
          const insertSlot = db.prepare(
            `INSERT INTO timetable_slots (subject_id, day_of_week, start_time, weight)
             VALUES (?, ?, ?, ?)`
          );
          for (const sub of sampleSubjects) {
            const info = insertSub.run(
              sub.name,
              sub.code,
              sub.color,
              sub.credits,
              sub.internal1,
              sub.internal2,
              sub.externalMarks,
              now
            );
            const id = Number(info.lastInsertRowid);
            for (const sl of sub.slots) {
              insertSlot.run(id, sl.dayOfWeek, sl.startTime, sl.weight);
            }
          }
        });

        sendJson(res, 201, { ok: true });
        return true;
      }

      sendJson(res, 404, { error: 'API endpoint not found.' });
      return true;
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'Internal server error' });
      return true;
    }
  };
}

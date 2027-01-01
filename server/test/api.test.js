import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabase } from '../db.js';
import { createApiHandler } from '../app.js';
import {
  computeAttendanceStats,
  computeCgpa,
  computeSemesterGpa,
  computeSubjectMarks,
} from '../stats.js';

function startTestServer() {
  const db = createDatabase(':memory:');
  const handler = createApiHandler(db, { port: 3001 });
  const server = http.createServer((req, res) => {
    handler(req, res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve({ server, db, baseUrl });
    });
  });
}

async function apiReq(baseUrl, path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const body = await res.json();
  return { status: res.status, body };
}

test('computeAttendanceStats calculates percentage, canSkip, needToAttend, and ignores notWorking', () => {
  const empty = computeAttendanceStats({ present: 0, absent: 0, notWorking: 5, targetPercent: 75 });
  assert.equal(empty.percentage, null);
  assert.equal(empty.held, 0);
  assert.equal(empty.notWorking, 5);

  const safe = computeAttendanceStats({ present: 9, absent: 2, notWorking: 4, targetPercent: 75 });
  assert.equal(safe.held, 11);
  assert.equal(safe.percentage, 81.8);
  assert.equal(safe.canSkip, 1);
  assert.equal(safe.health, 'safe');

  const exact = computeAttendanceStats({ present: 3, absent: 1, notWorking: 2, targetPercent: 75 });
  assert.equal(exact.percentage, 75);
  assert.equal(exact.canSkip, 0);
  assert.equal(exact.health, 'borderline');

  const behind = computeAttendanceStats({ present: 6, absent: 4, notWorking: 3, targetPercent: 75 });
  assert.equal(behind.percentage, 60);
  assert.equal(behind.needToAttend, 6);
  assert.equal(behind.health, 'danger');
});

test('computeSubjectMarks applies 80% best + 20% other out of 30, calculates total, grade, and GPA', () => {
  const m1 = computeSubjectMarks({
    internal1: 21,
    internal2: 26,
    externalMarks: 56,
    externalIsExpected: true,
    credits: 4,
  });
  // 0.8 * 26 + 0.2 * 21 = 20.8 + 4.2 = 25
  assert.equal(m1.finalInternal, 25);
  assert.equal(m1.internalMode, 'weighted_80_20');
  assert.equal(m1.totalMarks, 81);
  assert.equal(m1.grade, 'A+');
  assert.equal(m1.gradePoints, 9);

  const tentative = computeSubjectMarks({
    internal1: 24,
    internal2: null,
    externalMarks: null,
    credits: 3,
  });
  assert.equal(tentative.finalInternal, 24);
  assert.equal(tentative.internalMode, 'tentative_i1_only');
  assert.equal(tentative.totalMarks, null);
  assert.equal(tentative.grade, null);

  const m2 = computeSubjectMarks({
    internal1: 30,
    internal2: 25,
    externalMarks: 62,
    credits: 2,
  });
  // 0.8*30 + 0.2*25 = 24 + 5 = 29; +62 = 91 -> O (10 pts)
  assert.equal(m2.finalInternal, 29);
  assert.equal(m2.grade, 'O');
  assert.equal(m2.gradePoints, 10);

  const sgpa = computeSemesterGpa([
    { credits: 4, marks: m1 },
    { credits: 2, marks: m2 },
  ]);
  // (4*9 + 2*10) / 6 = 56 / 6 = 9.33
  assert.equal(sgpa.gpa, 9.33);
  assert.equal(sgpa.gradedCredits, 6);

  const cgpa = computeCgpa([
    { gpa: 8.5, totalCredits: 20 },
    { gpa: 9.33, totalCredits: 6 },
  ]);
  assert.equal(cgpa.completedSemesters, 2);
  assert.equal(cgpa.cgpa, 8.69);
});

test('Full API lifecycle: subjects, timetable, attendance, holidays, profile, marks, and semester restart', async (t) => {
  const { server, db, baseUrl } = await startTestServer();
  t.after(() => {
    server.close();
    db.close();
  });

  // 1. Update student profile
  const profUpdate = await apiReq(baseUrl, '/api/profile', {
    method: 'PUT',
    body: JSON.stringify({
      name: 'Mohit',
      rollNumber: '23CS101',
      college: 'Tech University',
      branch: 'CSE',
      currentSemester: 'Semester 3',
      academicYear: '2026-27',
    }),
  });
  assert.equal(profUpdate.status, 200);
  assert.equal(profUpdate.body.profile.name, 'Mohit');

  // 2. Create subject with credits and timetable slots
  const created = await apiReq(baseUrl, '/api/subjects', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Data Structures',
      code: 'CS201',
      credits: 4,
      color: '#4f46e5',
      targetPercent: 75,
      slots: [
        { dayOfWeek: 1, startTime: '09:00', weight: 1 },
        { dayOfWeek: 3, startTime: '09:00', weight: 2 },
      ],
    }),
  });
  assert.equal(created.status, 201);
  const subjectId = created.body.subject.id;
  assert.equal(created.body.subject.credits, 4);

  // 3. Dashboard on Monday 2026-12-14 & mark Present
  const monDash = await apiReq(baseUrl, '/api/dashboard?date=2026-12-14');
  assert.equal(monDash.status, 200);
  assert.equal(monDash.body.dayEntries.length, 1);
  const monSlotKey = monDash.body.dayEntries[0].slotKey;

  await apiReq(baseUrl, '/api/attendance', {
    method: 'POST',
    body: JSON.stringify({
      subjectId,
      date: '2026-12-14',
      slotKey: monSlotKey,
      status: 'present',
      units: 1,
    }),
  });

  // 4. Mark Absent on Wednesday 2026-12-16 (weight 2)
  const wedDash = await apiReq(baseUrl, '/api/dashboard?date=2026-12-16');
  const wedSlotKey = wedDash.body.dayEntries[0].slotKey;
  await apiReq(baseUrl, '/api/attendance', {
    method: 'POST',
    body: JSON.stringify({
      subjectId,
      date: '2026-12-16',
      slotKey: wedSlotKey,
      status: 'absent',
      units: 2,
    }),
  });

  // 5. Mark 2026-12-21 as Not Working Day and undo
  await apiReq(baseUrl, '/api/holidays', {
    method: 'POST',
    body: JSON.stringify({ date: '2026-12-21', reason: 'Winter Break' }),
  });
  const holDash = await apiReq(baseUrl, '/api/dashboard?date=2026-12-21');
  assert.equal(holDash.body.dayEntries[0].status, 'not_working');

  await apiReq(baseUrl, '/api/holidays/2026-12-21', { method: 'DELETE' });

  // 6. Update internal1, internal2, and expected external marks via PATCH
  const marksRes = await apiReq(baseUrl, `/api/subjects/${subjectId}/marks`, {
    method: 'PATCH',
    body: JSON.stringify({
      credits: 4,
      internal1: 26,
      internal2: 21,
      externalMarks: 56,
      externalIsExpected: true,
    }),
  });
  assert.equal(marksRes.status, 200);
  assert.equal(marksRes.body.subject.marks.finalInternal, 25);
  assert.equal(marksRes.body.subject.marks.grade, 'A+');
  assert.equal(marksRes.body.currentSemesterGpa.gpa, 9);

  // 7. Archive current semester GPA and restart all attendance & subjects
  const restartRes = await apiReq(baseUrl, '/api/semester/restart', {
    method: 'POST',
    body: JSON.stringify({
      archiveCurrent: true,
      semesterName: 'Semester 3',
      nextSemesterName: 'Semester 4',
    }),
  });
  assert.equal(restartRes.status, 200);
  assert.equal(restartRes.body.profile.currentSemester, 'Semester 4');
  assert.equal(restartRes.body.semesters.length, 1);
  assert.equal(restartRes.body.semesters[0].gpa, 9);
  assert.equal(restartRes.body.semesters[0].subjectsSnapshot.length, 1);

  const afterRestartSubs = await apiReq(baseUrl, '/api/subjects');
  assert.equal(afterRestartSubs.body.subjects.length, 0);

  // 8. Check network-info endpoint
  const netInfo = await apiReq(baseUrl, '/api/network-info');
  assert.equal(netInfo.status, 200);
  assert.equal(netInfo.body.port, 3001);
});

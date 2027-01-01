import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
export const DEFAULT_DB_PATH = path.join(DATA_DIR, 'attendance.db');

function ensureColumn(db, tableName, columnName, columnDef) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef};`);
  }
}

export function createDatabase(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#6366f1',
      target_percent INTEGER NOT NULL DEFAULT 75,
      credits REAL NOT NULL DEFAULT 3,
      internal1 REAL,
      internal2 REAL,
      external_marks REAL,
      external_is_expected INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS timetable_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 0 AND 6),
      start_time TEXT NOT NULL DEFAULT '',
      weight INTEGER NOT NULL DEFAULT 1 CHECK(weight >= 1 AND weight <= 10)
    );

    CREATE TABLE IF NOT EXISTS day_holidays (
      date TEXT PRIMARY KEY,
      reason TEXT NOT NULL DEFAULT 'Not Working Day'
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      slot_key TEXT NOT NULL DEFAULT 'default',
      status TEXT NOT NULL CHECK(status IN ('present', 'absent', 'not_working')),
      units INTEGER NOT NULL DEFAULT 1 CHECK(units >= 1 AND units <= 10),
      note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(subject_id, date, slot_key)
    );

    CREATE TABLE IF NOT EXISTS student_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL DEFAULT '',
      roll_number TEXT NOT NULL DEFAULT '',
      college TEXT NOT NULL DEFAULT '',
      branch TEXT NOT NULL DEFAULT '',
      current_semester TEXT NOT NULL DEFAULT 'Semester 1',
      academic_year TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS semester_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      semester_name TEXT NOT NULL,
      academic_year TEXT NOT NULL DEFAULT '',
      gpa REAL NOT NULL,
      total_credits REAL NOT NULL DEFAULT 0,
      overall_attendance REAL,
      subjects_snapshot TEXT NOT NULL DEFAULT '[]',
      completed_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_slots_subject ON timetable_slots(subject_id);
    CREATE INDEX IF NOT EXISTS idx_slots_day ON timetable_slots(day_of_week);
    CREATE INDEX IF NOT EXISTS idx_records_date ON attendance_records(date);
    CREATE INDEX IF NOT EXISTS idx_records_subject ON attendance_records(subject_id);
  `);

  // Safe migrations for databases created before profile/marks/credits support
  ensureColumn(db, 'subjects', 'credits', 'REAL NOT NULL DEFAULT 3');
  ensureColumn(db, 'subjects', 'internal1', 'REAL');
  ensureColumn(db, 'subjects', 'internal2', 'REAL');
  ensureColumn(db, 'subjects', 'external_marks', 'REAL');
  ensureColumn(db, 'subjects', 'external_is_expected', 'INTEGER NOT NULL DEFAULT 1');

  db.prepare(
    `INSERT OR IGNORE INTO settings (key, value) VALUES ('default_target_percent', '75')`
  ).run();

  db.prepare(
    `INSERT OR IGNORE INTO student_profile (id, name, roll_number, college, branch, current_semester, academic_year, email, updated_at)
     VALUES (1, '', '', '', '', 'Semester 1', '', '', ?)`
  ).run(new Date().toISOString());

  return db;
}

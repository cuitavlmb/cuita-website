import { SCHOOL, RULES, academicYearLabel } from "@/config/school.config";
import { randomSuffix } from "./passwords";
import pool from "./db";
import bcrypt from "bcryptjs";

let migrated = false;
let inFlight: Promise<void> | null = null;

async function run(client: any, sql: string, params?: any[]) {
  try { await client.query(sql, params); } catch {}
}

// The full schema (all 41 tables, matching the cloud Postgres DB column-for-column)
// is created once by scripts/migrate-to-sqlite.mjs when the local SQLite file is
// generated — so this file no longer needs the incremental ALTER TABLE / CREATE
// TABLE patches that used to live here. What remains is genuine, idempotent
// application-level seed/backfill logic that self-heals data on every boot.
//
// Several routes call runMigrations() on every request. On first load, many of
// them fire concurrently — without this lock, each would race to pool.connect()
// and re-run this chain in parallel. The lock + in-flight promise keeps that to
// a single run.
export async function runMigrations(): Promise<void> {
  if (migrated) return;
  if (inFlight) return inFlight;
  inFlight = runMigrationsOnce();
  try {
    await inFlight;
  } finally {
    inFlight = null;
  }
}

async function runMigrationsOnce(): Promise<void> {
  if (migrated) return;
  const client = await pool.connect();
  try {
    // ── Students: backfill student_id for any legacy row missing one ────────
    await run(client, `UPDATE students SET student_id = 'STU-' || lpad(id, 5, '0') WHERE student_id IS NULL`);

    // ── system_settings: seed transport rate-per-km ──────────────────────────
    // Van fee is now distance-based (stop's distanceKm × this rate), not a
    // manually-entered per-route/stop/class grid — see routes.areas, which now
    // stores {name, distanceKm} objects instead of plain stop-name strings.
    await run(client, `INSERT INTO system_settings (key, value) VALUES ('transport_rate_per_km','600') ON CONFLICT (key) DO NOTHING`);

    // ── Academic fee structure: 7 new fee categories + a flat hostel default ─
    // class_fee_structure gains the per-class template columns; students gains
    // matching fee/discount pairs (other_fee/other_fee_discount already existed
    // on students — only the class_fee_structure template column is new there).
    for (const col of [
      "admission_fee", "sports_fee", "examination_fee", "uniform_fee",
      "cultural_activities_fee", "annual_day_fee", "books_fee", "other_fee", "hostel_fee",
    ]) {
      await run(client, `ALTER TABLE class_fee_structure ADD COLUMN ${col} INTEGER NOT NULL DEFAULT 0`);
    }
    for (const col of [
      "admission_fee", "admission_fee_discount", "sports_fee", "sports_fee_discount",
      "examination_fee", "examination_fee_discount", "uniform_fee", "uniform_fee_discount",
      "cultural_activities_fee", "cultural_activities_fee_discount",
      "annual_day_fee", "annual_day_fee_discount", "books_fee", "books_fee_discount",
    ]) {
      await run(client, `ALTER TABLE students ADD COLUMN ${col} INTEGER NOT NULL DEFAULT 0`);
    }
    for (const col of [
      "fb_admission_fee", "fb_sports_fee", "fb_examination_fee", "fb_uniform_fee",
      "fb_cultural_activities_fee", "fb_annual_day_fee", "fb_books_fee",
    ]) {
      await run(client, `ALTER TABLE fee_collections ADD COLUMN ${col} INTEGER NOT NULL DEFAULT 0`);
    }

    // Optional SATS number (Karnataka govt student ID), stored like roll_no.
    // run()'s try/catch makes the ADD COLUMN idempotent across restarts.
    await run(client, `ALTER TABLE students ADD COLUMN sats_number TEXT`);
    await run(client, `ALTER TABLE students ADD COLUMN father_aadhaar TEXT`);   // father's Aadhaar (optional, XXXX-XXXX-XXXX)
    await run(client, `ALTER TABLE students ADD COLUMN pen_number TEXT`);       // Permanent Education Number (digits, up to 11)
    await run(client, `ALTER TABLE students ADD COLUMN other_details TEXT`);    // free text for anything else the office wants to note

    // Navodaya flag: a 4th/5th student whose academics follow the Navodaya class
    // while finance stays with their own class. Stored as INTEGER boolean.
    await run(client, `ALTER TABLE students ADD COLUMN has_navodaya INTEGER NOT NULL DEFAULT 0`);

    // The "Navodaya Fee" fee *category* (distinct from the has_navodaya academic flag
    // above) is retired — superseded by Navodaya being its own class with its own fee
    // structure. Confirmed zero everywhere before dropping. run()'s try/catch makes
    // DROP COLUMN idempotent across restarts (also safe if already dropped).
    await run(client, `ALTER TABLE students DROP COLUMN navodaya_fee`);
    await run(client, `ALTER TABLE students DROP COLUMN navodaya_fee_discount`);
    await run(client, `ALTER TABLE class_fee_structure DROP COLUMN navodaya_fee`);
    await run(client, `ALTER TABLE fee_collections DROP COLUMN fb_navodaya_fee`);

    // Optional oral-exam time per timetable entry, printed on the admit card.
    await run(client, `ALTER TABLE exam_timetable_entries ADD COLUMN oral_start_time TEXT`);
    await run(client, `ALTER TABLE exam_timetable_entries ADD COLUMN oral_end_time TEXT`);

    // Oral + written marks. A subject's Oral flag is per subject name (same value in every class); the
    // backfill runs only when the column is first added, so later boots never overwrite the user's choices.
    try {
      await client.query(`ALTER TABLE class_subjects ADD COLUMN has_oral INTEGER NOT NULL DEFAULT 0`);
      await run(client, `UPDATE class_subjects SET has_oral = 1 WHERE lower(trim(subject_name)) IN
        ('english','hindi','kannada','spo.english','eng grammer','english grammer','kannada grammer')`);
    } catch { /* column already exists */ }
    // An exam is either written only, or oral + written (the marks are then split per subject).
    await run(client, `ALTER TABLE exam_timetables ADD COLUMN exam_mode TEXT NOT NULL DEFAULT 'written'`);
    await run(client, `ALTER TABLE exam_timetable_entries ADD COLUMN max_oral INTEGER`);
    await run(client, `ALTER TABLE exam_timetable_entries ADD COLUMN max_written INTEGER`);
    for (const col of ["max_oral", "max_written", "obtained_oral", "obtained_written"]) {
      await run(client, `ALTER TABLE subject_marks ADD COLUMN ${col} INTEGER`);
    }

    // Marks reach parents only when the office presses "Send marks to Parent". student_exam_marks is the staff working copy;
    // parent_exam_marks / parent_subject_marks hold the last SENT version, which is all a parent ever reads. `unsent` is 1 while
    // the working copy differs from what was sent. The backfill runs only when the column is first added: marks that existed
    // before this feature count as already sent, so parents lose nothing and nobody is notified again.
    await run(client, `CREATE TABLE IF NOT EXISTS parent_exam_marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      class_id TEXT NOT NULL,
      section TEXT NOT NULL,
      exam_type TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      source_id INTEGER,
      sent_at TEXT,
      UNIQUE (student_id, exam_type, class_id, section, academic_year)
    )`);
    await run(client, `CREATE TABLE IF NOT EXISTS parent_subject_marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_mark_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      max_marks INTEGER NOT NULL,
      obtained_marks INTEGER NOT NULL,
      grade TEXT,
      max_oral INTEGER,
      max_written INTEGER,
      obtained_oral INTEGER,
      obtained_written INTEGER,
      FOREIGN KEY (exam_mark_id) REFERENCES parent_exam_marks(id) ON DELETE CASCADE
    )`);
    await run(client, `CREATE INDEX IF NOT EXISTS idx_parent_exam_marks_student ON parent_exam_marks (student_id)`);
    await run(client, `CREATE INDEX IF NOT EXISTS idx_parent_subject_marks_mark ON parent_subject_marks (exam_mark_id)`);
    try {
      await client.query(`ALTER TABLE student_exam_marks ADD COLUMN unsent INTEGER NOT NULL DEFAULT 1`);
      await client.query(`ALTER TABLE student_exam_marks ADD COLUMN sent_at TEXT`);
      await client.query(`ALTER TABLE student_exam_marks ADD COLUMN sent_by TEXT`);
      await client.query(`INSERT OR IGNORE INTO parent_exam_marks (student_id, class_id, section, exam_type, academic_year, created_by, created_at, source_id, sent_at)
        SELECT student_id, class_id, section, exam_type, academic_year, created_by, created_at, id, created_at FROM student_exam_marks`);
      await client.query(`INSERT INTO parent_subject_marks (exam_mark_id, subject, max_marks, obtained_marks, grade, max_oral, max_written, obtained_oral, obtained_written)
        SELECT p.id, sm.subject, sm.max_marks, sm.obtained_marks, sm.grade, sm.max_oral, sm.max_written, sm.obtained_oral, sm.obtained_written
        FROM subject_marks sm JOIN parent_exam_marks p ON p.source_id = sm.exam_mark_id`);
      await client.query(`UPDATE student_exam_marks SET unsent = 0, sent_at = created_at, sent_by = 'Before Send marks to Parent existed'`);
    } catch { /* columns already exist: backfill done earlier */ }

    // Remarks & Complaints can also start with the class teacher (sender 'teacher'); the parent then answers once. For those
    // rows parent_phone is '' (a column that cannot be empty) and status means "waiting for the other side".
    await run(client, `ALTER TABLE parent_messages ADD COLUMN sender TEXT NOT NULL DEFAULT 'parent'`);
    await run(client, `ALTER TABLE parent_messages ADD COLUMN teacher_name TEXT`);
    await run(client, `ALTER TABLE parent_messages ADD COLUMN parent_response TEXT`);
    await run(client, `ALTER TABLE parent_messages ADD COLUMN parent_responded_at TEXT`);

    // The student's name, parents and address in Kannada, printed on the Kannada government certificates (kept next to the
    // English ones; staff correct the automatic suggestion once and it is remembered).
    for (const col of ["name_kn", "father_name_kn", "mother_name_kn", "village_kn", "taluk_kn", "district_kn"]) {
      await run(client, `ALTER TABLE students ADD COLUMN ${col} TEXT`);
    }

    // ── teacher_subjects: multi-subject join table (mirrors teacher_classes) ──
    await run(client, `CREATE TABLE IF NOT EXISTS teacher_subjects (
      teacher_id INTEGER NOT NULL,
      subject_name TEXT NOT NULL,
      PRIMARY KEY (teacher_id, subject_name),
      FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
    )`);
    // Backfill from the legacy single `subject` column for any teacher not yet present.
    await run(client, `
      INSERT INTO teacher_subjects (teacher_id, subject_name)
      SELECT id, subject FROM teachers
      WHERE subject IS NOT NULL AND subject != ''
        AND id NOT IN (SELECT teacher_id FROM teacher_subjects)
    `);

    // ── system_settings: seed institution_name ───────────────────────────────
    await run(client, `INSERT INTO system_settings (key, value) VALUES ('institution_name',$1) ON CONFLICT (key) DO NOTHING`, [SCHOOL.name]);
    await run(client, `INSERT INTO system_settings (key, value) VALUES ('academic_year',$1) ON CONFLICT (key) DO NOTHING`, [academicYearLabel()]);

    // ── class_subjects: seed from defaults if a class has none yet ───────────
    {
      const k10Subjects = ["English","Cursive","Kannada","Hindi","Maths","Science","Social Science","Eng Grammer","Spo.English","Physical Education"];
      const upperSubjects = ["English","Kannada","Maths","E V S","Mental Ability","G K","Kannada Grammer","English Grammer","Physical Education"];
      const defaults: Record<string, { subjects: string[]; gradeSubjects: string[] }> = {
        BBS: { subjects: ["English","Phonics","Kannada","Hindi","Maths","E V S","Drawing","Craft"], gradeSubjects: [] },
        LKG: { subjects: ["English","Phonics","Kannada","Hindi","Maths","E V S","Drawing","Craft"], gradeSubjects: [] },
        UKG: { subjects: ["English","Phonics","Cursive","Kannada","Hindi","Maths","E V S","Drawing","Craft"], gradeSubjects: [] },
        "1":  { subjects: k10Subjects, gradeSubjects: [] },
        "2":  { subjects: k10Subjects, gradeSubjects: [] },
        "3":  { subjects: k10Subjects, gradeSubjects: [] },
        "4":  { subjects: ["English","Kannada","Maths","Science","G K","Kannada Grammer","English Grammer","Physical Education"], gradeSubjects: [] },
        "5":  { subjects: upperSubjects, gradeSubjects: [] },
        navodaya: { subjects: upperSubjects, gradeSubjects: [] },
      };
      for (const [classId, { subjects, gradeSubjects }] of Object.entries(defaults)) {
        const existing = await client.query(`SELECT COUNT(*) as count FROM class_subjects WHERE class_id=$1`, [classId]);
        if (parseInt((existing.rows[0] as any).count, 10) > 0) continue;
        for (const subject of subjects) {
          await run(client,
            `INSERT INTO class_subjects (class_id, subject_name, max_marks, is_grade_subject) VALUES ($1,$2,100,$3) ON CONFLICT DO NOTHING`,
            [classId, subject, gradeSubjects.includes(subject) ? 1 : 0]
          );
        }
      }
    }

    // ── class_subjects.is_default: make "default" a persistent flag instead of a
    // name match recomputed on every load — previously the Manage Subjects screen
    // flagged a subject "Default" by comparing its CURRENT name against a hardcoded
    // list, so renaming a default subject silently reclassified it as "Custom" since
    // the new name no longer matched. Backfill once with today's actual default set
    // so existing behavior is preserved, then renames leave this column untouched.
    await run(client, `ALTER TABLE class_subjects ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0`);
    await run(client,
      `UPDATE class_subjects SET is_default=1
       WHERE is_default=0 AND subject_name IN ('Drawing','English','Hindi','Kannada','Maths','Science','Social Science')`
    );

    // ── class_structure: add sort_order (display ordering for the Classes admin
    // UI) and seed the Navodaya class, which predates that UI and never got a
    // row. BBS is relabeled "Pre Nursery" for display — only the name column
    // changes, since every FK (students.class, class_fee_structure.class, etc.)
    // stores the id "BBS", not the display name, so nothing else needs to move.
    await run(client, `ALTER TABLE class_structure ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0`);
    await run(client, `UPDATE class_structure SET sort_order=0 WHERE id='BBS'`);
    await run(client, `UPDATE class_structure SET sort_order=1 WHERE id='LKG'`);
    await run(client, `UPDATE class_structure SET sort_order=2 WHERE id='UKG'`);
    await run(client, `UPDATE class_structure SET sort_order=3 WHERE id='1'`);
    await run(client, `UPDATE class_structure SET sort_order=4 WHERE id='2'`);
    await run(client, `UPDATE class_structure SET sort_order=5 WHERE id='3'`);
    await run(client, `UPDATE class_structure SET sort_order=6 WHERE id='4'`);
    await run(client, `UPDATE class_structure SET sort_order=7 WHERE id='5'`);
    await run(client, `UPDATE class_structure SET name='Pre Nursery' WHERE id='BBS'`);
    await run(client, `INSERT INTO class_structure (id, name, sections, sort_order) VALUES ('navodaya','Navodaya','["A"]',8) ON CONFLICT (id) DO NOTHING`);

    // ── admin_logins: per-accountant login credentials ──────────────────────
    // New logins get an unguessable password; the super admin uses Generate Password to hand one out.
    // — swap the hashing call below once the real user-management flow is defined.
    try {
      const accountants = await client.query(
        `SELECT id, staff_id, name FROM staff WHERE role='Accountant' AND staff_id IS NOT NULL AND staff_id <> ''`
      );
      for (const row of accountants.rows as { id: number; staff_id: string; name: string }[]) {
        const exists = await client.query(`SELECT id FROM admin_logins WHERE staff_id=$1`, [row.id]);
        if (exists.rows.length > 0) continue;
        const passwordHash = await bcrypt.hash(randomSuffix(24), RULES.bcryptCost);   // nobody knows it: use Generate Password
        await run(client,
          `INSERT INTO admin_logins (username, password_hash, staff_id, name, role, is_active)
           VALUES ($1,$2,$3,$4,'accountant',1) ON CONFLICT (username) DO NOTHING`,
          [row.staff_id, passwordHash, row.id, row.name]
        );
      }
    } catch { /* best-effort backfill — staff table may not exist yet on first boot */ }

    // ── teacher_logins: per-teacher login credentials ───────────────────────
    // New logins get an unguessable password; the super admin uses Generate Password to hand one out.
    // — mirrors admin_logins exactly; swap once real user-management flow exists.
    try {
      const allTeachers = await client.query(
        `SELECT id, teacher_id, name FROM teachers WHERE teacher_id IS NOT NULL AND teacher_id <> ''`
      );
      for (const row of allTeachers.rows as { id: number; teacher_id: string; name: string }[]) {
        const exists = await client.query(`SELECT id FROM teacher_logins WHERE teacher_id=$1`, [row.id]);
        if (exists.rows.length > 0) continue;
        const passwordHash = await bcrypt.hash(randomSuffix(24), RULES.bcryptCost);
        await run(client,
          `INSERT INTO teacher_logins (username, password_hash, teacher_id, name, is_active)
           VALUES ($1,$2,$3,$4,1) ON CONFLICT (username) DO NOTHING`,
          [row.teacher_id, passwordHash, row.id, row.name]
        );
      }
    } catch { /* best-effort backfill — teachers table may not exist yet on first boot */ }

    // ── parent_logins: per-guardian-phone login credentials ─────────────────
    // A parent is identified by guardian phone number (no parents/guardians table
    // exists — father_phone/mother_phone live directly on students). One phone may
    // match multiple student rows (siblings); that match IS the parent-child link.
    // New logins get an unguessable password; the super admin uses Generate Password to hand one out.
    // — mirrors teacher_logins/admin_logins exactly.
    try {
      const guardians = await client.query(`
        SELECT father_phone AS phone, father_name AS name FROM students WHERE father_phone IS NOT NULL AND father_phone <> ''
        UNION
        SELECT mother_phone AS phone, mother_name AS name FROM students WHERE mother_phone IS NOT NULL AND mother_phone <> ''
      `);
      const seen = new Set<string>();
      for (const row of guardians.rows as { phone: string; name: string }[]) {
        if (seen.has(row.phone)) continue;
        seen.add(row.phone);
        const exists = await client.query(`SELECT id FROM parent_logins WHERE username=$1`, [row.phone]);
        if (exists.rows.length > 0) continue;
        const passwordHash = await bcrypt.hash(randomSuffix(24), RULES.bcryptCost);
        await run(client,
          `INSERT INTO parent_logins (username, password_hash, name, is_active)
           VALUES ($1,$2,$3,1) ON CONFLICT (username) DO NOTHING`,
          [row.phone, passwordHash, row.name || "Parent"]
        );
      }
    } catch { /* best-effort backfill — students table may not exist yet on first boot */ }

    // ── content_logins: Content Manager credentials ─────────────────────────
    // New table (not part of the original 41-table baked schema) — single seeded
    // account, matching the design mockup's own "Demo Content Manager Credentials".
    await run(client, `CREATE TABLE IF NOT EXISTS content_logins (
      username TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    )`);
    try {
      // seed only when there is no content manager at all: after the manager renames the account, "content" must not come back
      const exists = await client.query(`SELECT username FROM content_logins LIMIT 1`);
      if (exists.rows.length === 0) {
        // no shipped password: CONTENT_MANAGER_PASSWORD from the environment, else a random one printed once in the server log
        const cmsPassword = process.env.CONTENT_MANAGER_PASSWORD || randomSuffix(14);
        if (!process.env.CONTENT_MANAGER_PASSWORD) console.log(`[setup] content manager login created: username "content", password "${cmsPassword}" (shown once; change it or set CONTENT_MANAGER_PASSWORD)`);
        const passwordHash = await bcrypt.hash(cmsPassword, RULES.bcryptCost);
        await run(client,
          `INSERT INTO content_logins (username, password_hash, name, is_active) VALUES ($1,$2,$3,1) ON CONFLICT (username) DO NOTHING`,
          ["content", passwordHash, "Content Manager"]
        );
      }
    } catch { /* best-effort seed */ }

    // ── mobile_sessions: bearer tokens for the parent mobile app ────────────
    // The web parent portal keeps identity in localStorage; the mobile API
    // (/api/mobile/*) instead issues a random token per login and resolves the
    // parent's phone from it on every request, so a client can't just claim a phone.
    await run(client, `CREATE TABLE IF NOT EXISTS mobile_sessions (
      token TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_used_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      expires_at TEXT NOT NULL
    )`);

    // ── parent notifications (shown in the app's bell list and sent as push messages) ──
    await run(client, `CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      student_id INTEGER,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      dedupe_key TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      read_at TEXT
    )`);
    await run(client, `CREATE INDEX IF NOT EXISTS idx_notifications_phone ON notifications (phone, created_at)`);
    await run(client, `CREATE TABLE IF NOT EXISTS device_tokens (
      token TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'android',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_seen TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await run(client, `CREATE INDEX IF NOT EXISTS idx_device_tokens_phone ON device_tokens (phone)`);
    // the phone's Android version (SDK number) and model, sent by the app: shows which phones can be reached
    await run(client, `ALTER TABLE device_tokens ADD COLUMN sdk INTEGER`);
    await run(client, `ALTER TABLE device_tokens ADD COLUMN model TEXT`);

    // ── indexes: keep the dashboard and list queries fast as the school's data grows ──
    for (const sql of [
      "CREATE INDEX IF NOT EXISTS idx_edit_history_entity ON edit_history (entity_type, entity_id)",
      "CREATE INDEX IF NOT EXISTS idx_fee_collections_student ON fee_collections (student_id)",
      "CREATE INDEX IF NOT EXISTS idx_attendance_entries_student ON attendance_entries (student_id)",
      "CREATE INDEX IF NOT EXISTS idx_attendance_entries_record ON attendance_entries (attendance_record_id)",
      "CREATE INDEX IF NOT EXISTS idx_exam_marks_student ON student_exam_marks (student_id)",
      "CREATE INDEX IF NOT EXISTS idx_subject_marks_mark ON subject_marks (exam_mark_id)",
      "CREATE INDEX IF NOT EXISTS idx_leave_applicant ON leave_applications (applicant_type, applicant_id)",
    ]) await run(client, sql);

    // ── villages: independent master list, decoupled from routes ────────────
    // Villages used to live embedded in routes.areas (JSON array) — only
    // creatable by first picking a route. Now a village can exist unassigned
    // and is attached to route(s) via the route_villages join table below
    // (many-to-many — a village can be a stop on several routes at once).
    // route_id here is a leftover from an earlier one-route-at-a-time version
    // and is no longer written to; routes.areas itself is left in place
    // (unused going forward) too, same "orphan, don't delete" treatment as
    // other deprecated columns.
    await run(client, `CREATE TABLE IF NOT EXISTS villages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      distance_km REAL NOT NULL,
      route_id INTEGER,
      school TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE SET NULL
    )`);
    try {
      const villageCount = await client.query(`SELECT COUNT(*) as count FROM villages`);
      if (parseInt((villageCount.rows[0] as any).count, 10) === 0) {
        const routesRes = await client.query(`SELECT id, areas, school FROM routes`);
        const now = new Date().toISOString();
        for (const route of routesRes.rows as { id: number; areas: string; school: string }[]) {
          let areas: { name: string; distanceKm: number }[] = [];
          try { areas = JSON.parse(route.areas || "[]"); } catch { areas = []; }
          for (const a of areas) {
            await run(client,
              `INSERT INTO villages (name, distance_km, route_id, school, created_by, created_at) VALUES ($1,$2,$3,$4,$5,$6)`,
              [a.name, a.distanceKm, route.id, route.school, "System (villages migration)", now]
            );
          }
        }
      }
    } catch { /* best-effort backfill */ }

    // ── route_villages: many-to-many join, a village can stop on several routes ──
    // Sole source of truth for which routes a village currently serves.
    await run(client, `CREATE TABLE IF NOT EXISTS route_villages (
      route_id INTEGER NOT NULL,
      village_id INTEGER NOT NULL,
      PRIMARY KEY (route_id, village_id),
      FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE,
      FOREIGN KEY (village_id) REFERENCES villages(id) ON DELETE CASCADE
    )`);
    try {
      const rvCount = await client.query(`SELECT COUNT(*) as count FROM route_villages`);
      if (parseInt((rvCount.rows[0] as any).count, 10) === 0) {
        const assignedVillages = await client.query(`SELECT id, route_id FROM villages WHERE route_id IS NOT NULL`);
        for (const v of assignedVillages.rows as { id: number; route_id: number }[]) {
          await run(client, `INSERT INTO route_villages (route_id, village_id) VALUES ($1,$2)`, [v.route_id, v.id]);
        }
      }
    } catch { /* best-effort backfill */ }

    // ── teacher_attendance: the office marks each teacher Present / Absent per day ──────────
    await run(client, `CREATE TABLE IF NOT EXISTS teacher_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL,
      marked_by TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE (teacher_id, date),
      FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
    )`);

    // ── staff_attendance: the office marks each staff member (driver, helper, accountant ...) Present / Absent per day ──
    await run(client, `CREATE TABLE IF NOT EXISTS staff_attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staff_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL,
      marked_by TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE (staff_id, date),
      FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE CASCADE
    )`);

    // ── salary_payments: one row per person per month, written when the super admin clicks "Make a Payment" ──
    // The unique key makes a second payment for the same month impossible, whatever happens at the same moment.
    await run(client, `CREATE TABLE IF NOT EXISTS salary_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_type TEXT NOT NULL,
      person_id INTEGER NOT NULL,
      month TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT,
      actual_salary INTEGER NOT NULL,
      present INTEGER NOT NULL DEFAULT 0,
      absent INTEGER NOT NULL DEFAULT 0,
      paid_leave INTEGER NOT NULL DEFAULT 0,
      cutoff INTEGER NOT NULL DEFAULT 0,
      days_in_month INTEGER NOT NULL,
      payable INTEGER NOT NULL,
      calculated_payable INTEGER,
      payment_mode TEXT,
      status TEXT NOT NULL DEFAULT 'Paid',
      paid_by TEXT,
      paid_at TEXT NOT NULL,
      expenditure_id INTEGER,
      UNIQUE (person_type, person_id, month)
    )`);

    // the amount the formula gave, kept when the super admin edits the amount at payment time (older tables get the column here)
    await run(client, `ALTER TABLE salary_payments ADD COLUMN calculated_payable INTEGER`);

    // ── expense reminders (super admin / accountant) and the office's bell list ──
    await run(client, `CREATE TABLE IF NOT EXISTS expense_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      remind_date TEXT NOT NULL,
      amount INTEGER NOT NULL,
      description TEXT NOT NULL,
      duration_days INTEGER NOT NULL DEFAULT 1,
      days_before INTEGER NOT NULL DEFAULT 0,
      remind_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      created_by TEXT,
      created_at TEXT NOT NULL,
      paid_at TEXT
    )`);
    // the reminder's date is the due date; alerts start this many days before it (older tables get the column here)
    await run(client, `ALTER TABLE expense_reminders ADD COLUMN days_before INTEGER NOT NULL DEFAULT 0`);
    // one alert per reminder per day: the unique key is what keeps two app copies from both alerting
    await run(client, `CREATE TABLE IF NOT EXISTS staff_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reminder_id INTEGER,
      fire_date TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE (reminder_id, fire_date)
    )`);
    // who a notification is for (superadmin, accountants, accountant:<id>, teachers, teacher:<id>, office), what it is about and where it opens
    await run(client, `ALTER TABLE staff_notifications ADD COLUMN audience TEXT NOT NULL DEFAULT 'office'`);
    await run(client, `ALTER TABLE staff_notifications ADD COLUMN type TEXT`);
    await run(client, `ALTER TABLE staff_notifications ADD COLUMN link TEXT`);
    await run(client, `ALTER TABLE staff_notifications ADD COLUMN actor TEXT`);
    await run(client, `ALTER TABLE staff_notifications ADD COLUMN dedupe_key TEXT`);
    await run(client, `CREATE INDEX IF NOT EXISTS idx_staff_notifications_audience ON staff_notifications (audience, id)`);

    // ── leave requests: full day, or half day in session 1 (morning) / session 2 (afternoon) ──
    await run(client, `ALTER TABLE leave_applications ADD COLUMN leave_session TEXT NOT NULL DEFAULT 'Full Day'`);

    // ── homework: daily per class+section+subject, teacher-assigned ──────────
    // Modeled on attendance_records (per-day, keyed on date+class+section). One row
    // per (date, class, section, subject); the teacher POST upserts on that key so a
    // subject's homework can be edited. Parents read the current day's rows for their
    // child's class+section. "Resets" naturally — a new date simply has no rows yet.
    await run(client, `CREATE TABLE IF NOT EXISTS homework (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      class_id TEXT NOT NULL,
      section TEXT NOT NULL,
      subject TEXT NOT NULL,
      content TEXT NOT NULL,
      assigned_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (date, class_id, section, subject),
      FOREIGN KEY (class_id) REFERENCES class_structure(id)
    )`);
    await run(client, `ALTER TABLE homework ADD COLUMN image TEXT`);   // a picture of the homework (optional)

    // ── admission_enquiries: public "Admission Enquiry" form submissions ─────
    // Written by the public Contact page (no auth), read/updated by Super
    // Admin and Admin/Accountant via the shared DashboardShell.
    await run(client, `CREATE TABLE IF NOT EXISTS admission_enquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_name TEXT NOT NULL,
      parent_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      class_applying_for TEXT,
      status TEXT NOT NULL DEFAULT 'New',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    // ── student_report_extras: the five common report-card grades, once per year ──
    await run(client, `CREATE TABLE IF NOT EXISTS student_report_extras (
      student_id INTEGER NOT NULL,
      academic_year TEXT NOT NULL,
      co_curricular TEXT,
      cultural TEXT,
      values_morals TEXT,
      communication TEXT,
      discipline TEXT,
      updated_by TEXT,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (student_id, academic_year),
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    )`);

    // ── Transport: a student points at their drop-point village; the route follows the village ──
    // One village belongs to at most one route, so picking the drop point decides the route and bus.
    await run(client, `ALTER TABLE students ADD COLUMN drop_village_id INTEGER REFERENCES villages(id)`);
    // Backfill from the old text name, preferring the village that is a stop on the student's own route.
    await run(client, `UPDATE students SET drop_village_id = COALESCE(
        (SELECT v.id FROM villages v JOIN route_villages rv ON rv.village_id = v.id
          WHERE v.name = students.drop_point AND rv.route_id = students.transport_route_id LIMIT 1),
        (SELECT v.id FROM villages v WHERE v.name = students.drop_point ORDER BY v.id LIMIT 1))
      WHERE drop_village_id IS NULL AND drop_point IS NOT NULL AND drop_point <> ''`);
    try {
      const dup = await client.query(`SELECT village_id FROM route_villages GROUP BY village_id HAVING COUNT(*) > 1`);
      if (dup.rows.length) console.warn(`[migrate] villages on more than one route (fix in Transport): ${dup.rows.map((r: any) => r.village_id).join(", ")}`);
    } catch { /* report only */ }
    // Fails quietly while duplicates remain; the API keeps one route per village either way.
    await run(client, `CREATE UNIQUE INDEX IF NOT EXISTS ux_route_villages_village ON route_villages(village_id)`);

    // ── event_audience: which class-sections an event is for. No rows = everyone ──
    await run(client, `CREATE TABLE IF NOT EXISTS event_audience (
      event_id INTEGER NOT NULL,
      class_id TEXT NOT NULL,
      section TEXT NOT NULL,
      PRIMARY KEY (event_id, class_id, section),
      FOREIGN KEY (event_id) REFERENCES school_events(id) ON DELETE CASCADE
    )`);
    // ── Report card PE / Cursive chosen on the Report Card page (used when Marks Entry has none) ──
    await run(client, `ALTER TABLE student_report_extras ADD COLUMN pe TEXT`);
    await run(client, `ALTER TABLE student_report_extras ADD COLUMN cursive TEXT`);

    // ── "Ab": the student was absent for that subject (shown as Ab, counted as 0 marks) ──
    await run(client, `ALTER TABLE subject_marks ADD COLUMN is_absent INTEGER NOT NULL DEFAULT 0`);
    await run(client, `ALTER TABLE parent_subject_marks ADD COLUMN is_absent INTEGER NOT NULL DEFAULT 0`);
    // an oral + written subject: absent for one part only (that part counts 0, the other as marked)
    for (const t of ["subject_marks", "parent_subject_marks"]) {
      await run(client, `ALTER TABLE ${t} ADD COLUMN oral_absent INTEGER NOT NULL DEFAULT 0`);
      await run(client, `ALTER TABLE ${t} ADD COLUMN written_absent INTEGER NOT NULL DEFAULT 0`);
    }

    // ── Photos, videos and voice notes (homework, events, gallery); the files are in data/media (see lib/media.ts) ──
    await run(client, `CREATE TABLE IF NOT EXISTS media_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file_name TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL,
      mime TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      duration_sec REAL,
      owner TEXT NOT NULL,
      owner_id INTEGER,
      album_id INTEGER,
      original_name TEXT,
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`);
    await run(client, `CREATE INDEX IF NOT EXISTS idx_media_owner ON media_files (owner, owner_id)`);
    await run(client, `CREATE INDEX IF NOT EXISTS idx_media_album ON media_files (album_id)`);
    await run(client, `CREATE TABLE IF NOT EXISTS gallery_albums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      is_permanent INTEGER NOT NULL DEFAULT 0,
      created_by TEXT,
      created_at TEXT NOT NULL
    )`);
    // one Permanent Album, never cleaned up (500 MB at most)
    await run(client, `INSERT INTO gallery_albums (name, is_permanent, created_by, created_at)
      SELECT 'Permanent Album', 1, 'system', CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM gallery_albums WHERE is_permanent = 1)`);
    await run(client, `ALTER TABLE homework ADD COLUMN video_id INTEGER`);
    await run(client, `ALTER TABLE homework ADD COLUMN audio_id INTEGER`);
    await run(client, `ALTER TABLE school_events ADD COLUMN video_id INTEGER`);
    await run(client, `ALTER TABLE school_events ADD COLUMN completed_at TEXT`);   // when it was marked Completed (its video goes 7 days later)

    // ── Trigger Notification: a line for every reminder the office sent (event, scope, how many, who, when) ──
    await run(client, `CREATE TABLE IF NOT EXISTS notification_trigger_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event TEXT NOT NULL,
      class_id TEXT,
      section TEXT,
      sent_count INTEGER NOT NULL DEFAULT 0,
      sent_by TEXT,
      sent_at TEXT NOT NULL
    )`);
    // who an event is for: all (everyone), classes (staff + parents of the event_audience class-sections), staff (staff logins only)
    await run(client, `ALTER TABLE school_events ADD COLUMN audience_type TEXT NOT NULL DEFAULT 'all'`);
    await run(client, `UPDATE school_events SET audience_type = 'classes' WHERE audience_type = 'all' AND id IN (SELECT event_id FROM event_audience)`);

    migrated = true;
  } finally {
    client.release();
  }
}

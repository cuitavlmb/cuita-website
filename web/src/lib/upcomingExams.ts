// "Upcoming Exams" for parents and teachers: the exam timetables of some classes that are not over yet.
//   upcoming = not marked Complete by the office, and the end date is today or later (the school's day)
//   order    = the soonest start first; each exam's subjects by date and time
import pool from "./db";
import { runMigrations } from "./migrate";
import { schoolDate, daysBetween } from "./salary";
import { RULES } from "@/config/school.config";

export interface UpcomingExamEntry {
  subject: string; date: string; startTime: string; endTime: string;
  oralStartTime: string | null; oralEndTime: string | null;
  maxMarks: number | null; maxOral: number | null; maxWritten: number | null;
}
export interface UpcomingExam {
  id: number; examName: string; examMode: string; classId: string; className: string;
  startDate: string; endDate: string; status: "Upcoming" | "Ongoing"; daysToGo: number;
  entries: UpcomingExamEntry[];
}

/** The classes whose exams a child sits: their own class, and the Navodaya class for a Navodaya-flagged child. */
export function childExamClasses(child: { class?: unknown; has_navodaya?: unknown }): string[] {
  const out = [String(child.class ?? "")].filter(Boolean);
  if (Number(child.has_navodaya ?? 0) && !out.includes(RULES.navodayaClassId)) out.push(RULES.navodayaClassId);
  return out;
}

export async function upcomingExams(classIds: string[], today: string = schoolDate()): Promise<UpcomingExam[]> {
  const ids = [...new Set(classIds.map(String).filter(Boolean))];
  if (ids.length === 0) return [];
  await runMigrations();
  const ph = ids.map((_, i) => `$${i + 2}`).join(",");
  const rows = (await pool.query(`
    SELECT et.id, et.exam_name, et.exam_mode, et.class_num, et.start_date, et.end_date, cs.name AS class_name,
      COALESCE(json_group_array(json_object('subject',ete.subject,'date',ete.date,'startTime',ete.start_time,'endTime',ete.end_time,
        'oralStartTime',ete.oral_start_time,'oralEndTime',ete.oral_end_time,'maxMarks',ete.max_marks,'maxOral',ete.max_oral,'maxWritten',ete.max_written)
        ORDER BY ete.date, ete.start_time) FILTER (WHERE ete.id IS NOT NULL), '[]') AS entries
    FROM exam_timetables et
    LEFT JOIN exam_timetable_entries ete ON ete.exam_timetable_id = et.id
    LEFT JOIN class_structure cs ON cs.id = et.class_num
    WHERE COALESCE(et.is_completed, 0) = 0 AND et.end_date >= $1 AND et.class_num IN (${ph})
    GROUP BY et.id
    ORDER BY et.start_date, et.class_num, et.id`, [today, ...ids])).rows as any[];
  return rows.map(r => ({
    id: Number(r.id),
    examName: String(r.exam_name ?? ""),
    examMode: String(r.exam_mode ?? "written"),
    classId: String(r.class_num),
    className: String(r.class_name ?? r.class_num),
    startDate: String(r.start_date),
    endDate: String(r.end_date),
    status: String(r.start_date) <= today ? "Ongoing" : "Upcoming",
    daysToGo: Math.max(0, daysBetween(today, String(r.start_date))),
    entries: r.entries ? JSON.parse(r.entries) : [],
  }));
}

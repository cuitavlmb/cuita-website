import { NextResponse } from "next/server";

// Turns any error thrown inside a route into a status code + a message that is safe to show a user.
// Raw database text (table and column names, SQL) never leaves the server; the real error is only logged.
const FIELD_LABELS: Record<string, string> = {
  admission_number: "Admission Number",
  roll_no: "Roll Number",
  reg_no: "Registration Number",
  student_id: "Student ID",
  teacher_id: "Teacher ID",
  staff_id: "Staff ID",
  receipt_no: "Receipt Number",
};

const label = (column: string) => FIELD_LABELS[column] || column.replace(/_/g, " ");

export function friendlyDbError(e: any): { status: number; message: string } {
  const msg = String(e?.message || "");
  if (e?.code === "SQLITE_CONSTRAINT_UNIQUE" || /UNIQUE constraint failed/i.test(msg)) {
    const column = /UNIQUE constraint failed: \w+\.(\w+)/.exec(msg)?.[1];
    return { status: 409, message: `${column ? label(column) : "value"} already exists — it must be unique per student.` };
  }
  if (e?.code === "SQLITE_CONSTRAINT_NOTNULL" || /NOT NULL constraint failed/i.test(msg)) {
    const column = /NOT NULL constraint failed: \w+\.(\w+)/.exec(msg)?.[1];
    return { status: 400, message: `${column ? label(column) : "A required field"} is required.` };
  }
  if (e?.code === "SQLITE_CONSTRAINT_FOREIGNKEY" || /FOREIGN KEY constraint failed/i.test(msg)) {
    return { status: 409, message: "This is linked to other records (or refers to something that does not exist), so it cannot be saved or deleted." };
  }
  if (e?.code === "SQLITE_CONSTRAINT_CHECK" || /CHECK constraint failed/i.test(msg)) {
    return { status: 400, message: "One of the values is not allowed." };
  }
  if (e instanceof SyntaxError) return { status: 400, message: "The request could not be read." };
  console.error("[api error]", msg);
  return { status: 500, message: "Something went wrong. Please try again." };
}

export function dbError(e: any) {
  const { status, message } = friendlyDbError(e);
  return NextResponse.json({ error: message }, { status });
}

export function safeMessage(e: any): string {
  return friendlyDbError(e).message;
}

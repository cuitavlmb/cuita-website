// Full day / half day (session 1, session 2) leave requests.
// covers: src/lib/leaveSession.ts
// covers: src/lib/staffAttendance.ts
import { describe, it, expect } from "vitest";
import { leaveDays, readLeaveSession, leaveSessionLabel } from "../../src/lib/leaveSession";
import { staffAttShort, absentWeight, staffAttLabel } from "../../src/lib/staffAttendance";

describe("LVS leave sessions", () => {
  it("LVS-1 days: a half day is 0.5, a full day counts every calendar day", () => {
    expect(leaveDays("2031-01-05", "2031-01-05", "Session 1")).toBe(0.5);
    expect(leaveDays("2031-01-05", "2031-01-05", "Session 2")).toBe(0.5);
    expect(leaveDays("2031-01-05", "2031-01-05", "Full Day")).toBe(1);
    expect(leaveDays("2031-01-30", "2031-02-02", "Full Day")).toBe(4);
  });
  it("LVS-2 no session means a full day; a half day must be one day; unknown sessions are refused", () => {
    expect(readLeaveSession(undefined, "2031-01-05", "2031-01-06")).toEqual({ session: "Full Day" });
    expect(readLeaveSession("Session 2", "2031-01-05", "2031-01-05")).toEqual({ session: "Session 2" });
    expect("error" in readLeaveSession("Session 1", "2031-01-05", "2031-01-06")).toBe(true);
    expect("error" in readLeaveSession("Morning", "2031-01-05", "2031-01-05")).toBe(true);
  });
  it("LVS-3 labels", () => {
    expect(leaveSessionLabel("Session 1")).toBe("Half day (Session 1)");
    expect(leaveSessionLabel(undefined)).toBe("Full day");
  });
});

describe("SATT teacher / staff attendance statuses", () => {
  it("SATT-1 P / FA / HA and their weight in absent days", () => {
    expect(["Present", "Absent", "Half Day Absent"].map(staffAttShort)).toEqual(["P", "FA", "HA"]);
    expect(["Present", "Absent", "Half Day Absent", "Late"].map(absentWeight)).toEqual([0, 1, 0.5, 0]);
    expect(staffAttLabel("Half Day Absent")).toBe("Half day absent (HA)");
  });
});

import { describe, it, expect } from "vitest";
import { parseServerTs, fmtLocalDateTime } from "@/lib/timestamps";

describe("parseServerTs", () => {
  it("reads SQLite CURRENT_TIMESTAMP (no zone) as UTC", () => {
    expect(parseServerTs("2026-11-10 14:21:24")?.toISOString()).toBe("2026-11-10T14:21:24.000Z");
  });
  it("keeps exact moments with Z or an offset", () => {
    expect(parseServerTs("2026-11-10T14:21:24.000Z")?.toISOString()).toBe("2026-11-10T14:21:24.000Z");
    expect(parseServerTs("2026-11-10T19:51:24+05:30")?.toISOString()).toBe("2026-11-10T14:21:24.000Z");
  });
  it("reads old phone-app stamps (T, no zone) as school time", () => {
    expect(parseServerTs("2026-11-10T19:51:24.123")?.toISOString()).toBe("2026-11-10T14:21:24.123Z");
  });
  it("returns null for empty or unreadable values", () => {
    expect(parseServerTs("")).toBeNull();
    expect(parseServerTs(null)).toBeNull();
    expect(parseServerTs("not a date")).toBeNull();
    expect(fmtLocalDateTime("not a date")).toBe("");
  });
});

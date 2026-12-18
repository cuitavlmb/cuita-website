import { startReminderTimer } from "./lib/reminderScheduler";
import { startMediaCleanupTimer } from "./lib/mediaCleanup";

// Node runtime only (see instrumentation.ts). Not while `next build` collects the pages.
if (process.env.NEXT_PHASE !== "phase-production-build") {
  startReminderTimer();
  startMediaCleanupTimer();   // homework / event / gallery media past their keep time
}

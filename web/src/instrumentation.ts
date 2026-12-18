// Runs once when the app process starts. Starts the expense-reminder timer (Node only).
// The Node-only code (database, push) lives in instrumentation-node.ts and is imported inside this exact `if`: Next.js then
// leaves it out of the edge bundle (a plain early return is not enough, `next dev` would try to bundle the database for the edge).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}

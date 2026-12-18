// What the app tells the server about the phone when it registers for notifications (all optional, for troubleshooting):
// the Android version as its SDK number (24 = Android 7.0, 26 = 8.0 ...) and the brand + model.
export function deviceInfoOf(b: Record<string, unknown>): { sdk: number | null; model: string | null } {
  const sdk = Number(b.sdk);
  const model = String(b.model ?? "").replace(/[^\w .\-()+/]/g, "").trim().slice(0, 60);
  return { sdk: Number.isInteger(sdk) && sdk > 0 && sdk < 100 ? sdk : null, model: model || null };
}

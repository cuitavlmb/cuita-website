// The notifications the office can send on demand from "Trigger Notification". Each event has its own screen;
// a new event is one more entry here plus its screen (web: TriggerNotification.tsx, app: trigger_notification.dart).
export interface TriggerEvent { key: string; title: string; description: string }

export const TRIGGER_EVENTS: TriggerEvent[] = [
  { key: "pending-fee", title: "Pending Fee Reminder", description: "Remind parents of the fee still due. Only parents of students with a pending fee are notified." },
];

export const inr = (n: number) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;

/** The text a parent gets for a pending fee ({name} is filled in with the child's name by notifyStudents). */
export const pendingFeeMessage = (pending: number, className: string, section: string) => ({
  title: "Fee reminder",
  body: `${inr(pending)} school fee is pending for {name} (${className} ${section}). Please pay at the school office.`,
});

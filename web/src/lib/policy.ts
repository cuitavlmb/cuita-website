import type { Role } from "./auth";

// WHO MAY CALL WHAT. Every /api request is checked here by src/proxy.ts before the route runs:
//   public  -> no login needed (login forms, the public website, the enquiry form, uploaded images)
//   else    -> a valid login cookie is required (401) and the role must be allowed for that route+method (403)
// A route that is missing from this table is closed to everyone except the super admin, so a new route can never
// be left open by accident. /api/mobile/* has its own bearer-token check and is skipped by the proxy.

type Methods = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Rule = { path: RegExp; methods: Methods[] | "*"; roles: Role[] };

const WRITE: Methods[] = ["POST", "PUT", "PATCH", "DELETE"];
const p = (s: string) => new RegExp(`^${s}(/.*)?$`);

export const PUBLIC: { path: RegExp; methods: Methods[] }[] = [
  { path: /^super-admin\/login$/, methods: ["POST"] },
  { path: /^super-admin\/admin-login$/, methods: ["POST"] },
  { path: /^teacher\/login$/, methods: ["POST"] },
  { path: /^parent\/login$/, methods: ["POST"] },
  { path: /^content\/login$/, methods: ["POST"] },
  { path: /^auth\/logout$/, methods: ["POST"] },
  { path: /^public\/enquiries$/, methods: ["POST"] },
  { path: /^content\/website-content$/, methods: ["GET"] },
  { path: /^content\/uploads\/[^/]+$/, methods: ["GET"] },
  { path: /^people\/photo\/[^/]+$/, methods: ["GET"] },
];

const SA: Role[] = ["superadmin"];
const SA_AC: Role[] = ["superadmin", "accountant"];
const EVERYONE: Role[] = ["superadmin", "accountant", "teacher", "parent"];

// First matching rule wins. Super admin is always allowed (checked before this table).
const RULES: Rule[] = [
  // identity
  { path: /^auth\/me$/, methods: ["GET"], roles: ["superadmin", "accountant", "teacher", "parent", "content"] },

  // role-specific portals
  { path: p("accountant"), methods: "*", roles: ["accountant"] },
  { path: p("teacher"), methods: "*", roles: ["teacher"] },
  { path: p("parent"), methods: "*", roles: ["parent"] },
  { path: /^content\/upload$/, methods: ["POST"], roles: ["superadmin", "accountant", "content"] },
  { path: /^content\/website-content$/, methods: ["PUT"], roles: ["superadmin", "content"] },
  { path: p("content"), methods: "*", roles: ["content"] },
  { path: /^people\/photo\/[^/]+$/, methods: ["POST", "DELETE"], roles: SA_AC },

  // people and passwords: super admin only
  // (salary is hidden from accountants inside the routes; a teacher may reset a parent password only for their own class, checked in the route)
  { path: /^super-admin\/students\/[^/]+\/password$/, methods: "*", roles: ["superadmin", "accountant", "teacher"] },
  { path: /^super-admin\/students\/[^/]+\/kannada$/, methods: ["GET", "PATCH"], roles: SA_AC },     // the Kannada name and address used on the Kannada certificates
  { path: p("super-admin/staff-roles"), methods: WRITE, roles: SA },
  { path: /^super-admin\/staff\/[^/]+\/password$/, methods: "*", roles: SA },   // would let an accountant mint accountant logins
  { path: /^super-admin\/students\/[^/]+\/reset-academics$/, methods: "*", roles: SA },

  // academics set-up: super admin writes; everyone logged in can read what their screens need
  { path: p("super-admin/(classes|schools|subjects|exam-types|system-settings|leave-types|event-types|payment-modes|upi-accounts|expenditure-categories)"), methods: WRITE, roles: SA },
  { path: p("super-admin/exam-timetables"), methods: WRITE, roles: SA },

  // teachers take attendance and enter marks
  { path: p("super-admin/attendance"), methods: ["POST"], roles: ["superadmin", "teacher"] },
  { path: /^super-admin\/exam-marks\/send$/, methods: ["POST"], roles: SA_AC },        // "Send marks to Parent": office only, never a teacher
  { path: p("super-admin/exam-marks"), methods: ["POST"], roles: ["superadmin", "accountant", "teacher"] },
  // leave applications: teachers and parents apply and withdraw their own; accountants and admin manage
  { path: p("super-admin/leaves"), methods: ["GET", "POST", "DELETE"], roles: EVERYONE },
  { path: p("super-admin/leaves"), methods: ["PUT"], roles: ["teacher"] },   // approve / reject (a teacher: students only, checked in the route)

  // reads the teacher and parent screens need (the route itself narrows the data to the caller)
  { path: p("super-admin/(dashboard-stats|attendance|exam-marks|exam-timetables|exam-types|classes|events|event-types|leave-types|schools|subjects|villages|fee-structure|system-settings|report-extras|upi-accounts|payment-modes)"), methods: ["GET"], roles: EVERYONE },

  // PDFs the app downloads: drawn on the server with the same code as the web. A teacher is limited to their own classes in the route.
  { path: p("pdf/(report-card|report-card-summary|hall-ticket|results)"), methods: ["GET"], roles: ["superadmin", "accountant", "teacher"] },
  { path: p("pdf/teacher-experience-letter"), methods: ["GET"], roles: SA },            // a teacher's service letter: super admin only
  { path: p("pdf/(receipt|study-certificate|drudikarana|rural-study-certificate|study-certificate-371j|fee-statement|timetables)"), methods: ["GET"], roles: SA_AC },

  // an accountant cannot add or delete teachers or staff, and cannot change the fee structure (he may edit basic details; the routes narrow that)
  { path: /^super-admin\/teachers$/, methods: ["POST"], roles: SA },
  { path: /^super-admin\/teachers\/[^/]+$/, methods: ["DELETE"], roles: SA },
  { path: /^super-admin\/staff$/, methods: ["POST"], roles: SA },
  { path: /^super-admin\/staff\/[^/]+$/, methods: ["DELETE"], roles: SA },
  { path: p("super-admin/fee-structure"), methods: WRITE, roles: SA },

  // salary: what a person is paid and paying it is for the super admin only (the generic rule below would let accountants in)
  { path: p("super-admin/salary"), methods: "*", roles: SA },
  // a staff phone registers for reminder push messages
  { path: /^staff-devices$/, methods: ["GET", "POST", "DELETE"], roles: ["superadmin", "accountant", "teacher"] },
  { path: /^staff-devices\/test$/, methods: ["POST"], roles: ["superadmin", "accountant", "teacher"] },
  { path: /^staff-notifications$/, methods: ["GET", "POST"], roles: ["superadmin", "accountant", "teacher"] },

  // photos, videos and voice notes: everyone logged in may open what their screens show and the gallery (the routes
  // narrow it: a parent only their child's homework, visible events and the gallery). Uploading and deleting are
  // checked in the routes too (teacher: homework; super admin: events; office: gallery; delete: the uploader).
  { path: /^media\/upload$/, methods: ["POST"], roles: ["superadmin", "accountant", "teacher"] },
  { path: /^media\/usage$/, methods: ["GET"], roles: SA_AC },
  { path: /^media\/[^/]+$/, methods: ["GET", "DELETE"], roles: EVERYONE },
  { path: p("gallery/albums"), methods: ["GET"], roles: EVERYONE },
  { path: p("gallery/albums"), methods: ["POST", "PATCH", "DELETE"], roles: SA_AC },

  // Trigger Notification (e.g. pending fee reminders to parents): the office only
  { path: p("super-admin/notification-triggers"), methods: "*", roles: SA_AC },

  // the super admin's own username / password: nobody else (the generic rule below also lets accountants in)
  { path: p("super-admin/account"), methods: "*", roles: SA },

  // money, enquiries and the rest of the admin area: super admin and accountant
  { path: p("super-admin"), methods: "*", roles: SA_AC },
];

export type Decision = "public" | "unauthenticated" | "forbidden" | "allow";

export function decide(role: Role | null, method: string, rawPath: string): Decision {
  const path = rawPath.replace(/^\/api\//, "").replace(/\/+$/, "");
  const m = method.toUpperCase() as Methods;
  if (PUBLIC.some(r => r.path.test(path) && r.methods.includes(m))) return "public";
  if (!role) return "unauthenticated";
  if (role === "superadmin") return "allow";
  for (const r of RULES) {
    if (!r.path.test(path)) continue;
    if (r.methods !== "*" && !r.methods.includes(m)) continue;
    return r.roles.includes(role) ? "allow" : "forbidden";
  }
  return "forbidden";
}

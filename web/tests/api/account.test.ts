// ACC: the super admin's "Change Username / Password" - rules, who may use it, what it changes everywhere.
import { describe, it, expect, afterAll, beforeAll } from "vitest";
import { get, post, api, anon, cookieOf, withCookie } from "../helpers/api";
import { makeTeacher, makeStudent, uniq, cleanupTestData } from "../helpers/fixtures";
import { one, db } from "../helpers/db";
import { mint, teacherSession, parentSession, accountantSession } from "../helpers/session";

const ORIGINAL = { user: "superadmin", pw: "admin@2026" };
let creds = { ...ORIGINAL };

// each group of tests uses its own "client address" so the guessing protection of one group never blocks another
const from = (ip: string) => ({ "x-forwarded-for": ip });
const login = (c = creds, ip = "10.1.1.1") => post("/api/super-admin/login", { username: c.user, password: c.pw }, { "x-test-as": "anon", ...from(ip) });
const asAdmin = async (ip = "10.1.1.1") => ({ ...cookieOf(await login(creds, ip)), ...from(ip) });

function reset() {
  db().prepare("DELETE FROM superadmin_account").run();
  db().prepare("DELETE FROM auth_revocations WHERE role = 'superadmin'").run();
  creds = { ...ORIGINAL };
}
beforeAll(async () => { await get("/api/super-admin/classes"); reset(); });   // (the first call makes sure the tables exist)
afterAll(() => { reset(); cleanupTestData(); });

describe("API-ACC who may change the super admin username / password", () => {
  it("API-ACC-1 only the logged-in super admin: anonymous 401, every other role 403", async () => {
    const t = await makeTeacher(); const s = await makeStudent();
    const others = [
      await mint(accountantSession(1)), await mint(teacherSession(t)), await mint(parentSession(s.fatherPhone)),
    ].map(withCookie);
    for (const [m, p, body] of [["GET", "/api/super-admin/account", undefined], ["POST", "/api/super-admin/account/username", { newUsername: "Hacker", currentPassword: "x" }], ["POST", "/api/super-admin/account/password", { currentPassword: "x", newPassword: "Hacker1234" }]] as const) {
      expect((await api(m, p, body, { ...anon, ...from("10.2.2.2") })).status, `${m} ${p} anonymous`).toBe(401);
      for (const h of others) expect((await api(m, p, body, { ...h, ...from("10.2.2.2") })).status, `${m} ${p} other role`).toBe(403);
    }
    expect(one("SELECT COUNT(*) c FROM superadmin_account")!.c, "nothing was changed").toBe(0);
  });

  it("API-ACC-2 the account shows the login name and the display name (\"Super Admin\" until it is changed)", async () => {
    const r = await get("/api/super-admin/account", await asAdmin());
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ username: "superadmin", displayName: "Super Admin" });
  });
});

describe("API-ACC the rules of Change Username", () => {
  const url = "/api/super-admin/account/username";
  it("API-ACC-3 empty, too short, over 20 characters, bad characters, wrong current password and same name are refused", async () => {
    const h = await asAdmin("10.3.3.3");
    const cases: [any, RegExp][] = [
      [{ newUsername: "", currentPassword: creds.pw }, /new username/i],
      [{ newUsername: "ab", currentPassword: creds.pw }, /at least 3/i],
      [{ newUsername: "a".repeat(21), currentPassword: creds.pw }, /at most 20/i],
      [{ newUsername: "bad name!", currentPassword: creds.pw }, /letters, numbers/i],
      [{ newUsername: "ValidName", currentPassword: "" }, /current password/i],
      [{ newUsername: "ValidName", currentPassword: "wrong-password" }, /current password is incorrect/i],
      [{ newUsername: "superadmin", currentPassword: creds.pw }, /different/i],
      [{ newUsername: "SUPERADMIN", currentPassword: creds.pw }, /different/i],
    ];
    for (const [body, msg] of cases) {
      const r = await post(url, body, h);
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.json.error, JSON.stringify(body)).toMatch(msg);
    }
    expect(one("SELECT COUNT(*) c FROM superadmin_account")!.c).toBe(0);
    expect((await login(creds, "10.3.3.3")).status, "the old login still works").toBe(200);
    // letters of any language are fine (see API-ACC-4b); a space inside is not
    expect((await post(url, { newUsername: "two words", currentPassword: creds.pw }, h)).status).toBe(400);
  });

  it("API-ACC-4 exactly 20 characters is accepted", async () => {
    const h = await asAdmin("10.3.3.4");
    const name = "Twenty_Chars_Name_01";           // 20
    expect(name).toHaveLength(20);
    const r = await post(url, { newUsername: name, currentPassword: creds.pw }, h);
    expect(r.status, r.text).toBe(200);
    creds.user = name;
  });
});

describe("API-ACC a username may use letters of any language", () => {
  it("API-ACC-4b a Kannada username is accepted and can log in", async () => {
    const h = await asAdmin("10.3.3.5");
    const name = "ಪ್ರಾಂಶುಪಾಲ";
    const r = await post("/api/super-admin/account/username", { newUsername: name, currentPassword: creds.pw }, h);
    expect(r.status, r.text).toBe(200);
    creds.user = name;
    expect((await login(creds, "10.3.3.5")).status).toBe(200);
  });
});

describe("API-ACC changing the username changes it everywhere", () => {
  it("API-ACC-5 the new name logs in, the old one does not, old logins end, and old \"Super Admin\" records show the new name", async () => {
    reset();
    const t = await makeTeacher();                                                    // created by "Super Admin"
    expect(one<{ created_by: string }>("SELECT created_by FROM teachers WHERE id = ?", t.id)!.created_by).toBe("Super Admin");
    const oldCookie = await asAdmin("10.4.4.4");
    const r = await post("/api/super-admin/account/username", { newUsername: "Principal01", currentPassword: creds.pw }, oldCookie);
    expect(r.status, r.text).toBe(200);
    expect(r.json).toMatchObject({ ok: true, username: "Principal01" });
    creds.user = "Principal01";

    expect((await login({ user: "superadmin", pw: creds.pw }, "10.4.4.5")).status, "the old username").toBe(401);
    const again = await login(creds, "10.4.4.5");
    expect(again.status, "the new username").toBe(200);
    expect(again.json, "the phone app shows this name").toMatchObject({ ok: true, name: "Principal01", username: "Principal01" });
    expect((await get("/api/super-admin/account", oldCookie)).status, "an older login ended").toBe(401);

    const fresh = cookieOf(r);
    expect((await get("/api/auth/me", fresh)).json.name).toBe("Principal01");
    expect((await get("/api/super-admin/account", fresh)).json).toEqual({ username: "Principal01", displayName: "Principal01" });
    expect(one<{ created_by: string }>("SELECT created_by FROM teachers WHERE id = ?", t.id)!.created_by, "old record").toBe("Principal01");
  });

  it("API-ACC-6 a second rename replaces the first name in the records too", async () => {
    const t = await makeTeacher();
    db().prepare("UPDATE teachers SET created_by = 'Principal01' WHERE id = ?").run(t.id);
    const h = await asAdmin("10.4.4.6");
    expect((await post("/api/super-admin/account/username", { newUsername: "Head_Admin", currentPassword: creds.pw }, h)).status).toBe(200);
    creds.user = "Head_Admin";
    expect(one<{ created_by: string }>("SELECT created_by FROM teachers WHERE id = ?", t.id)!.created_by).toBe("Head_Admin");
    // a record made by somebody else is left alone
    const other = await makeTeacher();
    db().prepare("UPDATE teachers SET created_by = 'Some Accountant' WHERE id = ?").run(other.id);
    const h2 = await asAdmin("10.4.4.7");
    expect((await post("/api/super-admin/account/username", { newUsername: "Final_Admin", currentPassword: creds.pw }, h2)).status).toBe(200);
    creds.user = "Final_Admin";
    expect(one<{ created_by: string }>("SELECT created_by FROM teachers WHERE id = ?", other.id)!.created_by).toBe("Some Accountant");
  });
});

describe("API-ACC the rules of Change Password", () => {
  const url = "/api/super-admin/account/password";
  it("API-ACC-7 empty, too short, same as current and wrong current password are refused", async () => {
    reset();
    const h = await asAdmin("10.5.5.5");
    const cases: [any, RegExp][] = [
      [{ currentPassword: "", newPassword: "LongEnough1" }, /current password/i],
      [{ currentPassword: creds.pw, newPassword: "" }, /new password/i],
      [{ currentPassword: creds.pw, newPassword: "short7!" }, /at least 8/i],
      [{ currentPassword: creds.pw, newPassword: creds.pw }, /different/i],
      [{ currentPassword: "wrong-password", newPassword: "LongEnough1" }, /current password is incorrect/i],
    ];
    for (const [body, msg] of cases) {
      const r = await post(url, body, h);
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.json.error, JSON.stringify(body)).toMatch(msg);
    }
    expect((await login(creds, "10.5.5.5")).status).toBe(200);
  });

  it("API-ACC-8 a new password works, the old one does not, and older logins end", async () => {
    const old = await asAdmin("10.5.5.6");
    const r = await post("/api/super-admin/account/password", { currentPassword: creds.pw, newPassword: "NewPass#2026" }, old);
    expect(r.status, r.text).toBe(200);
    expect((await login(creds, "10.5.5.7")).status, "old password").toBe(401);
    creds.pw = "NewPass#2026";
    expect((await login(creds, "10.5.5.7")).status, "new password").toBe(200);
    expect((await get("/api/super-admin/account", old)).status, "older login ended").toBe(401);
    expect((await get("/api/super-admin/account", cookieOf(r))).status, "this browser stays logged in").toBe(200);
    expect(one<{ password_hash: string }>("SELECT password_hash FROM superadmin_account")!.password_hash).toMatch(/^\$2[aby]\$/);   // stored hashed
  });

  it("API-ACC-9 guessing the current password is limited (429 after several wrong tries)", async () => {
    const ip = "10.9.9.9";
    const h = await asAdmin(ip);
    let blocked = false;
    for (let i = 0; i < 12 && !blocked; i++) {
      const r = await post(url, { currentPassword: `wrong-${i}`, newPassword: "LongEnough1" }, h);
      if (r.status === 429) blocked = true;
    }
    expect(blocked).toBe(true);
  });
});

// ── Content manager: the same Change Username / Password screen, for their own login ──
describe("API-ACC content manager changes their own username / password", () => {
  const PW = "content@2026";
  let user = "zzcontent";
  const cfrom = (ip: string) => ({ "x-forwarded-for": ip });
  const clogin = (u = user, pw = PW, ip = "10.9.9.1") => post("/api/content/login", { username: u, password: pw }, { "x-test-as": "anon", ...cfrom(ip) });
  const asContent = async (ip = "10.9.9.1", pw = PW) => ({ ...cookieOf(await clogin(user, pw, ip)), ...cfrom(ip) });

  beforeAll(async () => {
    const bcrypt = (await import("bcryptjs")).default;
    db().prepare("DELETE FROM content_logins WHERE username LIKE 'zz%'").run();
    db().prepare("INSERT INTO content_logins (username, password_hash, name, is_active) VALUES (?, ?, 'ZZ Content', 1)").run(user, bcrypt.hashSync(PW, 4));
    db().prepare("INSERT INTO content_logins (username, password_hash, name, is_active) VALUES ('zztaken', 'x', 'ZZ Other', 1)").run();
  });
  afterAll(() => {
    db().prepare("DELETE FROM content_logins WHERE username LIKE 'zz%'").run();
    db().prepare("DELETE FROM auth_revocations WHERE role = 'content' AND sub LIKE 'zz%'").run();
  });

  it("API-ACC-C1 only a logged-in content manager: anonymous 401, other roles 403; the account shows their login name", async () => {
    const t = await makeTeacher();
    for (const [m, p, body] of [["GET", "/api/content/account", undefined], ["POST", "/api/content/account/password", { currentPassword: "x", newPassword: "Hacker1234" }], ["POST", "/api/content/account/username", { newUsername: "Hacker", currentPassword: "x" }]] as const) {
      expect((await api(m, p, body, { ...anon, ...cfrom("10.9.8.1") })).status, `${m} ${p} anonymous`).toBe(401);
      expect((await api(m, p, body, { ...withCookie(await mint(teacherSession(t))), ...cfrom("10.9.8.1") })).status, `${m} ${p} teacher`).toBe(403);
    }
    const r = await get("/api/content/account", await asContent());
    expect(r.status, r.text).toBe(200);
    expect(r.json).toEqual({ username: user, displayName: "ZZ Content" });
  });

  it("API-ACC-C2 wrong current password, short new password and a taken username are refused", async () => {
    const h = await asContent("10.9.9.2");
    expect((await post("/api/content/account/password", { currentPassword: "wrong", newPassword: "LongEnough1" }, h)).json.error).toMatch(/incorrect/i);
    expect((await post("/api/content/account/password", { currentPassword: PW, newPassword: "short" }, h)).json.error).toMatch(/at least 8/i);
    expect((await post("/api/content/account/username", { newUsername: "zztaken", currentPassword: PW }, h)).json.error).toMatch(/already taken/i);
    expect((await post("/api/content/account/username", { newUsername: "ab", currentPassword: PW }, h)).json.error).toMatch(/at least 3/i);
  });

  it("API-ACC-C3 changing the password: the new one logs in, the old one and the old login cookie stop working", async () => {
    const h = await asContent("10.9.9.3");
    const r = await post("/api/content/account/password", { currentPassword: PW, newPassword: "NewContent99" }, h);
    expect(r.status, r.text).toBe(200);
    expect((await get("/api/content/account", h)).status, "old cookie revoked").toBe(401);
    expect((await get("/api/content/account", { ...cookieOf(r), ...cfrom("10.9.9.3") })).status, "this browser's fresh cookie works").toBe(200);
    expect((await clogin(user, PW, "10.9.9.4")).status).toBe(401);
    expect((await clogin(user, "NewContent99", "10.9.9.4")).status).toBe(200);
    // put it back for the next test
    const h2 = await asContent("10.9.9.5", "NewContent99");
    expect((await post("/api/content/account/password", { currentPassword: "NewContent99", newPassword: PW }, h2)).status).toBe(200);
  });

  it("API-ACC-C4 changing the username: log in with the new name; the old name and old cookie stop working", async () => {
    const h = await asContent("10.9.9.6");
    const r = await post("/api/content/account/username", { newUsername: "zzrenamed", currentPassword: PW }, h);
    expect(r.status, r.text).toBe(200);
    expect(r.json.username).toBe("zzrenamed");
    expect((await get("/api/content/account", h)).status, "old cookie revoked").toBe(401);
    const fresh = await get("/api/content/account", { ...cookieOf(r), ...cfrom("10.9.9.6") });
    expect(fresh.json.username).toBe("zzrenamed");
    expect((await clogin("zzcontent", PW, "10.9.9.7")).status).toBe(401);
    user = "zzrenamed";
    expect((await clogin(user, PW, "10.9.9.7")).status).toBe(200);
  });
});

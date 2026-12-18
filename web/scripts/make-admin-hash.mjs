// Prints the settings the server needs for the super admin login:
//   node scripts/make-admin-hash.mjs "YourNewPassword"
// Put the three lines into the server environment (systemd / pm2 / .env.local).
// The hash is printed base64-encoded because a raw bcrypt hash contains "$" characters that .env files rewrite.
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const pw = process.argv[2];
if (!pw || pw.length < 8) {
  console.error('Usage: node scripts/make-admin-hash.mjs "<password of at least 8 characters>"');
  process.exit(1);
}
const hash = bcrypt.hashSync(pw, 10);
console.log(`AUTH_SECRET=${crypto.randomBytes(32).toString("hex")}`);
console.log("SUPERADMIN_USER=superadmin");
console.log(`SUPERADMIN_HASH_B64=${Buffer.from(hash).toString("base64")}`);

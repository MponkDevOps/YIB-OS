// Untuk tes sebelum ada login: npm run session:token -- <user_id>
import { createHmac } from "node:crypto";

const sub = process.argv[2];
const secret = process.env.SESSION_SECRET;
if (!sub || !secret || secret.length < 32) {
  console.error("Butuh argumen <user_id> dan SESSION_SECRET (min 32 karakter)");
  process.exit(1);
}
const payload = Buffer.from(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
console.log(`yib_session=${payload}.${createHmac("sha256", secret).update(payload).digest("base64url")}`);

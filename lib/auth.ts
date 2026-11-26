import { timingSafeEqual } from "crypto";

function safeEq(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function isAdmin(req: Request) {
  const pw = process.env.ADMIN_PASSWORD || (process.env.NODE_ENV !== "production" ? "admin" : "");
  const got = req.headers.get("x-admin-key") || "";
  return !!pw && safeEq(got, pw);
}

export function isWebhook(req: Request) {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret) return false;
  const got = req.headers.get("x-webhook-secret") || new URL(req.url).searchParams.get("secret") || "";
  return safeEq(got, secret);
}

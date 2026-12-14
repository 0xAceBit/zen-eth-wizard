import { timingSafeEqual } from 'node:crypto';
import type { Req } from './http.js';

/** True when the request carries `Authorization: Bearer <CRON_SECRET>`. Used for cron and admin routes. */
export function hasValidSecret(req: Req): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

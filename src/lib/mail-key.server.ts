// The key scripts/outlook-sync.ps1 uses to hand emails to this server (MAIL_SYNC_KEY in .env.napi, written by the script
// when it is installed). Without one, /api/mail is off.
import { createHash, timingSafeEqual } from 'node:crypto';

export const mailKey = () => { const k = process.env['MAIL_SYNC_KEY'] ?? ''; return k.length >= 32 ? k : ''; };
const digest = (s: string) => createHash('sha256').update(s).digest();
export const isMailKey = (given: string) => !!mailKey() && timingSafeEqual(digest(given), digest(mailKey()));

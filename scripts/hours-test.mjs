// Checks the open/closed rule at the exact minutes it changes. Lahore is UTC+5 all year. Usage: node scripts/hours-test.mjs
import { statusAt } from "../src/lib/hours.ts";
const cases = [["02:59", true], ["03:00", false], ["08:59", false], ["09:00", true], ["23:59", true], ["00:00", true], ["12:00", true]];
let bad = 0;
for (const [t, want] of cases) { const s = statusAt(new Date(`2026-12-27T${t}:30+05:00`)), ok = s.open === want; bad += !ok; console.log(ok ? "PASS" : "FAIL", t, s.open ? "open" : "closed", "|", s.time, "|", s.next); }
process.exit(bad ? 1 : 0);

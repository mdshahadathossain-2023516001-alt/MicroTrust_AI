// Shared helpers: dates (ISO yyyy-mm-dd), money, deterministic RNG, Bangla digits.

// The demo's "today" is the viewer's real local date (YYYY-MM-DD).
export const DEMO_START = new Date().toLocaleDateString('en-CA');

export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function diffDays(a, b) {
  // days from a to b (b - a)
  return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
}

// Shows when something happens relative to today ("in 7 days", "3 weeks ago") instead of a calendar date.
export function fmtDate(iso) {
  if (!iso) return '—';
  const d = diffDays(DEMO_START, String(iso).slice(0, 10));
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d === -1) return 'yesterday';
  const a = Math.abs(d);
  let n, unit;
  if (a < 14) { n = a; unit = 'day'; }
  else if (a < 60) { n = Math.round(a / 7); unit = 'week'; }
  else { n = Math.round(a / 30); unit = 'month'; }
  const t = `${n} ${unit}${n === 1 ? '' : 's'}`;
  return d > 0 ? `in ${t}` : `${t} ago`;
}

export function taka(n) {
  if (n == null || Number.isNaN(n)) return '—';
  return '৳' + Math.round(n).toLocaleString('en-IN');
}

export function clamp(x, lo = 0, hi = 100) {
  return Math.max(lo, Math.min(hi, x));
}

export function mean(xs) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export function stdev(xs) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
}

// Deterministic pseudo-random generator so the seeded demo is identical every time.
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BN = '০১২৩৪৫৬৭৮৯';
export function bnToEn(s) {
  return String(s).replace(/[০-৯]/g, (c) => String(BN.indexOf(c)));
}
export function enToBn(s) {
  return String(s).replace(/[0-9]/g, (c) => BN[Number(c)]);
}

let counter = 0;
export function uid(prefix = 'id') {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

export function nowStamp() {
  return new Date().toISOString();
}

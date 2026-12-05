// Round 1 mock (frontend-only): runs in the browser on fictional demo data.
// No backend, database, external API or AI/ML model is used before the Dec 11 build phase.
// Data-integrity checks. These only raise Level 1 "needs verification" flags.
// A person must escalate (Level 2) and a different person must confirm (Level 3).
import { diffDays, mean, stdev, fmtDate } from './utils.js';

export const FLAG_LEVELS = {
  1: { name: 'Needs verification', tone: 'amber' },
  2: { name: 'Suspected misrepresentation', tone: 'orange' },
  3: { name: 'Confirmed integrity violation', tone: 'red' },
};

export function integrityChecks(borrower, records, documents, allDocuments, applicationDate) {
  const found = [];
  const sales = records.filter((r) => r.type === 'sale');

  // Bulk backfilling: many past dates typed in on the same day
  const byEntryDay = {};
  records.forEach((r) => {
    if (diffDays(r.date, r.enteredAt) > 3) byEntryDay[r.enteredAt] = (byEntryDay[r.enteredAt] || 0) + 1;
  });
  const worst = Object.entries(byEntryDay).sort((a, b) => b[1] - a[1])[0];
  if (worst && worst[1] >= 14 && worst[1] / Math.max(1, records.length) > 0.5) {
    found.push({ code: 'BULK_BACKFILL', title: 'History entered in one session', evidence: `${worst[1]} of ${records.length} records for earlier dates were all entered in one session (${fmtDate(worst[0])}).` });
  }

  // Spike right before applying
  if (applicationDate && sales.length >= 20) {
    const recent = sales.filter((r) => diffDays(r.date, applicationDate) <= 14).map((r) => r.amount);
    const before = sales.filter((r) => diffDays(r.date, applicationDate) > 14).map((r) => r.amount);
    if (recent.length >= 5 && before.length >= 10 && mean(recent) > 1.8 * mean(before)) {
      found.push({ code: 'PRE_APPLICATION_SPIKE', title: 'Sales spike just before applying', evidence: `Average daily sales in the last 14 days (৳${Math.round(mean(recent))}) are ${(mean(recent) / mean(before)).toFixed(1)}× the earlier average (৳${Math.round(mean(before))}). Could be seasonal (e.g. Eid) — check before concluding.` });
    }
  }

  // Too-regular numbers
  if (sales.length >= 20) {
    const amts = sales.map((r) => r.amount);
    const cv = stdev(amts) / (mean(amts) || 1);
    const round = amts.filter((a) => a % 500 === 0).length / amts.length;
    if (cv < 0.04 || round > 0.8) {
      found.push({ code: 'UNIFORM_ENTRIES', title: 'Unusually uniform figures', evidence: `Daily sales vary only ${(cv * 100).toFixed(1)}%; ${Math.round(round * 100)}% are round to ৳500.` });
    }
  }

  // MFS inflow mismatch
  if (borrower.mfsShare && borrower.mfsInflowMonthly != null && sales.length) {
    const days = Math.max(7, diffDays(sales.map((r) => r.date).sort()[0], sales.map((r) => r.date).sort().slice(-1)[0]) + 1);
    const monthly = (sales.reduce((s, r) => s + r.amount, 0) * 30) / days;
    const expected = monthly * borrower.mfsShare;
    if (borrower.mfsInflowMonthly < expected * 0.4) {
      found.push({ code: 'MFS_MISMATCH', title: 'Sales not reflected in MFS inflows', evidence: `Declared ${Math.round(borrower.mfsShare * 100)}% of customers pay by MFS → expected ≈৳${Math.round(expected).toLocaleString('en-IN')}/month inflow, statement shows ৳${borrower.mfsInflowMonthly.toLocaleString('en-IN')}.` });
    }
  }

  // Duplicate ledger photo across borrowers
  documents.forEach((d) => {
    const dup = allDocuments.find((o) => o.hash === d.hash && o.borrowerId !== d.borrowerId && o.uploadedAt <= d.uploadedAt);
    if (dup) {
      found.push({ code: 'DUPLICATE_IMAGE', title: 'Ledger photo already used by another borrower', evidence: `Image fingerprint of ${d.fileName} matches a document uploaded for another borrower profile.` });
    }
  });

  // de-duplicate by code
  return found.filter((f, i) => found.findIndex((g) => g.code === f.code) === i);
}

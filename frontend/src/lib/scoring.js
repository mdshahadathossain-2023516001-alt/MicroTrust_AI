// Round 1 mock (frontend-only): runs in the browser on fictional demo data.
// No backend, database, external API or AI/ML model is used before the Dec 11 build phase.
// Transparent, rule-based credit assessment (illustrative demo weights — NOT validated lending policy).
// Missing factors are excluded and the remaining weights are re-normalised, so missing data
// is never treated as evidence of poor creditworthiness.

import { clamp, mean, stdev, diffDays } from './utils.js';

export const MODEL_VERSION = 'baseline-rules-v0.3-demo';

export const FACTORS = [
  { key: 'income', label: 'Income consistency', weight: 0.25 },
  { key: 'stability', label: 'Business stability', weight: 0.2 },
  { key: 'repayment', label: 'Repayment history', weight: 0.25 },
  { key: 'expense', label: 'Expense management', weight: 0.15 },
  { key: 'debt', label: 'Existing debt burden', weight: 0.15 },
];

// How much each evidence level counts toward income (see README: data trust levels)
export const TRUST = {
  T1: { weight: 0.5, label: 'Self-reported' },
  T2: { weight: 0.7, label: 'OCR, human-confirmed' },
  T3: { weight: 0.9, label: 'Field-officer verified' },
  T4: { weight: 1.0, label: 'Matched to external record' },
};

function weeklyTotals(records, type) {
  const rows = records.filter((r) => r.type === type);
  if (!rows.length) return [];
  const dates = rows.map((r) => r.date).sort();
  const start = dates[0];
  const buckets = {};
  rows.forEach((r) => {
    const w = Math.floor(diffDays(start, r.date) / 7);
    buckets[w] = (buckets[w] || 0) + r.amount;
  });
  const n = Math.floor(diffDays(start, dates[dates.length - 1]) / 7) + 1;
  // only complete weeks
  return Array.from({ length: n }, (_, i) => buckets[i] || 0).slice(0, Math.max(1, n - (n > 1 ? 1 : 0)));
}

export function monthlyFigures(records) {
  const sales = records.filter((r) => r.type === 'sale');
  const exps = records.filter((r) => r.type === 'expense');
  if (!sales.length) return null;
  const dates = records.map((r) => r.date).sort();
  const spanDays = Math.max(7, diffDays(dates[0], dates[dates.length - 1]) + 1);
  const factor = 30 / spanDays;
  const rawSales = sales.reduce((s, r) => s + r.amount, 0) * factor;
  const weightedSales = sales.reduce((s, r) => s + r.amount * TRUST[r.trust].weight, 0) * factor;
  const expenses = exps.reduce((s, r) => s + r.amount, 0) * factor;
  const confidence = sales.reduce((s, r) => s + r.amount * TRUST[r.trust].weight, 0) / sales.reduce((s, r) => s + r.amount, 0);
  return { rawSales, weightedSales, expenses, spanDays, confidence, activeDays: new Set(sales.map((r) => r.date)).size };
}

export function assess(borrower, records, { requestedInstallmentMonthly = null } = {}) {
  const m = monthlyFigures(records);
  const out = {};
  const weeks = weeklyTotals(records, 'sale');

  // 1. Income consistency — 1 minus coefficient of variation of weekly sales
  if (weeks.length >= 4) {
    const cv = stdev(weeks) / (mean(weeks) || 1);
    out.income = {
      score: clamp(100 * (1 - cv)),
      reason: `Weekly sales vary by ${(cv * 100).toFixed(0)}% around the average across ${weeks.length} weeks.`,
    };
  } else {
    out.income = { missing: true, reason: 'Fewer than 4 weeks of sales records.' };
  }

  // 2. Business stability — operating age + share of days with recorded activity
  if (borrower.businessMonths != null) {
    const ageScore = Math.min(borrower.businessMonths / 36, 1) * 60;
    const activity = m ? Math.min(m.activeDays / m.spanDays, 1) : 0;
    out.stability = {
      score: clamp(ageScore + activity * 40),
      reason: `${borrower.businessMonths} months in operation${m ? `; sales recorded on ${Math.round(activity * 100)}% of days` : ''}.`,
    };
  } else {
    out.stability = { missing: true, reason: 'Business age not provided.' };
  }

  // 3. Repayment history — on-time share of past installments (only if enough history)
  const h = borrower.repaymentHistory;
  if (h && h.total >= 3) {
    out.repayment = {
      score: clamp((100 * h.onTime) / h.total),
      reason: `${h.onTime} of ${h.total} past installments paid on time.`,
    };
  } else {
    out.repayment = { missing: true, reason: 'No previous loan history — first-time borrower (not penalised).' };
  }

  // 4. Expense management — net margin; a 35%+ margin scores full marks
  if (m && records.some((r) => r.type === 'expense')) {
    const margin = 1 - m.expenses / (m.rawSales || 1);
    out.expense = {
      score: clamp((margin / 0.35) * 100),
      reason: `Expenses are ${Math.round((m.expenses / m.rawSales) * 100)}% of recorded sales (net margin ${Math.round(margin * 100)}%).`,
    };
  } else {
    out.expense = { missing: true, reason: 'No expense records submitted.' };
  }

  // 5. Debt burden — existing monthly obligations vs evidence-weighted net income
  if (m && borrower.existingMonthlyDebt != null && records.some((r) => r.type === 'expense')) {
    const net = m.weightedSales - m.expenses * (m.weightedSales / m.rawSales);
    const dti = net > 0 ? borrower.existingMonthlyDebt / net : 1;
    out.debt = {
      score: clamp(100 * (1 - dti / 0.5)),
      reason: `Existing repayments use ${Math.round(dti * 100)}% of estimated monthly net income.`,
    };
  } else {
    out.debt = { missing: true, reason: 'Existing debt not declared or net income unknown.' };
  }

  const available = FACTORS.filter((f) => !out[f.key].missing);
  const coverage = available.reduce((s, f) => s + f.weight, 0);
  const score = coverage ? available.reduce((s, f) => s + out[f.key].score * f.weight, 0) / coverage : 0;

  let band;
  if (coverage < 0.5) band = 'Insufficient data';
  else if (score >= 75) band = 'A';
  else if (score >= 60) band = 'B';
  else if (score >= 45) band = 'C';
  else band = 'D';

  // Affordability: suggest installments within 30% of evidence-weighted net income
  let affordability = null;
  if (m) {
    const netWeighted = Math.max(0, m.weightedSales - m.expenses * (m.weightedSales / m.rawSales));
    const maxMonthly = Math.max(0, netWeighted * 0.3 - (borrower.existingMonthlyDebt || 0));
    affordability = {
      netWeighted,
      maxMonthly,
      requestedMonthly: requestedInstallmentMonthly,
      ok: requestedInstallmentMonthly == null ? null : requestedInstallmentMonthly <= maxMonthly,
    };
  }

  const historyDays = m ? m.spanDays : 0;
  const provisional = band !== 'Insufficient data' && (coverage < 0.75 || historyDays < 28);

  const strengths = available.filter((f) => out[f.key].score >= 70).map((f) => f.label);
  const concerns = available.filter((f) => out[f.key].score < 50).map((f) => f.label);

  return {
    modelVersion: MODEL_VERSION,
    score: Math.round(score * 10) / 10,
    band,
    coverage,
    provisional,
    historyDays,
    factors: FACTORS.map((f) => ({ ...f, ...out[f.key] })),
    dataConfidence: m ? m.confidence : 0,
    monthly: m,
    affordability,
    strengths,
    concerns,
    recordCount: records.length,
    dataHash: dataHash(borrower, records),
  };
}

export function dataHash(borrower, records) {
  // cheap fingerprint: if unchanged, re-running the assessment is skipped
  const s = records.length + ':' + records.reduce((a, r) => a + r.amount * (r.trust.charCodeAt(1) - 47), 0) + ':' + (borrower.existingMonthlyDebt || 0);
  return s;
}

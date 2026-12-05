// Round 1 mock (frontend-only): runs in the browser on fictional demo data.
// No backend, database, external API or AI/ML model is used before the Dec 11 build phase.
// Synthetic demo data. All people, shops and figures are fictional.
import { addDays, rng, DEMO_START } from '../lib/utils.js';
import { buildSchedule, applyPayment } from '../lib/loans.js';

export const USERS = [
  { id: 'u-off-1', name: 'Sumon Ahmed', role: 'officer', branch: 'Mirpur branch' },
  { id: 'u-off-2', name: 'Nasrin Akter', role: 'officer', branch: 'Savar branch' },
  { id: 'u-admin', name: 'Farhana Islam', role: 'admin', branch: 'Head office (demo NGO-MFI)' },
];

export const SAMPLE_LEDGER_HASH = 'sample-halkhata-page-nov-2026';

function dailyRecords(id, { days, endDate, base, spread, expenseRatio, trustFn, enteredFn, seed, spikeLastDays = 0, spikeFactor = 1, offDays = 0.08 }) {
  const r = rng(seed);
  const out = [];
  for (let d = days; d >= 1; d--) {
    const date = addDays(endDate, -d);
    if (r() < offDays) continue;
    const spike = d <= spikeLastDays ? spikeFactor : 1;
    const amt = Math.round((base + (r() - 0.5) * 2 * spread) * spike / 10) * 10;
    const trust = trustFn(d);
    const enteredAt = enteredFn(date, d);
    out.push({ id: `${id}-s-${d}`, date, type: 'sale', category: 'Sales', amount: amt, trust, source: trust === 'T1' ? 'manual' : trust === 'T2' ? 'ocr_verified' : trust === 'T3' ? 'officer_verified' : 'mfs_matched', enteredAt });
    if (d % 3 === 0) {
      const e = Math.round((amt * 3 * expenseRatio * (0.9 + r() * 0.2)) / 10) * 10;
      out.push({ id: `${id}-e-${d}`, date, type: 'expense', category: 'Stock purchase', amount: e, trust, source: trust === 'T1' ? 'manual' : 'ocr_verified', enteredAt });
    }
  }
  return out;
}

function shefaliLoan() {
  const start = addDays(DEMO_START, -84);
  const s = buildSchedule(20000, 20, { flatRate: 0.24, frequencyDays: 7, startDate: start });
  let ins = s.installments;
  // installments 1-8 on time, 9 late, 10 & 11 partial, 12 due on demo day
  for (let i = 0; i < 8; i++) ins = applyPayment(ins, ins[i].amount, ins[i].dueDate);
  ins = applyPayment(ins, ins[8].amount, addDays(ins[8].dueDate, 5));
  ins = ins.map((x, i) => (i === 9 || i === 10 ? { ...x, paid: 600, lastPaymentDate: addDays(x.dueDate, i === 10 ? 1 : 0) } : x));
  const payments = [];
  return {
    id: 'loan-shefali-1', borrowerId: 'b-shefali', applicationId: 'app-shefali-1', principal: 20000, flatRate: 0.24, frequencyDays: 7,
    termCount: 20, disbursedOn: start, interest: s.interest, total: s.total, installments: ins, status: 'ACTIVE', payments,
  };
}

function jamalLoan() {
  const start = addDays(DEMO_START, -63);
  const s = buildSchedule(25000, 24, { flatRate: 0.24, frequencyDays: 7, startDate: start });
  let ins = s.installments;
  ins.forEach((i, idx) => {
    if (i.dueDate < DEMO_START) ins = applyPayment(ins, ins[idx].amount, ins[idx].dueDate);
  });
  return {
    id: 'loan-jamal-1', borrowerId: 'b-jamal', applicationId: 'app-jamal-1', principal: 25000, flatRate: 0.24, frequencyDays: 7,
    termCount: 24, disbursedOn: start, interest: s.interest, total: s.total, installments: ins, status: 'ACTIVE', payments: [],
  };
}

export function buildSeed() {
  const end = DEMO_START;
  const borrowers = [
    {
      id: 'b-rahima', name: 'Rahima Begum', phone: '01700-000101', business: 'Grocery shop (mudi dokan)', area: 'Mirpur, Dhaka',
      businessMonths: 62, existingMonthlyDebt: 0, mfsShare: 0.35, mfsInflowMonthly: 31500, officerId: 'u-off-1', language: 'bn',
      repaymentHistory: { onTime: 22, total: 24, note: 'Previous 24-week loan, closed' }, registeredOn: addDays(end, -76),
      consents: { ledger: true, mfs: true, utility: true, repayment: true },
    },
    {
      id: 'b-karim', name: 'Karim Mia', phone: '01800-000202', business: 'Tea stall', area: 'Savar, Dhaka',
      businessMonths: 26, existingMonthlyDebt: 1500, mfsShare: 0.3, mfsInflowMonthly: 3200, officerId: 'u-off-2', language: 'bn',
      repaymentHistory: null, registeredOn: addDays(end, -7),
      consents: { ledger: true, mfs: true, utility: false, repayment: true },
    },
    {
      id: 'b-shefali', name: 'Shefali Rani', phone: '01900-000303', business: 'Tailoring', area: 'Bogura Sadar',
      businessMonths: 40, existingMonthlyDebt: 0, mfsShare: 0.2, mfsInflowMonthly: 4100, officerId: 'u-off-1', language: 'bn',
      repaymentHistory: { onTime: 8, total: 8 }, registeredOn: addDays(end, -97),
      consents: { ledger: true, mfs: false, utility: false, repayment: true },
    },
    {
      id: 'b-jamal', name: 'Jamal Hossain', phone: '01600-000404', business: 'Mobile recharge & accessories', area: 'Mirpur, Dhaka',
      businessMonths: 30, existingMonthlyDebt: 0, mfsShare: 0.6, mfsInflowMonthly: 52000, officerId: 'u-off-1', language: 'en',
      repaymentHistory: { onTime: 9, total: 9 }, registeredOn: addDays(end, -81),
      consents: { ledger: true, mfs: true, utility: true, repayment: true },
    },
  ];

  const records = [
    ...dailyRecords('b-rahima', {
      days: 70, endDate: end, base: 3300, spread: 1100, expenseRatio: 0.78, seed: 11,
      trustFn: (d) => (d > 30 ? 'T2' : d > 8 ? 'T3' : 'T4'), enteredFn: (date) => date,
    }).map((r) => ({ ...r, borrowerId: 'b-rahima' })),
    ...dailyRecords('b-karim', {
      days: 60, endDate: end, base: 1400, spread: 200, expenseRatio: 0.6, seed: 22, spikeLastDays: 12, spikeFactor: 2.3, offDays: 0.02,
      trustFn: () => 'T1', enteredFn: () => addDays(end, -3),
    }).map((r) => ({ ...r, borrowerId: 'b-karim' })),
    ...dailyRecords('b-shefali', {
      days: 42, endDate: end, base: 1700, spread: 700, expenseRatio: 0.55, seed: 33,
      trustFn: (d) => (d > 14 ? 'T2' : 'T1'), enteredFn: (date) => date, offDays: 0.2,
    }).map((r) => ({ ...r, borrowerId: 'b-shefali' })),
    ...dailyRecords('b-jamal', {
      days: 56, endDate: end, base: 2600, spread: 400, expenseRatio: 0.74, seed: 44,
      trustFn: () => 'T4', enteredFn: (date) => date,
    }).map((r) => ({ ...r, borrowerId: 'b-jamal' })),
  ];

  const documents = [
    { id: 'doc-r1', borrowerId: 'b-rahima', fileName: 'halkhata_nov_week4.jpg', sample: true, hash: SAMPLE_LEDGER_HASH, blur: 182, uploadedAt: addDays(end, -6), status: 'CONFIRMED', verifiedBy: 'u-off-1', verifiedAt: addDays(end, -6), extraction: null },
    { id: 'doc-k1', borrowerId: 'b-karim', fileName: 'ledger_page_1.jpg', sample: true, hash: SAMPLE_LEDGER_HASH, blur: 182, uploadedAt: addDays(end, -2), status: 'PENDING_VERIFICATION', verifiedBy: null, extraction: null },
  ];

  const applications = [
    {
      id: 'app-karim-1', borrowerId: 'b-karim', purpose: 'Buy a larger kettle and stock for winter', amount: 30000, termCount: 24, productId: 'p-weekly',
      submittedAt: addDays(end, -2), status: 'SUBMITTED', decision: null, assessment: null,
    },
    { id: 'app-shefali-1', borrowerId: 'b-shefali', purpose: 'Second sewing machine', amount: 20000, termCount: 20, productId: 'p-weekly', submittedAt: addDays(end, -88), status: 'APPROVED', decision: { by: 'u-off-1', at: addDays(end, -85), reason: 'Steady orders; affordable installment', hours: 72 }, assessment: null },
    { id: 'app-jamal-1', borrowerId: 'b-jamal', purpose: 'Stock of phone accessories', amount: 25000, termCount: 24, productId: 'p-weekly', submittedAt: addDays(end, -65), status: 'APPROVED', decision: { by: 'u-off-1', at: addDays(end, -64), reason: 'MFS-matched sales; strong margin', hours: 26 }, assessment: null },
  ];

  const loans = [shefaliLoan(), jamalLoan()];

  const flags = [];

  return {
    clock: DEMO_START,
    users: USERS,
    borrowers,
    records,
    documents,
    applications,
    loans,
    flags,
    alertActions: {},
    notifications: [],
    audit: [{ at: new Date().toISOString(), by: 'system', action: 'DEMO_SEEDED', detail: 'Synthetic demo data loaded' }],
    usage: { ocrRuns: 0, ocrSkipped: 0, assessmentsRun: 0, assessmentsSkipped: 0, assistantTemplate: 0, assistantLlm: 0 },
  };
}

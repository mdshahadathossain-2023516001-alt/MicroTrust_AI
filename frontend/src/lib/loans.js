// Round 1 mock (frontend-only): runs in the browser on fictional demo data.
// No backend, database, external API or AI/ML model is used before the Dec 11 build phase.
// Installment schedules, payment allocation and early-warning rules.
import { addDays, diffDays } from './utils.js';

export const LOAN_PRODUCTS = [
  { id: 'p-weekly', name: 'Small business loan (weekly)', flatRate: 0.24, frequencyDays: 7, terms: [12, 24, 36, 46], min: 5000, max: 100000 },
];

// Flat-rate schedule (common in Bangladeshi MFIs). Rate is illustrative demo data.
export function buildSchedule(principal, termCount, { flatRate = 0.24, frequencyDays = 7, startDate }) {
  const years = (termCount * frequencyDays) / 365;
  const interest = Math.round(principal * flatRate * years);
  const total = principal + interest;
  const base = Math.floor(total / termCount);
  const last = total - base * (termCount - 1);
  const installments = Array.from({ length: termCount }, (_, i) => ({
    no: i + 1,
    dueDate: addDays(startDate, frequencyDays * (i + 1)),
    amount: i === termCount - 1 ? last : base,
    paid: 0,
    paidDate: null,
  }));
  return { interest, total, installments, perInstallment: base };
}

export function monthlyEquivalent(perInstallment, frequencyDays = 7) {
  return (perInstallment * 30) / frequencyDays;
}

// Apply a payment to the oldest unpaid installments first.
export function applyPayment(installments, amount, date) {
  let left = amount;
  return installments.map((ins) => {
    if (left <= 0 || ins.paid >= ins.amount) return ins;
    const take = Math.min(left, ins.amount - ins.paid);
    left -= take;
    const paid = ins.paid + take;
    return { ...ins, paid, paidDate: paid >= ins.amount ? date : ins.paidDate, lastPaymentDate: date };
  });
}

export function installmentStatus(ins, today) {
  if (ins.paid >= ins.amount) return diffDays(ins.dueDate, ins.paidDate) > 0 ? 'Paid late' : 'Paid';
  if (ins.dueDate > today) return ins.paid > 0 ? 'Part-paid' : 'Upcoming';
  if (ins.dueDate === today) return ins.paid > 0 ? 'Part-paid' : 'Due today';
  return ins.paid > 0 ? 'Partial' : 'Overdue';
}

export function loanSummary(loan, today) {
  const paid = loan.installments.reduce((s, i) => s + i.paid, 0);
  const outstanding = loan.total - paid;
  const next = loan.installments.find((i) => i.paid < i.amount);
  const overdue = loan.installments.filter((i) => i.dueDate < today && i.paid < i.amount);
  const daysPastDue = overdue.length ? diffDays(overdue[0].dueDate, today) : 0;
  const arrears = overdue.reduce((s, i) => s + (i.amount - i.paid), 0);
  return { paid, outstanding, next, overdueCount: overdue.length, daysPastDue, arrears, closed: outstanding <= 0 };
}

// Early-warning rules — prompts for a supportive human check-in, never automatic penalties.
export function earlyWarnings(loan, today) {
  const due = loan.installments.filter((i) => i.dueDate < today);
  const notOnTime = (i) => i.paid < i.amount || (i.paidDate && i.paidDate > i.dueDate);
  const alerts = [];
  const last4 = due.slice(-4);
  const lateCount = last4.filter(notOnTime).length;
  if (lateCount >= 2) {
    alerts.push({ rule: 'R1', severity: 'medium', title: 'Repeated late payments', detail: `${lateCount} of the last ${last4.length} installments were late or incomplete.` });
  }
  let streak = 0;
  let maxStreak = 0;
  due.forEach((i) => {
    if (i.paid > 0 && i.paid < i.amount) {
      streak += 1;
      maxStreak = Math.max(maxStreak, streak);
    } else streak = 0;
  });
  if (maxStreak >= 2) {
    alerts.push({ rule: 'R2', severity: 'medium', title: 'Consecutive partial payments', detail: `${maxStreak} installments in a row were only partly paid.` });
  }
  const s = loanSummary(loan, today);
  if (s.daysPastDue > 7) {
    alerts.push({ rule: 'R3', severity: 'high', title: 'More than 7 days past due', detail: `Oldest unpaid installment is ${s.daysPastDue} days past due (arrears ৳${Math.round(s.arrears).toLocaleString('en-IN')}).` });
  }
  // R4: payment regularity drop — on-time share in last 4 vs the borrower's own earlier record
  if (due.length >= 8) {
    const earlier = due.slice(0, -4);
    const earlierRate = earlier.filter((i) => !notOnTime(i)).length / earlier.length;
    const recentRate = last4.filter((i) => !notOnTime(i)).length / last4.length;
    if (earlierRate - recentRate >= 0.3) {
      alerts.push({ rule: 'R4', severity: 'low', title: 'Payment pattern changed', detail: `On-time rate fell from ${Math.round(earlierRate * 100)}% to ${Math.round(recentRate * 100)}% in the last 4 weeks.` });
    }
  }
  return alerts.map((a) => ({ ...a, suggestion: 'Schedule a supportive visit to understand the situation; consider rescheduling if hardship is confirmed.' }));
}

// Round 1 mock (frontend-only): runs in the browser on fictional demo data.
// No backend, database, external API or AI/ML model is used before the Dec 11 build phase.
import { createContext, useContext, useEffect, useReducer } from 'react';
import { buildSeed } from './data/seed.js';
import { assess, dataHash } from './lib/scoring.js';
import { buildSchedule, applyPayment, monthlyEquivalent, LOAN_PRODUCTS, loanSummary } from './lib/loans.js';
import { integrityChecks } from './lib/integrity.js';
import { addDays, uid, nowStamp, DEMO_START } from './lib/utils.js';

const KEY = 'microtrust-demo-v2';
const Ctx = createContext(null);

function log(state, by, action, detail) {
  return { ...state, audit: [{ at: nowStamp(), by, action, detail }, ...state.audit].slice(0, 300) };
}

function notify(state, borrowerId, text) {
  return { ...state, notifications: [{ id: uid('n'), borrowerId, text, at: state.clock, read: false }, ...state.notifications] };
}

function runAssessment(state, app) {
  const b = state.borrowers.find((x) => x.id === app.borrowerId);
  const recs = state.records.filter((r) => r.borrowerId === app.borrowerId);
  const product = LOAN_PRODUCTS[0];
  const sched = buildSchedule(app.amount, app.termCount, { flatRate: product.flatRate, frequencyDays: product.frequencyDays, startDate: state.clock });
  const a = assess(b, recs, { requestedInstallmentMonthly: monthlyEquivalent(sched.perInstallment, product.frequencyDays) });
  return { ...a, at: state.clock, requestedInstallment: sched.perInstallment };
}

function raiseSystemFlags(state, borrowerId, appDate) {
  const b = state.borrowers.find((x) => x.id === borrowerId);
  const recs = state.records.filter((r) => r.borrowerId === borrowerId);
  const docs = state.documents.filter((d) => d.borrowerId === borrowerId);
  const found = integrityChecks(b, recs, docs, state.documents, appDate);
  let flags = state.flags;
  found.forEach((f) => {
    const exists = flags.some((x) => x.borrowerId === borrowerId && x.code === f.code && x.status !== 'DISMISSED');
    if (!exists) {
      flags = [
        {
          id: uid('flag'), borrowerId, level: 1, code: f.code, title: f.title, evidence: f.evidence, raisedBy: 'system',
          status: 'OPEN', createdAt: appDate || state.clock, history: [{ at: appDate || state.clock, by: 'system', action: 'Level 1 raised automatically', note: f.evidence }],
          borrowerResponse: '', expiresAt: null,
        },
        ...flags,
      ];
    }
  });
  return { ...state, flags };
}

function init() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) {
      const s = JSON.parse(saved);
      if (s.clock === DEMO_START) return s;
    }
  } catch {
    /* storage unavailable — fall back to fresh seed */
  }
  return fresh();
}

function fresh() {
  let s = buildSeed();
  // Applications that were "submitted" in the seed get the same on-submit pipeline as live ones.
  s.applications.filter((a) => a.status === 'SUBMITTED').forEach((a) => {
    s = { ...s, applications: s.applications.map((x) => (x.id === a.id ? { ...x, assessment: runAssessment(s, x) } : x)) };
    s = raiseSystemFlags(s, a.borrowerId, a.submittedAt);
  });
  return s;
}

function reducer(state, act) {
  switch (act.type) {
    case 'RESET':
      return fresh();

    case 'ADVANCE_CLOCK':
      return log({ ...state, clock: addDays(state.clock, act.days) }, 'demo', 'CLOCK_ADVANCED', `+${act.days} days`);

    case 'REGISTER_BORROWER': {
      const s = { ...state, borrowers: [...state.borrowers, act.borrower] };
      return log(s, act.by, 'BORROWER_REGISTERED', `${act.borrower.name} · consents: ${Object.entries(act.borrower.consents).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none'}`);
    }

    case 'UPDATE_CONSENT': {
      const s = { ...state, borrowers: state.borrowers.map((b) => (b.id === act.borrowerId ? { ...b, consents: { ...b.consents, [act.key]: act.value } } : b)) };
      return log(s, act.by, act.value ? 'CONSENT_GRANTED' : 'CONSENT_WITHDRAWN', `${act.key} for ${act.borrowerId}`);
    }

    case 'ADD_RECORD':
      return log({ ...state, records: [...state.records, act.record] }, act.by, 'RECORD_ADDED', `${act.record.type} ৳${act.record.amount} (${act.record.trust})`);

    case 'UPLOAD_DOC': {
      let s = { ...state, documents: [act.doc, ...state.documents] };
      s = log(s, act.by, 'DOCUMENT_UPLOADED', `${act.doc.fileName} → ${act.doc.status}`);
      const dup = state.documents.find((d) => d.hash === act.doc.hash && d.borrowerId !== act.doc.borrowerId);
      if (dup) s = raiseSystemFlags(s, act.doc.borrowerId, null);
      return s;
    }

    case 'VERIFY_DOC': {
      const doc = state.documents.find((d) => d.id === act.docId);
      if (!doc || doc.status !== 'PENDING_VERIFICATION') return state;
      const s = { ...state, documents: state.documents.map((d) => (d.id === act.docId ? { ...d, status: 'VERIFIED', verifiedBy: act.by, verifiedAt: state.clock } : d)) };
      return log(s, act.by, 'DOCUMENT_VERIFIED', doc.fileName);
    }

    case 'REJECT_DOC': {
      const s = { ...state, documents: state.documents.map((d) => (d.id === act.docId ? { ...d, status: 'REJECTED', rejectReason: act.reason } : d)) };
      return log(s, act.by, 'DOCUMENT_REJECTED', act.reason);
    }

    case 'OCR_START': {
      // Atomic claim: only VERIFIED documents may consume an OCR run.
      const doc = state.documents.find((d) => d.id === act.docId);
      if (!doc || doc.status !== 'VERIFIED' || !doc.verifiedBy) {
        return { ...state, usage: { ...state.usage, ocrSkipped: state.usage.ocrSkipped + 1 } };
      }
      return {
        ...state,
        usage: { ...state.usage, ocrRuns: state.usage.ocrRuns + 1 },
        documents: state.documents.map((d) => (d.id === act.docId ? { ...d, status: 'ANALYZING' } : d)),
      };
    }

    case 'OCR_DONE':
      return { ...state, documents: state.documents.map((d) => (d.id === act.docId && d.status === 'ANALYZING' ? { ...d, status: 'ANALYZED', extraction: act.rows } : d)) };

    case 'CONFIRM_EXTRACTION': {
      const doc = state.documents.find((d) => d.id === act.docId);
      const newRecs = act.rows.filter((r) => r.include).map((r) => ({
        id: uid('rec'), borrowerId: doc.borrowerId, date: r.date, type: r.type, category: r.category, amount: Number(r.amount),
        trust: 'T2', source: 'ocr_verified', enteredAt: state.clock, docId: doc.id,
      }));
      const s = {
        ...state,
        records: [...state.records, ...newRecs],
        documents: state.documents.map((d) => (d.id === act.docId ? { ...d, status: 'CONFIRMED', extraction: act.rows, confirmedBy: act.by } : d)),
      };
      return log(s, act.by, 'OCR_ROWS_CONFIRMED', `${newRecs.length} rows saved as T2 records from ${doc.fileName}`);
    }

    case 'SUBMIT_APPLICATION': {
      let s = { ...state, applications: [act.app, ...state.applications] };
      const assessment = runAssessment(s, act.app);
      s = { ...s, usage: { ...s.usage, assessmentsRun: s.usage.assessmentsRun + 1 }, applications: s.applications.map((a) => (a.id === act.app.id ? { ...a, assessment } : a)) };
      s = raiseSystemFlags(s, act.app.borrowerId, state.clock);
      return log(s, act.by, 'APPLICATION_SUBMITTED', `${act.app.id} ৳${act.app.amount} · score ${assessment.score} (${assessment.band})`);
    }

    case 'RERUN_ASSESSMENT': {
      const app = state.applications.find((a) => a.id === act.appId);
      const b = state.borrowers.find((x) => x.id === app.borrowerId);
      const h = dataHash(b, state.records.filter((r) => r.borrowerId === app.borrowerId));
      if (app.assessment && app.assessment.dataHash === h) {
        return { ...state, usage: { ...state.usage, assessmentsSkipped: state.usage.assessmentsSkipped + 1 } };
      }
      const assessment = runAssessment(state, app);
      const s = { ...state, usage: { ...state.usage, assessmentsRun: state.usage.assessmentsRun + 1 }, applications: state.applications.map((a) => (a.id === app.id ? { ...a, assessment } : a)) };
      return log(s, act.by, 'ASSESSMENT_RERUN', `${app.id} · score ${assessment.score}`);
    }

    case 'DECIDE_APPLICATION': {
      const app = state.applications.find((a) => a.id === act.appId);
      const hours = Math.max(1, Math.round((new Date(state.clock) - new Date(app.submittedAt)) / 3600000) || act.hours || 1);
      let s = {
        ...state,
        applications: state.applications.map((a) => (a.id === app.id ? { ...a, status: act.decision, decision: { by: act.by, at: state.clock, reason: act.reason, hours } } : a)),
      };
      if (act.decision === 'APPROVED') {
        const p = LOAN_PRODUCTS[0];
        const sched = buildSchedule(app.amount, app.termCount, { flatRate: p.flatRate, frequencyDays: p.frequencyDays, startDate: state.clock });
        const loan = {
          id: uid('loan'), borrowerId: app.borrowerId, applicationId: app.id, principal: app.amount, flatRate: p.flatRate, frequencyDays: p.frequencyDays,
          termCount: app.termCount, disbursedOn: state.clock, interest: sched.interest, total: sched.total, installments: sched.installments, status: 'ACTIVE', payments: [],
        };
        s = { ...s, loans: [loan, ...s.loans] };
        s = notify(s, app.borrowerId, `Loan approved: ৳${app.amount.toLocaleString('en-IN')}. Your digital passbook is ready. First installment due in 7 days.`);
      } else if (act.decision === 'REJECTED') {
        s = notify(s, app.borrowerId, `Your application was not approved this time. Reason: ${act.reason}. You can ask your field officer for a review.`);
      } else if (act.decision === 'INFO_REQUESTED') {
        s = notify(s, app.borrowerId, `More information requested: ${act.reason}`);
      }
      return log(s, act.by, `APPLICATION_${act.decision}`, `${app.id}: ${act.reason}`);
    }

    case 'RECORD_PAYMENT': {
      const loan = state.loans.find((l) => l.id === act.loanId);
      const installments = applyPayment(loan.installments, act.amount, state.clock);
      const receipt = 'RCPT-' + Math.random().toString(36).slice(2, 8).toUpperCase();
      const updated = { ...loan, installments, payments: [{ id: receipt, date: state.clock, amount: act.amount, by: act.by, ref: act.ref || '' }, ...loan.payments] };
      const sum = loanSummary(updated, state.clock);
      let s = { ...state, loans: state.loans.map((l) => (l.id === loan.id ? { ...updated, status: sum.closed ? 'CLOSED' : 'ACTIVE' } : l)) };
      s = notify(s, loan.borrowerId, `Payment received ৳${act.amount.toLocaleString('en-IN')} (receipt ${receipt}). Remaining balance ৳${Math.round(sum.outstanding).toLocaleString('en-IN')}.`);
      return log(s, act.by, 'PAYMENT_RECORDED', `${loan.id} ৳${act.amount} ${receipt}`);
    }

    case 'ALERT_ACTION':
      return log({ ...state, alertActions: { ...state.alertActions, [act.key]: { status: act.status, note: act.note, by: act.by, at: state.clock } } }, act.by, 'ALERT_' + act.status, `${act.key}: ${act.note}`);

    case 'FLAG_ESCALATE':
    case 'FLAG_DISMISS':
    case 'FLAG_CONFIRM':
    case 'FLAG_RESPOND': {
      const flag = state.flags.find((f) => f.id === act.flagId);
      let next = { ...flag };
      if (act.type === 'FLAG_ESCALATE') next = { ...flag, level: 2, escalatedBy: act.by };
      if (act.type === 'FLAG_DISMISS') next = { ...flag, status: 'DISMISSED' };
      if (act.type === 'FLAG_CONFIRM') {
        if (act.by === flag.escalatedBy || (!flag.borrowerResponse && !act.unreachable)) return state; // two-person rule + right to respond
        next = { ...flag, level: 3, status: 'CONFIRMED', confirmedBy: act.by, expiresAt: addDays(state.clock, 365) };
      }
      if (act.type === 'FLAG_RESPOND') next = { ...flag, borrowerResponse: act.note };
      const label = { FLAG_ESCALATE: 'Escalated to Level 2', FLAG_DISMISS: 'Dismissed', FLAG_CONFIRM: 'Confirmed (Level 3)', FLAG_RESPOND: 'Borrower responded' }[act.type];
      next.history = [...flag.history, { at: state.clock, by: act.by, action: label, note: act.note }];
      let s = { ...state, flags: state.flags.map((f) => (f.id === flag.id ? next : f)) };
      if (act.type === 'FLAG_CONFIRM') {
        s = {
          ...s,
          applications: s.applications.map((a) =>
            a.borrowerId === flag.borrowerId && ['SUBMITTED', 'INFO_REQUESTED'].includes(a.status)
              ? { ...a, status: 'REJECTED', decision: { by: act.by, at: state.clock, reason: 'Confirmed integrity violation', hours: 1 } }
              : a
          ),
        };
      }
      return log(s, act.by, act.type, `${flag.code} · ${act.note || ''}`);
    }

    case 'VERIFY_RECORDS_VISIT': {
      // Field visit: officer checks stock/sales in person → recent records upgrade to T3
      let n = 0;
      const records = state.records.map((r) => {
        if (r.borrowerId === act.borrowerId && (r.trust === 'T1' || r.trust === 'T2') && r.date >= addDays(state.clock, -14)) {
          n += 1;
          return { ...r, trust: 'T3', source: 'officer_verified', verifiedBy: act.by };
        }
        return r;
      });
      return log({ ...state, records }, act.by, 'FIELD_VISIT_VERIFIED', `${n} recent records upgraded to T3 for ${act.borrowerId}: ${act.note}`);
    }

    case 'MARK_READ':
      return { ...state, notifications: state.notifications.map((n) => (n.borrowerId === act.borrowerId ? { ...n, read: true } : n)) };

    case 'ASSISTANT_USAGE':
      return { ...state, usage: { ...state.usage, [act.kind]: state.usage[act.kind] + 1 } };

    default:
      return state;
  }
}

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, init);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);
  return <Ctx.Provider value={{ state, dispatch }}>{children}</Ctx.Provider>;
}

export function useStore() {
  return useContext(Ctx);
}

// Selectors
export function activeFlagFor(state, borrowerId) {
  return state.flags.filter((f) => f.borrowerId === borrowerId && f.status !== 'DISMISSED' && (!f.expiresAt || f.expiresAt > state.clock));
}
export function userName(state, id) {
  if (id === 'system') return 'System rule';
  if (id === 'demo') return 'Demo clock';
  return state.users.find((u) => u.id === id)?.name || state.borrowers.find((b) => b.id === id)?.name || id;
}

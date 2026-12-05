import { useMemo, useRef, useState } from 'react';
import { useStore, activeFlagFor, userName } from '../store.jsx';
import { Badge, Card, Empty, Passbook, ScoreCard, Stat, Status, Tabs, TrustChip } from '../components/ui.jsx';
import { CONSENT_LABELS, Field, RegisterForm } from '../components/forms.jsx';
import { buildSchedule, LOAN_PRODUCTS, loanSummary, monthlyEquivalent } from '../lib/loans.js';
import { monthlyFigures } from '../lib/scoring.js';
import { blurScore, BLUR_THRESHOLD, loadImage, sha256 } from '../lib/imagecheck.js';
import { SAMPLE_LEDGER_HASH } from '../data/seed.js';
import { diffDays, fmtDate, taka, uid, enToBn, DEMO_START } from '../lib/utils.js';

const enDays = (iso) => `${enToBn(diffDays(DEMO_START, iso))} দিনের মধ্যে`;

export default function BorrowerView({ borrowerId, setBorrowerId }) {
  const { state } = useStore();
  const [tab, setTab] = useState('home');
  const [registering, setRegistering] = useState(false);
  const b = state.borrowers.find((x) => x.id === borrowerId) || state.borrowers[0];

  return (
    <div>
      <div className="viewbar">
        <label className="field inline">
          <span>Viewing as borrower</span>
          <select
            value={b.id}
            onChange={(e) => {
              setBorrowerId(e.target.value);
              setRegistering(false);
            }}
          >
            {state.borrowers.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} — {x.business}
              </option>
            ))}
          </select>
        </label>
        <button className="btn ghost" onClick={() => setRegistering(true)}>
          + Register as a new borrower
        </button>
      </div>

      {registering ? (
        <Card title="Smart borrower registration" subtitle="Takes about 2 minutes. A field officer can help if you prefer.">
          <RegisterForm
            by="self-registration"
            officerId="u-off-1"
            onDone={(nb) => {
              setBorrowerId(nb.id);
              setRegistering(false);
              setTab('records');
            }}
          />
        </Card>
      ) : (
        <>
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'home', label: 'Home' },
              { id: 'records', label: 'My business records' },
              { id: 'loan', label: 'Loans & passbook' },
              { id: 'assistant', label: 'Ask MicroTrust' },
            ]}
          />
          {tab === 'home' && <Home b={b} />}
          {tab === 'records' && <Records b={b} />}
          {tab === 'loan' && <LoanTab b={b} />}
          {tab === 'assistant' && <Assistant b={b} />}
        </>
      )}
    </div>
  );
}

function Home({ b }) {
  const { state, dispatch } = useStore();
  const loan = state.loans.find((l) => l.borrowerId === b.id && l.status === 'ACTIVE');
  const sum = loan ? loanSummary(loan, state.clock) : null;
  const recs = state.records.filter((r) => r.borrowerId === b.id);
  const m = monthlyFigures(recs);
  const notes = state.notifications.filter((n) => n.borrowerId === b.id).slice(0, 5);
  const flags = activeFlagFor(state, b.id).filter((f) => f.status === 'OPEN' || f.status === 'CONFIRMED');
  const [resp, setResp] = useState('');
  const [sent, setSent] = useState(false);

  let reminder = null;
  if (sum?.next) {
    const d = diffDays(state.clock, sum.next.dueDate);
    if (sum.overdueCount) reminder = { tone: 'amber', text: `You have ${taka(sum.arrears)} pending from earlier installments. If business is slow, talk to ${userName(state, b.officerId)} — rescheduling may be possible.` };
    else if (d <= 2) reminder = { tone: 'blue', text: `Reminder: installment of ${taka(sum.next.amount - sum.next.paid)} is due ${d === 0 ? 'today' : `in ${d} day${d > 1 ? 's' : ''}`}.` };
  }

  return (
    <div className="stack">
      <div className="hello">
        <h2>{b.name}</h2>
        <p className="muted">
          {b.business} · {b.area} · Field officer: {userName(state, b.officerId)}
        </p>
      </div>
      {reminder && <div className={`notice notice-${reminder.tone}`}>{reminder.text}</div>}
      {flags.length > 0 && (
        <Card title="Your profile needs a little more review" subtitle="This is a routine check. Your field officer will contact you.">
          {flags.some((f) => f.status === 'CONFIRMED') ? (
            <p className="small">New applications are paused for 12 months. You can ask the branch for a review of this decision.</p>
          ) : sent || flags.every((f) => f.borrowerResponse) ? (
            <p className="small">Thank you — your explanation has been shared with your officer.</p>
          ) : (
            <div className="row">
              <input className="grow" value={resp} onChange={(e) => setResp(e.target.value)} placeholder="Anything you'd like to explain? e.g. sales were higher because of the Eid season" />
              <button
                className="btn"
                disabled={!resp.trim()}
                onClick={() => {
                  flags.filter((f) => f.status === 'OPEN').forEach((f) => dispatch({ type: 'FLAG_RESPOND', flagId: f.id, by: b.id, note: resp.trim() }));
                  setSent(true);
                }}
              >
                Send explanation
              </button>
            </div>
          )}
        </Card>
      )}
      <div className="stats">
        <Stat label="Next installment" value={sum?.next ? taka(sum.next.amount - sum.next.paid) : '—'} hint={sum?.next ? `Due ${fmtDate(sum.next.dueDate)}` : 'No active loan'} />
        <Stat label="Loan balance" value={sum ? taka(sum.outstanding) : '—'} hint={sum ? `${loan.installments.filter((i) => i.paid >= i.amount).length}/${loan.termCount} installments paid` : ''} />
        <Stat label="Recorded monthly sales" value={m ? taka(m.rawSales) : '—'} hint={`${recs.length} records`} />
        <Stat label="Evidence strength" value={m ? `${Math.round(m.confidence * 100)}%` : '—'} hint="Higher when records are verified" />
      </div>
      <div className="grid2">
        <Card title="Messages">
          {notes.length ? (
            <ul className="list">
              {notes.map((n) => (
                <li key={n.id}>
                  <span>{n.text}</span>
                  <span className="muted tiny">{fmtDate(n.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No messages yet.</Empty>
          )}
        </Card>
        <Card title="My consent choices" subtitle="Withdrawing stops future use of that data in assessments.">
          {Object.entries(CONSENT_LABELS).map(([k, label]) => (
            <label key={k} className="check">
              <input type="checkbox" checked={!!b.consents[k]} onChange={(e) => dispatch({ type: 'UPDATE_CONSENT', borrowerId: b.id, key: k, value: e.target.checked, by: b.id })} />
              {label}
            </label>
          ))}
        </Card>
      </div>
    </div>
  );
}

async function downscale(file) {
  const url = URL.createObjectURL(file);
  const img = await loadImage(url);
  const blur = blurScore(img);
  const W = Math.min(900, img.naturalWidth);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Math.round((img.naturalHeight * W) / img.naturalWidth);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return { dataUrl: c.toDataURL('image/jpeg', 0.7), blur };
}

function Records({ b }) {
  const { state, dispatch } = useStore();
  const recs = useMemo(() => state.records.filter((r) => r.borrowerId === b.id).sort((x, y) => (x.date < y.date ? 1 : -1)), [state.records, b.id]);
  const docs = state.documents.filter((d) => d.borrowerId === b.id);
  const [entry, setEntry] = useState({ type: 'sale', amount: '', date: state.clock });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef();

  function addEntry(e) {
    e.preventDefault();
    const n = Number(entry.amount);
    if (!n || n <= 0) return setErr('Enter an amount greater than 0');
    if (entry.date > state.clock) return setErr('Date cannot be in the future');
    dispatch({
      type: 'ADD_RECORD', by: b.id,
      record: { id: uid('rec'), borrowerId: b.id, date: entry.date, type: entry.type, category: entry.type === 'sale' ? 'Sales' : 'Expense', amount: n, trust: 'T1', source: 'manual', enteredAt: state.clock },
    });
    setEntry({ ...entry, amount: '' });
    setMsg('Saved. Daily entries build a stronger profile than uploading everything at once.');
  }

  async function upload(file) {
    if (!b.consents.ledger) return setMsg('Turn on ledger-data consent on the Home tab first.');
    setBusy(true);
    setMsg('');
    try {
      if (!file.type.startsWith('image/')) throw new Error('Please upload a photo (JPG or PNG).');
      if (file.size > 8 * 1024 * 1024) throw new Error('Photo is larger than 8 MB.');
      const hash = await sha256(await file.arrayBuffer());
      const { dataUrl, blur } = await downscale(file);
      const tooBlurry = blur < BLUR_THRESHOLD;
      const existing = state.documents.find((d) => d.hash === hash && d.borrowerId === b.id);
      if (existing) {
        setMsg('This exact photo was already uploaded — reusing the earlier result instead of processing it again.');
        return;
      }
      const doc = {
        id: uid('doc'), borrowerId: b.id, fileName: file.name, sample: false, imageUrl: dataUrl, hash, blur: Math.round(blur), uploadedAt: state.clock,
        status: tooBlurry ? 'REJECTED' : 'PENDING_VERIFICATION', rejectReason: tooBlurry ? 'Photo too blurry — please retake in good light' : null, verifiedBy: null, extraction: null,
      };
      dispatch({ type: 'UPLOAD_DOC', doc, by: b.id });
      setMsg(tooBlurry ? 'The photo looks blurry (checked on your phone, no cost). Please retake it in good light.' : 'Uploaded. Your field officer will verify the page before it is read — nothing is processed until then.');
    } catch (e) {
      setMsg(e.message || 'Could not read that file.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function useSample() {
    if (!b.consents.ledger) return setMsg('Turn on ledger-data consent on the Home tab first.');
    if (state.documents.some((d) => d.borrowerId === b.id && d.sample)) return setMsg('Sample page already uploaded for this borrower.');
    dispatch({
      type: 'UPLOAD_DOC', by: b.id,
      doc: { id: uid('doc'), borrowerId: b.id, fileName: 'sample_halkhata_page.jpg', sample: true, hash: SAMPLE_LEDGER_HASH + (b.id === 'b-karim' ? '' : '-' + b.id), blur: 182, uploadedAt: state.clock, status: 'PENDING_VERIFICATION', verifiedBy: null, extraction: null },
    });
    setMsg('Sample ledger page uploaded. Switch to Field officer → Verification to verify and read it.');
  }

  const mix = ['T1', 'T2', 'T3', 'T4'].map((t) => ({ t, n: recs.filter((r) => r.trust === t).length }));

  return (
    <div className="stack">
      <div className="grid2">
        <Card title="Add today's entry" subtitle="Quick manual entry — counts as self-reported (T1) until verified.">
          <form className="form" onSubmit={addEntry} noValidate>
            <div className="grid3">
              <Field label="Type">
                <select value={entry.type} onChange={(e) => setEntry({ ...entry, type: e.target.value })}>
                  <option value="sale">Sales</option>
                  <option value="expense">Expense / stock</option>
                </select>
              </Field>
              <Field label="Amount (৳)" error={err}>
                <input
                  type="number"
                  min="1"
                  value={entry.amount}
                  onChange={(e) => {
                    setEntry({ ...entry, amount: e.target.value });
                    setErr('');
                  }}
                />
              </Field>
              <Field label="Date">
                <input type="date" value={entry.date} max={state.clock} onChange={(e) => setEntry({ ...entry, date: e.target.value })} />
              </Field>
            </div>
            <button className="btn primary">Save entry</button>
          </form>
        </Card>
        <Card title="Upload a Halkhata page" subtitle="A clear, flat photo in good light works best.">
          <div className="row">
            <input ref={fileRef} type="file" accept="image/*" capture="environment" disabled={busy} onChange={(e) => e.target.files[0] && upload(e.target.files[0])} />
          </div>
          <div className="row mt">
            <button className="btn ghost" onClick={useSample}>
              No photo handy? Use the sample ledger page
            </button>
          </div>
          <p className="tiny muted">Free checks run on your device first: blur detection and a duplicate-photo fingerprint. Text is only read after an officer verifies the page.</p>
        </Card>
      </div>
      {msg && <div className="notice notice-blue">{msg}</div>}
      {docs.length > 0 && (
        <Card title="My uploaded pages">
          <ul className="list">
            {docs.map((d) => (
              <li key={d.id}>
                <span>
                  {d.fileName} · uploaded {fmtDate(d.uploadedAt)} {d.rejectReason && <span className="muted small">— {d.rejectReason}</span>}
                </span>
                <Status s={d.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title={`My records (${recs.length})`} subtitle="Each record shows how strongly it is backed by evidence.">
        <div className="mixbar">
          {mix.map((x) => (x.n ? <div key={x.t} className={`mix mix-${x.t}`} style={{ flex: x.n }} title={`${x.t}: ${x.n}`} /> : null))}
        </div>
        <div className="row wrap small mt">
          {mix.map((x) => (
            <span key={x.t}>
              <TrustChip level={x.t} /> {x.n}
            </span>
          ))}
        </div>
        {recs.length ? (
          <div className="table-wrap mt">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th className="num">Amount</th>
                  <th>Evidence</th>
                </tr>
              </thead>
              <tbody>
                {recs.slice(0, 15).map((r) => (
                  <tr key={r.id}>
                    <td>{fmtDate(r.date)}</td>
                    <td>{r.category}</td>
                    <td className="num">{taka(r.amount)}</td>
                    <td>
                      <TrustChip level={r.trust} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {recs.length > 15 && <p className="tiny muted">Showing latest 15 of {recs.length}.</p>}
          </div>
        ) : (
          <Empty>No records yet — add a daily entry or upload a ledger page.</Empty>
        )}
      </Card>
    </div>
  );
}

function LoanTab({ b }) {
  const { state, dispatch } = useStore();
  const loans = state.loans.filter((l) => l.borrowerId === b.id);
  const apps = state.applications.filter((a) => a.borrowerId === b.id);
  const recs = state.records.filter((r) => r.borrowerId === b.id);
  const blocked = activeFlagFor(state, b.id).some((f) => f.status === 'CONFIRMED');
  const pending = apps.some((a) => ['SUBMITTED', 'INFO_REQUESTED'].includes(a.status));
  const p = LOAN_PRODUCTS[0];
  const [f, setF] = useState({ purpose: '', amount: '30000', termCount: '24' });
  const [err, setErr] = useState({});
  const [done, setDone] = useState(false);
  const sched = Number(f.amount) >= p.min ? buildSchedule(Number(f.amount), Number(f.termCount), { flatRate: p.flatRate, frequencyDays: 7, startDate: state.clock }) : null;
  const latest = apps.find((a) => a.assessment);

  function submit(e) {
    e.preventDefault();
    const er = {};
    if (f.purpose.trim().length < 5) er.purpose = 'Describe what the loan is for';
    const amt = Number(f.amount);
    if (!amt || amt < p.min || amt > p.max) er.amount = `Amount must be between ${taka(p.min)} and ${taka(p.max)}`;
    if (!b.consents.ledger) er.form = 'Ledger-data consent is needed to assess an application.';
    else if (recs.length < 5) er.form = 'Add at least a few business records first (My business records tab).';
    setErr(er);
    if (Object.keys(er).length) return;
    dispatch({
      type: 'SUBMIT_APPLICATION', by: b.id,
      app: { id: uid('app'), borrowerId: b.id, purpose: f.purpose.trim(), amount: amt, termCount: Number(f.termCount), productId: p.id, submittedAt: state.clock, status: 'SUBMITTED', decision: null, assessment: null },
    });
    setDone(true);
  }

  return (
    <div className="stack">
      {loans.map((l) => (
        <Card key={l.id} title="Digital passbook" subtitle={`Loan ${l.id.slice(-6).toUpperCase()} · ${l.status === 'CLOSED' ? 'Closed' : 'Active'}`}>
          <Passbook loan={l} today={state.clock} />
        </Card>
      ))}
      <div className="grid2">
        <Card title="Apply for a loan" subtitle={p.name}>
          {blocked ? (
            <p className="small">Applications are paused for your profile. Please talk to your field officer.</p>
          ) : pending && !done ? (
            <p className="small">You already have an application under review.</p>
          ) : done ? (
            <div className="notice notice-green">Application submitted. It now appears on your field officer's dashboard. A person — not the computer — will make the decision.</div>
          ) : (
            <form className="form" onSubmit={submit} noValidate>
              <Field label="What is the loan for?" error={err.purpose}>
                <input value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} placeholder="e.g. Buy more rice and lentil stock before winter" />
              </Field>
              <div className="grid2">
                <Field label="Amount (৳)" error={err.amount}>
                  <input type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
                </Field>
                <Field label="Weekly installments">
                  <select value={f.termCount} onChange={(e) => setF({ ...f, termCount: e.target.value })}>
                    {p.terms.map((t) => (
                      <option key={t} value={t}>
                        {t} weeks
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {sched && (
                <div className="calc">
                  <div>
                    Weekly installment <b>{taka(sched.perInstallment)}</b>
                  </div>
                  <div className="small muted">
                    ≈ {taka(monthlyEquivalent(sched.perInstallment))}/month · total repayable {taka(sched.total)} (service charge {taka(sched.interest)}, {Math.round(p.flatRate * 100)}% flat — illustrative)
                  </div>
                </div>
              )}
              {err.form && <div className="error">{err.form}</div>}
              <button className="btn primary">Submit application</button>
            </form>
          )}
        </Card>
        <Card title="My applications">
          {apps.length ? (
            <ul className="list">
              {apps.map((a) => (
                <li key={a.id}>
                  <span>
                    {taka(a.amount)} · {a.purpose}
                    {a.decision?.reason && <div className="tiny muted">Reason: {a.decision.reason}</div>}
                  </span>
                  <Status s={a.status} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No applications yet.</Empty>
          )}
        </Card>
      </div>
      {latest && (
        <Card title="What your profile shows" subtitle="You can see the information used. If anything is wrong, ask for a correction or a human review.">
          <ScoreCard assessment={latest.assessment} compact />
          <button className="btn ghost mt" onClick={() => dispatch({ type: 'ALERT_ACTION', key: 'review-' + latest.id, status: 'REVIEW_REQUESTED', note: 'Borrower requested correction / human review', by: b.id })}>
            Request a correction or human review
          </button>
          {state.alertActions['review-' + latest.id] && <Badge tone="blue">Review requested — your officer has been notified</Badge>}
        </Card>
      )}
    </div>
  );
}

// Grounded assistant: answers only from the borrower's own data, with templates (no AI call for common questions).
const QUICK = {
  en: ['When is my next installment?', 'How much do I still owe?', 'Show my payment history', 'How is my installment calculated?', 'What is my application status?'],
  bn: ['পরের কিস্তি কবে?', 'আর কত টাকা বাকি?', 'আমার পেমেন্টের হিসাব', 'কিস্তি কীভাবে হিসাব হয়?', 'আবেদনের অবস্থা কী?'],
};

function Assistant({ b }) {
  const { state, dispatch } = useStore();
  const [lang, setLang] = useState(b.language || 'bn');
  const [q, setQ] = useState('');
  const [chat, setChat] = useState([]);
  const loan = state.loans.find((l) => l.borrowerId === b.id && l.status === 'ACTIVE');
  const app = state.applications.find((a) => a.borrowerId === b.id);
  const officer = userName(state, b.officerId);

  function answer(text) {
    const t = text.toLowerCase();
    const s = loan ? loanSummary(loan, state.clock) : null;
    const bn = lang === 'bn';
    const noLoan = bn ? 'আপনার এখন কোনো চলমান ঋণ নেই।' : 'You have no active loan right now.';
    if (/next|due|কবে|পরের/.test(t)) {
      if (!s?.next) return noLoan;
      return bn
        ? `পরের কিস্তি ${taka(s.next.amount - s.next.paid)}, পরিশোধ করতে হবে ${s.next.dueDate === undefined ? '' : (fmtDate(s.next.dueDate).startsWith('in ') ? enDays(s.next.dueDate) : 'শীঘ্রই')}।${s.overdueCount ? ` আগের ${s.overdueCount}টি কিস্তিতে ${taka(s.arrears)} বাকি আছে।` : ''}`
        : `Your next installment is ${taka(s.next.amount - s.next.paid)}, due ${fmtDate(s.next.dueDate)}.${s.overdueCount ? ` ${taka(s.arrears)} is pending from ${s.overdueCount} earlier installment(s).` : ''}`;
    }
    if (/owe|balance|remaining|বাকি|কত/.test(t)) {
      if (!s) return noLoan;
      return bn ? `মোট বাকি ${taka(s.outstanding)}। এ পর্যন্ত পরিশোধ করেছেন ${taka(s.paid)}।` : `Outstanding balance is ${taka(s.outstanding)}. You have paid ${taka(s.paid)} so far.`;
    }
    if (/history|payment|হিসাব|পেমেন্ট/.test(t) && !/calculat|কীভাবে/.test(t)) {
      if (!loan) return noLoan;
      const paid = loan.installments.filter((i) => i.paid > 0);
      const late = paid.filter((i) => i.paidDate && i.paidDate > i.dueDate).length;
      return bn ? `${paid.length}টি কিস্তিতে টাকা জমা হয়েছে, এর মধ্যে ${late}টি দেরিতে। বিস্তারিত দেখতে "Loans & passbook" ট্যাব খুলুন।` : `Payments recorded on ${paid.length} installments, ${late} of them late. Open the "Loans & passbook" tab for the full list.`;
    }
    if (/calculat|কীভাবে|how is/.test(t)) {
      const l = loan || { principal: 30000, flatRate: 0.24, termCount: 24 };
      const sched = buildSchedule(l.principal, l.termCount, { flatRate: l.flatRate, frequencyDays: 7, startDate: state.clock });
      return bn
        ? `${taka(l.principal)} ঋণে ${Math.round(l.flatRate * 100)}% ফ্ল্যাট হারে ${l.termCount} সপ্তাহের সার্ভিস চার্জ ${taka(sched.interest)}। মোট ${taka(sched.total)} ÷ ${l.termCount} = সাপ্তাহিক ${taka(sched.perInstallment)}।`
        : `On ${taka(l.principal)} at ${Math.round(l.flatRate * 100)}% flat for ${l.termCount} weeks, the service charge is ${taka(sched.interest)}. Total ${taka(sched.total)} ÷ ${l.termCount} = ${taka(sched.perInstallment)} per week.`;
    }
    if (/status|application|আবেদন|অবস্থা/.test(t)) {
      if (!app) return bn ? 'আপনার কোনো আবেদন নেই।' : 'You have no applications yet.';
      const st = { SUBMITTED: bn ? 'যাচাই চলছে' : 'under review', APPROVED: bn ? 'অনুমোদিত' : 'approved', REJECTED: bn ? 'অনুমোদিত হয়নি' : 'not approved', INFO_REQUESTED: bn ? 'আরও তথ্য চাওয়া হয়েছে' : 'waiting for more information' }[app.status];
      return bn ? `${taka(app.amount)} টাকার আবেদনটি ${st}।` : `Your ${taka(app.amount)} application is ${st}.`;
    }
    return null;
  }

  function ask(text) {
    if (!text.trim()) return;
    const a = answer(text);
    const reply = a || (lang === 'bn' ? `দুঃখিত, এ প্রশ্নের উত্তর আমার কাছে নেই। আপনার ফিল্ড অফিসার ${officer}-এর সাথে যোগাযোগ করুন।` : `Sorry, I can't answer that from your account data. Please contact your field officer, ${officer}.`);
    dispatch({ type: 'ASSISTANT_USAGE', kind: 'assistantTemplate' });
    setChat([...chat, { who: 'me', text }, { who: 'bot', text: reply, grounded: !!a }]);
    setQ('');
  }

  return (
    <Card
      title="Ask MicroTrust"
      subtitle="Answers come only from your own account data. Not financial advice."
      actions={
        <div className="seg">
          <button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>
            বাংলা
          </button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>
            English
          </button>
        </div>
      }
    >
      <div className="chat">
        {chat.length === 0 && <Empty>{lang === 'bn' ? 'নিচের একটি প্রশ্ন বেছে নিন বা লিখুন।' : 'Pick a question below or type your own.'}</Empty>}
        {chat.map((m, i) => (
          <div key={i} className={`bubble ${m.who}`}>
            {m.text}
            {m.who === 'bot' && <div className="tiny muted">{m.grounded ? 'From your account data · template answer, no AI call' : 'Routed to your field officer'}</div>}
          </div>
        ))}
      </div>
      <div className="row wrap">
        {QUICK[lang].map((x) => (
          <button key={x} className="chip" onClick={() => ask(x)}>
            {x}
          </button>
        ))}
      </div>
      <form
        className="row mt"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <input className="grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder={lang === 'bn' ? 'আপনার প্রশ্ন লিখুন…' : 'Type your question…'} />
        <button className="btn primary" disabled={!q.trim()}>
          Ask
        </button>
      </form>
    </Card>
  );
}

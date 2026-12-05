import { useState } from 'react';
import { useStore, userName } from '../store.jsx';
import { Badge, Bar, Card, Empty, FlagBadge, Stat, Tabs, TrustChip } from '../components/ui.jsx';
import { History } from './Officer.jsx';
import { earlyWarnings, loanSummary } from '../lib/loans.js';
import { FACTORS, MODEL_VERSION, TRUST } from '../lib/scoring.js';
import { taka } from '../lib/utils.js';

const ADMIN = 'u-admin';

export default function AdminView() {
  const { state } = useStore();
  const [tab, setTab] = useState('overview');
  const queue = state.flags.filter((f) => f.status === 'OPEN' && f.level === 2);
  return (
    <div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview & impact' },
          { id: 'portfolio', label: 'Portfolio' },
          { id: 'integrity', label: 'Integrity review', count: queue.length },
          { id: 'model', label: 'Model & audit' },
        ]}
      />
      {tab === 'overview' && <Overview />}
      {tab === 'portfolio' && <Portfolio />}
      {tab === 'integrity' && <Integrity />}
      {tab === 'model' && <Model />}
    </div>
  );
}

function Overview() {
  const { state } = useStore();
  const t = state.clock;
  const active = state.loans.filter((l) => l.status === 'ACTIVE');
  const sums = active.map((l) => ({ l, s: loanSummary(l, t) }));
  const outstanding = sums.reduce((a, x) => a + x.s.outstanding, 0);
  const atRisk = sums.filter((x) => x.s.daysPastDue > 7).reduce((a, x) => a + x.s.outstanding, 0);
  const dueAmt = state.loans.flatMap((l) => l.installments.filter((i) => i.dueDate <= t)).reduce((a, i) => a + i.amount, 0);
  const paidOnDue = state.loans.flatMap((l) => l.installments.filter((i) => i.dueDate <= t)).reduce((a, i) => a + i.paid, 0);
  const alerts = active.flatMap((l) => earlyWarnings(l, t));
  const decided = state.applications.filter((a) => a.decision?.hours);
  const hours = decided.map((a) => a.decision.hours).sort((a, b) => a - b);
  const median = hours.length ? hours[Math.floor(hours.length / 2)] : null;
  const recs = state.records;
  const verifiedShare = recs.length ? recs.filter((r) => r.trust !== 'T1').length / recs.length : 0;
  const ocrRecords = recs.filter((r) => r.source === 'ocr_verified').length;
  const u = state.usage;

  return (
    <div className="stack">
      <div className="stats">
        <Stat label="Borrowers with a digital financial profile" value={state.borrowers.length} hint="Prototype proxy for SDG 8.10.2" />
        <Stat label="Active loans" value={active.length} hint={`${taka(outstanding)} outstanding`} />
        <Stat label="Collection rate (due to date)" value={dueAmt ? `${Math.round((paidOnDue / dueAmt) * 100)}%` : '—'} />
        <Stat label="Portfolio at risk > 7 days" value={outstanding ? `${Math.round((atRisk / outstanding) * 100)}%` : '0%'} tone={atRisk ? 'amber' : undefined} hint={taka(atRisk)} />
      </div>
      <div className="grid2">
        <Card title="Impact metrics" subtitle="Prototype indicators linked to SDG 8.10 / 8.3 (demo data)">
          <ul className="list">
            <li>
              <span>Loan files tracked digitally (no paper ledger)</span>
              <b>{state.loans.length} / {state.loans.length}</b>
            </li>
            <li>
              <span>Business records digitised</span>
              <b>{recs.length.toLocaleString()}</b>
            </li>
            <li>
              <span>…of which read from Halkhata photos (OCR + human check)</span>
              <b>{ocrRecords}</b>
            </li>
            <li>
              <span>Records backed by evidence beyond self-report</span>
              <b>{Math.round(verifiedShare * 100)}%</b>
            </li>
            <li>
              <span>Median time from application to decision</span>
              <b>{median ? `${median} h` : '—'}</b>
            </li>
            <li>
              <span>Open early-warning alerts</span>
              <b>{alerts.length}</b>
            </li>
          </ul>
          <p className="tiny muted">Compare time-to-decision against the branch's paper baseline (typically measured in days) during a pilot.</p>
        </Card>
        <Card title="Processing cost control" subtitle="Paid processing only runs after human verification">
          <ul className="list">
            <li>
              <span>OCR runs (only on officer-verified pages)</span>
              <b>{u.ocrRuns}</b>
            </li>
            <li>
              <span>OCR attempts blocked on unverified pages</span>
              <b>{u.ocrSkipped}</b>
            </li>
            <li>
              <span>Assessments run (once per application)</span>
              <b>{u.assessmentsRun}</b>
            </li>
            <li>
              <span>Re-runs skipped — data unchanged</span>
              <b>{u.assessmentsSkipped}</b>
            </li>
            <li>
              <span>Assistant answers from templates (no LLM call)</span>
              <b>{u.assistantTemplate}</b>
            </li>
            <li>
              <span>Assistant LLM calls</span>
              <b>{u.assistantLlm}</b>
            </li>
          </ul>
        </Card>
      </div>
      <Card title="Evidence mix across all records">
        <div className="mixbar">
          {['T1', 'T2', 'T3', 'T4'].map((tl) => {
            const n = recs.filter((r) => r.trust === tl).length;
            return n ? <div key={tl} className={`mix mix-${tl}`} style={{ flex: n }} title={`${tl}: ${n}`} /> : null;
          })}
        </div>
        <div className="row wrap small mt">
          {['T1', 'T2', 'T3', 'T4'].map((tl) => (
            <span key={tl}>
              <TrustChip level={tl} /> {recs.filter((r) => r.trust === tl).length}
            </span>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Portfolio() {
  const { state } = useStore();
  const rows = state.loans.map((l) => ({ l, s: loanSummary(l, state.clock), b: state.borrowers.find((x) => x.id === l.borrowerId), a: earlyWarnings(l, state.clock) }));
  if (!rows.length) return <Empty>No loans yet.</Empty>;
  return (
    <Card title="Loan portfolio" subtitle="Current status of every loan">
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Borrower</th>
              <th>Officer</th>
              <th className="num">Principal</th>
              <th>Repaid</th>
              <th className="num">Outstanding</th>
              <th>Days past due</th>
              <th>Alerts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ l, s, b, a }) => (
              <tr key={l.id}>
                <td>
                  <b>{b.name}</b>
                  <div className="tiny muted">{b.business}</div>
                </td>
                <td>{userName(state, b.officerId)}</td>
                <td className="num">{taka(l.principal)}</td>
                <td style={{ minWidth: 140 }}>
                  <Bar value={(s.paid / l.total) * 100} tone={s.daysPastDue > 7 ? 'red' : s.overdueCount ? 'amber' : 'green'} />
                  <span className="tiny muted">{Math.round((s.paid / l.total) * 100)}% of {taka(l.total)}</span>
                </td>
                <td className="num">{taka(s.outstanding)}</td>
                <td>{s.daysPastDue ? <Badge tone={s.daysPastDue > 7 ? 'red' : 'amber'}>{s.daysPastDue}</Badge> : <Badge tone="green">0</Badge>}</td>
                <td>{a.length ? a.map((x) => <Badge key={x.rule} tone="amber">{x.rule}</Badge>) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Integrity() {
  const { state, dispatch } = useStore();
  const [notes, setNotes] = useState({});
  const [unreach, setUnreach] = useState({});
  const [errs, setErrs] = useState({});
  const queue = state.flags.filter((f) => f.level >= 2);

  function confirm(f) {
    const note = (notes[f.id] || '').trim();
    const e = [];
    if (note.length < 5) e.push('Add your review note.');
    if (f.escalatedBy === ADMIN) e.push('Two-person rule: you escalated this flag, so someone else must confirm it.');
    if (!f.borrowerResponse && !unreach[f.id]) e.push('The borrower must be given a chance to explain — record their response, or tick "could not be reached".');
    if (e.length) return setErrs({ ...errs, [f.id]: e.join(' ') });
    dispatch({ type: 'FLAG_CONFIRM', flagId: f.id, by: ADMIN, note, unreachable: !!unreach[f.id] });
    setErrs({ ...errs, [f.id]: '' });
  }

  if (!queue.length)
    return (
      <Empty>
        No Level 2 flags. Try: Field officer → switch to Nasrin Akter (Savar) → Integrity flags → escalate one of Karim Mia's flags.
      </Empty>
    );

  return (
    <div className="stack">
      <div className="notice notice-blue small">
        Confirming a violation pauses new applications for 12 months within this NGO only. It is never shared with other institutions from this prototype; cross-NGO sharing would need an authorised credit bureau and legal review.
      </div>
      {queue.map((f) => {
        const b = state.borrowers.find((x) => x.id === f.borrowerId);
        return (
          <Card key={f.id} title={`${b.name} — ${f.title}`} subtitle={`${b.business} · officer ${userName(state, b.officerId)}`} actions={<><FlagBadge level={f.level} /> <Badge tone="neutral">{f.status}</Badge></>}>
            <p className="small">{f.evidence}</p>
            <p className="small">
              <b>Borrower's explanation:</b> {f.borrowerResponse ? `“${f.borrowerResponse}”` : <span className="muted">none recorded yet</span>}
            </p>
            <History f={f} />
            {f.status === 'OPEN' && (
              <>
                <div className="row wrap mt">
                  <input className="grow" placeholder="Review note" value={notes[f.id] || ''} onChange={(e) => setNotes({ ...notes, [f.id]: e.target.value })} />
                  <label className="check small">
                    <input type="checkbox" checked={!!unreach[f.id]} onChange={(e) => setUnreach({ ...unreach, [f.id]: e.target.checked })} /> Borrower could not be reached after 2 attempts
                  </label>
                </div>
                <div className="row wrap mt">
                  <button className="btn danger" onClick={() => confirm(f)}>
                    Confirm violation (Level 3)
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      if ((notes[f.id] || '').trim().length < 5) return setErrs({ ...errs, [f.id]: 'Add your review note.' });
                      dispatch({ type: 'FLAG_DISMISS', flagId: f.id, by: ADMIN, note: notes[f.id].trim() });
                    }}
                  >
                    Dismiss
                  </button>
                </div>
              </>
            )}
            {f.status === 'CONFIRMED' && <p className="small mt">Applications are paused for 12 months. After that, the borrower may re-apply with officer-verified data only and a smaller first loan.</p>}
            {errs[f.id] && <div className="error">{errs[f.id]}</div>}
          </Card>
        );
      })}
    </div>
  );
}

function Model() {
  const { state } = useStore();
  return (
    <div className="stack">
      <div className="grid2">
        <Card title="Assessment model card" subtitle={MODEL_VERSION}>
          <ul className="list">
            {FACTORS.map((f) => (
              <li key={f.key}>
                <span>{f.label}</span>
                <b>{Math.round(f.weight * 100)}%</b>
              </li>
            ))}
          </ul>
          <p className="tiny muted">Placeholder weights for demonstration. Before real use: representative historical data, independent validation, fairness testing across groups, calibration and institutional approval. Gender, religion, location and other sensitive traits are never inputs.</p>
        </Card>
        <Card title="Evidence levels" subtitle="How much each record counts toward income">
          <ul className="list">
            {Object.entries(TRUST).map(([k, v]) => (
              <li key={k}>
                <TrustChip level={k} />
                <b>{Math.round(v.weight * 100)}%</b>
              </li>
            ))}
          </ul>
          <h4 className="mt">Early-warning rules</h4>
          <ul className="small">
            <li>R1 — 2+ late or incomplete installments in the last 4</li>
            <li>R2 — 2+ partial payments in a row</li>
            <li>R3 — more than 7 days past due</li>
            <li>R4 — on-time rate drops 30+ points vs the borrower's own history</li>
          </ul>
        </Card>
      </div>
      <Card title="Audit log" subtitle="Every decision, payment, consent change and correction is recorded.">
        <div className="table-wrap">
          <table className="table table-tight">
            <thead>
              <tr>
                <th>Time</th>
                <th>Who</th>
                <th>Action</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {state.audit.slice(0, 40).map((a, i) => (
                <tr key={i}>
                  <td className="tiny">{new Date(a.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="small">{userName(state, a.by)}</td>
                  <td>
                    <code>{a.action}</code>
                  </td>
                  <td className="small">{a.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

import { useState } from 'react';
import { useStore, activeFlagFor, userName } from '../store.jsx';
import { Badge, Card, Empty, FlagBadge, Passbook, SampleLedger, ScoreCard, Stat, Status, Tabs, TrustChip } from '../components/ui.jsx';
import { Field, RegisterForm } from '../components/forms.jsx';
import { runSimulatedOcr } from '../lib/ocr.js';
import { earlyWarnings, loanSummary } from '../lib/loans.js';
import { monthlyFigures } from '../lib/scoring.js';
import { fmtDate, taka } from '../lib/utils.js';

export default function OfficerView({ officerId }) {
  const { state } = useStore();
  const [tab, setTab] = useState('today');
  const mine = state.borrowers.filter((b) => b.officerId === officerId).map((b) => b.id);
  const docs = state.documents.filter((d) => mine.includes(d.borrowerId) && ['PENDING_VERIFICATION', 'VERIFIED', 'ANALYZING', 'ANALYZED'].includes(d.status));
  const apps = state.applications.filter((a) => mine.includes(a.borrowerId) && ['SUBMITTED', 'INFO_REQUESTED'].includes(a.status));
  const loans = state.loans.filter((l) => mine.includes(l.borrowerId) && l.status === 'ACTIVE');
  const alerts = loans.flatMap((l) => earlyWarnings(l, state.clock).map((a) => ({ ...a, loan: l, key: `${l.id}-${a.rule}` }))).filter((a) => !['RESOLVED'].includes(state.alertActions[a.key]?.status));
  const flags = state.flags.filter((f) => mine.includes(f.borrowerId) && f.status === 'OPEN');

  const tabs = [
    { id: 'today', label: 'Today' },
    { id: 'verify', label: 'Verification', count: docs.length },
    { id: 'apps', label: 'Applications', count: apps.length },
    { id: 'collect', label: 'Collections & alerts', count: alerts.length },
    { id: 'flags', label: 'Integrity flags', count: flags.length },
    { id: 'borrowers', label: 'Borrowers' },
  ];

  return (
    <div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'today' && (
        <div className="stack">
          <div className="stats">
            <Stat label="Pages to verify" value={docs.filter((d) => d.status === 'PENDING_VERIFICATION').length} hint="Nothing is read until you verify" />
            <Stat label="Applications to review" value={apps.length} />
            <Stat label="Follow-up alerts" value={alerts.length} tone={alerts.length ? 'amber' : undefined} />
            <Stat label="Open integrity flags" value={flags.length} tone={flags.length ? 'amber' : undefined} />
          </div>
          <Card title="Suggested order for today">
            <ol className="todo">
              {docs.length > 0 && <li><button className="link" onClick={() => setTab('verify')}>Verify {docs.length} uploaded ledger page(s)</button></li>}
              {flags.length > 0 && <li><button className="link" onClick={() => setTab('flags')}>Check {flags.length} integrity flag(s) before deciding applications</button></li>}
              {apps.length > 0 && <li><button className="link" onClick={() => setTab('apps')}>Review {apps.length} loan application(s)</button></li>}
              {alerts.length > 0 && <li><button className="link" onClick={() => setTab('collect')}>Plan supportive visits for {new Set(alerts.map((a) => a.loan.id)).size} borrower(s) with alerts</button></li>}
              {!docs.length && !apps.length && !alerts.length && !flags.length && <li>All clear.</li>}
            </ol>
          </Card>
        </div>
      )}
      {tab === 'verify' && <Verification docs={docs} officerId={officerId} />}
      {tab === 'apps' && <Applications apps={apps} officerId={officerId} />}
      {tab === 'collect' && <Collections loans={loans} officerId={officerId} />}
      {tab === 'flags' && <Flags borrowerIds={mine} officerId={officerId} />}
      {tab === 'borrowers' && <Borrowers borrowerIds={mine} officerId={officerId} />}
    </div>
  );
}

function DocImage({ doc }) {
  if (doc.sample) return <SampleLedger />;
  if (doc.imageUrl) return <img className="ledger" src={doc.imageUrl} alt={doc.fileName} />;
  return <Empty>Image not available</Empty>;
}

function Verification({ docs, officerId }) {
  const { state, dispatch } = useStore();
  const [reject, setReject] = useState({});
  const [gateMsg, setGateMsg] = useState('');

  function verify(doc) {
    dispatch({ type: 'VERIFY_DOC', docId: doc.id, by: officerId });
    dispatch({ type: 'OCR_START', docId: doc.id });
    runSimulatedOcr().then((rows) => dispatch({ type: 'OCR_DONE', docId: doc.id, rows }));
  }

  return (
    <div className="stack">
      <div className="notice notice-blue small">
        Verification gate: ledger text is read only after a field officer confirms the page is genuine and readable. OCR runs this session: <b>{state.usage.ocrRuns}</b> · blocked attempts on unverified pages: <b>{state.usage.ocrSkipped}</b>.
      </div>
      {!docs.length && <Empty>No pages waiting.</Empty>}
      {docs.map((doc) => {
        const b = state.borrowers.find((x) => x.id === doc.borrowerId);
        const dupFlag = state.flags.find((f) => f.borrowerId === b.id && f.code === 'DUPLICATE_IMAGE' && f.status !== 'DISMISSED');
        return (
          <Card key={doc.id} title={`${b.name} — ${doc.fileName}`} subtitle={`${b.business} · uploaded ${fmtDate(doc.uploadedAt)}`} actions={<Status s={doc.status} />}>
            <div className="ocr">
              <div className="ocr-img">
                <DocImage doc={doc} />
                <div className="tiny muted">
                  Blur score {doc.blur} (min {60}) · fingerprint {String(doc.hash).slice(0, 12)}…
                </div>
              </div>
              <div className="ocr-side">
                {dupFlag && <div className="notice notice-amber small">This photo's fingerprint matches a page uploaded by a different borrower. Check carefully before verifying.</div>}
                {doc.status === 'PENDING_VERIFICATION' && (
                  <>
                    <p className="small">Check that this is a genuine ledger page from this shop, and that it is readable. Verifying will start text extraction.</p>
                    <div className="row wrap">
                      <button className="btn primary" onClick={() => verify(doc)}>
                        Verify page & extract entries
                      </button>
                      <select value={reject[doc.id] || ''} onChange={(e) => setReject({ ...reject, [doc.id]: e.target.value })}>
                        <option value="">Reject reason…</option>
                        <option>Not a ledger page</option>
                        <option>Unreadable — ask for retake</option>
                        <option>Does not belong to this shop</option>
                        <option>Duplicate of another borrower's page</option>
                      </select>
                      <button className="btn danger" disabled={!reject[doc.id]} onClick={() => dispatch({ type: 'REJECT_DOC', docId: doc.id, reason: reject[doc.id], by: officerId })}>
                        Reject
                      </button>
                    </div>
                    <button
                      className="link tiny mt"
                      onClick={() => {
                        dispatch({ type: 'OCR_START', docId: doc.id });
                        setGateMsg('Blocked: OCR refused to run on an unverified page (no cost incurred).');
                      }}
                    >
                      Test the gate: try running OCR without verifying
                    </button>
                    {gateMsg && <div className="tiny error">{gateMsg}</div>}
                  </>
                )}
                {(doc.status === 'VERIFIED' || doc.status === 'ANALYZING') && (
                  <div className="loading">
                    <span className="spinner" /> Reading handwritten entries…
                  </div>
                )}
                {doc.status === 'ANALYZED' && <ReviewRows doc={doc} officerId={officerId} />}
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function ReviewRows({ doc, officerId }) {
  const { dispatch } = useStore();
  const [rows, setRows] = useState(doc.extraction);
  const [err, setErr] = useState('');
  const upd = (id, k, v) => {
    setRows(rows.map((r) => (r.id === id ? { ...r, [k]: v, edited: true } : r)));
    setErr('');
  };
  return (
    <div>
      <p className="small">
        Check each line against the photo. <Badge tone="amber">Low confidence</Badge> lines must be corrected or marked as checked before saving.
      </p>
      <div className="table-wrap">
        <table className="table table-tight">
          <thead>
            <tr>
              <th>Use</th>
              <th>Read as</th>
              <th>Date</th>
              <th>Type</th>
              <th className="num">Amount ৳</th>
              <th>Conf.</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.confidence < 0.8 && !r.edited ? 'row-warn' : ''}>
                <td>
                  <input type="checkbox" checked={r.include} onChange={(e) => upd(r.id, 'include', e.target.checked)} aria-label="Include row" />
                </td>
                <td className="bn">{r.raw}</td>
                <td>
                  <input type="date" value={r.date} onChange={(e) => upd(r.id, 'date', e.target.value)} />
                </td>
                <td>
                  <select value={r.type} onChange={(e) => upd(r.id, 'type', e.target.value)}>
                    <option value="sale">Sale</option>
                    <option value="expense">Expense</option>
                  </select>
                </td>
                <td className="num">
                  <input type="number" className="w-num" value={r.amount} onChange={(e) => upd(r.id, 'amount', e.target.value)} />
                </td>
                <td>
                  <Badge tone={r.confidence >= 0.8 ? 'green' : 'amber'} title={r.note}>
                    {Math.round(r.confidence * 100)}%
                  </Badge>
                  {r.note && !r.edited && <div className="tiny muted">{r.note}</div>}
                  {r.confidence < 0.8 && !r.edited && (
                    <button className="btn ghost small" onClick={() => upd(r.id, 'checked', true)}>
                      Checked ✓
                    </button>
                  )}
                  {r.confidence < 0.8 && r.edited && <div className="tiny" style={{ color: 'var(--green)' }}>Reviewed</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {err && <div className="error">{err}</div>}
      <button
        className="btn primary mt"
        onClick={() => {
          const unchecked = rows.filter((r) => r.include && r.confidence < 0.8 && !r.edited);
          if (unchecked.length) return setErr(`Review the ${unchecked.length} low-confidence line(s): correct the value, or untick to exclude.`);
          if (rows.some((r) => r.include && (!r.date || !(Number(r.amount) > 0)))) return setErr('Every included row needs a date and an amount above 0.');
          dispatch({ type: 'CONFIRM_EXTRACTION', docId: doc.id, rows, by: officerId });
        }}
      >
        Confirm & save {rows.filter((r) => r.include).length} entries
      </button>
      <p className="tiny muted">Demo note: handwriting recognition is simulated in this static prototype; Bangla digit and keyword parsing is real. Production design: PaddleOCR worker, triggered only by verification.</p>
    </div>
  );
}

function Applications({ apps, officerId }) {
  const { state, dispatch } = useStore();
  const [sel, setSel] = useState(apps[0]?.id);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [rerunMsg, setRerunMsg] = useState('');
  const app = apps.find((a) => a.id === sel) || apps[0];
  if (!app) return <Empty>No applications waiting for review.</Empty>;
  const b = state.borrowers.find((x) => x.id === app.borrowerId);
  const flags = activeFlagFor(state, b.id).filter((f) => f.status === 'OPEN');
  const recs = state.records.filter((r) => r.borrowerId === b.id);

  function decide(decision) {
    if (reason.trim().length < 5) return setErr('Write a short reason — it is shown to the borrower and kept in the audit log.');
    if (decision === 'APPROVED' && flags.length) return setErr('Resolve open integrity flags first (dismiss with a note, or escalate).');
    dispatch({ type: 'DECIDE_APPLICATION', appId: app.id, decision, reason: reason.trim(), by: officerId });
    setReason('');
    setErr('');
    setSel(undefined);
  }

  return (
    <div className="split">
      <div className="side-list">
        {apps.map((a) => {
          const bb = state.borrowers.find((x) => x.id === a.borrowerId);
          return (
            <button key={a.id} className={`side-item ${a.id === app.id ? 'on' : ''}`} onClick={() => setSel(a.id)}>
              <b>{bb.name}</b>
              <span className="small">
                {taka(a.amount)} · {a.termCount} wks
              </span>
              <span>
                <Status s={a.status} /> {activeFlagFor(state, bb.id).some((f) => f.status === 'OPEN') && <Badge tone="amber">Flag</Badge>}
              </span>
            </button>
          );
        })}
      </div>
      <div className="stack">
        <Card title={`${b.name} — ${taka(app.amount)}`} subtitle={`${b.business} · ${b.area} · submitted ${fmtDate(app.submittedAt)}`}>
          <p>
            <b>Purpose:</b> {app.purpose}
          </p>
          <p className="small">
            {app.termCount} weekly installments of about {taka(app.assessment?.requestedInstallment)} · {recs.length} records on file · repayment history: {b.repaymentHistory ? `${b.repaymentHistory.onTime}/${b.repaymentHistory.total} on time` : 'first-time borrower'}
          </p>
        </Card>
        {flags.length > 0 && (
          <Card title="Integrity checks need attention" subtitle="Automatic flags are prompts to verify — not proof of wrongdoing.">
            {flags.map((f) => (
              <div key={f.id} className="flag">
                <FlagBadge level={f.level} /> <b>{f.title}</b>
                <div className="small muted">{f.evidence}</div>
              </div>
            ))}
            <p className="tiny muted">Handle these in the Integrity flags tab.</p>
          </Card>
        )}
        <Card
          title="AI-assisted assessment"
          subtitle="Computed once when the application was submitted."
          actions={
            <button
              className="btn ghost small"
              onClick={() => {
                dispatch({ type: 'RERUN_ASSESSMENT', appId: app.id, by: officerId });
                setRerunMsg('Re-run requested: it only recomputes if the borrower\'s verified data changed since the last run.');
              }}
            >
              Re-run assessment
            </button>
          }
        >
          {rerunMsg && <div className="tiny muted">{rerunMsg} Skipped re-runs so far: {state.usage.assessmentsSkipped}</div>}
          <ScoreCard assessment={app.assessment} />
        </Card>
        <Card title="Officer decision" subtitle="You are responsible for the decision. The score is one input.">
          <Field label="Reason (shown to the borrower)" error={err}>
            <textarea
              rows="2"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setErr('');
              }}
              placeholder="e.g. Verified stock on visit; installment within affordability"
            />
          </Field>
          <div className="row wrap">
            <button className="btn primary" onClick={() => decide('APPROVED')}>
              Approve & create passbook
            </button>
            <button className="btn" onClick={() => decide('INFO_REQUESTED')}>
              Request more information
            </button>
            <button className="btn danger" onClick={() => decide('REJECTED')}>
              Decline
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Collections({ loans, officerId }) {
  const { state, dispatch } = useStore();
  const [open, setOpen] = useState(null);
  const [notes, setNotes] = useState({});
  if (!loans.length) return <Empty>No active loans.</Empty>;
  return (
    <div className="stack">
      {loans.map((l) => {
        const b = state.borrowers.find((x) => x.id === l.borrowerId);
        const s = loanSummary(l, state.clock);
        const alerts = earlyWarnings(l, state.clock);
        return (
          <Card
            key={l.id}
            title={b.name}
            subtitle={`${b.business} · loan ${taka(l.principal)} · outstanding ${taka(s.outstanding)}`}
            actions={
              <>
                {s.overdueCount ? <Badge tone="red">{s.daysPastDue} days past due</Badge> : <Badge tone="green">Up to date</Badge>}
                <button
                  className={open === l.id ? 'btn small' : 'btn primary small'}
                  aria-expanded={open === l.id}
                  onClick={() => {
                    const next = open === l.id ? null : l.id;
                    setOpen(next);
                    if (next) setTimeout(() => document.getElementById('pb-' + l.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
                  }}
                >
                  {open === l.id ? 'Hide passbook' : 'Open passbook & collect'}
                </button>
              </>
            }
          >
            {open === l.id && (
              <div id={'pb-' + l.id} className="pb-panel">
                <Passbook loan={l} today={state.clock} onPay={(amt) => dispatch({ type: 'RECORD_PAYMENT', loanId: l.id, amount: amt, by: officerId })} />
              </div>
            )}
            {alerts.map((a) => {
              const key = `${l.id}-${a.rule}`;
              const act = state.alertActions[key];
              return (
                <div key={key} className={`alert alert-${a.severity}`}>
                  <div>
                    <Badge tone={a.severity === 'high' ? 'red' : a.severity === 'medium' ? 'amber' : 'blue'}>{a.rule}</Badge> <b>{a.title}</b>
                    <div className="small">{a.detail}</div>
                    <div className="tiny muted">Suggested: {a.suggestion}</div>
                    {act && (
                      <div className="tiny">
                        <Badge tone={act.status === 'RESOLVED' ? 'green' : 'blue'}>{act.status === 'RESOLVED' ? 'Resolved' : 'Visit scheduled'}</Badge> {act.note} — {userName(state, act.by)}, {fmtDate(act.at)}
                      </div>
                    )}
                  </div>
                  {act?.status !== 'RESOLVED' && (
                    <div className="alert-actions">
                      <input placeholder="Note (e.g. visit Tue 10am)" value={notes[key] || ''} onChange={(e) => setNotes({ ...notes, [key]: e.target.value })} />
                      <button className="btn small" onClick={() => dispatch({ type: 'ALERT_ACTION', key, status: 'VISIT_SCHEDULED', note: notes[key] || 'Supportive visit scheduled', by: officerId })}>
                        Schedule visit
                      </button>
                      <button className="btn ghost small" onClick={() => dispatch({ type: 'ALERT_ACTION', key, status: 'RESOLVED', note: notes[key] || 'Discussed with borrower', by: officerId })}>
                        Mark resolved
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {!alerts.length && <p className="small muted">No early-warning signals.</p>}
          </Card>
        );
      })}
    </div>
  );
}

function Flags({ borrowerIds, officerId }) {
  const { state, dispatch } = useStore();
  const [notes, setNotes] = useState({});
  const [errs, setErrs] = useState({});
  const flags = state.flags.filter((f) => borrowerIds.includes(f.borrowerId));
  if (!flags.length) return <Empty>No integrity flags for your borrowers.</Empty>;
  function act(f, type) {
    const note = (notes[f.id] || '').trim();
    if (note.length < 5) return setErrs({ ...errs, [f.id]: 'Add a note with what you checked (min 5 characters).' });
    dispatch({ type, flagId: f.id, by: officerId, note });
    setErrs({ ...errs, [f.id]: '' });
  }
  return (
    <div className="stack">
      <div className="notice notice-blue small">
        Level 1 flags come from automatic checks. You can dismiss them (e.g. Eid season, honest mistake) or escalate to Level 2 with evidence. Only a different person (branch manager/admin) can confirm Level 3.
      </div>
      {flags.map((f) => {
        const b = state.borrowers.find((x) => x.id === f.borrowerId);
        return (
          <Card key={f.id} title={`${b.name} — ${f.title}`} subtitle={`Raised ${fmtDate(f.createdAt)} by ${userName(state, f.raisedBy)}`} actions={<><FlagBadge level={f.level} /> <Badge tone="neutral">{f.status}</Badge></>}>
            <p className="small">{f.evidence}</p>
            {f.borrowerResponse && (
              <p className="small">
                <b>Borrower says:</b> “{f.borrowerResponse}”
              </p>
            )}
            <History f={f} />
            {f.status === 'OPEN' && f.level === 1 && (
              <div className="row wrap mt">
                <input className="grow" placeholder="What did you check? e.g. visited shop, stock matches" value={notes[f.id] || ''} onChange={(e) => setNotes({ ...notes, [f.id]: e.target.value })} />
                <button className="btn" onClick={() => act(f, 'FLAG_DISMISS')}>
                  Dismiss — explained
                </button>
                <button className="btn danger" onClick={() => act(f, 'FLAG_ESCALATE')}>
                  Escalate to Level 2
                </button>
              </div>
            )}
            {f.status === 'OPEN' && f.level === 2 && <p className="small muted mt">Waiting for branch manager review (Admin → Integrity review).</p>}
            {errs[f.id] && <div className="error">{errs[f.id]}</div>}
          </Card>
        );
      })}
    </div>
  );
}

export function History({ f }) {
  const { state } = useStore();
  return (
    <ul className="timeline">
      {f.history.map((h, i) => (
        <li key={i}>
          <span className="tiny muted">{fmtDate(h.at)}</span> <b className="small">{h.action}</b> <span className="small">— {userName(state, h.by)}</span>
          {h.note && h.by !== 'system' && <div className="tiny muted">{h.note}</div>}
        </li>
      ))}
    </ul>
  );
}

function Borrowers({ borrowerIds, officerId }) {
  const { state, dispatch } = useStore();
  const [reg, setReg] = useState(false);
  const [sel, setSel] = useState(null);
  const [visitNote, setVisitNote] = useState('');
  const list = state.borrowers.filter((b) => borrowerIds.includes(b.id));
  const b = list.find((x) => x.id === sel);

  return (
    <div className="stack">
      <div className="row">
        <button className="btn primary" onClick={() => setReg(!reg)}>
          {reg ? 'Close form' : '+ Register a borrower (assisted)'}
        </button>
        <span className="small muted">Showing only borrowers assigned to {userName(state, officerId)} (row-level access).</span>
      </div>
      {reg && (
        <Card title="Assisted registration" subtitle="Read each consent item aloud to the borrower before ticking.">
          <RegisterForm by={officerId} officerId={officerId} onDone={(nb) => { setReg(false); setSel(nb.id); }} />
        </Card>
      )}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Business</th>
              <th>Area</th>
              <th className="num">Records</th>
              <th>Evidence</th>
              <th>Loan</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((x) => {
              const recs = state.records.filter((r) => r.borrowerId === x.id);
              const m = monthlyFigures(recs);
              const loan = state.loans.find((l) => l.borrowerId === x.id && l.status === 'ACTIVE');
              const fl = activeFlagFor(state, x.id);
              return (
                <tr key={x.id}>
                  <td>
                    <b>{x.name}</b> {fl.length > 0 && <FlagBadge level={Math.max(...fl.map((f) => f.level))} />}
                  </td>
                  <td>{x.business}</td>
                  <td>{x.area}</td>
                  <td className="num">{recs.length}</td>
                  <td>{m ? `${Math.round(m.confidence * 100)}%` : '—'}</td>
                  <td>{loan ? taka(loanSummary(loan, state.clock).outstanding) : '—'}</td>
                  <td>
                    <button className="btn ghost small" onClick={() => setSel(x.id)}>
                      Open
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {b && (
        <Card title={b.name} subtitle={`${b.phone} · ${b.business} · ${b.area} · ${b.businessMonths} months`} actions={<button className="btn ghost small" onClick={() => setSel(null)}>Close</button>}>
          <div className="grid2">
            <div>
              <h4>Consents</h4>
              <div className="row wrap">
                {Object.entries(b.consents).map(([k, v]) => (
                  <Badge key={k} tone={v ? 'green' : 'neutral'}>
                    {k}: {v ? 'yes' : 'no'}
                  </Badge>
                ))}
              </div>
              <h4 className="mt">Evidence mix</h4>
              <div className="row wrap">
                {['T1', 'T2', 'T3', 'T4'].map((t) => (
                  <span key={t} className="small">
                    <TrustChip level={t} /> {state.records.filter((r) => r.borrowerId === b.id && r.trust === t).length}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h4>Field verification visit</h4>
              <p className="small muted">After checking stock and watching sales in person, mark the last 14 days of records as officer-verified (T3).</p>
              <div className="row">
                <input className="grow" value={visitNote} onChange={(e) => setVisitNote(e.target.value)} placeholder="Visit note, e.g. stock ≈ ৳40k, 25 customers/hr" />
                <button
                  className="btn"
                  disabled={visitNote.trim().length < 5}
                  onClick={() => {
                    dispatch({ type: 'VERIFY_RECORDS_VISIT', borrowerId: b.id, by: officerId, note: visitNote.trim() });
                    setVisitNote('');
                  }}
                >
                  Record visit
                </button>
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

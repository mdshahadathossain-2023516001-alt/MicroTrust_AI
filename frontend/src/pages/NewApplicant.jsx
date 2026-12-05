// Round 1 mock (frontend-only): runs in the browser on fictional demo data.
// New Applicant Assessment: interview → evidence → deterministic assessment report for a human officer.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Card, Stat, Tabs } from '../components/ui.jsx';
import {
  AFFORD, DOC_TYPES, RAMP, SAMPLE_ANSWERS, SAMPLE_DOCS, SAMPLE_DUP_TEXT, SCENARIOS, STATUS_TONE,
  activeQuestions, assess, fieldsOf, nextQuestion, questionText,
} from '../lib/newapplicant.js';
import { BLUR_THRESHOLD, blurScore, loadImage, sha256, sha256Text } from '../lib/imagecheck.js';
import { taka, uid } from '../lib/utils.js';
import './na.css';

const KEY = 'microtrust-newapplicant-v1';
const NOT_MONEY = new Set(['competitors', 'mortality', 'days', 'customersPerDay', 'birds', 'weeks']);

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.answers) return s;
  } catch { /* ignore */ }
  return { answers: {}, docs: [], officer: {} };
}

export default function NewApplicantView() {
  const [st, setSt] = useState(load);
  const [tab, setTab] = useState('interview');
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* ignore */ }
  }, [st]);
  const { answers, docs, officer } = st;
  const result = useMemo(() => assess(answers, docs, officer), [answers, docs, officer]);
  const done = !nextQuestion(answers);

  const setAnswers = (fn) => setSt((s) => ({ ...s, answers: fn(s.answers) }));
  const setDocs = (fn) => setSt((s) => ({ ...s, docs: fn(s.docs) }));
  const setOfficer = (o) => setSt((s) => ({ ...s, officer: { ...s.officer, ...o } }));

  return (
    <div className="stack na">
      <div className="viewbar">
        <div>
          <h2>New applicant assessment</h2>
          <p className="muted small">For people who have never run a business and want a first loan. The assessment never approves or rejects: an authorized NGO/MFI officer decides.</p>
        </div>
        <div className="row">
          <button className="btn small" onClick={() => { setSt({ answers: { ...SAMPLE_ANSWERS }, docs: [], officer: {} }); setTab('report'); }}>
            Fill sample applicant
          </button>
          <button className="btn ghost small" onClick={() => { setSt({ answers: {}, docs: [], officer: {} }); setTab('interview'); }}>
            Start over
          </button>
        </div>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'interview', label: '1 · Interview' },
          { id: 'evidence', label: '2 · Documents', count: docs.filter((d) => !d.removed).length || null },
          { id: 'report', label: '3 · Assessment report' },
        ]}
      />
      {tab === 'interview' && <Interview answers={answers} setAnswers={setAnswers} done={done} goReport={() => setTab('report')} goDocs={() => setTab('evidence')} />}
      {tab === 'evidence' && <Evidence answers={answers} setAnswers={setAnswers} docs={docs} setDocs={setDocs} officer={officer} setOfficer={setOfficer} result={result} />}
      {tab === 'report' && <Report a={answers} r={result} officer={officer} setOfficer={setOfficer} goDocs={() => setTab('evidence')} goInterview={() => setTab('interview')} />}
    </div>
  );
}

// ------------------------------------------------------------------ interview
function fmtAnswer(q, a, v) {
  if (v == null) return "I don't know yet";
  if (q.kind === 'choice') return q.options.find((o) => o.value === v)?.label || v;
  if (q.kind === 'number') return NOT_MONEY.has(q.id) ? String(v) : taka(v);
  if (q.kind === 'group') return fieldsOf(q, a).map(([k, l]) => `${l}: ${v?.[k] == null ? '?' : NOT_MONEY.has(k) ? v[k] : taka(v[k])}`).join(' · ');
  return v;
}

function Interview({ answers, setAnswers, done, goReport, goDocs }) {
  const qs = activeQuestions(answers);
  const current = nextQuestion(answers);
  const answered = qs.filter((q) => q.id in answers);
  const chatRef = useRef(null);
  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [answered.length]);

  const answer = (v) => setAnswers((a) => {
    const next = { ...a, [current.id]: v };
    // changing the business type resets type-specific answers
    if (current.id === 'businessType') return { businessType: v };
    return next;
  });
  const editFrom = (id) => setAnswers((a) => {
    const order = activeQuestions(a).map((q) => q.id);
    const i = order.indexOf(id);
    const keep = {};
    for (const k of order.slice(0, i)) if (k in a) keep[k] = a[k];
    return keep;
  });

  return (
    <div className="grid2 na-grid">
      <Card title="Interview" subtitle="One question at a time. Follow-up questions change with the business type.">
        <div className="chat na-chat" ref={chatRef}>
          <div className="bubble bot">Hello! I will ask a few questions about the business you want to start. Answer what you know; “I don’t know yet” is fine.</div>
          {answered.map((q) => (
            <div key={q.id} className="na-pair">
              <div className="bubble bot">{questionText(q, answers)}<div className="bn tiny muted">{q.bn}</div></div>
              <div className="bubble me">
                {fmtAnswer(q, answers, answers[q.id])}
                <button className="na-edit" onClick={() => editFrom(q.id)} title="Change this answer (later answers are cleared)">edit</button>
              </div>
            </div>
          ))}
          {current && (
            <div className="bubble bot na-current">
              {questionText(current, answers)}
              <div className="bn tiny muted">{current.bn}</div>
            </div>
          )}
        </div>
        {current ? (
          <AnswerInput key={current.id} q={current} a={answers} onAnswer={answer} />
        ) : (
          <div className="notice notice-green">
            Interview complete. <button className="link" onClick={goDocs}>Add supporting documents</button> or <button className="link" onClick={goReport}>see the assessment report</button>.
          </div>
        )}
      </Card>
      <Card title="Progress" subtitle={done ? 'All questions answered' : `Question ${answered.length + 1} of about ${qs.length}`}>
        <div className="bar"><div className="bar-fill bar-green" style={{ width: `${Math.round((answered.length / qs.length) * 100)}%` }} /></div>
        <ol className="na-steps small">
          {['Background and skills', 'Household money', 'Business, place and customers', 'Business-specific questions', 'Startup costs and loan', 'Sales and running costs'].map((s, i) => {
            const bounds = [0, 9, 12, 16, 24, 30, 99];
            const n = answered.length;
            return <li key={s} className={n >= bounds[i + 1] ? 'done' : n >= bounds[i] ? 'now' : ''}>{s}</li>;
          })}
        </ol>
        <p className="tiny muted mt">
          Prototype: the interview flow and follow-ups are rule-based. In the full build an LLM words the questions in Bangla or English; every calculation stays in fixed code.
        </p>
      </Card>
    </div>
  );
}

function AnswerInput({ q, a, onAnswer }) {
  const [text, setText] = useState('');
  const [num, setNum] = useState('');
  const [grp, setGrp] = useState({});
  if (q.kind === 'choice') {
    return (
      <div className="na-choices">
        {q.options.map((o) => (
          <button key={o.value} className="chip" onClick={() => onAnswer(o.value)}>{o.label}</button>
        ))}
      </div>
    );
  }
  if (q.kind === 'text') {
    return (
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onAnswer(text.trim()); }}>
        <input className="grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your answer" autoFocus aria-label="Answer" />
        <button className="btn primary" disabled={!text.trim()}>Send</button>
      </form>
    );
  }
  if (q.kind === 'number') {
    const money = !NOT_MONEY.has(q.id);
    return (
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (num !== '') onAnswer(Number(num)); }}>
        <label className="field grow">
          <span className="sr-only">Answer</span>
          <input type="number" min="0" value={num} onChange={(e) => setNum(e.target.value)} placeholder={money ? 'Amount in ৳' : 'Number'} autoFocus aria-label="Answer" />
        </label>
        <button className="btn primary" disabled={num === ''}>Send</button>
        <button type="button" className="btn ghost small" onClick={() => onAnswer(null)}>I don’t know yet</button>
      </form>
    );
  }
  const fields = fieldsOf(q, a);
  const complete = fields.every(([k]) => grp[k] !== undefined && grp[k] !== '');
  return (
    <form className="form" onSubmit={(e) => {
      e.preventDefault();
      onAnswer(Object.fromEntries(fields.map(([k]) => [k, grp[k] === '' || grp[k] === undefined ? null : Number(grp[k])])));
    }}>
      <div className="na-group">
        {fields.map(([k, label]) => (
          <label key={k} className="field">
            {label}
            <input type="number" min="0" value={grp[k] ?? ''} onChange={(e) => setGrp((g) => ({ ...g, [k]: e.target.value }))} placeholder={NOT_MONEY.has(k) ? 'Number' : '৳'} />
          </label>
        ))}
      </div>
      <div className="row">
        <button className="btn primary" disabled={!complete}>Send</button>
        <button type="button" className="btn ghost small" onClick={() => onAnswer(Object.fromEntries(fields.map(([k]) => [k, grp[k] === '' || grp[k] === undefined ? null : Number(grp[k])])))}>
          Send; leave blanks as “don’t know”
        </button>
      </div>
    </form>
  );
}

// ------------------------------------------------------------------ evidence
const STATUS_LABEL = {
  self: ['neutral', 'Self-reported'],
  doc: ['blue', 'Document submitted · not verified'],
  verified: ['green', 'Verified by officer'],
  mismatch: ['red', 'Mismatch'],
  duplicate: ['red', 'Duplicate document'],
  na: ['neutral', 'Not applicable'],
};

function DocPaper({ d }) {
  if (d.preview) return <img className="na-thumb" src={d.preview} alt={d.fileName} />;
  return (
    <div className="na-paper" aria-label={`Sample: ${d.title}`}>
      <b>{d.title}</b>
      {d.lines.length ? d.lines.map((l) => <div key={l}>{l}</div>) : <div className="na-photo">🏪 shop front</div>}
    </div>
  );
}

function Evidence({ answers, setAnswers, docs, setDocs, officer, setOfficer, result }) {
  const [type, setType] = useState('quotation');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const registry = useRef(null);
  const knownHashes = async () => {
    if (!registry.current) registry.current = await sha256Text(SAMPLE_DUP_TEXT);
    return registry.current;
  };

  async function addDoc(doc) {
    const known = await knownHashes();
    setDocs((ds) => {
      const same = ds.find((x) => !x.removed && x.hash === doc.hash);
      let duplicate = null;
      if (same) duplicate = `Same file as “${same.fileName}” already in this application`;
      else if (doc.hash === known) duplicate = 'Identical file was submitted with another application (demo record)';
      return [...ds, { ...doc, duplicate }];
    });
  }

  async function addSample(s) {
    const hash = await sha256Text(`sample:${s.key}`);
    await addDoc({ id: uid('nd'), type: s.type, fileName: s.fileName, title: s.title, lines: s.lines, amount: s.amount, extra: s.extra, hash, sample: true, ocr: 'simulated' });
  }

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setBusy(true);
    try {
      const hash = await sha256(await f.arrayBuffer());
      let blur = null;
      let preview = null;
      if (f.type.startsWith('image/')) {
        preview = URL.createObjectURL(f);
        try { blur = Math.round(blurScore(await loadImage(preview))); } catch { /* ignore */ }
      }
      await addDoc({ id: uid('nd'), type, fileName: f.name, title: f.name, lines: [], amount: null, hash, blur, preview, ocr: 'pending' });
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  }

  const update = (id, patch) => setDocs((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const useDocAmount = (d) => {
    const claim = DOC_TYPES[d.type].claim;
    setAnswers((a) => (claim === 'rent' ? { ...a, opex: { ...a.opex, rent: d.amount } } : { ...a, startup: { ...a.startup, [claim]: d.amount } }));
    update(d.id, { resolved: 'document amount used' });
  };
  const active = docs.filter((d) => !d.removed);
  const claimOf = (d) => result.claims.find((c) => c.doc && c.doc.id === d.id);

  return (
    <div className="stack">
      <div className="grid2 na-grid">
        <Card title="Add a supporting document" subtitle="Photos and documents are evidence to check, not proof of authenticity.">
          <div className="form">
            <label className="field">Document type
              <select value={type} onChange={(e) => setType(e.target.value)}>
                {Object.entries(DOC_TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
              </select>
            </label>
            <div className="row">
              <button className="btn primary" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Checking…' : 'Upload a file'}</button>
              <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={onFile} />
            </div>
            <p className="tiny muted">Runs on this device first, for free: a SHA-256 fingerprint to catch duplicates, and a blur check for photos. Text extraction (OCR) is simulated in this prototype.</p>
          </div>
          <h4 className="mt">Or try a sample document</h4>
          <div className="na-choices">
            {SAMPLE_DOCS.map((s) => (
              <button key={s.key} className="chip" onClick={() => addSample(s)}>{DOC_TYPES[s.type].label}</button>
            ))}
          </div>
        </Card>
        <Card title="Field officer checks" subtitle="Only an officer can mark evidence as verified.">
          <div className="form">
            <label className="check"><input type="checkbox" checked={!!officer.visited} onChange={(e) => setOfficer({ visited: e.target.checked })} /> I visited the business location</label>
            <label className="check"><input type="checkbox" checked={!!officer.docsChecked} onChange={(e) => setOfficer({ docsChecked: e.target.checked })} /> I checked the submitted documents against the originals</label>
          </div>
          <p className="tiny muted mt">Self-reported → Document submitted → Verified by officer. Mismatches and duplicates must be resolved first.</p>
        </Card>
      </div>

      <Card title="Submitted documents" subtitle={active.length ? `${active.length} document${active.length > 1 ? 's' : ''}` : undefined}>
        {!active.length && <div className="empty">No documents yet. Supplier quotations, equipment price estimates, rental agreements, location photos and training certificates all help.</div>}
        <div className="na-docs">
          {active.map((d) => {
            const c = claimOf(d);
            return (
              <div key={d.id} className="na-doc">
                <DocPaper d={d} />
                <div className="na-doc-body">
                  <div className="row wrap">
                    <b>{DOC_TYPES[d.type].label}</b>
                    <Badge tone="blue">Submitted · not verified</Badge>
                    {d.duplicate && !d.resolved && <Badge tone="red">Duplicate</Badge>}
                    {d.blur != null && <Badge tone={d.blur < BLUR_THRESHOLD ? 'amber' : 'green'}>{d.blur < BLUR_THRESHOLD ? 'Blurry photo' : 'Sharp photo'}</Badge>}
                  </div>
                  <div className="tiny muted">{d.fileName} · fingerprint {d.hash.slice(0, 12)}…</div>
                  {d.ocr === 'simulated' && (d.lines.length ? (
                    <div className="small">Text read (simulated OCR): {d.lines.join(' · ')}</div>
                  ) : <div className="small muted">Photo only: shows a place, not who owns or rents it.</div>)}
                  {d.ocr === 'pending' && (
                    <label className="field small">Amount on the document (OCR fills this in the full build)
                      <input type="number" min="0" value={d.amount ?? ''} onChange={(e) => update(d.id, { amount: e.target.value === '' ? null : Number(e.target.value) })} />
                    </label>
                  )}
                  {d.duplicate && !d.resolved && <div className="error">{d.duplicate}</div>}
                  {c && c.status === 'mismatch' && (
                    <div className="notice notice-amber small">
                      {c.detail}
                      <div className="row mt wrap">
                        <button className="btn small" onClick={() => useDocAmount(d)}>Use document amount</button>
                        <button className="btn ghost small" onClick={() => update(d.id, { resolved: 'officer confirmed applicant figure' })}>Officer confirms applicant’s figure</button>
                      </div>
                    </div>
                  )}
                  {d.resolved && <div className="tiny muted">Resolved: {d.resolved}</div>}
                  <div className="row mt">
                    {d.duplicate && !d.resolved && <button className="btn small" onClick={() => update(d.id, { resolved: 'officer saw the original' })}>Officer saw the original</button>}
                    <button className="btn ghost small" onClick={() => update(d.id, { removed: true })}>Remove</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      <ClaimsTable claims={result.claims} />
      {!answers.businessType && <div className="notice notice-blue">Complete the interview first so documents can be compared with the applicant’s answers.</div>}
    </div>
  );
}

function ClaimsTable({ claims, title = 'Evidence verification status', children }) {
  return (
    <Card title={title} subtitle="Self-reported, document submitted, or verified by an officer. A photo or document alone is not proof.">
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Claim</th><th>Applicant said</th><th>Status</th><th>Detail</th></tr></thead>
          <tbody>
            {claims.map((c) => (
              <tr key={c.key}>
                <td>{c.label}</td>
                <td>{c.stated != null ? taka(c.stated) : '—'}</td>
                <td><Badge tone={STATUS_LABEL[c.status][0]}>{STATUS_LABEL[c.status][1]}</Badge></td>
                <td className="small">{c.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {children}
    </Card>
  );
}

// ------------------------------------------------------------------ report
const TAG = { strength: ['green', 'Strength'], weakness: ['amber', 'Weakness'], missing: ['blue', 'Missing'], unrealistic: ['red', 'Unrealistic'] };
const SEV = { high: 'red', medium: 'amber', low: 'blue' };
const pctTxt = (x) => `${Math.round(x * 100)}%`;

function Report({ a, r, officer, setOfficer, goDocs, goInterview }) {
  const [sent, setSent] = useState(false);
  if (!a.businessType) {
    return <div className="empty">No interview yet. <button className="link" onClick={goInterview}>Start the interview</button> or use “Fill sample applicant”.</div>;
  }
  const S = r.scen;
  const exp = S.exp;
  const eduLabel = { none: 'No formal schooling', primary: 'Primary', ssc: 'SSC', hsc: 'HSC', grad: 'Degree or above' }[a.education] || '—';
  const typeLabel = a.businessType === 'other' ? `${r.type.label}: ${a.otherDesc || ''}` : `${r.type.label} (${r.type.bn})`;
  const pending = !!nextQuestion(a);

  return (
    <div className="stack na-report">
      <Card className={`na-status na-status-${STATUS_TONE[r.status]}`}>
        <div className="na-status-head">
          <div>
            <div className="tiny muted">Assessment status</div>
            <h2>{r.status}</h2>
            <p className="small">{r.rules.find((x) => x.status === r.status).why}</p>
          </div>
          <div className="row wrap">
            <button className="btn ghost small" onClick={() => window.print()}>Print / save PDF</button>
            {r.status === 'Ready for Human Review' ? (
              <button className="btn primary small" onClick={() => setSent(true)} disabled={sent}>{sent ? 'Sent to officer queue' : 'Send for officer decision'}</button>
            ) : (
              <button className="btn small" onClick={goDocs}>Documents and field checks</button>
            )}
          </div>
        </div>
        <ol className="na-rules small">
          {r.rules.map((x) => (
            <li key={x.status} className={x.status === r.status ? 'on' : x.hit ? 'hit' : 'pass'}>
              <b>{x.status}</b>: {x.status === 'Ready for Human Review' ? (x.status === r.status ? x.why : 'Waiting on the checks above.') : x.hit ? x.why : `Passed: ${x.why}`}
            </li>
          ))}
        </ol>
        <div className="notice notice-blue small mt">This report does not approve or reject the loan. The final decision is made by an authorized NGO/MFI officer.</div>
        {pending && <div className="notice notice-amber small mt">The interview is not finished; figures below use the answers given so far. <button className="link" onClick={goInterview}>Continue the interview</button></div>}
      </Card>

      <Card title="1 · Applicant profile">
        <dl className="na-dl">
          <dt>Name</dt><dd>{a.name || '—'}</dd>
          <dt>Current occupation</dt><dd>{a.occupation || '—'}</dd>
          <dt>Education</dt><dd>{eduLabel}</dd>
          <dt>Skills</dt><dd>{a.skills || '—'}</dd>
          <dt>Household income (other sources)</dt><dd>{taka(r.otherIncome)} / month</dd>
          <dt>Household living costs</dt><dd>{taka(r.hh)} / month</dd>
          <dt>Existing loan installments</dt><dd>{taka(r.debt)} / month</dd>
        </dl>
        <p className="tiny muted">All profile information is self-reported unless marked verified in the evidence section.</p>
      </Card>

      <Card title="2 · Proposed business summary">
        <dl className="na-dl">
          <dt>Business</dt><dd>{typeLabel}</dd>
          <dt>Location</dt><dd>{{ rented: 'Rented shop/space', home: 'At or beside home', market: 'Market stall', notyet: 'Not decided' }[a.location] || '—'}{a.area ? `, ${a.area}` : ''}</dd>
          <dt>Target customers</dt><dd>{a.customers || '—'}</dd>
          <dt>Expected demand</dt><dd>{r.cpd ?? '?'} {a.businessType === 'poultry' ? 'birds' : 'customers'}/day × {taka(r.spend)} = {taka(r.implied)}/day</dd>
          <dt>Loan requested</dt><dd>{taka(r.loan)} over {r.weeks} weeks</dd>
        </dl>
      </Card>

      <Card title="3 · Business feasibility analysis" subtitle="Rule-based checks of the applicant's own answers. No outside market data is assumed.">
        <ul className="list na-plan">
          {r.plan.map((p, i) => (
            <li key={i}><Badge tone={TAG[p.tag][0]}>{TAG[p.tag][1]}</Badge> <b>{p.area}:</b> {p.text}</li>
          ))}
        </ul>
      </Card>

      <Card title="4 · Startup investment breakdown">
        <div className="table-wrap">
          <table className="table">
            <tbody>
              {r.startupItems.map((i) => <tr key={i.k}><td>{i.label}</td><td className="num">{taka(i.amount)}</td></tr>)}
              <tr><td>Working capital kept aside</td><td className="num">{taka(r.wc)}</td></tr>
              <tr className="tot"><td><b>Total startup cost</b></td><td className="num"><b>{taka(r.totalStartup)}</b></td></tr>
              <tr><td>Applicant's own investment</td><td className="num">− {taka(r.own)}</td></tr>
              <tr><td>Loan needed (total − own money)</td><td className="num">{taka(r.neededLoan)}</td></tr>
              <tr><td>Loan requested</td><td className="num">{taka(r.loan)}</td></tr>
              <tr className="tot"><td><b>{r.gap > 0 ? 'Funding gap' : r.gap < 0 ? 'Loan above need' : 'Gap'}</b></td><td className="num"><b>{r.gap == null ? '—' : taka(Math.abs(r.gap))}</b></td></tr>
            </tbody>
          </table>
        </div>
        <p className="calc small mt">Funding gap = total startup cost − own investment − loan = {taka(r.totalStartup)} − {taka(r.own)} − {taka(r.loan)} = {r.gap == null ? '—' : taka(r.gap)}</p>
      </Card>

      <Card title="5 · Financial projection and scenarios" subtitle="Projections, not guaranteed income. All amounts are per month.">
        {!r.finOk ? <div className="empty">Sales, cost of goods or running costs are missing, so projections cannot be calculated.</div> : (
          <>
            <div className="calc small">
              Monthly sales (applicant estimate) = {taka(r.daily)}/day × {r.days} days = {taka(r.monthlySales)}<br />
              Cost of goods sold = sales × {pctTxt(r.cogsRatio)} (৳{a.cogsPer100} per ৳100) · Gross profit = sales − cost of goods<br />
              Net operating profit = gross profit − running costs ({taka(r.opex)} as stated) · Household cash flow = net profit + other income − living costs − existing installments
            </div>
            <div className="table-wrap mt">
              <table className="table">
                <thead><tr><th></th>{r.scenList.map((s) => <th key={s.id} className="num">{s.name}</th>)}</tr></thead>
                <tbody>
                  <tr><td className="small muted">Assumption</td>{r.scenList.map((s) => <td key={s.id} className="tiny muted num">{s.why}</td>)}</tr>
                  {[['Projected sales', 'sales'], ['Cost of goods sold', 'cogs'], ['Gross profit', 'gross'], ['Running costs', 'opex'], ['Net operating profit', 'net'], ['Household cash flow (before new loan)', 'household'], [`After installment (${taka(r.monthlyInst)}/month)`, 'afterLoan']].map(([l, k]) => (
                    <tr key={k} className={k === 'net' || k === 'afterLoan' ? 'tot' : ''}>
                      <td>{l}</td>
                      {r.scenList.map((s) => <td key={s.id} className={`num ${s[k] < 0 ? 'neg' : ''}`}>{taka(s[k])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h4 className="mt">First six months, expected scenario (slow start and a lean month)</h4>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Month</th><th>Assumption</th><th className="num">Sales</th><th className="num">Net profit</th><th className="num">After living costs & installment</th><th className="num">Cash on hand*</th></tr></thead>
                <tbody>
                  {r.months.map((m) => (
                    <tr key={m.m}>
                      <td>{m.m}</td><td className="small">{m.note}</td>
                      <td className="num">{taka(m.sales)}</td><td className="num">{taka(m.net)}</td>
                      <td className={`num ${m.after < 0 ? 'neg' : ''}`}>{taka(m.after)}</td>
                      <td className={`num ${m.cash < 0 ? 'neg' : ''}`}>{taka(m.cash)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="tiny muted">*Starts with the {taka(r.wc)} working capital. Scenario factors, ramp-up and the lean month are labelled assumptions, not market data; each NGO can change them.</p>
          </>
        )}
      </Card>

      <Card title="6 · Entrepreneur readiness" subtitle="Never owning a business is not counted against the applicant; related work, training and preparation are.">
        <div className="row wrap"><Badge tone={r.readyScore >= 9 ? 'green' : r.readyScore >= 6 ? 'amber' : 'red'}>{r.readyLevel}</Badge><span className="small muted">{r.readyScore} of 12 points</span></div>
        <div className="table-wrap mt">
          <table className="table">
            <thead><tr><th>Area</th><th>Level</th><th>Evidence</th><th>Support that would help</th></tr></thead>
            <tbody>
              {r.readiness.map((x) => (
                <tr key={x.k}>
                  <td>{x.label}</td>
                  <td><Badge tone={x.s === 2 ? 'green' : x.s === 1 ? 'amber' : 'red'}>{x.level}</Badge></td>
                  <td className="small">{x.ev}</td>
                  <td className="small">{x.s < 2 ? x.help : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <ClaimsTable claims={r.claims} title="7 · Evidence verification status">
        <div className="form mt">
          <label className="check"><input type="checkbox" checked={!!officer.visited} onChange={(e) => setOfficer({ visited: e.target.checked })} /> Officer visited the business location</label>
          <label className="check"><input type="checkbox" checked={!!officer.docsChecked} onChange={(e) => setOfficer({ docsChecked: e.target.checked })} /> Officer checked documents against the originals</label>
        </div>
      </ClaimsTable>

      <Card title="8 · Repayment capacity analysis">
        {!r.enoughInfo ? (
          <div className="notice notice-amber">Not enough financial information to suggest an affordable repayment range. See Missing information.</div>
        ) : (
          <>
            <div className="stats">
              <Stat label="Household surplus (expected)" value={taka(exp.household)} hint="per month, before the new loan" />
              <Stat label="Affordable installment range" value={r.afford ? `${taka(r.afford.lowW)}–${taka(r.afford.highW)}` : '—'} hint={r.afford ? `per week (${taka(r.afford.lowM)}–${taka(r.afford.highM)}/month)` : 'no surplus to repay from'} />
              <Stat label="Requested loan installment" value={r.weekly != null ? taka(r.weekly) : '—'} hint={`per week for ${r.weeks} weeks (≈${taka(r.monthlyInst)}/month)`} tone={r.installmentFits === false ? 'red' : undefined} />
              <Stat label="Conservative case after installment" value={taka(S.con.afterLoan)} hint="per month" tone={S.con.afterLoan < 0 ? 'red' : undefined} />
            </div>
            <div className="calc small mt">
              Affordable range = {pctTxt(AFFORD.low)}–{pctTxt(AFFORD.high)} of expected household surplus ({taka(exp.household)}); the rest is kept as a buffer for emergencies and restocking.<br />
              Installment = (loan + flat interest 24%/year × {r.weeks} weeks) ÷ {r.weeks} = ({taka(r.loan)} + {taka(r.sched?.interest)}) ÷ {r.weeks} = {taka(r.weekly)}/week. Interest rate is demo data.
            </div>
            <ul className="small mt na-points">
              <li>{r.installmentFits ? 'The requested installment is inside the affordable range.' : r.afford ? 'The requested installment is above the affordable range.' : 'There is no surplus to repay from in the expected case.'}</li>
              <li>{r.lowestCash < 0 ? `Cash runs out in the slow first months (lowest ${taka(r.lowestCash)}).` : `Working capital covers the slow first months (lowest cash ${taka(r.lowestCash)}).`}</li>
              <li>{r.otherIncome > 0 ? `Other household income (${taka(r.otherIncome)}/month) gives a fallback if the business starts slowly.` : 'No income besides the new business: repayment depends entirely on a business that has not started.'}</li>
              <li>The business has not started yet, so every figure here is an estimate. Reassess after 3 months of real sales records.</li>
            </ul>
          </>
        )}
      </Card>

      <Card title="9 · Risk assessment" subtitle={`${r.risks.length} risk${r.risks.length === 1 ? '' : 's'} found`}>
        {!r.risks.length && <div className="empty">No risks found by the rules.</div>}
        <div className="na-risks">
          {r.risks.map((x, i) => (
            <div key={i} className={`na-risk na-risk-${x.sev}`}>
              <div className="row"><Badge tone={SEV[x.sev]}>{x.sev}</Badge><b>{x.title}</b></div>
              <div className="small"><span className="muted">Evidence:</span> {x.evidence}</div>
              <div className="small"><span className="muted">Possible impact:</span> {x.impact}</div>
              <div className="small"><span className="muted">Mitigation:</span> {x.mitigation}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="10 · Missing information">
        {r.missing.length ? <ul className="small na-points">{r.missing.map((m) => <li key={m}>{m}</li>)}</ul> : <div className="small muted">Nothing missing.</div>}
      </Card>

      <Card title="11 · Recommended next actions" subtitle="Suggestions for the officer. The officer decides.">
        <ul className="small na-points">
          {r.rules.find((x) => x.status === 'Requires Additional Information').hit && <li>Collect the missing figures with the applicant.</li>}
          {r.gap > 0 && <li>Close the {taka(r.gap)} funding gap: trim startup items or raise own contribution before any loan change.</li>}
          {r.gap < 0 && <li>Consider reducing the loan by {taka(-r.gap)} to match the plan.</li>}
          {r.installmentFits === false && <li>Discuss a smaller loan or longer term so the installment fits the affordable range.</li>}
          {r.lowestCash < 0 && <li>Consider a short grace period or more working capital for the first months.</li>}
          {!officer.visited && <li>Field visit to the business location.</li>}
          {!officer.docsChecked && <li>Check the submitted documents against the originals{r.claims.some((c) => c.status === 'self' && c.stated) ? '; ask for a supplier quotation and rental agreement' : ''}.</li>}
          {r.claims.filter((c) => c.status === 'mismatch' || c.status === 'duplicate').map((c) => <li key={c.key}>Resolve: {c.label} ({STATUS_LABEL[c.status][1].toLowerCase()}).</li>)}
          {r.readiness.filter((x) => x.s < 2).map((x) => <li key={x.k}>{x.help}.</li>)}
          {r.status === 'Ready for Human Review' && <li>Send to the authorized officer for the loan decision.</li>}
        </ul>
      </Card>
    </div>
  );
}

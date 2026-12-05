import { useState } from 'react';
import { TRUST } from '../lib/scoring.js';
import { FLAG_LEVELS } from '../lib/integrity.js';
import { fmtDate, taka } from '../lib/utils.js';
import { installmentStatus, loanSummary } from '../lib/loans.js';

export function Badge({ tone = 'neutral', children, title }) {
  return (
    <span className={`badge badge-${tone}`} title={title}>
      {children}
    </span>
  );
}

export function Card({ title, subtitle, actions, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h3>{title}</h3>}
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone }) {
  return (
    <div className={`stat ${tone ? 'stat-' + tone : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} className={value === t.id ? 'tab active' : 'tab'} onClick={() => onChange(t.id)}>
          {t.label}
          {t.count ? <span className="tab-count">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function TrustChip({ level }) {
  const tone = { T1: 'neutral', T2: 'blue', T3: 'green', T4: 'teal' }[level];
  return (
    <Badge tone={tone} title={`${TRUST[level].label} — counts ${Math.round(TRUST[level].weight * 100)}% toward income`}>
      {level} · {TRUST[level].label}
    </Badge>
  );
}

const STATUS_TONE = {
  PENDING_VERIFICATION: 'amber', VERIFIED: 'blue', ANALYZING: 'blue', ANALYZED: 'blue', CONFIRMED: 'green', REJECTED: 'red',
  SUBMITTED: 'amber', INFO_REQUESTED: 'amber', APPROVED: 'green', ACTIVE: 'green', CLOSED: 'neutral',
  Paid: 'green', 'Paid late': 'amber', Upcoming: 'neutral', 'Due today': 'blue', 'Part-paid': 'amber', Partial: 'orange', Overdue: 'red',
};
const STATUS_TEXT = {
  PENDING_VERIFICATION: 'Awaiting officer verification', VERIFIED: 'Verified', ANALYZING: 'Reading ledger…', ANALYZED: 'Needs review',
  CONFIRMED: 'Confirmed', REJECTED: 'Rejected', SUBMITTED: 'Under review', INFO_REQUESTED: 'Info requested', APPROVED: 'Approved', ACTIVE: 'Active', CLOSED: 'Closed',
};
export function Status({ s }) {
  return <Badge tone={STATUS_TONE[s] || 'neutral'}>{STATUS_TEXT[s] || s}</Badge>;
}

export function FlagBadge({ level }) {
  return <Badge tone={FLAG_LEVELS[level].tone}>L{level} · {FLAG_LEVELS[level].name}</Badge>;
}

export function Bar({ value, tone = 'green' }) {
  return (
    <div className="bar">
      <div className={`bar-fill bar-${tone}`} style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
    </div>
  );
}

export function ScoreCard({ assessment, compact = false }) {
  if (!assessment) return <p className="muted">No assessment yet.</p>;
  const a = assessment;
  const bandTone = { A: 'green', B: 'teal', C: 'amber', D: 'red', 'Insufficient data': 'neutral' }[a.band];
  return (
    <div className="score">
      <div className="score-top">
        <div className={`score-ring ring-${bandTone}`}>
          <div className="score-num">{a.band === 'Insufficient data' ? '—' : Math.round(a.score)}</div>
          <div className="score-of">/ 100</div>
        </div>
        <div className="score-meta">
          <div>
            <Badge tone={bandTone}>Band {a.band}</Badge> {a.provisional && <Badge tone="amber">Provisional</Badge>} <Badge tone="neutral">Illustrative demo score</Badge>
          </div>
          {a.provisional && <div className="small" style={{ color: '#7a4c06' }}>Limited evidence: {a.historyDays} days of records, {Math.round(a.coverage * 100)}% factor coverage. Consider a smaller first loan or a field visit.</div>}
          <div className="small">
            Data coverage: <b>{Math.round(a.coverage * 100)}%</b> of factor weight · Evidence confidence: <b>{Math.round(a.dataConfidence * 100)}%</b>
          </div>
          <div className="small muted">
            Model {a.modelVersion} · run {fmtDate(a.at)} · {a.recordCount} records
          </div>
        </div>
      </div>
      <div className="factors">
        {a.factors.map((f) => (
          <div key={f.key} className="factor">
            <div className="factor-head">
              <span>
                {f.label} <span className="muted small">({Math.round(f.weight * 100)}%)</span>
              </span>
              <span>{f.missing ? <Badge tone="neutral">Not enough data</Badge> : <b>{Math.round(f.score)}</b>}</span>
            </div>
            {!f.missing && <Bar value={f.score} tone={f.score >= 70 ? 'green' : f.score >= 50 ? 'amber' : 'red'} />}
            {!compact && <div className="small muted">{f.reason}</div>}
          </div>
        ))}
      </div>
      {a.affordability && (
        <div className={`afford ${a.affordability.ok === false ? 'afford-bad' : ''}`}>
          <div className="small">
            Evidence-weighted monthly net income ≈ <b>{taka(a.affordability.netWeighted)}</b>. Suggested ceiling for new installments (30% of net, minus existing debt): <b>{taka(a.affordability.maxMonthly)}/month</b>.
          </div>
          {a.affordability.requestedMonthly != null && (
            <div className="small">
              Requested loan ≈ <b>{taka(a.affordability.requestedMonthly)}/month</b>{' '}
              {a.affordability.ok ? <Badge tone="green">Within affordability</Badge> : <Badge tone="red">Above affordability — consider smaller amount or longer term</Badge>}
            </div>
          )}
        </div>
      )}
      <p className="tiny muted">Missing factors are excluded and weights re-normalised — missing data is never counted as bad credit. Weights are placeholders, not validated lending policy. A human officer makes the decision.</p>
    </div>
  );
}

export function Passbook({ loan, today, onPay, payDisabled }) {
  const s = loanSummary(loan, today);
  return (
    <div>
      <div className="stats">
        <Stat label="Principal" value={taka(loan.principal)} hint={`Disbursed ${fmtDate(loan.disbursedOn)}`} />
        <Stat label="Total repayable" value={taka(loan.total)} hint={`${Math.round(loan.flatRate * 100)}% flat · ${loan.termCount} weekly installments`} />
        <Stat label="Paid so far" value={taka(s.paid)} />
        <Stat label="Outstanding" value={taka(s.outstanding)} tone={s.overdueCount ? 'red' : undefined} hint={s.overdueCount ? `${s.overdueCount} overdue · ${s.daysPastDue} days past due` : 'No arrears'} />
      </div>
      {onPay && s.next && (
        <PayForm key={`${loan.id}-${s.paid}`} loan={loan} next={s.next} arrears={s.arrears} onPay={onPay} disabled={payDisabled} />
      )}
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Due</th>
              <th className="num">Amount</th>
              <th className="num">Paid</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loan.installments.map((i) => (
              <tr key={i.no} className={i.dueDate === s.next?.dueDate ? 'row-next' : ''}>
                <td>{i.no}</td>
                <td>{fmtDate(i.dueDate)}</td>
                <td className="num">{taka(i.amount)}</td>
                <td className="num">{i.paid ? taka(i.paid) : '—'}</td>
                <td>
                  <Status s={installmentStatus(i, today)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {loan.payments.length > 0 && (
        <>
          <h4 className="mt">Transactions</h4>
          <ul className="list">
            {loan.payments.map((p) => (
              <li key={p.id}>
                <span>{fmtDate(p.date)} · receipt {p.id}</span>
                <b>{taka(p.amount)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function PayForm({ next, arrears, onPay, disabled }) {
  const suggested = Math.round(arrears > 0 ? arrears : next.amount - next.paid);
  const [amt, setAmt] = useState(String(suggested));
  const [err, setErr] = useState('');
  return (
    <div className="payform">
      <label className="field inline">
        <span>Record payment (৳)</span>
        <input
          type="number"
          min="1"
          value={amt}
          onChange={(e) => {
            setAmt(e.target.value);
            setErr('');
          }}
        />
      </label>
      <button
        className="btn primary"
        disabled={disabled}
        onClick={() => {
          const n = Number(amt);
          if (!n || n <= 0) return setErr('Enter an amount greater than 0');
          onPay(n);
        }}
      >
        Record collection
      </button>
      <button className="btn ghost" disabled={disabled} onClick={() => onPay(Math.round((next.amount - next.paid) / 2))}>
        Simulate partial payment
      </button>
      {err && <span className="error">{err}</span>}
    </div>
  );
}

// Illustrative handwritten Halkhata page (inline SVG so Bangla web fonts render)
export function SampleLedger({ small = false }) {
  const lines = [
    ['২৪/১১', 'বিক্রি', '৩,২৫০'],
    ['২৪/১১', 'মাল কেনা', '২,১০০'],
    ['২৫/১১', 'বিক্রি', '৩,৬৪০'],
    ['২৫/১১', 'বাকি আদায়', '৫০০'],
    ['২৬/১১', 'বিক্রি', '২,৯৮০'],
    ['২৭/১১', 'মাল কেনা', '২,৪৮০'],
    ['২৭/১১', 'বিক্রি', '৩,১২০'],
    ['২৮/১১', 'বিক্রি', '৩,৮৮০'],
    ['২৮/১১', 'খরচ বিদ্যুৎ বিল', '৪২০'],
  ];
  return (
    <svg viewBox="0 0 360 440" className={small ? 'ledger ledger-small' : 'ledger'} role="img" aria-label="Illustrative handwritten Halkhata ledger page">
      <rect x="0" y="0" width="360" height="440" rx="6" fill="#F3E3C3" />
      <rect x="0" y="0" width="360" height="40" fill="#B7432F" opacity="0.9" />
      <text x="180" y="27" textAnchor="middle" fontSize="18" fill="#FFF6E8" fontFamily="Hind Siliguri, sans-serif">
        হালখাতা — নভেম্বর
      </text>
      <line x1="78" y1="40" x2="78" y2="440" stroke="#C26B4E" strokeWidth="1" opacity="0.6" />
      <line x1="262" y1="40" x2="262" y2="440" stroke="#C26B4E" strokeWidth="1" opacity="0.6" />
      {lines.map((l, i) => (
        <g key={i} transform={`translate(0 ${70 + i * 40}) rotate(${(i % 3) - 1} 180 0)`}>
          <line x1="10" y1="12" x2="350" y2="12" stroke="#8FA6B8" strokeWidth="0.6" opacity="0.7" />
          <text x="16" y="4" fontSize="17" fill="#1F2E52" fontFamily="Hind Siliguri, sans-serif" opacity={i === 5 ? 0.55 : 0.92}>
            {l[0]}
          </text>
          <text x="90" y="4" fontSize="17" fill="#1F2E52" fontFamily="Hind Siliguri, sans-serif" opacity="0.92">
            {l[1]}
          </text>
          <text x="340" y="4" fontSize="18" fill="#1F2E52" textAnchor="end" fontFamily="Hind Siliguri, sans-serif" opacity={i === 5 || i === 7 ? 0.5 : 0.95}>
            {l[2]}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

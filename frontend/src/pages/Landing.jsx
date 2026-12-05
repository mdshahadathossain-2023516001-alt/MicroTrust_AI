import { SampleLedger } from '../components/ui.jsx';
import { GITHUB_URL, TEAM_NAME, VIDEO_URL } from '../config.js';

const HAS_REPO = !GITHUB_URL.includes('YOUR-USERNAME');

const STEPS = [
  { n: '01', t: 'Register with consent', d: 'Borrowers (or a field officer on their behalf) create a profile and choose exactly which data may be used.' },
  { n: '02', t: 'Digitise the Halkhata', d: 'Snap a ledger page. Free on-device checks catch blur and reused photos; an officer verifies before any text is read.' },
  { n: '03', t: 'Explainable assessment', d: 'A transparent score shows each factor, how much evidence backs it, and what is missing — missing data is never treated as bad credit.' },
  { n: '04', t: 'Human decision', d: 'An authorised officer approves, declines or asks for more, with a reason the borrower can see.' },
  { n: '05', t: 'Digital passbook', d: 'Installment schedule, receipts and balance in one place, with reminders in Bangla or English.' },
  { n: '06', t: 'Early, supportive follow-up', d: 'Rules spot repeated delays or partial payments and prompt a respectful visit — never an automatic penalty.' },
];

export default function Landing({ go }) {
  return (
    <div className="landing">
      <nav className="lnav">
        <div className="brand">
          <Logo /> MicroTrust <span>AI</span>
        </div>
        <div className="lnav-links">
          <a href="#problem">Problem</a>
          <a href="#how">How it works</a>
          <a href="#sdg">SDG impact</a>
          {HAS_REPO && (
            <a href={GITHUB_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
          )}
          <button className="btn primary" onClick={go}>
            Open live demo
          </button>
        </div>
      </nav>

      <header className="hero">
        <div className="hero-text">
          <div className="eyebrow">Microfinance · Bangladesh · SDG 8.10</div>
          <h1>From Halkhata to a fair loan decision.</h1>
          <p className="lead">
            MicroTrust AI helps NGO-MFIs serve small shopkeepers, street vendors and rural entrepreneurs who have real businesses but no formal credit record — by turning
            handwritten ledgers and mobile-money history into a verified, explainable financial profile, and automating the loan servicing that follows. First-time
            entrepreneurs with no business yet get a fair, guided assessment of their plan.
          </p>
          <div className="row wrap">
            <button className="btn primary big" onClick={go}>
              Try the live prototype →
            </button>
            {VIDEO_URL && (
              <a className="btn big" href={VIDEO_URL} target="_blank" rel="noreferrer">
                Watch the 3-min pitch
              </a>
            )}
          </div>
          <p className="tiny muted mt">Prototype with fictional, synthetic data. It does not issue loans or move money.</p>
        </div>
        <div className="hero-art">
          <div className="hero-ledger">
            <SampleLedger />
          </div>
          <div className="hero-card">
            <div className="small muted">Rahima Begum · grocery shop</div>
            <div className="hero-score">
              <b>94</b>
              <span>/100 · Band A</span>
            </div>
            <div className="tiny">Income consistency ●●●●○ · Repayment 22/24 on time</div>
            <div className="tiny muted">Evidence confidence 80% · officer decides</div>
          </div>
        </div>
      </header>

      <section id="problem" className="lsec">
        <h2>The problem</h2>
        <div className="grid3">
          <div className="pcard">
            <div className="big-num">64.5%</div>
            <p>of adults in Bangladesh hold a formal financial account (National Financial Inclusion Survey 2025) — yet an account is not a credit history.</p>
          </div>
          <div className="pcard">
            <div className="big-num">Paper</div>
            <p>Sales live in handwritten Halkhata ledgers and MFS statements that lenders can't easily read, verify or compare.</p>
          </div>
          <div className="pcard">
            <div className="big-num">Too late</div>
            <p>Paper loan files mean missed reminders, slow reconciliation, and repayment trouble discovered only after installments are missed.</p>
          </div>
        </div>
      </section>

      <section id="how" className="lsec">
        <h2>How it works</h2>
        <div className="steps">
          {STEPS.map((s) => (
            <div key={s.n} className="step">
              <div className="step-n">{s.n}</div>
              <h4>{s.t}</h4>
              <p className="small">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="new" className="lsec">
        <h2>Starting a business for the first time?</h2>
        <div className="grid3">
          <div className="pcard">
            <h4>Guided interview</h4>
            <p className="small">One question at a time: skills, household money, the place, customers and costs. Follow-up questions change with the business type, such as a grocery shop, tailoring, poultry or a tea stall.</p>
          </div>
          <div className="pcard">
            <h4>Plan checked against evidence</h4>
            <p className="small">Supplier quotations, rental agreements and photos are compared with what the applicant said. Duplicates and mismatches are flagged, and nothing counts as verified until an officer checks it.</p>
          </div>
          <div className="pcard">
            <h4>Transparent numbers</h4>
            <p className="small">Startup cost, profit and cash flow in optimistic, expected and conservative scenarios, including slow first months. The report shows every formula, suggests an affordable installment and leaves the decision to an officer.</p>
          </div>
        </div>
      </section>

      <section className="lsec two">
        <div>
          <h2>Built to be trusted</h2>
          <ul className="ticks">
            <li>
              <b>Evidence levels.</b> Self-reported figures count 50%; OCR-confirmed 70%; officer-verified 90%; MFS-matched 100%. Inflating numbers gains little.
            </li>
            <li>
              <b>Integrity checks.</b> Bulk back-filled history, pre-application spikes, MFS mismatches and reused ledger photos are flagged for a human to check.
            </li>
            <li>
              <b>Two-person rule.</b> The officer who escalates a suspicion can't confirm it; the borrower always gets to explain first.
            </li>
            <li>
              <b>Cost-safe by design.</b> Text extraction runs only after an officer verifies the page; scoring runs once per application.
            </li>
          </ul>
        </div>
        <div id="sdg" className="sdg">
          <div className="sdg-badge">SDG 8.10</div>
          <p>
            <b>Primary target:</b> strengthen domestic financial institutions to expand access to financial services for all.
          </p>
          <p className="small">
            Supports <b>1.4</b> (equal access to financial services incl. microfinance) and <b>8.3</b> (growth of micro and small enterprises).
          </p>
          <p className="small">
            <b>Indicators:</b> 8.10.2 adults with an account · 8.3.1 informal employment · prototype metrics: digital profiles created, paper-free loan files, time from application to decision.
          </p>
        </div>
      </section>

      <section className="lsec cta">
        <h2>See the whole loan lifecycle</h2>
        <p className="muted">Switch between Borrower, New applicant, Field officer and NGO admin views. Reset the demo at any time.</p>
        <button className="btn primary big" onClick={go}>
          Open live demo
        </button>
      </section>

      <footer className="lfoot">
        <span>
          © {TEAM_NAME} · MIT licensed{HAS_REPO && <> · <a href={GITHUB_URL}>Source code</a></>}
        </span>
        <span className="muted">Concept prototype — not a lending product. All names and figures are fictional.</span>
      </footer>
    </div>
  );
}

export function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0E5A47" />
      <path d="M8 22V10l8 7 8-7v12" fill="none" stroke="#F4B64A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

import { useState } from 'react';
import { useStore } from '../store.jsx';
import { uid } from '../lib/utils.js';

export const CONSENT_LABELS = {
  ledger: 'Business ledger & sales records (Halkhata)',
  mfs: 'Mobile financial service statements (bKash/Nagad) that I upload',
  utility: 'Utility bill payment records',
  repayment: 'My loan repayment history with this NGO',
};

const BUSINESS_TYPES = ['Grocery shop (mudi dokan)', 'Tea stall', 'Tailoring', 'Street food vendor', 'Mobile recharge & accessories', 'Vegetable seller', 'Handicrafts', 'Poultry / livestock', 'Other'];

export function RegisterForm({ by, officerId, onDone }) {
  const { dispatch } = useStore();
  const [f, setF] = useState({ name: '', phone: '', business: BUSINESS_TYPES[0], businessMonths: '', area: '', existingMonthlyDebt: '0', mfsShare: '20', language: 'bn' });
  const [consents, setConsents] = useState({ ledger: false, mfs: false, utility: false, repayment: false });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => {
    setF({ ...f, [k]: e.target.value });
    setErrors({ ...errors, [k]: '' });
  };

  function submit(e) {
    e.preventDefault();
    const er = {};
    if (f.name.trim().length < 3) er.name = 'Enter the full name';
    if (!/^01\d{3}-?\d{6}$/.test(f.phone.trim())) er.phone = 'Use a Bangladeshi mobile number, e.g. 01712-345678';
    if (!f.businessMonths || Number(f.businessMonths) < 0) er.businessMonths = 'Enter how many months the business has run';
    if (f.area.trim().length < 3) er.area = 'Enter area (upazila / thana) — no exact address needed';
    if (!consents.ledger) er.consent = 'At least ledger-data consent is needed to build a financial profile';
    setErrors(er);
    if (Object.keys(er).length) return;
    const borrower = {
      id: uid('b'), name: f.name.trim(), phone: f.phone.trim(), business: f.business, area: f.area.trim(), businessMonths: Number(f.businessMonths),
      existingMonthlyDebt: Number(f.existingMonthlyDebt || 0), mfsShare: Number(f.mfsShare) / 100, mfsInflowMonthly: null, officerId, language: f.language,
      repaymentHistory: null, registeredOn: new Date().toISOString().slice(0, 10), consents,
    };
    dispatch({ type: 'REGISTER_BORROWER', borrower, by });
    onDone?.(borrower);
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="grid2">
        <Field label="Full name" error={errors.name}>
          <input value={f.name} onChange={set('name')} placeholder="e.g. Amena Khatun" />
        </Field>
        <Field label="Mobile number" error={errors.phone}>
          <input value={f.phone} onChange={set('phone')} placeholder="01712-345678" />
        </Field>
        <Field label="Business type">
          <select value={f.business} onChange={set('business')}>
            {BUSINESS_TYPES.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </Field>
        <Field label="Business age (months)" error={errors.businessMonths}>
          <input type="number" min="0" value={f.businessMonths} onChange={set('businessMonths')} placeholder="e.g. 24" />
        </Field>
        <Field label="Area (upazila / thana)" error={errors.area}>
          <input value={f.area} onChange={set('area')} placeholder="e.g. Tongi, Gazipur" />
        </Field>
        <Field label="Existing loan repayments per month (৳)">
          <input type="number" min="0" value={f.existingMonthlyDebt} onChange={set('existingMonthlyDebt')} />
        </Field>
        <Field label="Share of customers paying by bKash/Nagad (%)">
          <input type="number" min="0" max="100" value={f.mfsShare} onChange={set('mfsShare')} />
        </Field>
        <Field label="Preferred language">
          <select value={f.language} onChange={set('language')}>
            <option value="bn">বাংলা</option>
            <option value="en">English</option>
          </select>
        </Field>
      </div>
      <fieldset className="consent">
        <legend>Consent — choose what MicroTrust may use (you can withdraw any time)</legend>
        {Object.entries(CONSENT_LABELS).map(([k, label]) => (
          <label key={k} className="check">
            <input
              type="checkbox"
              checked={consents[k]}
              onChange={(e) => {
                setConsents({ ...consents, [k]: e.target.checked });
                setErrors({ ...errors, consent: '' });
              }}
            />
            {label}
          </label>
        ))}
        {errors.consent && <div className="error">{errors.consent}</div>}
        <p className="tiny muted">We collect only what is needed. No NID number, passwords or MFS PINs are ever requested.</p>
      </fieldset>
      <button className="btn primary" type="submit">
        Create borrower profile
      </button>
    </form>
  );
}

export function Field({ label, error, children, hint }) {
  return (
    <label className={`field ${error ? 'has-error' : ''}`}>
      <span>{label}</span>
      {children}
      {hint && <span className="tiny muted">{hint}</span>}
      {error && <span className="error">{error}</span>}
    </label>
  );
}

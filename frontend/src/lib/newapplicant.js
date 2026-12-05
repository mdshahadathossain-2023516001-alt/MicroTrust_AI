// Round 1 mock (frontend-only): runs in the browser on fictional demo data.
// No backend, database, external API or AI/ML model is used before the build phase.
//
// New Applicant Assessment — for people who have never run a business and want a first loan.
// Everything here is deterministic: the same answers always give the same numbers, risks and status.
// In the full build an LLM words the interview questions and the narrative summary in Bangla/English;
// every number, check and status still comes from this rule code, never from the LLM.
import { buildSchedule, monthlyEquivalent } from './loans.js';
import { DEMO_START, taka } from './utils.js';

// ---------------------------------------------------------------- business types
export const BUSINESS_TYPES = {
  grocery: {
    noun: 'a grocery shop', label: 'Grocery shop', bn: 'মুদি দোকান',
    startupItems: [
      ['shopSetup', 'Shop setup (shelves, counter, sign)'],
      ['equipment', 'Equipment (scale, fridge, etc.)'],
      ['initialStock', 'First stock of goods'],
      ['deposit', 'Rent advance / deposit'],
      ['license', 'Trade licence and other fees'],
    ],
    cogsLabel: 'buying the goods you sell',
    competitorWord: 'grocery shops',
  },
  tailoring: {
    noun: 'a tailoring business', label: 'Tailoring', bn: 'দর্জির কাজ',
    startupItems: [
      ['equipment', 'Sewing machine and tools'],
      ['initialStock', 'Cloth, thread and materials'],
      ['shopSetup', 'Work space setup'],
      ['deposit', 'Rent advance / deposit'],
      ['license', 'Licence and other fees'],
    ],
    cogsLabel: 'cloth, thread and materials',
    competitorWord: 'tailors',
  },
  poultry: {
    noun: 'a poultry farm', label: 'Poultry rearing', bn: 'হাঁস-মুরগি পালন',
    startupItems: [
      ['shopSetup', 'Shed building or repair'],
      ['equipment', 'Feeders, drinkers, lights'],
      ['initialStock', 'Chicks and first feed'],
      ['deposit', 'Vaccines and medicine'],
      ['license', 'Other one-time costs'],
    ],
    cogsLabel: 'chicks, feed and medicine',
    competitorWord: 'poultry farms selling to the same buyers',
  },
  teastall: {
    noun: 'a tea stall', label: 'Tea stall / snacks', bn: 'চায়ের দোকান',
    startupItems: [
      ['shopSetup', 'Stall setup (bench, cover, sign)'],
      ['equipment', 'Stove, kettle, cups, flask'],
      ['initialStock', 'First stock (tea, milk, sugar, snacks)'],
      ['deposit', 'Space rent advance'],
      ['license', 'Licence and other fees'],
    ],
    cogsLabel: 'tea, milk, sugar and snacks',
    competitorWord: 'tea stalls',
  },
  other: {
    noun: 'this business', label: 'Other business', bn: 'অন্য ব্যবসা',
    startupItems: [
      ['shopSetup', 'Place setup'],
      ['equipment', 'Equipment and tools'],
      ['initialStock', 'First stock or materials'],
      ['deposit', 'Rent advance / deposit'],
      ['license', 'Licence and other fees'],
    ],
    cogsLabel: 'the goods or materials you sell',
    competitorWord: 'similar businesses',
  },
};

const typeOf = (a) => BUSINESS_TYPES[a.businessType] || BUSINESS_TYPES.other;

// ---------------------------------------------------------------- interview
// One question at a time. `when` decides if a question applies (adaptive follow-ups by business type).
// Number questions accept "I don't know yet" (stored as null → listed as missing information).
const C = (value, label) => ({ value, label });

export const QUESTIONS = [
  { id: 'businessType', kind: 'choice', q: 'What type of business do you want to start?', bn: 'আপনি কোন ধরনের ব্যবসা শুরু করতে চান?',
    options: Object.entries(BUSINESS_TYPES).map(([v, t]) => C(v, `${t.label} · ${t.bn}`)) },
  { id: 'otherDesc', kind: 'text', when: (a) => a.businessType === 'other', q: 'Please describe the business in a sentence.', bn: 'ব্যবসাটি এক লাইনে বলুন।' },
  { id: 'name', kind: 'text', q: 'What is your name?', bn: 'আপনার নাম কী?' },
  { id: 'occupation', kind: 'text', q: 'What do you do now for work or income?', bn: 'এখন আপনি কী কাজ করেন?' },
  { id: 'education', kind: 'choice', q: 'How far did you study?', bn: 'আপনি কতদূর পড়াশোনা করেছেন?',
    options: [C('none', 'No formal schooling'), C('primary', 'Primary'), C('ssc', 'Secondary (SSC)'), C('hsc', 'Higher secondary (HSC)'), C('grad', 'Degree or above')] },
  { id: 'skills', kind: 'text', q: (a) => `What skills do you have that will help you run ${typeOf(a).noun}?`, bn: 'এই ব্যবসায় কাজে লাগবে এমন কী দক্ষতা আছে?' },
  { id: 'training', kind: 'choice', q: 'Have you had any training for this kind of work?', bn: 'এই কাজের কোনো প্রশিক্ষণ নিয়েছেন?',
    options: [C('certificate', 'Yes, a course with a certificate'), C('informal', 'Learned informally from family or an employer'), C('none', 'No training yet')] },
  { id: 'experience', kind: 'choice', q: 'Have you worked in this kind of business before, even as an employee or helping family?', bn: 'আগে কি এমন ব্যবসায় কাজ করেছেন (কর্মচারী বা পরিবারের সাথে)?',
    options: [C('none', 'No'), C('lt1', 'Yes, less than 1 year'), C('1to3', 'Yes, 1 to 3 years'), C('gt3', 'Yes, more than 3 years')] },
  { id: 'recordKeeping', kind: 'choice', q: 'Do you keep a written record of money coming in and going out (at home or at work)?', bn: 'আয়-ব্যয়ের হিসাব কি লিখে রাখেন?',
    options: [C('yes', 'Yes, regularly'), C('sometimes', 'Sometimes'), C('no', 'No')] },
  { id: 'otherIncome', kind: 'number', q: 'How much does your household earn per month from other sources (wages, other work)? Enter 0 if none.', bn: 'অন্য উৎস থেকে পরিবারের মাসিক আয় কত?' },
  { id: 'householdExpense', kind: 'number', q: 'How much does your household spend per month on living costs (food, rent, school, medicine)?', bn: 'পরিবারের মাসিক খরচ কত?' },
  { id: 'existingLoans', kind: 'number', q: 'How much do you pay per month for loans you already have (any NGO, bank or relative)? Enter 0 if none.', bn: 'বর্তমান ঋণের মাসিক কিস্তি কত?' },
  { id: 'location', kind: 'choice', q: 'Where will the business run?', bn: 'ব্যবসা কোথায় চলবে?',
    options: [C('rented', 'A rented shop or space'), C('home', 'At or beside my home'), C('market', 'A market stall'), C('notyet', 'Not decided yet')] },
  { id: 'area', kind: 'text', when: (a) => a.location !== 'notyet', q: 'Which area or landmark is it near?', bn: 'কোন এলাকায় বা কিসের কাছে?' },
  { id: 'customers', kind: 'text', q: 'Who will your customers be?', bn: 'আপনার ক্রেতা কারা হবে?' },
  { id: 'demand', kind: 'group', q: (a) => a.businessType === 'poultry' ? 'How many birds do you expect to sell per day on average, and at what price per bird?' : 'On a normal day, how many customers do you expect, and how much will each spend on average?', bn: 'দিনে কতজন ক্রেতা আশা করেন, গড়ে প্রত্যেকে কত টাকা খরচ করবে?',
    fields: (a) => a.businessType === 'poultry' ? [['customersPerDay', 'Birds sold per day'], ['avgSpend', 'Price per bird (৳)']] : [['customersPerDay', 'Customers per day'], ['avgSpend', 'Average spend per customer (৳)']] },
  // ---- adaptive follow-ups
  { id: 'competitors', kind: 'number', q: (a) => `How many ${typeOf(a).competitorWord} are within a 5-minute walk of your chosen place?`, bn: 'কাছাকাছি একই ধরনের কয়টি ব্যবসা আছে?' },
  { id: 'supplier', kind: 'choice', q: (a) => `Where will you get ${typeOf(a).cogsLabel}?`, bn: 'মালামাল কোথা থেকে কিনবেন?',
    options: [C('several', 'From more than one supplier or market'), C('one', 'From one supplier only'), C('notyet', 'Not decided yet')] },
  { id: 'credit', kind: 'choice', when: (a) => ['grocery', 'other'].includes(a.businessType), q: 'What share of your sales do you expect to give on credit (baki)?', bn: 'বিক্রির কত অংশ বাকিতে দেবেন?',
    options: [C('low', 'Less than 10%'), C('mid', '10% to 30%'), C('high', 'More than 30%')] },
  { id: 'machine', kind: 'choice', when: (a) => a.businessType === 'tailoring', q: 'Do you already own a sewing machine?', bn: 'আপনার কি নিজের সেলাই মেশিন আছে?',
    options: [C('yes', 'Yes'), C('no', 'No, I will buy one')] },
  { id: 'season', kind: 'choice', when: (a) => ['tailoring', 'teastall'].includes(a.businessType), q: 'How do your sales change through the year?', bn: 'বছরের কোন সময় বিক্রি বেশি-কম হয়?',
    options: [C('festival', 'Mostly before Eid and festivals'), C('steady', 'About the same all year'), C('unsure', 'Not sure')] },
  { id: 'batch', kind: 'group', when: (a) => a.businessType === 'poultry', q: 'How many birds will you raise per batch, and how many weeks does a batch take?', bn: 'প্রতি ব্যাচে কয়টি মুরগি, কত সপ্তাহ লাগে?',
    fields: () => [['birds', 'Birds per batch'], ['weeks', 'Weeks per batch']] },
  { id: 'mortality', kind: 'number', when: (a) => a.businessType === 'poultry', q: 'Out of every 100 birds, how many do you expect to lose to disease or heat?', bn: 'প্রতি ১০০টিতে কয়টি মারা যেতে পারে?' },
  { id: 'storage', kind: 'choice', when: (a) => a.businessType === 'teastall', q: 'How will you keep milk and snacks fresh?', bn: 'দুধ ও খাবার কীভাবে সংরক্ষণ করবেন?',
    options: [C('daily', 'Buy fresh every day'), C('fridge', 'Keep in a fridge'), C('none', 'No plan yet')] },
  // ---- money
  { id: 'startup', kind: 'group', q: 'What will it cost to start? Enter each item; use 0 if you do not need it.', bn: 'ব্যবসা শুরু করতে কোন খাতে কত খরচ হবে?',
    fields: (a) => typeOf(a).startupItems },
  { id: 'workingCapital', kind: 'number', q: 'How much cash will you keep aside to run the business in the first months (restocking, bills) before it earns enough?', bn: 'প্রথম কয়েক মাস চালানোর জন্য কত টাকা আলাদা রাখবেন?' },
  { id: 'ownInvestment', kind: 'number', q: 'How much of your own money (savings, family help) will you put in?', bn: 'নিজের কত টাকা বিনিয়োগ করবেন?' },
  { id: 'loanRequested', kind: 'number', q: 'How much loan are you asking for?', bn: 'কত টাকা ঋণ চান?' },
  { id: 'term', kind: 'choice', q: 'Over how long would you like to repay (weekly installments)?', bn: 'কত সময়ে শোধ করতে চান?',
    options: [C('24', '24 weeks (about 6 months)'), C('46', '46 weeks (about 1 year)')] },
  { id: 'dailySales', kind: 'number', q: 'Once the business is running, what do you expect your average sales per day to be?', bn: 'ব্যবসা চালু হলে দিনে গড়ে কত টাকা বিক্রি আশা করেন?' },
  { id: 'cogsPer100', kind: 'number', q: (a) => `Out of every ৳100 of sales, how much will you spend on ${typeOf(a).cogsLabel}?`, bn: 'প্রতি ১০০ টাকা বিক্রিতে মাল কেনায় কত খরচ হবে?' },
  { id: 'opex', kind: 'group', q: 'What will the business spend per month on running costs?', bn: 'ব্যবসার মাসিক চলতি খরচ কত?',
    fields: () => [['rent', 'Rent'], ['utilities', 'Electricity, gas, water'], ['transport', 'Transport'], ['wages', 'Wages for helpers'], ['other', 'Other (phone, repairs, fees)']] },
  { id: 'days', kind: 'number', q: 'How many days per month will the business be open?', bn: 'মাসে কত দিন ব্যবসা খোলা থাকবে?' },
];

export function questionText(q, a) {
  return typeof q.q === 'function' ? q.q(a) : q.q;
}
export function fieldsOf(q, a) {
  return typeof q.fields === 'function' ? q.fields(a) : q.fields || [];
}
export function activeQuestions(a) {
  return QUESTIONS.filter((q) => !q.when || (a.businessType && q.when(a)));
}
export function nextQuestion(a) {
  return activeQuestions(a).find((q) => !(q.id in a));
}

// Fictional sample applicant so judges can see a full assessment in one click.
export const SAMPLE_ANSWERS = {
  businessType: 'grocery',
  name: 'Moriom Akter',
  occupation: 'Homemaker; sells homemade pickles to neighbours',
  education: 'ssc',
  skills: 'Handles household money, sold pickles for two years, uses a calculator and bKash',
  training: 'informal',
  experience: 'lt1',
  recordKeeping: 'sometimes',
  otherIncome: 12000,
  householdExpense: 13000,
  existingLoans: 0,
  location: 'rented',
  area: 'Mirpur 11, beside the bus stop',
  customers: 'Families in nearby buildings and garment workers going home in the evening',
  demand: { customersPerDay: 70, avgSpend: 45 },
  competitors: 4,
  supplier: 'several',
  credit: 'mid',
  startup: { shopSetup: 8000, equipment: 6000, initialStock: 30000, deposit: 10000, license: 2000 },
  workingCapital: 10000,
  ownInvestment: 26000,
  loanRequested: 40000,
  term: '46',
  dailySales: 3200,
  cogsPer100: 78,
  opex: { rent: 3000, utilities: 800, transport: 1000, wages: 0, other: 700 },
  days: 28,
};

// ---------------------------------------------------------------- documents (evidence)
export const DOC_TYPES = {
  quotation: { label: 'Supplier quotation', claim: 'initialStock' },
  equipment: { label: 'Equipment price estimate', claim: 'equipment' },
  rental: { label: 'Shop rental agreement', claim: 'rent' },
  photo: { label: 'Business location photo', claim: 'location' },
  certificate: { label: 'Training certificate', claim: 'training' },
  other: { label: 'Other document', claim: null },
};

// Sample documents with the text a recogniser would read (OCR is simulated in Round 1).
export const SAMPLE_DOCS = [
  { key: 'quote', type: 'quotation', fileName: 'supplier_quotation.jpg', title: 'Rahman Wholesale, Mirpur 1 (fictional)',
    lines: ['Rice 50 kg — ৳3,600', 'Lentils, oil, sugar, flour — ৳19,800', 'Soap, biscuits, tea, spices — ৳15,000', 'Total — ৳38,400'], amount: 38400 },
  { key: 'equip', type: 'equipment', fileName: 'equipment_estimate.jpg', title: 'Hossain Steel & Scale (fictional)',
    lines: ['Digital scale — ৳2,800', 'Steel rack (2) — ৳3,200', 'Total — ৳6,000'], amount: 6000, knownDuplicate: true },
  { key: 'rent', type: 'rental', fileName: 'rental_agreement.jpg', title: 'Shop rental agreement (fictional)',
    lines: ['Shop: Mirpur 11, ground floor', 'Monthly rent — ৳3,000', 'Advance — ৳10,000'], amount: 3000, extra: { deposit: 10000 } },
  { key: 'photo', type: 'photo', fileName: 'shop_front.jpg', title: 'Photo of an empty shop front', lines: [], amount: null },
  { key: 'cert', type: 'certificate', fileName: 'training_certificate.jpg', title: 'Shop management course, 3 days (fictional NGO)',
    lines: ['Certificate of completion', 'Small shop management and bookkeeping'], amount: null },
];

// SHA-256 fingerprints already on file from other applications (demo registry).
// The sample equipment estimate is registered here so the duplicate check can be seen working.
export const SAMPLE_DUP_TEXT = 'sample:equip';

// ---------------------------------------------------------------- calculations
const n = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const sum = (obj, keys) => {
  if (!obj) return null;
  let t = 0;
  for (const k of keys) {
    if (n(obj[k]) == null) return null;
    t += obj[k];
  }
  return t;
};

export const SCENARIOS = [
  { id: 'opt', name: 'Optimistic', salesF: 1.0, costF: 1.0, why: "Applicant's own sales estimate; costs exactly as stated" },
  { id: 'exp', name: 'Expected', salesF: 0.85, costF: 1.05, why: 'Sales 15% below the estimate; running costs 5% higher' },
  { id: 'con', name: 'Conservative', salesF: 0.7, costF: 1.15, why: 'Sales 30% below the estimate; running costs 15% higher (unexpected expenses)' },
];
// First months are slow; month 6 is a lean season. These are labelled assumptions, not market data.
export const RAMP = [
  { m: 1, f: 0.5, note: 'Opening month: 50% of normal sales' },
  { m: 2, f: 0.7, note: '70% of normal sales' },
  { m: 3, f: 0.85, note: '85% of normal sales' },
  { m: 4, f: 1.0, note: 'Normal sales' },
  { m: 5, f: 1.0, note: 'Normal sales' },
  { m: 6, f: 0.8, note: 'Lean season: 20% below normal' },
];
export const AFFORD = { low: 0.35, high: 0.5 }; // share of expected monthly surplus that can go to installments
const MISMATCH = 0.15; // a document differing from the stated amount by more than 15% is a mismatch

function pct(a, b) {
  return b ? Math.round(((a - b) / b) * 100) : 0;
}

export function assess(a, docs = [], officer = {}) {
  const t = typeOf(a);
  const opexKeys = ['rent', 'utilities', 'transport', 'wages', 'other'];
  const startupKeys = t.startupItems.map(([k]) => k);

  const startupItems = t.startupItems.map(([k, label]) => ({ k, label, amount: n(a.startup?.[k]) }));
  const startupSubtotal = sum(a.startup, startupKeys);
  const wc = n(a.workingCapital);
  const totalStartup = startupSubtotal != null && wc != null ? startupSubtotal + wc : null;
  const own = n(a.ownInvestment);
  const loan = n(a.loanRequested);
  const neededLoan = totalStartup != null && own != null ? Math.max(0, totalStartup - own) : null;
  const gap = totalStartup != null && own != null && loan != null ? totalStartup - own - loan : null;

  const days = n(a.days);
  const daily = n(a.dailySales);
  const cogsRatio = n(a.cogsPer100) != null ? a.cogsPer100 / 100 : null;
  const opex = sum(a.opex, opexKeys);
  const otherIncome = n(a.otherIncome);
  const hh = n(a.householdExpense);
  const debt = n(a.existingLoans);
  const monthlySales = daily != null && days != null ? daily * days : null;

  const finOk = monthlySales != null && cogsRatio != null && opex != null;
  const hhOk = otherIncome != null && hh != null && debt != null;

  // loan installment (flat-rate weekly product, same rule as the main loan module)
  const weeks = Number(a.term) || 46;
  const sched = loan ? buildSchedule(loan, weeks, { flatRate: 0.24, frequencyDays: 7, startDate: DEMO_START }) : null;
  const weekly = sched ? sched.perInstallment : null;
  const monthlyInst = weekly != null ? Math.round(monthlyEquivalent(weekly)) : null;

  const scen = SCENARIOS.map((s) => {
    if (!finOk) return { ...s, ok: false };
    const sales = monthlySales * s.salesF;
    const cogs = sales * cogsRatio;
    const gross = sales - cogs;
    const op = opex * s.costF;
    const net = gross - op;
    const household = hhOk ? net + otherIncome - hh - debt : null;
    const afterLoan = household != null && monthlyInst != null ? household - monthlyInst : null;
    return { ...s, ok: true, sales, cogs, gross, opex: op, net, household, afterLoan };
  });
  const S = Object.fromEntries(scen.map((s) => [s.id, s]));

  // month-by-month cash flow, expected scenario, with ramp-up and a lean month
  let cash = wc ?? 0;
  const months = finOk && hhOk
    ? RAMP.map((r) => {
        const sales = monthlySales * S.exp.salesF * r.f;
        const gross = sales * (1 - cogsRatio);
        const net = gross - opex * S.exp.costF;
        const household = net + otherIncome - hh - debt;
        const after = household - (monthlyInst || 0);
        cash += after;
        return { ...r, sales, gross, net, household, after, cash };
      })
    : [];
  const lowestCash = months.length ? Math.min(...months.map((m) => m.cash)) : null;

  // affordability
  const expSurplus = S.exp.household;
  const enoughInfo = finOk && hhOk;
  let afford = null;
  if (enoughInfo && expSurplus > 0) {
    afford = {
      lowM: Math.round(expSurplus * AFFORD.low), highM: Math.round(expSurplus * AFFORD.high),
      lowW: Math.round((expSurplus * AFFORD.low * 7) / 30), highW: Math.round((expSurplus * AFFORD.high * 7) / 30),
    };
  }
  const installmentFits = afford && monthlyInst != null ? monthlyInst <= afford.highM : null;

  // demand cross-check: daily sales vs customers × average spend
  const cpd = n(a.demand?.customersPerDay);
  const spend = n(a.demand?.avgSpend);
  const implied = cpd != null && spend != null ? cpd * spend : null;
  const salesGap = implied != null && daily != null && implied > 0 ? pct(daily, implied) : null;

  // ---- evidence: claims vs documents vs officer checks
  const activeDocs = docs.filter((d) => !d.removed);
  const docFor = (type) => activeDocs.find((d) => d.type === type);
  const claimRow = (key, label, stated, docType, docAmount, fmt = taka) => {
    const d = docFor(docType);
    let status = 'self';
    let detail = 'Applicant said so; nothing submitted yet';
    if (d) {
      status = 'doc';
      detail = `${DOC_TYPES[docType].label} submitted; not checked by an officer`;
      const amt = docAmount ? docAmount(d) : null;
      if (amt != null && stated != null && Math.abs(amt - stated) / Math.max(stated, 1) > MISMATCH && !d.resolved) {
        status = 'mismatch';
        detail = `Document shows ${fmt(amt)}; applicant said ${fmt(stated)} (${pct(amt, stated) > 0 ? '+' : ''}${pct(amt, stated)}%)`;
      }
      if (d.duplicate && !d.resolved) {
        status = 'duplicate';
        detail = d.duplicate;
      }
      if (officer.docsChecked && status === 'doc') {
        status = 'verified';
        detail = 'Officer checked the original document';
      }
    }
    if (key === 'location' && officer.visited && status !== 'mismatch' && status !== 'duplicate') {
      status = 'verified';
      detail = 'Officer visited the location';
    }
    return { key, label, stated, status, detail, doc: d };
  };
  const claims = [
    claimRow('initialStock', startupItems.find((i) => i.k === 'initialStock')?.label || 'First stock', n(a.startup?.initialStock), 'quotation', (d) => d.amount),
    claimRow('equipment', startupItems.find((i) => i.k === 'equipment')?.label || 'Equipment', n(a.startup?.equipment), 'equipment', (d) => d.amount),
    claimRow('rent', 'Monthly rent', n(a.opex?.rent), 'rental', (d) => d.amount),
    claimRow('location', `Business location${a.area ? ': ' + a.area : ''}`, null, 'photo', null),
    claimRow('training', 'Training', null, 'certificate', null),
  ];
  if (a.location === 'notyet') claims[3] = { ...claims[3], status: 'self', detail: 'Location not chosen yet' };
  if (a.training === 'none') claims[4] = { ...claims[4], status: 'na', detail: 'Applicant reported no training' };

  // ---- readiness (never penalises not having owned a business)
  const lvl = (x) => ['Needs support', 'Developing', 'Good'][x];
  const followUps = activeQuestions(a).filter((q) => ['competitors', 'supplier', 'credit', 'machine', 'season', 'batch', 'mortality', 'storage', 'customers', 'demand'].includes(q.id));
  const answeredFU = followUps.filter((q) => a[q.id] != null && a[q.id] !== '' && a[q.id] !== 'notyet' && a[q.id] !== 'unsure' && a[q.id] !== 'none').length;
  const prep = [a.location && a.location !== 'notyet', a.supplier && a.supplier !== 'notyet', (own || 0) > 0].filter(Boolean).length;
  const readiness = [
    { k: 'skills', label: 'Relevant business skills', s: !a.skills ? 0 : a.skills.length >= 25 ? 2 : 1, ev: a.skills ? `“${a.skills}”` : 'No skills described',
      help: 'Pair with a mentor who runs the same business for the first weeks' },
    { k: 'experience', label: 'Previous work experience', s: { none: 0, lt1: 1, '1to3': 2, gt3: 2 }[a.experience] ?? 0,
      ev: { none: 'No related work yet', lt1: 'Under 1 year in a related business', '1to3': '1–3 years in a related business', gt3: 'Over 3 years in a related business' }[a.experience] || 'Not answered',
      help: 'Short placement at an existing shop of the same type before opening' },
    { k: 'training', label: 'Training and knowledge', s: { certificate: 2, informal: 1, none: 0 }[a.training] ?? 0,
      ev: { certificate: 'Completed a course with a certificate', informal: 'Learned informally', none: 'No training yet' }[a.training] || 'Not answered',
      help: "NGO's business-skills course before or during the first loan" },
    { k: 'understanding', label: 'Understanding of the business', s: followUps.length ? Math.round((answeredFU / followUps.length) * 2) : 0,
      ev: `${answeredFU} of ${followUps.length} business-specific questions answered with a clear plan`,
      help: 'Officer walks through suppliers, prices and customers with the applicant' },
    { k: 'finance', label: 'Financial management', s: ({ yes: 1, sometimes: 0.5, no: 0 }[a.recordKeeping] ?? 0) + (cogsRatio != null && opex != null ? 1 : 0),
      ev: `Records money: ${{ yes: 'regularly', sometimes: 'sometimes', no: 'no' }[a.recordKeeping] || 'not answered'}; ${cogsRatio != null && opex != null ? 'could estimate costs' : 'could not estimate costs'}`,
      help: 'Financial-literacy session; start a Halkhata (sales book) from day one' },
    { k: 'prep', label: 'Preparedness to operate', s: prep >= 3 ? 2 : prep >= 2 ? 1 : 0,
      ev: `${prep} of 3 in place: location chosen, supplier identified, own money committed`,
      help: 'Fix location and supplier before disbursement' },
  ].map((r) => ({ ...r, s: Math.round(r.s), level: lvl(Math.round(r.s)) }));
  const readyScore = readiness.reduce((t, r) => t + r.s, 0);
  const readyLevel = readyScore >= 9 ? 'Well prepared' : readyScore >= 6 ? 'Developing' : 'Needs support before starting';

  // ---- business-plan analysis
  const plan = [];
  const add = (tag, area, text) => plan.push({ tag, area, text });
  if (salesGap != null) {
    if (Math.abs(salesGap) <= 25) add('strength', 'Realistic idea', `Daily sales estimate (${taka(daily)}) matches customers × spend (${cpd} × ${taka(spend)} = ${taka(implied)}), within ${Math.abs(salesGap)}%.`);
    else add('unrealistic', 'Realistic idea', `Daily sales estimate (${taka(daily)}) is ${Math.abs(salesGap)}% ${salesGap > 0 ? 'above' : 'below'} what the applicant's own customer numbers give (${taka(implied)}).`);
  } else add('missing', 'Customer demand', 'Customers per day or average spend not given, so sales cannot be cross-checked.');
  if (a.customers) add('strength', 'Customer demand', `Target customers named: ${a.customers}.`);
  else add('missing', 'Customer demand', 'Target customers not described.');
  if (n(a.competitors) != null) {
    if (a.competitors >= 6) add('weakness', 'Competition and location', `${a.competitors} similar businesses within a 5-minute walk: high competition.`);
    else add('strength', 'Competition and location', `${a.competitors} similar businesses nearby (applicant's count; to be checked on the field visit).`);
  } else add('missing', 'Competition and location', 'Number of nearby competitors unknown.');
  if (a.location === 'notyet') add('missing', 'Competition and location', 'Business location not chosen yet.');
  if (a.supplier === 'several') add('strength', 'Suppliers', 'Plans to buy from more than one supplier or market.');
  else if (a.supplier === 'one') add('weakness', 'Suppliers', 'Depends on a single supplier.');
  else add('missing', 'Suppliers', 'Supplier not decided.');
  if (a.machine === 'yes') add('strength', 'Equipment', 'Already owns a sewing machine.');
  if (n(a.startup?.equipment) === 0 && a.businessType !== 'tailoring') add('weakness', 'Equipment', 'No equipment budgeted; check what is needed to operate.');
  if (gap != null) {
    if (gap > 0) add('weakness', 'Investment', `Startup cost is ${taka(gap)} more than own money + loan.`);
    else if (gap < 0) add('weakness', 'Investment', `Loan + own money exceed the startup cost by ${taka(-gap)}; the loan may be larger than needed.`);
    else add('strength', 'Investment', 'Own money + loan exactly cover the startup cost and working capital.');
  }
  if (cogsRatio != null) {
    if (cogsRatio >= 0.95) add('unrealistic', 'Margins', `Cost of goods is ৳${a.cogsPer100} per ৳100 of sales: too thin to cover running costs.`);
    else if (cogsRatio <= 0.3 && ['grocery', 'teastall'].includes(a.businessType)) add('unrealistic', 'Margins', `Cost of goods of only ৳${a.cogsPer100} per ৳100 is unusually low for reselling goods; ask how it was estimated.`);
  }
  if (a.credit === 'high') add('weakness', 'Operations', 'Plans to give more than 30% of sales on credit: cash will be tied up.');
  if (n(a.mortality) != null && a.mortality > 10) add('weakness', 'Operations', `Expects to lose ${a.mortality} birds per 100.`);
  if (a.storage === 'none') add('weakness', 'Operations', 'No plan to keep milk and snacks fresh.');
  if (a.season === 'festival') add('weakness', 'Operations', 'Sales depend on festival seasons; quiet months need a buffer.');

  // ---- missing information
  const missing = [];
  for (const q of activeQuestions(a)) {
    if (!(q.id in a)) missing.push(`Not yet answered: ${questionText(q, a)}`);
    else if (q.kind === 'number' && a[q.id] == null) missing.push(`Applicant did not know: ${questionText(q, a)}`);
    else if (q.kind === 'group' && fieldsOf(q, a).some(([k]) => n(a[q.id]?.[k]) == null)) missing.push(`Some amounts unknown: ${questionText(q, a)}`);
  }
  for (const c of claims) if (c.status === 'self' && ['initialStock', 'equipment', 'rent'].includes(c.key) && c.stated) missing.push(`No document yet for: ${c.label}`);

  // ---- risks (evidence → impact → mitigation)
  const risks = [];
  const R = (sev, title, evidence, impact, mitigation) => risks.push({ sev, title, evidence, impact, mitigation });
  if (!a.customers || implied == null) R('medium', 'Uncertain market demand', 'Customers or daily customer numbers not described.', 'Sales could be far below the plan.', 'Officer checks foot traffic at the location; applicant counts customers at a similar shop for a day.');
  if (salesGap != null && Math.abs(salesGap) > 25) R('high', 'Unrealistic sales projection', `Daily sales ${taka(daily)} vs ${taka(implied)} from customer numbers (${salesGap > 0 ? '+' : ''}${salesGap}%).`, 'Profit and repayment estimates would be overstated.', 'Rebuild the estimate from customer count × spend; use the conservative scenario for the loan size.');
  if (gap != null && gap > 0) R('high', 'Insufficient startup capital', `Needs ${taka(totalStartup)}; own money + loan = ${taka(own + loan)}.`, 'Business may open without enough stock or equipment.', 'Reduce startup items, raise own contribution, or reassess the loan amount.');
  if (n(a.competitors) != null && a.competitors >= 6) R('medium', 'High competition', `${a.competitors} similar businesses within a 5-minute walk.`, 'Harder to reach the expected customers.', 'Choose a less crowded spot or a different product mix; verify on the field visit.');
  if (a.supplier === 'one' || a.supplier === 'notyet') R('medium', 'Supplier dependency', a.supplier === 'one' ? 'Single supplier.' : 'No supplier identified.', 'Stock-outs or price rises hit sales directly.', 'Identify a second supplier and get a written quotation.');
  if (readiness.find((r) => r.k === 'skills').s + readiness.find((r) => r.k === 'training').s <= 1) R('medium', 'Limited relevant skills', 'Few relevant skills or training reported.', 'Mistakes in pricing, stock or records in the first months.', 'Business-skills training and a mentor (an existing borrower in the same trade).');
  if (months.length && lowestCash < 0) R('high', 'Insufficient working capital', `Cash runs out in the slow first months (lowest point ${taka(lowestCash)}).`, 'Installments may be missed before sales pick up.', 'Keep more working capital, borrow less, or ask the officer about a short grace period.');
  else if (wc != null && opex != null && wc < opex) R('medium', 'Thin working capital', `Working capital ${taka(wc)} is less than one month of running costs (${taka(opex)}).`, 'Little cushion for a bad month.', 'Keep at least one month of running costs aside.');
  const locVerified = claims.find((c) => c.key === 'location').status === 'verified';
  if (!locVerified) R(a.location === 'notyet' ? 'high' : 'medium', 'Unverified business location', a.location === 'notyet' ? 'No location chosen.' : 'Location stated by the applicant; not visited by an officer. A photo is not proof.', 'The place may not exist, be unsuitable, or be unavailable.', 'Field officer visits the location before the file goes for decision.');
  if (debt != null && otherIncome != null && debt > 0 && (otherIncome === 0 || debt / otherIncome > 0.3)) R('high', 'Existing debt burden', `Existing installments ${taka(debt)}/month against other income ${taka(otherIncome)}.`, 'A new loan could stack repayments beyond what the household can pay.', 'Check all existing loans (credit bureau / MRA data in the full build); consider a smaller loan.');
  if (installmentFits === false || (S.con.ok && S.con.afterLoan != null && S.con.afterLoan < 0)) R('high', 'Potential repayment difficulties', installmentFits === false ? `Installment ${taka(monthlyInst)}/month is above the affordable ceiling ${taka(afford?.highM)}.` : `In the conservative scenario the household is ${taka(-S.con.afterLoan)}/month short after the installment.`, 'Late or missed installments; stress for the household.', 'Smaller loan, longer term, or grace period: officer to decide.');
  if (enoughInfo && otherIncome === 0) R('high', 'No income besides the new business', 'Household has no other income; the business has not started.', 'Repayment depends entirely on unproven sales.', 'Consider a smaller first loan, a grace period, or a guarantor; reassess after 3 months of records.');
  if (!enoughInfo) R('medium', 'Repayment capacity unknown', 'Key financial answers are missing.', 'Cannot judge whether installments are affordable.', 'Collect the missing figures (see Missing information).');
  for (const c of claims) {
    if (c.status === 'mismatch') R('medium', `Document mismatch: ${c.label}`, c.detail, 'The plan may under- or over-state real costs.', 'Officer checks with the supplier/landlord and updates the figure.');
    if (c.status === 'duplicate') R('high', `Duplicate document: ${c.label}`, c.detail, 'The same paper may be reused across applications.', 'Officer asks for the original and contacts the issuer.');
  }
  const order = { high: 0, medium: 1, low: 2 };
  risks.sort((x, y) => order[x.sev] - order[y.sev]);

  // ---- status (first rule that applies wins; every rule is shown with its result)
  const critical = ['businessType', 'otherIncome', 'householdExpense', 'existingLoans', 'workingCapital', 'ownInvestment', 'loanRequested', 'dailySales', 'cogsPer100', 'days'];
  const missingCritical = critical.filter((k) => !(k in a) || a[k] == null).concat(['startup', 'opex'].filter((k) => !(k in a) || (k === 'startup' ? startupSubtotal == null : opex == null)));
  const unresolvedDocs = claims.filter((c) => c.status === 'mismatch' || c.status === 'duplicate');
  const finProblems = [];
  if (gap != null && gap > 0) finProblems.push(`Funding gap of ${taka(gap)}`);
  if (gap != null && gap < 0) finProblems.push(`Loan is ${taka(-gap)} more than the plan needs`);
  if (enoughInfo && expSurplus <= 0) finProblems.push('No household surplus in the expected scenario');
  if (installmentFits === false) finProblems.push(`Installment ${taka(monthlyInst)}/month above the affordable ceiling ${taka(afford.highM)}`);
  if (months.length && lowestCash < 0) finProblems.push(`Cash runs out during ramp-up (lowest ${taka(lowestCash)})`);
  const fieldProblems = [];
  if (!officer.visited) fieldProblems.push('Location not visited by an officer');
  if (!officer.docsChecked) fieldProblems.push('Documents not checked against originals');
  for (const c of unresolvedDocs) fieldProblems.push(`${c.status === 'duplicate' ? 'Duplicate' : 'Mismatch'}: ${c.label}`);

  const rules = [
    { status: 'Requires Additional Information', hit: missingCritical.length > 0,
      why: missingCritical.length ? `Key figures missing: ${missingCritical.join(', ')}.` : 'All key financial figures are present.' },
    { status: 'Requires Financial Reassessment', hit: finProblems.length > 0,
      why: finProblems.length ? finProblems.join('; ') + '.' : 'Funding covers the plan and the installment fits the affordable range.' },
    { status: 'Requires Field Verification', hit: fieldProblems.length > 0,
      why: fieldProblems.length ? fieldProblems.join('; ') + '.' : 'Officer visited the location and checked the documents; no unresolved mismatches.' },
    { status: 'Ready for Human Review', hit: true, why: 'All checks above passed. An authorized officer now reviews and decides.' },
  ];
  const status = rules.find((r) => r.hit).status;

  return {
    type: t, startupItems, startupSubtotal, wc, totalStartup, own, loan, neededLoan, gap,
    days, daily, cogsRatio, opex, otherIncome, hh, debt, monthlySales, finOk, hhOk, enoughInfo,
    weeks, weekly, monthlyInst, sched, scen: S, scenList: scen, months, lowestCash, afford, installmentFits,
    cpd, spend, implied, salesGap, claims, readiness, readyScore, readyLevel, plan, missing, risks, rules, status,
  };
}

export const STATUS_TONE = {
  'Ready for Human Review': 'green',
  'Requires Additional Information': 'blue',
  'Requires Field Verification': 'amber',
  'Requires Financial Reassessment': 'red',
};

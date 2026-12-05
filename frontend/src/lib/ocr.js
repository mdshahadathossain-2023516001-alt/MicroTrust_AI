// Round 1 mock (frontend-only): runs in the browser on fictional demo data.
// No backend, database, external API or AI/ML model is used before the Dec 11 build phase.
// Halkhata OCR — demo version.
// The text-recognition step is SIMULATED in this static frontend (the production design runs
// PaddleOCR/Tesseract in a backend worker, only after a field officer verifies the upload).
// The parsing step below (Bangla digits, keywords, dates, amounts) is real code.
import { bnToEn } from './utils.js';

const KEYWORDS = [
  { re: /বিক্রি|bikri|sale/i, type: 'sale', label: 'Sales' },
  { re: /মাল কেনা|কেনা|purchase/i, type: 'expense', label: 'Stock purchase' },
  { re: /খরচ|bill|বিল|ভাড়া/i, type: 'expense', label: 'Expense' },
  { re: /বাকি আদায়|আদায়/i, type: 'sale', label: 'Due collected' },
];

export function parseLine(raw, year = 2026) {
  const t = bnToEn(raw).replace(/,/g, '');
  const date = t.match(/(\d{1,2})\s*[/.-]\s*(\d{1,2})/);
  const amount = t.match(/(\d{2,7})\s*$/) || t.match(/(\d{3,7})(?!.*\d)/);
  const kw = KEYWORDS.find((k) => k.re.test(raw));
  return {
    date: date ? `${year}-${date[2].padStart(2, '0')}-${date[1].padStart(2, '0')}` : '',
    type: kw ? kw.type : 'sale',
    category: kw ? kw.label : 'Unclassified',
    amount: amount ? Number(amount[1]) : 0,
  };
}

// What the recogniser "reads" from the sample ledger page (with realistic confidence values)
export const SAMPLE_LEDGER_LINES = [
  { raw: '২৪/১১ বিক্রি ৩,২৫০', conf: 0.95 },
  { raw: '২৪/১১ মাল কেনা ২,১০০', conf: 0.91 },
  { raw: '২৫/১১ বিক্রি ৩,৬৪০', conf: 0.93 },
  { raw: '২৫/১১ বাকি আদায় ৫০০', conf: 0.88 },
  { raw: '২৬/১১ বিক্রি ২,৯৮০', conf: 0.9 },
  { raw: '২৭/১১ মাল কেনা ২,৪৮০', conf: 0.61, note: 'Smudged digit — check "৪" vs "৯"' },
  { raw: '২৭/১১ বিক্রি ৩,১২০', conf: 0.94 },
  { raw: '২৮/১১ বিক্রি ৩,৮৮০', conf: 0.72, note: 'Low contrast — confirm amount' },
  { raw: '২৮/১১ খরচ বিদ্যুৎ বিল ৪২০', conf: 0.86 },
];

export function runSimulatedOcr() {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(
        SAMPLE_LEDGER_LINES.map((l, i) => ({
          id: `row-${i}`,
          raw: l.raw,
          confidence: l.conf,
          note: l.note || '',
          ...parseLine(l.raw),
          include: true,
        }))
      );
    }, 1600);
  });
}

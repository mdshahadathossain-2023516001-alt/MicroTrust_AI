# MicroTrust AI — System Design (planned for the build phase)

> Design document only. No backend, database or AI code exists in this repository before the official build window.

## 1. Style

A **modular monolith** (one FastAPI service with clear internal modules) plus **background workers** for slow or costly jobs. One deploy and one database suit a small team, and any module (most likely OCR) can be split out later.

| Decision | Choice | Reason |
|---|---|---|
| Backend | FastAPI modular monolith | One deployable; clear module boundaries |
| Async work | Celery/RQ workers + Redis | OCR takes seconds per image and must not block the API |
| Database | PostgreSQL | Loans and payments need ACID transactions |
| Files | S3-compatible storage, signed URLs | Ledger images stay out of the DB |
| Frontend | React (Vite) PWA, role-based routes | One codebase; officers can save drafts offline |
| AI | Rule-based scoring (pandas/scikit-learn later), PaddleOCR, optional LLM for assistant wording | Explainable, low-cost |

## 2. Modules

- **Borrower profile + consent**: registration, business profile, one consent record per data category. A `require_consent(category)` check guards every read of financial data.
- **Financial records**: one table for manual, CSV, OCR-confirmed and MFS-imported records. Each has a `source`, `trust_level`, `entered_at` and `verified_by`.
- **Documents / OCR**: upload → free checks (blur, SHA-256 duplicate) → `PENDING_VERIFICATION` → officer verifies → OCR worker → candidate rows → human review → saved as T2 records.
- **Scoring**: features → factor scores → weighted score + band → explanations, coverage, provisional flag, affordability. Stores `model_version` and a data hash.
- **Loan workflow**: `DRAFT → SUBMITTED → (INFO_REQUESTED ↺) → APPROVED / REJECTED → DISBURSED → ACTIVE ⇄ OVERDUE → CLOSED`. Every change is audit-logged.
- **Repayments**: passbook, payment allocation (oldest installment first), receipts, audit-logged corrections.
- **Early warnings**: rules R1–R4, run nightly and after each payment. Each alert has evidence and a suggested supportive action.
- **Integrity flags**: L1 automatic → L2 officer escalation with evidence → L3 confirmation by a different person after the borrower responds. Expires after 12 months. Stays within the NGO.
- **Notifications**: in-app now, SMS adapter later.
- **New Applicant Assessment** (first-time entrepreneurs with no business yet): adaptive interview, one question at a time, with follow-ups by business type → supporting documents (quotations, rental agreement, location photo, certificate) with OCR, SHA-256 duplicate check and comparison against the applicant's answers → deterministic feasibility, startup-cost, three-scenario cash-flow (with slow first months and a lean month), readiness, repayment-capacity and risk calculations → report with one status: *Ready for Human Review*, *Requires Additional Information*, *Requires Field Verification* or *Requires Financial Reassessment*. Every claim is labelled self-reported, document submitted, or officer verified. The LLM only words questions and summaries; it never calculates or decides. Never having owned a business is not counted against the applicant.
- **Assistant**: intent → fixed query scoped to the logged-in borrower → template answer. LLM only for free-form wording, with a daily cap.

## 3. Cost-safe processing

1. **Verification gate in three places**: the API (only the verify action queues OCR), the worker (an atomic status change from VERIFIED to ANALYZING before any OCR runs), and a database rule that a document can't be analysed without a verifier.
2. **Free pre-checks**: blur (Laplacian variance), duplicate fingerprint, size/format limits, per-borrower daily upload cap.
3. **Score once per application**: cached with a data hash, so a re-run is skipped if the data hasn't changed.
4. **Assistant**: templates first, cache, per-user daily limit, monthly budget kill-switch.

## 4. Data model (core tables)

`users` · `borrowers` (assigned_officer_id) · `consent_records` · `financial_records` (date, type, amount, source, trust_level, entered_at, verified_by) · `uploaded_documents` → `ocr_extractions` · `loan_products` · `loan_applications` · `credit_assessments` (score, band, factors JSONB, coverage, model_version, data_hash) · `loans` → `installments` → `payments` (unique txn_ref) · `new_applicant_assessments` (answers JSONB, scenario results, status, rules_version) · `risk_alerts` · `integrity_flags` · `notifications` · `audit_logs` (append-only)

## 5. API surface

```
POST /auth/login                       POST /borrowers
POST /borrowers/{id}/consents          POST /documents (upload) → PENDING_VERIFICATION
POST /documents/{id}/verify  → queues OCR    POST /documents/{id}/confirm
POST /loan-applications → assessment   PATCH /loan-applications/{id}/decision
GET  /loans/{id}/passbook              POST /loans/{id}/payments
GET  /alerts?officer=me                PATCH /alerts/{id}
POST /flags/{id}/escalate              POST /flags/{id}/confirm (different user)
POST /new-applicants → interview session   POST /new-applicants/{id}/answers → next question
POST /new-applicants/{id}/documents    GET  /new-applicants/{id}/report
POST /assistant/query                  GET  /reports/portfolio
```

## 6. Security & privacy

JWT (short-lived access + refresh) · bcrypt · RBAC plus row-level scoping (officers see only their assigned borrowers) · consent middleware · TLS, encryption at rest, signed URLs · no NID numbers stored in the demo · append-only audit log · retention rules.

## 7. Deployment

Prototype: frontend on Vercel (static). Production sketch: API + worker on Render/Railway (one Docker image, two services), PostgreSQL on Neon/Supabase, Redis on Upstash, files on Supabase Storage/R2.

## 8. Impact metrics

Digital profiles created (8.10.2 proxy) · loan files tracked digitally · records digitised and share beyond self-report · median time from application to decision vs paper baseline · collection rate and portfolio-at-risk.

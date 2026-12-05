# 3-minute video pitch script (follows rulebook §3.3)

Target length: 2:50–2:58. **Never go over 3:00.** About 400 spoken words at a calm pace. Record your screen showing the deck and the live prototype (https://microtrust-ai.vercel.app). Click **Reset demo** before you record.

## 0:00–0:30 · Introduction: team, product, problem
**Screen:** Slide 1 (cover), then slide 2 (problem)

> “Hi, we are team DU_Redemption, and this is **MicroTrust AI**. Meet Rahima. She has run a grocery shop for five years and sells about three thousand taka a day. But when she asks for a loan, she has no salary slip and no credit record. Her business history lives in a handwritten Halkhata. Meanwhile, the NGOs that lend to her still track many loans on paper and only notice trouble after installments are missed.”

## 0:30–2:25 · How it works and the technology
**Screen:** Slide 4 for about 15 seconds, then the live prototype

> “MicroTrust AI turns that Halkhata into a verified, explainable financial profile and runs the whole loan cycle digitally.” *(slide 4)*

> “The borrower registers and chooses exactly which data we may use.” *(Borrower → register, tick consents)*

> “She photographs a ledger page. A free check on her phone catches blurry or reused photos. Then a field officer verifies the page, and only then does the system read it. That keeps processing costs low.” *(Records → sample page; Field officer → Verification → Test the gate → Verify)*

> “The extracted Bangla entries appear beside the photo. Low-confidence amounts must be checked by a person before saving.” *(review rows, Checked, Confirm)*

> “When she applies, the assessment shows every factor, how much evidence backs it, and what’s missing. Missing data is never counted as bad credit. Self-reported sales count for less than verified ones, so inflating numbers gains little. The officer, not the computer, makes the decision.” *(Apply → Field officer → Applications → Approve)*

> “Approval creates a digital passbook and installment schedule. When repayments slip, rules flag it and suggest a supportive visit, not a penalty.” *(Collections & alerts → Shefali)*

> “First-time entrepreneurs are assessed fairly too. A guided interview asks one question at a time, and follow-ups change with the business type. Supplier quotations and rental agreements are compared with what the applicant said, and the report shows startup costs, three cash-flow scenarios, an affordable installment and the risks. It suggests a status; the officer decides.” *(New applicant → Fill sample applicant → Documents → Assessment report)*

> “We also catch cheating fairly. This applicant reused another shop’s ledger photo and back-filled two months of sales in one evening. The system flags it, an officer escalates, and a different person must confirm after the borrower has explained.” *(Nasrin → Integrity flags → Escalate → Admin → Integrity review)*

> “Under the hood: a React web app for borrowers, officers and admins; a FastAPI backend with role-based access, consent checks and an audit log; workers running PaddleOCR for Bangla ledgers and our evidence-weighted scoring; and PostgreSQL for data. Today’s prototype runs on demo data.” *(Slide 4 architecture strip)*

## 2:25–2:45 · UN SDG target
**Screen:** Slide 7

> “We target **SDG 8.10**, expanding access to financial services for all, supported by 1.4 and 8.3. We’ll measure digital financial profiles created, loan files moved off paper, and time from application to decision.”

## 2:45–3:00 · Future plan
**Screen:** Slide 6, then slide 7

> “NGO-MFIs pay about ten taka per active borrower a month, and borrowers use it free. We’ll pilot with one branch, grow to fifty branches, then reach MFI networks across Bangladesh. MicroTrust AI: humans decide, evidence counts, borrowers can see why. Thank you.”

---

**Recording tips:** OBS Studio or Xbox Game Bar (Win + G). Browser zoom 100%, close other tabs, and use a quiet room. Speed up the demo clicks in editing if you run long. Upload to YouTube as **Unlisted** or **Public** (not Private) and check the link in an incognito window. Any AI-generated voice or video must be labelled (Rule 7.2).

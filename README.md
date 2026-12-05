# MicroTrust AI: External APIs and AI Tools

## AI tools used to build the project

| Tool | Use |
|---|---|
| Claude (Anthropic) | Helped write the system design, code, documentation, pitch deck and video script. All output was reviewed by the team. |
| ChatGPT (OpenAI) | Used during ideation to refine the project idea and SDG target mapping. |

## AI and ML inside the product

| Tool / API | Type | What it does in MicroTrust AI |
|---|---|---|
| PaddleOCR | Open-source library, self-hosted | Reads handwritten Halkhata ledger photos (Bangla + English) and the supporting documents new applicants upload (supplier quotations, equipment price estimates, rental agreements, training certificates) so amounts can be compared with what the applicant said |
| Tesseract OCR (`ben` + `eng`) | Open-source library, self-hosted | Backup OCR engine for printed text: receipts, quotations and agreements |
| OpenCV | Open-source library | Image clean-up before OCR: deskew, contrast, blur check; perceptual hash to spot near-duplicate document photos |
| scikit-learn, pandas | Open-source libraries | Credit-assessment model, feature calculation, early-warning risk rules |
| LLM API (OpenAI GPT or Google Gemini; final choice in build phase) | External API | (1) Words the borrower assistant's answers in Bangla/English from the borrower's own account data. (2) New Applicant Assessment: phrases the next interview question and its business-specific follow-ups, reads free-text answers (skills, customers, plan) into structured fields, and drafts the plain-language summary of the business-plan analysis. All numbers, scenarios, risks and the final status come from deterministic code, never from the LLM, and it never approves or rejects a loan. Called only for free-form text, with daily limits. |

## External APIs and services

| Service | Type | What it does in MicroTrust AI |
|---|---|---|
| SMS gateway (SSL Wireless or BulkSMSBD) | External API | Sends repayment reminders and payment receipts to borrowers |
| bKash / Nagad merchant APIs | External API (future) | Imports MFS transaction history and repayments, **only** after formal approval from the provider and borrower consent |
| Email service (SMTP / SendGrid) | External API | Sends reports and alerts to NGO staff |
| Web Crypto API (SHA-256) | Built into the browser | Fingerprints every uploaded file on the device to catch duplicate documents before any paid processing |
| Google Fonts (Hind Siliguri) | External service | Bangla + English web font |


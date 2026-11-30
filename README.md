# VyapaarVoice — Voice-First Business Assistant for Bharat

> **Your Voice. Your Business. Your Accountant.**

VyapaarVoice is a mobile-first, voice-first business management and accounting application designed for small Indian merchants (kirana stores, local retailers, and neighborhood businesses). It turns natural spoken commands into structured sales, expenses, customer credit (*udhaar*), repayments, inventory updates, and instant business insights — **with zero external API keys, zero `.env` setup, and full local persistence**.

---

## 1. Problem Statement

Small Indian merchants often avoid traditional accounting software because of:
- Language barriers and English-heavy interfaces
- Slow manual data entry during busy store hours
- Limited digital literacy and complex ERP workflows
- Difficulty tracking scattered *udhaar* (customer credit), stock levels, and daily cash flow

## 2. Product Vision

VyapaarVoice feels like a trusted personal *munim* (accountant) in your pocket:
- **Speak naturally** in English, Hinglish/Hindi, or Kanglish/Kannada (with translated UI in English, Hindi, Kannada, Tamil, and Telugu).
- **Review before saving**: every mutating financial command creates a structured preview and asks for spoken or tap-based confirmation before touching the ledger.
- **Ask questions anytime**: check customer balances, daily sales, weekly profit, or remaining stock without manual filtering.

---

## 3. Working Functionality vs. Simulated / Scoped Limitations

To maintain full transparency for hackathon evaluation:

| Capability | Status | Implementation Details |
| :--- | :--- | :--- |
| **Persistent Accounting & SQLite** | **Real & End-to-End** | SQLite (`better-sqlite3`, WAL mode) with integer **paise** storage, atomic transactions, inventory movements, and audit logs persisted in a Docker volume (`/app/data`). |
| **Voice Recognition (STT)** | **Real Browser Web Speech API** | Uses `SpeechRecognition` / `webkitSpeechRecognition` directly in the browser. Never faked or mocked. Gracefully falls back to editable text input when unsupported or blocked. |
| **Spoken Responses (TTS)** | **Real Browser Speech Synthesis** | Uses `window.speechSynthesis` with Indian locales (`en-IN`, `hi-IN`, `kn-IN`, `ta-IN`, `te-IN`). |
| **Intent & Entity Engine** | **Real Deterministic NLP** | Rule-based parser in TypeScript supporting English, Hinglish/Hindi, and Kanglish/Kannada business phrases, Indian comma formats, and spoken numbers — zero LLM or API key required. |
| **WhatsApp Payment Reminders** | **Prepared `wa.me` Link (No Auto-Send)** | Generates a message preview and `https://wa.me/91...` link, requiring explicit user confirmation before opening WhatsApp. |
| **Authentication** | **Intentionally Omitted (Prototype)** | Single-merchant hackathon prototype so judges can test immediately. See *Known Limitations* for production requirements. |

---

## 4. Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                  React + TypeScript + Tailwind                 │
│  Onboarding • Dashboard (Recharts) • Voice Assistant (Web STT) │
│  Transactions • Customer Ledger • Inventory • Reports • Settings│
└───────────────────────────────┬────────────────────────────────┘
                                │ REST JSON (/api/*)
┌───────────────────────────────▼────────────────────────────────┐
│                  Node.js + Express Server (:3000)              │
│  Zod Validation • Deterministic Voice Engine • Analytics       │
│  Idempotency Guard • Atomic Transactions • Audit History       │
└───────────────────────────────┬────────────────────────────────┘
                                │ better-sqlite3 (WAL)
┌───────────────────────────────▼────────────────────────────────┐
│        SQLite Database (/app/data/vyapaarvoice.db)             │
│  business_settings • customers • products • transactions       │
│  inventory_movements • transaction_audit_history               │
└────────────────────────────────────────────────────────────────┘
```

### Financial Integrity Rules
- All monetary values are stored in **integer paise** (`₹1 = 100 paise`) to eliminate floating-point drift.
- **Customer balances** are derived strictly as `SUM(credit_sale) - SUM(repayment)` for active records.
- **Customer repayments** are counted as cash inflow, **never** as new sales.
- **Unpaid credit sales** are counted as sales, **never** as cash received.
- **Estimated gross profit** is displayed **only** when sales include products with known purchase costs (minimum 30% costed coverage); amount-only sales return `Unavailable` rather than fabricating margins.
- **Inventory** only updates automatically when a confirmed transaction specifies both a recognized product and an explicit quantity.
- **Soft deletion** reverses stock movements, validates customer balance invariants, and records an audit entry.

---

## 5. Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts
- **Backend:** Node.js, Express, Zod, `better-sqlite3`
- **Voice:** Browser Web Speech API (`SpeechRecognition`) + Speech Synthesis API (`speechSynthesis`) + Deterministic Rule-Based NLP
- **Testing:** Vitest, Supertest
- **Containerization:** Multi-stage Dockerfile + Docker Compose

---

## 6. Quick Start with Docker (Recommended)

No `.env` file or API keys are needed. From the repository root:

```bash
docker compose up --build
```

Then open **http://localhost:3000** in Chrome or Edge.

- Data persists across container restarts via the named Docker volume `vyapaarvoice_data` mounted at `/app/data`.
- A container healthcheck polls `GET /api/health`.

To stop:

```bash
docker compose down
```

---

## 7. Local Development Setup

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

- Frontend dev server: `http://localhost:5173` (proxies `/api` to `:3000`)
- Backend API server: `http://localhost:3000`

Production build & run locally:

```bash
npm run build
npm start
```

Optional environment variables are documented in `.env.example`, though none are required to run.

---

## 8. Supported Voice Commands

VyapaarVoice uses deterministic pattern matching rather than unconstrained generative AI. Supported patterns include:

### Recording Transactions (Require Confirmation)
- **Cash / UPI Sales:**
  - `"Sold groceries worth 500 rupees in cash"`
  - `"Sold 5 kg rice for 325 rupees via UPI"`
  - `"Aaj 500 rupaye ki sale hui"` / `"आज 500 रुपये की बिक्री हुई"`
  - `"Ivattu 500 rupayi sale aaytu"` / `"ಇವತ್ತು 500 ರೂಪಾಯಿ ಸೇಲ್ ಆಯ್ತು"`
- **Credit Sales (*Udhaar*):**
  - `"Ramesh took groceries worth 450 rupees on credit"`
  - `"रमेश ने 450 रुपये का सामान उधार लिया"`
- **Customer Repayments:**
  - `"Ramesh paid back 200 rupees today"`
  - `"Ramesh ne 200 rupaye wapas diye"` / `"रमेश ने 200 रुपये वापस दिए"`
  - `"ರಮೇಶ್ 200 ರೂಪಾಯಿ ವಾಪಸ್ ಕೊಟ್ಟರು"`
- **Expenses:**
  - `"Paid 300 rupees for electricity"`
  - `"Paid 1500 rupees for shop rent"`
- **Inventory Purchases:**
  - `"Bought 20 kilos of rice for 1200 rupees"`

### Queries & Reminders (Instant Response)
- `"How much does Ramesh owe me?"` / `"ರಮೇಶ್ ಎಷ್ಟು ಬಾಕಿ ಕೊಡಬೇಕು"`
- `"How much money do customers owe me?"`
- `"What were my sales today?"`
- `"What were my expenses today?"`
- `"What was my profit this week?"`
- `"How much rice is left?"`
- `"Send payment reminder to Ramesh"`

### Confirmation & Cancellation
- **Confirm:** `"Yes"`, `"Confirm"`, `"Save"`, `"Haan"`, `"हाँ"`, `"ಹೌದು"`
- **Cancel:** `"No"`, `"Cancel"`, `"Nahi"`, `"नहीं"`, `"ಬೇಡ"`

---

## 9. Browser & Microphone Requirements

- **Recommended Browsers:** Google Chrome or Microsoft Edge (desktop or Android) for Web Speech API support.
- **Secure Context:** Browser microphone permissions generally require `http://localhost` or `https://`. Opening via a non-localhost HTTP IP address may cause browsers to block microphone access.
- **Connectivity:** In Chromium browsers, `SpeechRecognition` routes audio to the browser vendor's speech service and may require an active internet connection.
- **Fallback:** Every browser — including Firefox, Safari, or offline environments — can use the **editable text command input** and clickable **example commands** on the Voice Assistant screen; intent parsing and SQLite storage run 100% locally.

---

## 10. Demo Walkthrough (Sri Lakshmi General Store)

1. Open **http://localhost:3000**.
2. On the **Onboarding** screen, keep *Sri Lakshmi General Store* (or customize name/language) and click **Explore with Demo Store**.
3. Inspect the **Dashboard**: view today's sales, expenses, outstanding customer credit, net cash flow, 7-day Recharts graph, low-stock alerts (*Sugar*, *Tea Powder*), and pending customers (*Ramesh*, *Suresh*, *Priya*, *Manjunath*).
4. Open **Voice** and test:
   - `"Ramesh took groceries worth 450 rupees on credit"` → Review preview → Confirm.
   - `"Ramesh paid back 200 rupees today"` → Confirm → Check Ramesh's balance increased by net ₹250.
   - `"Bought 20 kilos of rice for 1200 rupees"` → Confirm → Verify Rice stock increased by 20 kg in **Inventory**.
   - `"How much does Ramesh owe me?"` → Instant spoken & text reply with real balance.
5. Visit **Customers** → open Ramesh's ledger → click **Remind** to preview the WhatsApp `wa.me` reminder before opening.
6. Visit **Transactions** to search, filter, edit, soft-delete, or export CSV; visit **Reports** for date-range analytics.

---

## 11. Testing Instructions

```bash
# Type-check both frontend and backend
npm run typecheck

# Run unit + API integration tests (Vitest + Supertest)
npm test

# Production build check
npm run build
```

---

## 12. Known Limitations & Roadmap

### Known Limitations
- **Prototype Security Scope:** Designed as a single-merchant hackathon prototype without login. Production deployment requires user authentication, role-based access control, HTTPS/TLS termination, per-tenant isolation, and formal security auditing.
- **Language Coverage:** English, Hindi (Latin & Devanagari), and Kannada (Latin & Kannada script) have rich voice command dictionaries. Tamil and Telugu provide translated UI labels and TTS locale support (`ta-IN`, `te-IN`), with partial mixed-English voice command parsing.
- **Browser STT Dependency:** Speech-to-text accuracy depends on the user's browser and microphone hardware.

### Future Roadmap
- On-device Whisper/Vosk offline STT option for zero-connectivity rural shops
- Expanded Tamil, Telugu, Marathi, Bengali, and Gujarati voice dictionaries
- GST invoice PDF generation & thermal Bluetooth receipt printing
- Multi-user staff access with PIN/OTP authentication
- Automated daily WhatsApp/SMS ledger summary opt-in

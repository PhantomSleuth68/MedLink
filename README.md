# MedLink — Healthcare Handoff Platform

**Tagline:** Making every healthcare handoff count.

MedLink is a hackathon MVP focused on ensuring patient information, discrepancies, pending test results, and follow-up responsibilities are clearly transferred and tracked when care moves between healthcare organisations.

> **Important Scope & Safety Notice:** MedLink is a care-coordination and information-management prototype using **100% fictional demo data**. It is **not** a diagnostic, treatment, or clinical decision-support system, does **not** recommend medication dosages, and does **not** automatically resolve conflicting medical records.

---

## Commands to Run Locally

```bash
npm install
npm run dev
```

To build and preview the production bundle:

```bash
npm run build
npm run preview
```

---

## Environment Variables (Optional)

No environment variables are required to run the full demo MVP. Copy `.env.example` to `.env` only if you want to connect your own server-side AI proxy endpoint.

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_AI_PROXY_URL` | No | Optional backend proxy URL returning validated structured JSON analysis. **Never place raw AI provider API keys in `VITE_*` variables.** When unset or unreachable, MedLink transparently runs in **Simulated Analysis (Demo Mode)**. |
| `VITE_SUPABASE_URL` | No | Optional placeholder for future Supabase persistence (currently persisted in `localStorage`). |
| `VITE_SUPABASE_ANON_KEY` | No | Optional placeholder for future Supabase persistence. |

---

## Demo Accounts & Seeded Scenario

Sign in directly from the landing screen (or switch perspectives anytime via the top-right **Switch Role** menu):

1. **Harborview Community Clinic** — Dr. Elena Vance (Referring Clinic)
2. **St. Mercer General Hospital** — Dr. Marcus Chen (Receiving Hospital)
3. **Maya Rao** — Patient Read-Only Progress View

### Featured Seeded Case: `HO-1042` — Maya Rao (`PT-2026-0418`)

Three synthetic records are pre-loaded:
- **Referral request** (2026-12-22): Losartan 50 mg once daily; Vitamin D dose unspecified; Penicillin allergy (mild rash, unverified).
- **Hospital discharge summary** (2026-12-24): Losartan 25 mg once daily; Vitamin D 1000 IU once daily; one laboratory result pending; NKDA recorded.
- **Community clinic follow-up** (2026-12-26): Losartan still recorded as 50 mg; blood result needs checking, test name and responsible person unspecified.

MedLink's deterministic analyzer flags:
1. **Losartan dosage discrepancy** (50 mg vs. 25 mg) — requires human verification; never auto-resolved.
2. **Missing Vitamin D dose** in the referral request.
3. **Pending laboratory result** lacking an attached report.
4. **Missing test name and responsible person** (`Unassigned` / `Not specified`).
5. **Absence of a confirmed follow-up appointment**.
6. **Inconsistent allergy record** (Penicillin mild rash vs. NKDA).

---

## Features Implemented vs. Simulated

### Genuinely Implemented (Interactive & Persistent)
- Complete 6-page healthcare SaaS workflow: Login/Org selection, Organisation Dashboard, Create Handoff, Handoff Detail & Analysis Workbench, Global Outstanding Tasks, and Patient-Facing Handoff Progress.
- Full `localStorage` persistence with one-click **Reset Demo Data**.
- Search, status filtering, direction filtering (`All` / `Incoming` / `Outgoing`), and flagged-issues filtering.
- Multi-section handoff creation with validation, real text file upload (`.txt`, `.md`, `.csv`, `.json`), attachment metadata capture for binary files, consent toggles, and mandatory human approval gate before sending.
- Interactive **workflow status tracking** (`Draft` → `Sent` → `Acknowledged` → `Awaiting information` → `Under review` → `Completed`).
- Acknowledgement, clarification request workflow (auto-switches status to `Awaiting information` and optionally creates a linked task), internal vs. patient-safe comments, and clinician verification logging.
- Global and per-handoff **task management** (strictly rendering `Unassigned` and `Not specified` when unknown) with automatic chronological activity log updates.
- Patient-facing progress view that filters out internal organisational comments and clinician-only notes, plus interactive consent/sharing preference toggles.
- Summary export to `.txt`.
- Dynamic rule-based **discrepancy detection** on newly created handoffs and newly added source notes (try the **Load Sample Conflict Scenario** button in Create Handoff!).

### Simulated (Not Production Integrations)
- **AI Analysis:** Runs locally via a deterministic rule-based pattern analyzer clearly labelled **Simulated Analysis (Demo Mode)**. It is ready to integrate with a server-side structured-output AI proxy via `VITE_AI_PROXY_URL` without exposing API keys.
- **Authentication & Backend:** Demo role selection and `localStorage` state instead of production auth/Supabase backend.
- **PDF/Image OCR:** Binary files (`.pdf`, images) record attachment metadata and invite pasted text notes for analysis; client-side text files are parsed directly.
- **Notifications & Regulatory Compliance:** In-app toast notifications only; no email/SMS dispatch, no audit-grade server immutability, and no HIPAA/GDPR/SOC 2 certification claimed.

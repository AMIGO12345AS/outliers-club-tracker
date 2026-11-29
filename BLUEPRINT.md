# Outliers Club Tracker — Enterprise Architecture & Workflow Blueprint

This blueprint is the source of truth for hardening `outliers-club-tracker` into a production-ready, zero-error system. Every schema change, service method, API handler, and UI flow must obey the invariants below.

---

## 1. Core Architectural Principles

1. **Strict Layer Separation**
   - `db/` — Drizzle SQLite/D1 schema (`schema.ts`) and forward-only SQL migrations (`drizzle/*.sql`).
   - `lib/domain/` — Pure, deterministic business rules, date math (IST canonical), state-machine guards, streak/XP metrics, and cohort/business analytics. Zero I/O.
   - `lib/auth/` — Pluggable `AuthProvider` adapter boundary (current: gateway/dev header adapter; future: Better Auth / Google OAuth / Magic Link with signed sessions).
   - `lib/billing/` — Pluggable `BillingProvider` adapter boundary (current: manual payment & verification ledger; future: Stripe Checkout + Webhook reconciliation).
   - `lib/tracker/` — Transactional application service (`service.mjs` / TypeScript modules) enforcing RBAC, input validation, optimistic concurrency, and audit logging.
   - `app/api/` — Thin HTTP transport layer: origin/CSRF validation, payload limits, error-to-HTTP mapping, `Cache-Control: private, no-store`.
   - `app/` — Crash-safe React UI wired to all workflows.

2. **Pluggable 3rd-Party Boundaries (Built Now, Connected Last)**
   - **Auth**: App code never reads raw provider headers directly. Everything goes through `resolveIdentity(request, env)` returning `{ userId, email, fullName, provider } | null`.
   - **Billing**: Payment verification and membership activation live in one idempotent service path (`verifyPayment`), so manual staff verification today and Stripe webhooks tomorrow execute the exact same state transitions.

---

## 2. Role-Based Access Control (RBAC)

| Capability | Founder | Developer | Community Manager | Member |
| --- | :---: | :---: | :---: | :---: |
| Programme, Weeks, Days, Tasks, Blueprints, Prep CRUD | Yes | Yes | Yes | Read (Published & Unlocked only) |
| Cohorts CRUD & Cohort-Scoped Early Unlocks | Yes | Yes | Yes | Own Cohort (Read) |
| Events CRUD | Yes | Yes | Yes | Own Cohort (Read) |
| Member Directory, Invite, Edit, Cohort Transfer, Follow-ups | Yes | Yes | Yes | Own Profile Only |
| Activity Completions & Leaderboard Opt-in | No | No | No | Own Only (Active membership) |
| Finance Ledger (Record, Edit Pending, Verify, Reject, Refund) | Yes | Yes | No | No |
| Programme Pricing Config | Yes | Yes | No | No |
| XP Config | Yes | Yes | Yes | No |
| Staff Invites & Account Enable/Disable | Yes | No | No | No |
| Audit Log (Scoped by Role) | All | Ops + Finance | Ops | Own Personal Only |

---

## 3. Domain State Machines & Invariants

### A. Membership Lifecycle
Statuses:
- `Pending payment` — Invited member awaiting verified initial payment.
- `Active programme` — Active during the 28-day cohort window (`expiry = scheduled(cohort, 28)`).
- `Programme completed` — Automatically recognized when `status === "Active programme"` and `today > expiry` (or transitioned cleanly in service/reporting), making the member eligible for 30-day continuation conversion tracking.
- `Active continuation` — Active post-programme subscription; requires non-null `expiry`.
- `Cancelled` — Terminated membership (cannot be silently activated by a renewal without explicit reactivation).

**Eligibility rule (`active(member, today)`):**
- `enabled === 1` AND
- `status` in `["Active programme", "Active continuation", "Programme completed"]` AND
- `expiry === null || expiry >= today` (for `Active programme` / `Active continuation`) OR `status === "Programme completed"` with `expiry >= today`.

### B. Payment & Refund Lifecycle
Statuses: `Pending` → `Verified` | `Rejected`.
- **Unique Reference Invariant**: `payments.reference` is normalized to trimmed uppercase and enforced unique among **non-rejected** payments (`UNIQUE INDEX ... WHERE status != 'Rejected'`). If a staff member mistypes an amount/method and rejects a `Pending` payment, the real UTR can be re-recorded cleanly—AND `Pending` payments can also be edited directly before review.
- **Verification Side Effects (Atomic Transaction)**:
  - `Initial programme`: Allowed only when member is `Pending payment`. Sets `status = 'Active programme'`, `expiry = scheduled(cohort, 28)`, logs `membership_changes`.
  - `Continuation renewal`: Allowed only when member is NOT `Cancelled` and NOT `Pending payment`. Sets `status = 'Active continuation'`, `expiry = addDays(max(member.expiry || pay.date, pay.date), 30)`, logs `membership_changes`.
  - `Refund`: Optionally links `refund_of` to a `Verified` non-refund payment (and cannot exceed original amount). Optionally transitions member to `Cancelled` when `cancelMembership: true` is passed.
  - `Other`: Ledger-only, no membership mutation.

### C. Schedule, Cohort-Scoped Unlocks & Streaks
- **Day Release Date**: `scheduled(cohort, day) = addDays(cohort.start, day - 1 + (day > 18 ? cohort.pause : 0))` where `pause ∈ {0, 1, 2}`.
- **Cohort-Scoped Early Unlocks**: Stored per `(cohort_id, day_number)` in `cohort_unlocks`, never globally across all cohorts.
- **Streak Calculation**:
  - Iterate days with `date <= today`.
  - If a day has **0 mandatory published tasks**, it is a **neutral/rest day** (does not increment streak, does NOT reset streak).
  - If a day has **≥ 1 mandatory published task**:
    - All completed on time (`ontime === 1`) → `streak++`, `longest = max(longest, streak)`.
    - Otherwise, if `date < today` → `streak = 0`.
- **Day Completion**: A day is `complete` if it has ≥ 1 mandatory published task and all are completed.

### D. Optimistic Concurrency & Error Semantics
- Every mutable entity tracks an explicit integer `version` (or resource version validated cleanly before write).
- Authorization failures ALWAYS return `403 Forbidden` (never misclassified as `409 Conflict`).
- Missing records ALWAYS return `404 Not Found`.
- Validation errors ALWAYS return `400 Bad Request` with field-specific messages.
- Version mismatches / duplicate unique keys ALWAYS return `409 Conflict`.

---

## 4. Phased Execution Plan

1. **Phase 1 — Blueprint & Git Baseline**: Lock `BLUEPRINT.md`, initialize Git baseline commit.
2. **Phase 2 — Schema & Migration Hardening**: Add `drizzle/0002_enterprise_hardening.sql` (cohort-scoped unlocks, blueprints & prep tables, partial unique payment reference index, `refund_of`, performance indexes) and sync `db/schema.ts`.
3. **Phase 3 — Domain Rules & Service Layer Overhaul**: Fix all logic bugs (streaks, auto programme completion, cohort-scoped unlocks, payment/refund validation, optimistic concurrency error separation, `identify()` read-path optimization) and implement complete CRUD (Blueprints, Prep, Events edit/delete, Cohorts edit/delete, Members edit/transfer/delete-unclaimed, Tasks edit/delete/`customXP`, Week objectives & Day titles, Pending payment edit).
4. **Phase 4 — Exhaustive Automated Test Suite**: Unit + integration tests covering every role, edge case, concurrency race, refund, empty-day streak, cohort unlock isolation, and report accuracy.
5. **Phase 5 — API Hardening & Auth/Billing Adapter Boundaries**: Proxy-safe CSRF/Origin checks, pluggable `lib/auth/` and `lib/billing/` adapters.
6. **Phase 6 — Frontend Hardening & Full CRUD UI**: Fix all null-safety crashes, sync server `today`, wire all new CRUD editors/actions cleanly.
7. **Phase 7 — Final Verification Gate**: Full test suite, TypeScript strict check, lint, and production build.
8. **Phase 8 (Post-Core)**: Connect production Auth provider and Stripe Checkout/Webhooks through the pre-built adapters.

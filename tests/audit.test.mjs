import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function read(rel) {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

test("Blueprint & UI reachability: every backend mutation action is wired in the UI", () => {
  const service = read("lib/tracker/service.mjs");
  const ui = [
    read("app/forms.jsx"),
    read("app/views.jsx"),
    read("app/workspace.jsx"),
    read("app/phone.jsx"),
  ].join("\n");

  const backendActions = [...service.matchAll(/case "([a-z_]+)":/g)].map(
    (m) => m[1],
  );
  assert.ok(backendActions.length >= 23, "Expected >= 23 backend actions");

  const missingInUi = backendActions.filter(
    (action) => !ui.includes(`action: "${action}"`),
  );
  assert.deepEqual(
    missingInUi,
    [],
    `Unreachable backend actions in UI: ${missingInUi.join(", ")}`,
  );
});

test("Optimistic concurrency: workspace.jsx forwards version keys for all guarded resources", () => {
  const workspace = read("app/workspace.jsx");
  for (const key of [
    '"settings:programme"',
    '"settings:config"',
    '"profile:"',
    '"completion:"',
    '"person:"',
    '"cohort:"',
    '"task"',
    '"payment"',
    '"cohort"',
    '"event"',
  ]) {
    assert.ok(
      workspace.includes(key),
      `workspace.jsx missing version tracking for ${key}`,
    );
  }
});

test("Postgres portability: service.mjs has zero SQLite-only INSERT OR statements and casts all aggregates", () => {
  const service = read("lib/tracker/service.mjs");
  assert.equal(
    /INSERT OR (IGNORE|REPLACE)/i.test(service),
    false,
    "Found SQLite-only INSERT OR statement in service.mjs",
  );
  assert.ok(
    service.includes("Number(memberCount?.n ?? 0)"),
    "delete_cohort must cast COUNT(*) to Number",
  );
  assert.ok(
    service.includes("Number(payCount?.n ?? 0)"),
    "delete_invite must cast COUNT(*) to Number",
  );
  assert.ok(
    service.includes("Number(alreadyRefunded?.total ?? 0)"),
    "refund cap must cast SUM(amount) to Number",
  );
  assert.ok(
    service.includes("Number(currentRow?.v ?? 0)"),
    "guard() must cast MAX(version) to Number",
  );
});

test("Route security audit: all required Next.js routes exist and enforce security invariants", () => {
  const requiredRoutes = [
    "app/page.tsx",
    "app/api/tracker/route.ts",
    "app/api/health/route.ts",
    "app/api/auth/check-invite/route.ts",
    "app/api/auth/signout/route.ts",
    "app/api/dev-auth/route.ts",
    "app/auth/callback/route.ts",
    "middleware.ts",
  ];
  for (const route of requiredRoutes) {
    assert.ok(fs.existsSync(route), `Missing required route: ${route}`);
  }

  // Verify dev-auth returns 404 when DEV_AUTH_BYPASS is disabled
  const devAuth = read("app/api/dev-auth/route.ts");
  assert.ok(devAuth.includes("if (!isDevAuthEnabled())"));
  assert.ok(devAuth.includes("status: 404"));

  // Verify tracker route enforces origin check, JSON content-type, payload cap, no-store
  const tracker = read("app/api/tracker/route.ts");
  assert.ok(tracker.includes("isAllowedOrigin(req)"));
  assert.ok(tracker.includes("application/json"));
  assert.ok(tracker.includes("MAX_PAYLOAD_BYTES"));
  assert.ok(tracker.includes("private, no-store"));
  assert.ok(tracker.includes("X-Content-Type-Options"));

  // Verify invite gate checks FOUNDER_EMAIL + people table before auth
  const checkInvite = read("app/api/auth/check-invite/route.ts");
  assert.ok(checkInvite.includes("FOUNDER_EMAIL"));
  assert.ok(checkInvite.includes("SELECT enabled FROM people WHERE email=?"));

  // Verify auth callback handles both token_hash OTP and PKCE code
  const callback = read("app/auth/callback/route.ts");
  assert.ok(callback.includes("verifyOtp"));
  assert.ok(callback.includes("exchangeCodeForSession"));

  // Verify Supabase RLS migration locks down all 10 tables
  const rls = read("supabase/migrations/0002_enable_rls_lockdown.sql");
  for (const table of [
    "cohorts",
    "cohort_unlocks",
    "people",
    "task_edits",
    "settings",
    "completions",
    "events",
    "payments",
    "audit",
    "membership_changes",
  ]) {
    assert.ok(rls.includes(table), `RLS migration missing table: ${table}`);
  }
});

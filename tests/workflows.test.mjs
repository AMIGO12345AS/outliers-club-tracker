import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { identify, mutate, snapshot } from "../lib/tracker/service.mjs";
import {
  addDays,
  buildMemberCheckInMessage,
  buildWhatsAppUrl,
  businessReport,
  currentDate,
  effectiveStatus,
  extractPhone,
  memberEngagement,
  mergePhoneInNotes,
  metrics,
  scheduled,
} from "../lib/tracker/rules.mjs";

function database() {
  const raw = new DatabaseSync(":memory:");
  for (const file of fs
    .readdirSync("drizzle")
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    raw.exec(fs.readFileSync("drizzle/" + file, "utf8"));
  }
  return {
    prepare(sql) {
      const stmt = raw.prepare(sql);
      return {
        bind(...args) {
          return {
            first: () => stmt.get(...args),
            all: () => ({ results: stmt.all(...args) }),
            run: () => stmt.run(...args),
          };
        },
      };
    },
    async batch(stmts) {
      raw.exec("BEGIN");
      try {
        for (const s of stmts) s.run();
        raw.exec("COMMIT");
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
  };
}

function harness(today = currentDate()) {
  const db = database();
  const founder = "founder@example.test";
  const login = (email, subject = email) =>
    identify(
      db,
      { userId: subject, email, fullName: email.split("@")[0] },
      founder,
    );
  const see = async (who, date = today) =>
    snapshot(db, await login(who.email), date);
  const act = async (who, body, date = today) =>
    mutate(
      db,
      await login(who.email),
      { versions: (await see(who, date)).versions, ...body },
      date,
    );
  return { db, founder, today, login, see, act };
}

test("four-role account lifecycle, schedule, privacy, payments and stale writes", async () => {
  const { db, founder, today, login, see, act } = harness();
  const f = await login(founder);

  const initialState = await see(f);
  assert.equal(initialState.members.length, 0);
  assert.equal(initialState.payments.length, 0);
  assert.equal(initialState.cohorts.length, 0);
  assert.deepEqual(initialState.tasks, []);
  assert.deepEqual(initialState.weeks, []);

  await assert.rejects(login("unknown@example.test"), /no active invitation/);
  await assert.rejects(identify(db, null, founder), /Sign in/);

  await act(f, { action: "cohort", name: "Pilot", start: today, pause: 2 });
  await act(f, {
    action: "cohort",
    name: "Next",
    start: addDays(today, 5),
    pause: 0,
  });
  const cs = (await see(f)).cohorts;
  const cohort = cs.find((c) => c.name === "Pilot");
  const nextCohort = cs.find((c) => c.name === "Next");
  assert.equal(scheduled(cohort, 19), addDays(today, 20));

  for (const [name, role, c] of [
    ["dev", "developer"],
    ["mgr", "manager"],
    ["one", "member", cohort.id],
    ["two", "member", nextCohort.id],
  ]) {
    await act(f, {
      action: "invite",
      name,
      email: name + "@example.test",
      role,
      cohort: c,
    });
  }

  const dev = await login("dev@example.test");
  const manager = await login("mgr@example.test");
  const member = await login("one@example.test");
  const two = await login("two@example.test");

  const plan = {
    action: "programme",
    name: "Member programme",
    week1: "Start",
    week2: "Practise",
    week3: "Apply",
    week4: "Review",
    objective1: "Build daily momentum",
  };
  await assert.rejects(act(member, plan), /Staff access/);
  await act(manager, plan);
  assert.equal((await see(member)).days.length, 28);
  assert.equal((await see(member)).weeks[0].objective, "Build daily momentum");

  const task = {
    action: "task",
    title: "Workshop",
    type: "Live workshop",
    estimatedTime: "5 min",
    instructions: "Attend workshop",
    dayNumber: 1,
    isMandatory: true,
    status: "Published",
    videoUrl: "",
  };
  await act(manager, task);
  const workshopId = (await see(manager)).tasks[0].id;

  const video = { ...task, title: "Lesson", type: "Video lesson", dayNumber: 2 };
  await assert.rejects(act(manager, video), /video link/);
  await act(manager, { ...video, status: "Draft" });
  const lessonId = (await see(manager)).tasks.find((t) => t.title === "Lesson").id;
  assert.equal((await see(member)).tasks.some((t) => t.id === lessonId), false);
  await act(manager, {
    ...video,
    id: lessonId,
    videoUrl: "https://lessons.example.test/week-one",
  });

  await assert.rejects(
    login(member.email, "different-subject"),
    /no active invitation/,
  );
  await assert.rejects(
    act(manager, { action: "invite", role: "developer" }),
    /Founder access/,
  );
  await assert.rejects(act(manager, { action: "payment" }), /Finance access/);
  await assert.rejects(act(member, { action: "cohort" }), /Staff access/);
  await assert.rejects(
    act(member, { action: "complete", task: workshopId, done: true }),
    /active membership/,
  );

  const pay = {
    action: "payment",
    person: member.id,
    amount: 149900,
    reference: "UPI-ONE",
    date: today,
    category: "Initial programme",
    method: "UPI",
  };
  await act(dev, pay);
  await assert.rejects(
    act(dev, { ...pay, reference: "upi-one" }),
    /already exists/,
  );
  const initial = (await see(dev)).payments[0];
  const verify = { action: "review", id: initial.id, status: "Verified" };
  await act(dev, verify);
  await assert.rejects(act(dev, verify), /already been reviewed/);

  const own = await see(member);
  assert.equal(own.eligible, true);
  assert.equal(own.user.status, "Active programme");
  assert.equal(own.cohorts.length, 1);
  assert.equal(
    own.tasks.find((x) => x.id === lessonId).instructions,
    undefined,
  );
  await assert.rejects(
    act(member, { action: "complete", task: lessonId, done: true }),
    /locked/,
  );
  await act(member, { action: "complete", task: workshopId, done: true });

  await act(member, { action: "profile", alias: "One", opted: true });
  const progressed = await see(member);
  assert.equal(progressed.stats.completed, 1);
  assert.equal(progressed.stats.streak, 1);
  assert.equal(progressed.stats.xp, 10);
  assert.deepEqual(progressed.leaderboard, [{ name: "One", xp: 10, days: 1 }]);
  assert.equal((await see(two)).leaderboard.length, 0);
  for (const key of [
    "payments",
    "audit",
    "access",
    "members",
    "config",
    "history",
  ]) {
    assert.equal(progressed[key], undefined);
  }

  const ms = await see(manager);
  assert.deepEqual(
    ms.members.find((p) => p.id === member.id).completedTasks,
    [workshopId],
  );
  assert.deepEqual(
    ms.members.find((p) => p.id === two.id).completedTasks,
    [],
  );
  assert.equal(ms.config.initial, undefined);
  assert.equal(ms.payments.length, 0);
  assert.equal(
    ms.audit.some((a) => a.action.includes("payment")),
    false,
  );

  // Cohort-scoped early unlock: unlocks day 2 for Pilot ONLY, not Next.
  await act(manager, { action: "unlock", cohort: cohort.id, day: 2, open: true });
  await act(member, { action: "complete", task: lessonId, done: true });
  assert.equal((await see(two)).early[2], undefined);

  const ren = {
    ...pay,
    reference: "UPI-TWO",
    amount: 49900,
    category: "Continuation renewal",
  };
  await act(f, ren);
  const pending = (await see(f)).payments.find(
    (x) => x.reference === "UPI-TWO",
  );
  const stale = (await see(f)).versions;
  await act(f, { action: "review", id: pending.id, status: "Verified" });
  const renewed = await see(member);
  assert.equal(renewed.user.expiry, addDays(own.user.expiry, 30));
  await assert.rejects(
    act(dev, {
      action: "review",
      id: pending.id,
      status: "Verified",
      versions: stale,
    }),
    /already been reviewed/,
  );

  await act(f, {
    action: "event",
    cohort: cohort.id,
    title: "Workshop",
    date: today,
    time: "18:00",
    location: "Club office",
  });
  assert.equal((await see(member)).events.length, 1);
  assert.equal((await see(two)).events.length, 0);

  const update = {
    action: "member",
    person: member.id,
    status: "Active continuation",
    expiry: renewed.user.expiry,
    notes: "Staff only",
    flagged: true,
    contacted: true,
  };
  const ver = (await see(f)).versions;
  await act(manager, update);
  await assert.rejects(
    act(f, { ...update, notes: "stale", versions: ver }),
    /changed/,
  );
  assert.equal(JSON.stringify(await see(member)).includes("Staff only"), false);

  await act(f, { action: "access", person: member.id, enabled: false });
  await assert.rejects(login(member.email), /no active invitation/);
  await act(f, { action: "access", person: member.id, enabled: true });
  assert.equal((await see(member)).stats.xp, 20);

  const report = businessReport(await see(f), today.slice(0, 7));
  assert.equal(report.at(-1).joined, 2);
  assert.equal(report.at(-1).current, 1);
});

test("streak calculation treats days with zero mandatory tasks as neutral rest days", () => {
  const cohort = { id: "c1", name: "C1", start: "2026-10-01", pause: 0 };
  const tasks = [
    { id: "t1", dayNumber: 1, status: "Published", isMandatory: true, xpValue: 10 },
    // Day 2 has only an optional task (0 mandatory tasks)
    { id: "t2", dayNumber: 2, status: "Published", isMandatory: false, xpValue: 5 },
    { id: "t3", dayNumber: 3, status: "Published", isMandatory: true, xpValue: 10 },
  ];
  const records = [
    { task: "t1", day: "2026-10-01", ontime: 1 },
    { task: "t3", day: "2026-10-03", ontime: 1 },
  ];
  const m = metrics(tasks, records, cohort, "2026-10-03");
  assert.equal(m.streak, 2);
  assert.equal(m.longest, 2);
  assert.equal(m.xp, 20);
});

test("automatic programme completion status and 30-day conversion analytics", async () => {
  const startDay = "2026-09-01";
  const { founder, login, see, act } = harness(startDay);
  const f = await login(founder);

  await act(f, { action: "cohort", name: "Sep", start: startDay, pause: 0 }, startDay);
  const cohort = (await see(f, startDay)).cohorts[0];
  await act(
    f,
    { action: "invite", name: "Alice", email: "alice@example.test", role: "member", cohort: cohort.id },
    startDay,
  );
  const alice = await login("alice@example.test");
  await act(
    f,
    {
      action: "payment",
      person: alice.id,
      amount: 149900,
      reference: "SEP-01",
      date: startDay,
      category: "Initial programme",
      method: "UPI",
    },
    startDay,
  );
  const p1 = (await see(f, startDay)).payments[0];
  await act(f, { action: "review", id: p1.id, status: "Verified" }, startDay);

  // After Day 28 (expiry = 2026-09-28), on 2026-10-02 effectiveStatus becomes Programme completed
  const afterExpiry = "2026-10-02";
  const aliceAfter = (await see(alice, afterExpiry)).user;
  assert.equal(aliceAfter.status, "Active programme");
  assert.equal(effectiveStatus(aliceAfter, afterExpiry), "Programme completed");
  assert.equal(aliceAfter.effectiveStatus, "Programme completed");

  // Alice renews within 30 days on 2026-10-05
  const renewDay = "2026-10-05";
  await act(
    f,
    {
      action: "payment",
      person: alice.id,
      amount: 49900,
      reference: "SEP-REN",
      date: renewDay,
      category: "Continuation renewal",
      method: "UPI",
    },
    renewDay,
  );
  const p2 = (await see(f, renewDay)).payments.find((x) => x.reference === "SEP-REN");
  await act(f, { action: "review", id: p2.id, status: "Verified" }, renewDay);

  const rep = businessReport(await see(f, renewDay), "2026-10");
  assert.equal(rep.at(-1).conversion, 100);
});

test("blueprints, prep checklist, day titles, customXP, events, cohorts, and invites full CRUD", async () => {
  const { founder, today, login, see, act } = harness();
  const f = await login(founder);

  await act(f, { action: "cohort", name: "Alpha", start: today, pause: 0 });
  await act(f, { action: "cohort", name: "Beta", start: addDays(today, 7), pause: 0 });
  const cohorts = (await see(f)).cohorts;
  const alpha = cohorts.find((c) => c.name === "Alpha");
  const beta = cohorts.find((c) => c.name === "Beta");

  // Programme + Day title + Task with customXP
  await act(f, {
    action: "programme",
    name: "Core 28",
    week1: "W1",
    week2: "W2",
    week3: "W3",
    week4: "W4",
    objective1: "Obj 1",
  });
  await act(f, { action: "day_title", dayNumber: 1, title: "Orientation Day" });
  assert.equal((await see(f)).days[0].title, "Orientation Day");

  await act(f, {
    action: "task",
    title: "Identity Map",
    type: "Personal blueprint",
    instructions: "Map your goals",
    estimatedTime: "20 min",
    dayNumber: 1,
    isMandatory: true,
    status: "Published",
    videoUrl: "",
    customXP: 45,
  });
  const task = (await see(f)).tasks[0];
  assert.equal(task.xpValue, 45);

  // Blueprint CRUD
  await act(f, {
    action: "blueprint",
    taskId: task.id,
    instructions: "Run this prompt",
    aiPrompt: "Act as my coach...",
  });
  let bp = (await see(f)).blueprints[0];
  assert.equal(bp.taskId, task.id);
  assert.equal(bp.releaseDay, 1);

  await act(f, {
    action: "blueprint",
    id: bp.id,
    taskId: task.id,
    instructions: "Updated instructions",
    aiPrompt: "Updated prompt",
  });
  bp = (await see(f)).blueprints[0];
  assert.equal(bp.aiPrompt, "Updated prompt");

  // Prep CRUD
  await act(f, { action: "prep", text: "Join WhatsApp group" });
  const prepItem = (await see(f)).prep[0];
  assert.equal(prepItem.text, "Join WhatsApp group");
  await act(f, { action: "prep", id: prepItem.id, text: "Join community chat" });
  assert.equal((await see(f)).prep[0].text, "Join community chat");

  // Event create, edit, delete
  await act(f, {
    action: "event",
    cohort: alpha.id,
    title: "Kickoff",
    date: today,
    time: "19:00",
    location: "https://meet.example.test/kickoff",
  });
  const ev = (await see(f)).events[0];
  await act(f, {
    action: "event",
    id: ev.id,
    cohort: alpha.id,
    title: "Kickoff Live",
    date: today,
    time: "20:00",
    location: "https://meet.example.test/kickoff",
  });
  assert.equal((await see(f)).events[0].title, "Kickoff Live");
  await act(f, { action: "delete_event", id: ev.id });
  assert.equal((await see(f)).events.length, 0);

  // Invite + Cohort transfer + Delete cohort guard + Delete unclaimed invite
  await act(f, {
    action: "invite",
    name: "Bob",
    email: "bob@example.test",
    role: "member",
    cohort: alpha.id,
  });
  const bob = (await see(f)).members[0];
  await assert.rejects(
    act(f, { action: "delete_cohort", id: alpha.id }),
    /Reassign or remove all members/,
  );
  // Transfer Bob to Beta
  await act(f, {
    action: "member",
    person: bob.id,
    cohort: beta.id,
    status: "Pending payment",
    expiry: "",
    notes: "Moved to Beta",
    flagged: false,
    contacted: false,
  });
  // Now Alpha can be deleted
  await act(f, { action: "delete_cohort", id: alpha.id });
  assert.equal((await see(f)).cohorts.length, 1);

  // Delete unclaimed invite Bob
  await act(f, { action: "delete_invite", person: bob.id });
  assert.equal((await see(f)).members.length, 0);

  // Delete blueprint, prep, task
  await act(f, { action: "delete_blueprint", id: bp.id });
  assert.equal((await see(f)).blueprints.length, 0);
  await act(f, { action: "delete_prep", id: prepItem.id });
  assert.equal((await see(f)).prep.length, 0);
  await act(f, { action: "delete_task", id: task.id });
  assert.equal((await see(f)).tasks.length, 0);
});

test("payments: edit pending, reuse rejected UTR, refund validation, and externalId idempotency", async () => {
  const { founder, today, login, see, act } = harness();
  const f = await login(founder);

  await act(f, { action: "cohort", name: "C1", start: today, pause: 0 });
  const c1 = (await see(f)).cohorts[0];
  await act(f, {
    action: "invite",
    name: "Sam",
    email: "sam@example.test",
    role: "member",
    cohort: c1.id,
  });
  const sam = (await see(f)).members[0];

  // Record pending payment with typo in amount
  await act(f, {
    action: "payment",
    person: sam.id,
    amount: 149000,
    reference: "UTR-999",
    date: today,
    category: "Initial programme",
    method: "UPI",
    externalId: "pi_test_123",
  });
  // Duplicate externalId blocked
  await assert.rejects(
    act(f, {
      action: "payment",
      person: sam.id,
      amount: 149900,
      reference: "UTR-1000",
      date: today,
      category: "Initial programme",
      method: "UPI",
      externalId: "pi_test_123",
    }),
    /external payment/,
  );

  // Edit pending payment
  const p = (await see(f)).payments[0];
  await act(f, {
    action: "edit_payment",
    id: p.id,
    amount: 149900,
    reference: "UTR-999",
    date: today,
    category: "Initial programme",
    method: "Bank transfer",
  });
  assert.equal((await see(f)).payments[0].amount, 149900);
  assert.equal((await see(f)).payments[0].method, "Bank transfer");

  // Reject it, then reuse the exact same UTR reference
  await act(f, { action: "review", id: p.id, status: "Rejected" });
  await act(f, {
    action: "payment",
    person: sam.id,
    amount: 149900,
    reference: "UTR-999",
    date: today,
    category: "Initial programme",
    method: "UPI",
  });
  const p2 = (await see(f)).payments.find((x) => x.status === "Pending");
  await act(f, { action: "review", id: p2.id, status: "Verified" });
  assert.equal((await see(f)).members[0].status, "Active programme");

  // Refund exceeding original amount is blocked
  await assert.rejects(
    act(f, {
      action: "payment",
      person: sam.id,
      amount: 200000,
      reference: "REF-1",
      date: today,
      category: "Refund",
      method: "UPI",
      refundOf: p2.id,
    }),
    /exceeds original payment/,
  );

  // Valid refund with cancelMembership: true cancels Sam
  await act(f, {
    action: "payment",
    person: sam.id,
    amount: 149900,
    reference: "REF-1",
    date: today,
    category: "Refund",
    method: "UPI",
    refundOf: p2.id,
  });
  const refPay = (await see(f)).payments.find((x) => x.reference === "REF-1");
  await act(f, {
    action: "review",
    id: refPay.id,
    status: "Verified",
    cancelMembership: true,
  });
  assert.equal((await see(f)).members[0].status, "Cancelled");

  // Cancelled member cannot be renewed without reactivation
  await act(f, {
    action: "payment",
    person: sam.id,
    amount: 49900,
    reference: "REN-BLOCKED",
    date: today,
    category: "Continuation renewal",
    method: "UPI",
  });
  const blockedRen = (await see(f)).payments.find(
    (x) => x.reference === "REN-BLOCKED",
  );
  await assert.rejects(
    act(f, { action: "review", id: blockedRen.id, status: "Verified" }),
    /requires an active or completed/,
  );
});

test("member engagement health, phone extraction, and personalized WhatsApp links", () => {
  assert.equal(extractPhone("Phone: +91 6282472050 · WhatsApp: Yes"), "916282472050");
  assert.equal(extractPhone("Phone: 8714554736"), "918714554736");
  assert.equal(extractPhone("WhatsApp: No · Outliers"), null);

  const cohort = { id: "c1", name: "December", start: "2026-12-01", pause: 0 };
  const today = "2026-12-15";

  const onTrack = {
    name: "Edwin G Binoy",
    status: "Active programme",
    enabled: 1,
    expiry: "2026-12-30",
    notes: "Phone: +91 6282472050",
    stats: { completed: 12, streak: 5, longest: 6, xp: 140, rate: 85, percent: 40, last: "2026-12-15" },
  };
  assert.equal(memberEngagement(onTrack, cohort, today, 30).health, "On track");
  const onTrackMsg = buildMemberCheckInMessage(onTrack, cohort, today, 30);
  assert.match(onTrackMsg, /Edwin/);
  assert.match(onTrackMsg, /5-day streak/);
  const waUrl = buildWhatsAppUrl(onTrack.notes, onTrackMsg);
  assert.ok(waUrl.startsWith("https://wa.me/916282472050?text="));

  const atRisk = {
    name: "Salman",
    status: "Active programme",
    enabled: 1,
    expiry: "2026-12-30",
    notes: "Phone: +91 7736160446",
    stats: { completed: 4, streak: 0, longest: 3, xp: 40, rate: 30, percent: 13, last: "2026-12-10" },
  };
  const atRiskEng = memberEngagement(atRisk, cohort, today, 30);
  assert.equal(atRiskEng.health, "At risk");
  assert.equal(atRiskEng.daysInactive, 5);
  assert.match(buildMemberCheckInMessage(atRisk, cohort, today, 30), /5 days since your last check-in/);

  const notStarted = {
    name: "Neeraj Krishna",
    status: "Active continuation",
    enabled: 1,
    expiry: "2026-12-30",
    notes: "WhatsApp: No · Outliers",
    stats: { completed: 0, streak: 0, longest: 0, xp: 0, rate: 0, percent: 0, last: null },
  };
  assert.equal(memberEngagement(notStarted, cohort, "2026-12-01", 30).health, "Not started");
  assert.equal(buildWhatsAppUrl(notStarted.notes, "hi"), null);

  const merged = mergePhoneInNotes("WhatsApp: No · Outliers", "9876543210");
  assert.equal(merged, "Phone: +91 9876543210 · WhatsApp: No · Outliers");
  assert.equal(extractPhone(merged), "919876543210");
});

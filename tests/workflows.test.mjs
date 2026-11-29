import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { identify, mutate, snapshot } from "../lib/tracker/service.mjs";
import {
  addDays,
  businessReport,
  currentDate,
  scheduled,
} from "../lib/tracker/rules.mjs";

function database() {
  const raw = new DatabaseSync(":memory:");
  for (const file of fs
    .readdirSync("drizzle")
    .filter((x) => x.endsWith(".sql"))
    .sort())
    raw.exec(fs.readFileSync("drizzle/" + file, "utf8"));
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
test("four-role account lifecycle, schedule, privacy, payments and stale writes", async () => {
  const db = database(),
    founder = "founder@example.test",
    today = currentDate();
  const login = (name, subject = name) =>
    identify(
      db,
      { userId: subject, email: name, fullName: name.split("@")[0] },
      founder,
    );
  const f = await login(founder);
  const see = async (who) => snapshot(db, await login(who.email), today);
  const act = async (who, b) =>
    mutate(
      db,
      await login(who.email),
      { versions: (await see(who)).versions, ...b },
      today,
    );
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
  const cs = (await see(f)).cohorts,
    cohort = cs.find((c) => c.name === "Pilot");
  assert.equal(scheduled(cohort, 19), addDays(today, 20));
  for (const [name, role, c] of [
    ["dev", "developer"],
    ["mgr", "manager"],
    ["one", "member", cohort.id],
    ["two", "member", cs[0].id],
  ]) {
    await act(f, {
      action: "invite",
      name,
      email: name + "@example.test",
      role,
      cohort: c,
    });
  }
  const dev = await login("dev@example.test"),
    manager = await login("mgr@example.test"),
    member = await login("one@example.test"),
    two = await login("two@example.test");
  const plan = { action:"programme", name:"Member programme", week1:"Start",week2:"Practise",week3:"Apply",week4:"Review" };
  await assert.rejects(act(member,plan), /Staff access/);
  await act(manager,plan);
  assert.equal((await see(member)).days.length,28);
  const task = { action:"task", title:"Workshop", type:"Live workshop",estimatedTime:"5 min",instructions:"Attend workshop", dayNumber:1,isMandatory:true,status:"Published",videoUrl:"" };
  await act(manager, task);
  const workshopId = (await see(manager)).tasks[0].id;
  const video = {...task,title:"Lesson",type:"Video lesson",dayNumber:2};
  await assert.rejects(act(manager,video), /video link/);
  await act(manager,{...video,status:"Draft"});
  const lessonId = (await see(manager)).tasks.find(t=>t.title==="Lesson").id;
  assert.equal((await see(member)).tasks.some(t=>t.id===lessonId),false);
  await act(manager,{...video,id:lessonId,videoUrl:"https://lessons.example.test/week-one"});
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
  const initial = (await see(dev)).payments[0],
    verify = { action: "review", id: initial.id, status: "Verified" };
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
  ])
    assert.equal(progressed[key], undefined);
  const ms = await see(manager);
  assert.deepEqual(ms.members.find(p=>p.id===member.id).completedTasks,[workshopId]);
  assert.deepEqual(ms.members.find(p=>p.id===two.id).completedTasks,[]);
  assert.equal(ms.config.initial, undefined);
  assert.equal(ms.payments.length, 0);
  assert.equal(
    ms.audit.some((a) => a.action.includes("payment")),
    false,
  );
  await act(manager, { action: "unlock", day: 2, open: true });
  await act(member, { action: "complete", task: lessonId, done: true });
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

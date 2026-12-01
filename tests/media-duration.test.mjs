import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { identify, mutate, snapshot } from "../lib/tracker/service.mjs";
import { currentDate, scheduled } from "../lib/tracker/rules.mjs";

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

test("flexible programme duration (7-90 days) and rich media activity fields", async () => {
  const db = database();
  const today = currentDate();
  const founder = "founder@example.test";
  const login = (email) =>
    identify(
      db,
      { userId: email, email, fullName: email.split("@")[0] },
      founder,
    );
  const see = async (who) => snapshot(db, await login(who.email), today);
  const act = async (who, body) =>
    mutate(
      db,
      await login(who.email),
      { versions: (await see(who)).versions, ...body },
      today,
    );

  const f = await login(founder);

  // Configure a 14-day (2-week) programme
  await act(f, {
    action: "programme",
    name: "Sprint 14",
    totalDays: 14,
    week1: "Launch",
    week2: "Ship",
    objective1: "Validate idea",
    objective2: "Ship MVP",
  });

  const snap = await see(f);
  assert.equal(snap.totalDays, 14);
  assert.equal(snap.days.length, 14);
  assert.equal(snap.weeks.length, 2);
  assert.deepEqual(snap.weeks[1].daysRange, [8, 14]);

  // Day 15 should be rejected for a 14-day programme
  await assert.rejects(
    act(f, {
      action: "task",
      title: "Out of range",
      type: "Live workshop",
      estimatedTime: "10 min",
      instructions: "Should fail",
      dayNumber: 15,
      isMandatory: true,
      status: "Published",
    }),
    /1 to 14/,
  );

  // Non-HTTPS image URL rejected
  await assert.rejects(
    act(f, {
      action: "task",
      title: "Bad image",
      type: "Live workshop",
      estimatedTime: "10 min",
      instructions: "Should fail",
      dayNumber: 1,
      isMandatory: true,
      status: "Published",
      imageUrl: "http://insecure.example.test/cover.png",
    }),
    /image|HTTPS/i,
  );

  // Valid rich media activity (cover image + video + sandboxed HTML embed)
  await act(f, {
    action: "task",
    title: "Rich Media Lesson",
    type: "Video lesson",
    estimatedTime: "15 min",
    instructions: "Watch and interact below",
    dayNumber: 1,
    isMandatory: true,
    status: "Published",
    videoUrl: "https://vimeo.com/76979871",
    imageUrl: "https://cdn.example.test/cover.webp",
    embedHtml: "<section><h3>Checklist</h3><p>Ready</p></section>",
  });

  const saved = (await see(f)).tasks.find((t) => t.title === "Rich Media Lesson");
  assert.equal(saved.imageUrl, "https://cdn.example.test/cover.webp");
  assert.equal(saved.videoUrl, "https://vimeo.com/76979871");
  assert.equal(
    saved.embedHtml,
    "<section><h3>Checklist</h3><p>Ready</p></section>",
  );

  // Cohort member initial payment sets expiry to Day 14 (not Day 28)
  await act(f, { action: "cohort", name: "Sprint Cohort", start: today, pause: 0 });
  const cohort = (await see(f)).cohorts[0];
  await act(f, {
    action: "invite",
    name: "Neha",
    email: "neha@example.test",
    role: "member",
    cohort: cohort.id,
  });
  const neha = await login("neha@example.test");
  await act(f, {
    action: "payment",
    person: neha.id,
    amount: 149900,
    reference: "SPR-01",
    date: today,
    category: "Initial programme",
    method: "UPI",
  });
  const p = (await see(f)).payments[0];
  await act(f, { action: "review", id: p.id, status: "Verified" });
  assert.equal((await see(neha)).user.expiry, scheduled(cohort, 14));
});

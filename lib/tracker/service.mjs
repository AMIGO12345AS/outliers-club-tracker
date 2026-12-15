import {
  active,
  addDays,
  categories,
  currentDate,
  effectiveStatus,
  financeAccess,
  metrics,
  paymentMethods,
  scheduled,
  statuses,
  taskStatuses,
  taskTypes,
} from "./rules.mjs";

const emptyProgramme = {
  name: "",
  totalDays: 28,
  weeks: [],
  days: [],
  tasks: [],
  prep: [],
  blueprints: [],
};

export class Problem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function demand(ok, message, status = 400) {
  if (!ok) throw new Problem(message, status);
}

function str(value, label, max = 140, optional = false) {
  demand(
    typeof value === "string" &&
      value.trim().length <= max &&
      (optional || value.trim().length > 0),
    "Check " + label + ".",
  );
  return value.trim();
}

function one(value, list) {
  demand(list.includes(value), "Choose a valid option.");
  return value;
}

function number(value, min, max) {
  demand(
    Number.isInteger(value) && value >= min && value <= max,
    "Enter a number from " + min + " to " + max + ".",
  );
  return value;
}

function date(value) {
  demand(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !isNaN(Date.parse(value)) &&
      new Date(value).toISOString().startsWith(value),
    "Enter a valid date.",
  );
  return value;
}

function email(value) {
  const e = str(value, "email", 254).toLowerCase();
  demand(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e), "Enter a valid email.");
  return e;
}

function flag(value) {
  demand(typeof value === "boolean", "Invalid selection.");
  return Number(value);
}

const rows = async (stmt) => (await stmt.all()).results;
const statement = (db, sql, ...args) => db.prepare(sql).bind(...args);
const first = (db, sql, ...args) => statement(db, sql, ...args).first();
const list = (db, sql, ...args) => rows(statement(db, sql, ...args));

const privateUser = (p, today) => ({
  id: p.id,
  name: p.name,
  alias: p.alias,
  role: p.role,
  email: p.email,
  cohort: p.cohort,
  status: p.status,
  effectiveStatus: today ? effectiveStatus(p, today) : p.status,
  enabled: p.enabled,
  expiry: p.expiry,
  opted: p.opted,
  joined: p.joined,
});

const defaults = {
  initial: 1499,
  monthly: 499,
  mandatory: 10,
  optional: 10,
  blueprint: 10,
};

export async function identify(db, identity, founderEmail) {
  demand(identity?.userId && identity?.email, "Sign in to continue.", 401);
  const { userId } = identity;
  const address = email(identity.email);

  // Fast read path: avoid writes on every authenticated request.
  const existing = await first(
    db,
    "SELECT * FROM people WHERE subject=?",
    userId,
  );
  if (existing) {
    demand(
      existing.enabled === 1,
      "This account has no active invitation. Ask the club founder to grant access to " +
        address +
        ".",
      403,
    );
    return existing;
  }

  // First-time founder bootstrap if configured email matches.
  if (address === founderEmail?.trim().toLowerCase()) {
    const id = crypto.randomUUID();
    const name = identity.fullName || "Founder";
    await statement(
      db,
      "INSERT INTO people(id,subject,email,role,name,alias,status,joined) VALUES(?,?,?,'founder',?,?,'Staff',?) ON CONFLICT DO NOTHING",
      id,
      userId,
      address,
      name,
      name,
      currentDate(),
    ).run();
  }

  // Claim a pending invitation matching this email.
  await statement(
    db,
    "UPDATE people SET subject=? WHERE email=? AND subject IS NULL AND enabled=1",
    userId,
    address,
  ).run();

  const p = await first(
    db,
    "SELECT * FROM people WHERE subject=? AND enabled=1",
    userId,
  );
  demand(
    p,
    "This account has no active invitation. Ask the club founder to grant access to " +
      address +
      ".",
    403,
  );
  return p;
}

async function loadCohortUnlocks(db, cohortId = null) {
  const unlockRows = cohortId
    ? await list(
        db,
        "SELECT cohort, day_number FROM cohort_unlocks WHERE cohort=?",
        cohortId,
      )
    : await list(db, "SELECT cohort, day_number FROM cohort_unlocks");

  const byCohort = {};
  for (const row of unlockRows) {
    if (!byCohort[row.cohort]) byCohort[row.cohort] = {};
    byCohort[row.cohort][row.day_number] = true;
  }
  return byCohort;
}

async function curriculum(db) {
  const changes = (await list(db, "SELECT data FROM task_edits")).map((r) =>
    JSON.parse(r.data),
  );
  const settingsMap = Object.fromEntries(
    (await list(db, "SELECT * FROM settings")).map((r) => [
      r.id,
      JSON.parse(r.data),
    ]),
  );
  const rawTotalDays = settingsMap.programme?.totalDays;
  const totalDays =
    Number.isInteger(rawTotalDays) && rawTotalDays >= 7 && rawTotalDays <= 90
      ? rawTotalDays
      : settingsMap.programme?.days?.length || 28;
  const programme = {
    ...emptyProgramme,
    ...(settingsMap.programme || {}),
    totalDays,
    weeks: settingsMap.programme?.weeks || [],
    days: settingsMap.programme?.days || [],
    tasks: settingsMap.programme?.tasks || [],
    prep: settingsMap.programme?.prep || [],
    blueprints: settingsMap.programme?.blueprints || [],
  };
  const config = { ...defaults, ...settingsMap.config };
  const merged = new Map(
    [...programme.tasks, ...changes].map((t) => [t.id, t]),
  );
  const tasks = [...merged.values()].map((t) => ({
    ...t,
    status:
      t.type === "Video lesson" && !t.videoUrl && t.status === "Published"
        ? "Draft"
        : t.status,
    xpValue:
      t.customXP ??
      (t.type === "Personal blueprint"
        ? config.blueprint
        : t.isMandatory
          ? config.mandatory
          : config.optional),
  }));
  return { programme, tasks, config };
}

function clampLimit(value, fallback, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) return fallback;
  return Math.min(n, max);
}

export async function snapshot(db, p, today = currentDate(), options = {}) {
  const staff = p.role !== "member";
  const financial = financeAccess(p.role);
  const memberLimit = clampLimit(options.memberLimit, 500, 1000);
  const paymentLimit = clampLimit(options.paymentLimit, 500, 1000);
  const auditLimit = clampLimit(options.auditLimit, 100, 200);

  const allVersions = staff
    ? await list(
        db,
        "SELECT resource,MAX(version) v FROM audit WHERE scope IN ('operations'" +
          (financial ? ",'finance'" : "") +
          (p.role === "founder" ? ",'access'" : "") +
          ") OR resource LIKE 'person:%' GROUP BY resource",
      )
    : [];
  const versions = Object.fromEntries(
    allVersions.map((r) => [r.resource, Number(r.v)]),
  );
  if (!staff) {
    const a = await list(
      db,
      "SELECT resource,MAX(version) v FROM audit WHERE resource=? OR (actor=? AND scope='personal') GROUP BY resource",
      "person:" + p.id,
      p.id,
    );
    for (const r of a) versions[r.resource] = Number(r.v);
  }

  const { programme, tasks, config } = await curriculum(db);
  const cohortUnlocks = await loadCohortUnlocks(db, staff ? null : p.cohort);

  const scopedTasks = staff
    ? tasks
    : tasks.filter((t) => t.status === "Published").map((t) => ({ ...t }));

  const cohorts = await list(
    db,
    staff
      ? "SELECT * FROM cohorts ORDER BY start DESC"
      : "SELECT * FROM cohorts WHERE id=?",
    ...(staff ? [] : [p.cohort]),
  );

  const totalMembersRow = staff
    ? await first(db, "SELECT COUNT(*) AS n FROM people WHERE role='member'")
    : null;
  const people = staff
    ? await list(
        db,
        "SELECT * FROM people WHERE role='member' ORDER BY joined DESC,name LIMIT ?",
        memberLimit,
      )
    : await list(
        db,
        "SELECT id,alias,opted,cohort FROM people WHERE cohort=? AND role='member' AND enabled=1 AND (opted=1 OR id=?)",
        p.cohort,
        p.id,
      );

  const records = await list(
    db,
    staff
      ? "SELECT * FROM completions"
      : "SELECT c.* FROM completions c JOIN people p ON p.id=c.person WHERE p.cohort=? AND p.enabled=1 AND (p.opted=1 OR p.id=?)",
    ...(staff ? [] : [p.cohort, p.id]),
  );

  const byPerson = new Map();
  for (const r of records) {
    if (!byPerson.has(r.person)) byPerson.set(r.person, []);
    byPerson.get(r.person).push(r);
  }

  const stats = new Map();
  for (const person of people) {
    const c = cohorts.find((x) => x.id === person.cohort);
    if (c) {
      stats.set(
        person.id,
        metrics(
          tasks,
          byPerson.get(person.id) || [],
          c,
          today,
          cohortUnlocks[c.id] || {},
          programme.totalDays,
        ),
      );
    }
  }

  const events = await list(
    db,
    staff
      ? "SELECT * FROM events ORDER BY date,time"
      : "SELECT * FROM events WHERE cohort=? ORDER BY date,time",
    ...(staff ? [] : [p.cohort]),
  );

  const result = {
    user: privateUser(p, today),
    today,
    cohorts,
    events,
    versions,
    programmeName: programme.name || "",
    totalDays: programme.totalDays,
    weeks: programme.weeks,
    days: programme.days,
    prep: programme.prep,
    cohortUnlocks,
    early: staff ? {} : cohortUnlocks[p.cohort] || {},
  };

  if (!staff) {
    const own = stats.get(p.id);
    const eligible = active(p, today);
    const open = new Set(
      own?.days.filter((d) => eligible && d.open).map((d) => d.number),
    );
    return {
      ...result,
      stats: own || null,
      eligible,
      completed: (byPerson.get(p.id) || []).map((r) => r.task),
      tasks: scopedTasks.map((t) =>
        open.has(t.dayNumber)
          ? t
          : {
              id: t.id,
              dayNumber: t.dayNumber,
              title: t.title,
              type: t.type,
              isMandatory: t.isMandatory,
              status: t.status,
            },
      ),
      blueprints: programme.blueprints.filter((b) => open.has(b.releaseDay)),
      leaderboard: people
        .filter((x) => x.opted)
        .map((x) => ({
          name: x.alias,
          xp: stats.get(x.id)?.xp || 0,
          days: stats.get(x.id)?.completed || 0,
        }))
        .sort((a, b) => b.xp - a.xp || b.days - a.days),
    };
  }

  const totalPaymentsRow = financial
    ? await first(db, "SELECT COUNT(*) AS n FROM payments")
    : null;
  const payments = financial
    ? await list(
        db,
        "SELECT * FROM payments ORDER BY date DESC,id LIMIT ?",
        paymentLimit,
      )
    : [];
  const audit = await list(
    db,
    "SELECT a.id,a.at,a.action,a.resource,p.name actor FROM audit a JOIN people p ON p.id=a.actor WHERE a.scope IN ('operations'" +
      (financial ? ",'finance'" : "") +
      (p.role === "founder" ? ",'access'" : "") +
      ") ORDER BY a.id DESC LIMIT ?",
    auditLimit,
  );
  const totalMembers = Number(totalMembersRow?.n ?? people.length);
  const totalPayments = Number(totalPaymentsRow?.n ?? payments.length);

  return {
    ...result,
    tasks: scopedTasks,
    blueprints: programme.blueprints,
    config: financial
      ? config
      : {
          mandatory: config.mandatory,
          optional: config.optional,
          blueprint: config.blueprint,
        },
    members: people.map((x) => {
      const st = stats.get(x.id);
      const summary = st
        ? {
            completed: st.completed,
            streak: st.streak,
            longest: st.longest,
            percent: st.percent,
            xp: st.xp,
            rate: st.rate,
            last: st.last,
          }
        : {};
      return {
        ...privateUser(x, today),
        notes: x.notes,
        contact: x.contact,
        flagged: x.flagged,
        claimed: Boolean(x.subject),
        stats: summary,
        completedTasks: (byPerson.get(x.id) || []).map((r) => r.task),
      };
    }),
    access:
      p.role === "founder"
        ? await list(
            db,
            "SELECT id,name,email,role,enabled,subject IS NOT NULL AS claimed FROM people ORDER BY role,name",
          )
        : [],
    history: await list(
      db,
      "SELECT person,day,status,expiry,enabled FROM membership_changes ORDER BY day,id",
    ),
    payments,
    audit,
    meta: {
      totalMembers,
      totalPayments,
      truncated:
        people.length < totalMembers || payments.length < totalPayments,
    },
  };
}

export async function mutate(db, p, b, today = currentDate()) {
  demand(b && typeof b === "object" && !Array.isArray(b), "Invalid request.");
  const staff = p.role !== "member";
  const financial = financeAccess(p.role);
  const sql = (s, ...args) => statement(db, s, ...args);
  const writes = [];
  const guards = [];
  const id = () => crypto.randomUUID();

  const track = (key) =>
    writes.push(
      sql(
        "INSERT INTO membership_changes(person,day,status,expiry,enabled) SELECT id,?,status,expiry,enabled FROM people WHERE id=? AND role='member'",
        today,
        key,
      ),
    );

  const staffOnly = () => demand(staff, "Staff access required.", 403);
  const financeOnly = () => demand(financial, "Finance access required.", 403);

  // Explicit optimistic concurrency guard: checks current resource version and
  // enforces uniqueness via audit(resource, version) without conflating auth
  // errors with version conflicts.
  const guard = async (resource, action, scope = "operations") => {
    const previous = b.versions?.[resource] ?? 0;
    number(previous, 0, Number.MAX_SAFE_INTEGER - 1);
    const currentRow = await first(
      db,
      "SELECT COALESCE(MAX(version), 0) AS v FROM audit WHERE resource=?",
      resource,
    );
    const currentVersion = Number(currentRow?.v ?? 0);
    if (currentVersion !== previous) {
      throw new Problem("This record changed. Refresh and try again.", 409);
    }
    guards.push(
      sql(
        "INSERT INTO audit(at,actor,action,resource,version,scope) VALUES(?,?,?,?,?,?)",
        new Date().toISOString(),
        p.id,
        action,
        resource,
        previous + 1,
        scope,
      ),
    );
  };

  const person = async (personId = b.person) => {
    const x = await first(
      db,
      "SELECT * FROM people WHERE id=? AND role='member'",
      str(personId, "member"),
    );
    demand(x, "Member unavailable.", 404);
    return x;
  };

  const cohort = async (key) => {
    const x = await first(
      db,
      "SELECT * FROM cohorts WHERE id=?",
      str(key, "cohort"),
    );
    demand(x, "Cohort unavailable.", 404);
    return x;
  };

  const pr = (x, action, scope) => guard("person:" + x.id, action, scope);

  switch (b.action) {
    case "invite": {
      staffOnly();
      const role = one(b.role, ["member", "manager", "developer"]);
      demand(
        role === "member" || p.role === "founder",
        "Founder access required.",
        403,
      );
      const name = str(b.name, "name");
      const address = email(b.email);
      const notes = str(b.notes ?? "", "notes", 3000, true);
      const c = role === "member" ? await cohort(b.cohort) : null;
      const key = id();
      await guard(
        "person:" + key,
        "Invited " + name,
        role === "member" ? "operations" : "access",
      );
      writes.push(
        sql(
          "INSERT INTO people(id,email,name,alias,role,cohort,status,joined,notes) VALUES(?,?,?,?,?,?,?,?,?)",
          key,
          address,
          name,
          name,
          role,
          c?.id ?? null,
          c ? "Pending payment" : "Staff",
          today,
          notes,
        ),
      );
      if (c) track(key);
      break;
    }

    case "delete_invite": {
      staffOnly();
      const x = await first(
        db,
        "SELECT * FROM people WHERE id=?",
        str(b.person, "account"),
      );
      demand(x && x.role !== "founder", "Account unavailable.", 404);
      demand(
        x.role === "member" || p.role === "founder",
        "Founder access required.",
        403,
      );
      demand(
        !x.subject,
        "Cannot delete an account that has already signed in. Disable it instead.",
        409,
      );
      const payCount = await first(
        db,
        "SELECT COUNT(*) AS n FROM payments WHERE person=?",
        x.id,
      );
      demand(
        Number(payCount?.n ?? 0) === 0,
        "Cannot delete a member who has payment records.",
        409,
      );
      await pr(
        x,
        "Removed invitation for " + x.name,
        x.role === "member" ? "operations" : "access",
      );
      writes.push(sql("DELETE FROM membership_changes WHERE person=?", x.id));
      writes.push(sql("DELETE FROM completions WHERE person=?", x.id));
      writes.push(sql("DELETE FROM people WHERE id=?", x.id));
      break;
    }

    case "access": {
      demand(p.role === "founder", "Founder access required.", 403);
      const x = await first(
        db,
        "SELECT * FROM people WHERE id=?",
        str(b.person, "account"),
      );
      demand(x && x.role !== "founder", "Choose another account.");
      await pr(x, "Updated access for " + x.name, "access");
      writes.push(
        sql("UPDATE people SET enabled=? WHERE id=?", flag(b.enabled), x.id),
      );
      track(x.id);
      break;
    }

    case "profile": {
      demand(!staff, "Member access required.", 403);
      await guard("profile:" + p.id, "Updated profile", "personal");
      writes.push(
        sql(
          "UPDATE people SET alias=?,opted=? WHERE id=?",
          str(b.alias, "display name", 60),
          flag(b.opted),
          p.id,
        ),
      );
      break;
    }

    case "complete": {
      demand(
        !staff && active(p, today),
        "An active membership is required.",
        403,
      );
      const key = str(b.task, "task");
      const set = flag(b.done);
      const c = await cohort(p.cohort);
      const cur = await curriculum(db);
      const task = cur.tasks.find((t) => t.id === key && t.status === "Published");
      const prep = cur.programme.prep.some((x) => x.id === key);
      demand(prep || task, "Task unavailable.", 404);
      const release = prep ? today : scheduled(c, task.dayNumber);
      const unlocks = await loadCohortUnlocks(db, c.id);
      const isEarlyOpen = Boolean(unlocks[c.id]?.[task?.dayNumber]);
      demand(release <= today || isEarlyOpen, "This task is locked.", 403);
      await guard(
        "completion:" + p.id + ":" + key,
        set ? "Completed task" : "Reopened task",
        "personal",
      );
      writes.push(
        set
          ? sql(
              "INSERT INTO completions(person,task,day,ontime) VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
              p.id,
              key,
              today,
              Number(today <= release),
            )
          : sql("DELETE FROM completions WHERE person=? AND task=?", p.id, key),
      );
      break;
    }

    case "member": {
      staffOnly();
      const x = await person();
      const status = one(b.status, statuses);
      const expiry = b.expiry ? date(b.expiry) : null;
      demand(
        status !== "Active continuation" || expiry,
        "Continuation requires an expiry date.",
      );
      const name = b.name !== undefined ? str(b.name, "name") : x.name;
      let nextCohort = x.cohort;
      if (b.cohort !== undefined && b.cohort !== x.cohort) {
        const c = await cohort(b.cohort);
        nextCohort = c.id;
      }
      let nextEmail = x.email;
      if (b.email !== undefined) {
        const candidate = email(b.email);
        if (candidate !== x.email) {
          demand(
            !x.subject || p.role === "founder",
            "Only the founder can change email for a claimed account.",
            403,
          );
          nextEmail = candidate;
        }
      }
      await pr(x, "Updated membership for " + name);
      writes.push(
        sql(
          "UPDATE people SET name=?,email=?,cohort=?,notes=?,status=?,expiry=?,flagged=?,contact=? WHERE id=?",
          name,
          nextEmail,
          nextCohort,
          str(b.notes ?? "", "notes", 3000, true),
          status,
          expiry,
          flag(b.flagged),
          b.contacted ? today : x.contact,
          x.id,
        ),
      );
      track(x.id);
      break;
    }

    case "cohort": {
      staffOnly();
      const key = b.id ? (await cohort(b.id)).id : id();
      const name = str(b.name, "cohort name", 80);
      await guard("cohort:" + key, "Saved cohort " + name);
      writes.push(
        sql(
          "INSERT INTO cohorts(id,name,start,pause) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,start=excluded.start,pause=excluded.pause",
          key,
          name,
          date(b.start),
          number(b.pause, 0, 2),
        ),
      );
      break;
    }

    case "delete_cohort": {
      staffOnly();
      const c = await cohort(b.id);
      const memberCount = await first(
        db,
        "SELECT COUNT(*) AS n FROM people WHERE cohort=?",
        c.id,
      );
      demand(
        Number(memberCount?.n ?? 0) === 0,
        "Reassign or remove all members from this cohort before deleting it.",
        409,
      );
      await guard("cohort:" + c.id, "Deleted cohort " + c.name);
      writes.push(sql("DELETE FROM events WHERE cohort=?", c.id));
      writes.push(sql("DELETE FROM cohort_unlocks WHERE cohort=?", c.id));
      writes.push(sql("DELETE FROM cohorts WHERE id=?", c.id));
      break;
    }

    case "event": {
      staffOnly();
      const c = await cohort(b.cohort);
      const existingEvent = b.id
        ? await first(db, "SELECT * FROM events WHERE id=?", str(b.id, "event"))
        : null;
      demand(!b.id || existingEvent, "Event unavailable.", 404);
      const key = existingEvent?.id || id();
      const title = str(b.title, "event title");
      demand(/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time), "Choose an event time.");
      await guard(
        "event:" + key,
        (existingEvent ? "Updated " : "Scheduled ") + title,
      );
      writes.push(
        sql(
          "INSERT INTO events(id,cohort,title,date,time,location) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET cohort=excluded.cohort,title=excluded.title,date=excluded.date,time=excluded.time,location=excluded.location",
          key,
          c.id,
          title,
          date(b.date),
          b.time,
          str(b.location, "location or link", 500),
        ),
      );
      break;
    }

    case "delete_event": {
      staffOnly();
      const existingEvent = await first(
        db,
        "SELECT * FROM events WHERE id=?",
        str(b.id, "event"),
      );
      demand(existingEvent, "Event unavailable.", 404);
      await guard("event:" + existingEvent.id, "Deleted event " + existingEvent.title);
      writes.push(sql("DELETE FROM events WHERE id=?", existingEvent.id));
      break;
    }

    case "programme": {
      staffOnly();
      const { programme } = await curriculum(db);
      const name = str(b.name, "programme name", 120);
      const totalDays =
        b.totalDays !== undefined
          ? number(b.totalDays, 7, 90)
          : programme.totalDays || 28;
      const weekCount = Math.ceil(totalDays / 7);
      const weeks = Array.from({ length: weekCount }, (_, i) => {
        const rawTheme =
          b["week" + (i + 1)] !== undefined
            ? str(b["week" + (i + 1)], "week title", 120)
            : programme.weeks[i]?.theme || "Week " + (i + 1);
        return {
          ...programme.weeks[i],
          id: programme.weeks[i]?.id || "week-" + (i + 1),
          weekNumber: i + 1,
          daysRange: [i * 7 + 1, Math.min((i + 1) * 7, totalDays)],
          theme: rawTheme,
          objective:
            b["objective" + (i + 1)] !== undefined
              ? str(b["objective" + (i + 1)], "week objective", 400, true)
              : programme.weeks[i]?.objective || "",
        };
      });
      const days = Array.from({ length: totalDays }, (_, i) => ({
        dayNumber: i + 1,
        weekNumber: Math.floor(i / 7) + 1,
        title: programme.days[i]?.title || "Day " + (i + 1),
      }));
      await guard("settings:programme", "Saved programme " + name);
      writes.push(
        sql(
          "INSERT INTO settings(id,data) VALUES('programme',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
          JSON.stringify({ ...programme, name, totalDays, weeks, days }),
        ),
      );
      break;
    }

    case "day_title": {
      staffOnly();
      const { programme } = await curriculum(db);
      demand(programme.days.length > 0, "Create a programme first.");
      const dayNumber = number(b.dayNumber, 1, programme.totalDays);
      const title = str(b.title, "day title", 120);
      const days = programme.days.map((d) =>
        d.dayNumber === dayNumber ? { ...d, title } : d,
      );
      await guard("settings:programme", "Renamed day " + dayNumber);
      writes.push(
        sql(
          "INSERT INTO settings(id,data) VALUES('programme',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
          JSON.stringify({ ...programme, days }),
        ),
      );
      break;
    }

    case "task": {
      staffOnly();
      const cur = await curriculum(db);
      demand(cur.programme.weeks.length, "Create a programme first.");
      const old = b.id ? cur.tasks.find((x) => x.id === b.id) : null;
      demand(!b.id || old, "Task unavailable.", 404);
      const key = old?.id || id();
      const url = str(b.videoUrl || "", "resource link", 1500, true);
      demand(
        !url || /^https:\/\/[^\s]+$/i.test(url),
        "Use an HTTPS resource link.",
      );
      const imageUrl = str(b.imageUrl ?? old?.imageUrl ?? "", "cover image", 400000, true);
      demand(
        !imageUrl ||
          /^https:\/\/[^\s]+$/i.test(imageUrl) ||
          /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i.test(imageUrl),
        "Use an HTTPS image URL or upload an image file.",
      );
      const embedHtml = str(b.embedHtml ?? old?.embedHtml ?? "", "HTML embed", 25000, true);
      let customXP = old?.customXP ?? null;
      if (b.customXP !== undefined) {
        customXP =
          b.customXP === null || b.customXP === ""
            ? null
            : number(b.customXP, 0, 1000);
      }
      const data = {
        ...old,
        id: key,
        dayNumber: number(b.dayNumber, 1, cur.programme.totalDays),
        title: str(b.title, "task title"),
        type: one(b.type, taskTypes),
        instructions: str(b.instructions, "instructions", 4000),
        estimatedTime: str(b.estimatedTime, "duration", 30),
        isMandatory: Boolean(flag(b.isMandatory)),
        status: one(b.status, taskStatuses),
        videoUrl: url,
        imageUrl,
        embedHtml,
        customXP,
      };
      demand(
        data.type !== "Video lesson" ||
          data.status !== "Published" ||
          Boolean(url),
        "Add the video link before publishing this lesson.",
      );
      demand(
        !old?.blueprintId || data.dayNumber === old.dayNumber,
        "Keep the blueprint on its release day.",
      );
      await guard("task:" + key, "Saved " + data.title);
      writes.push(
        sql(
          "INSERT INTO task_edits(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
          key,
          JSON.stringify(data),
        ),
      );
      break;
    }

    case "delete_task": {
      staffOnly();
      const cur = await curriculum(db);
      const old = cur.tasks.find((x) => x.id === str(b.id, "task"));
      demand(old, "Task unavailable.", 404);
      await guard("task:" + old.id, "Deleted task " + old.title);
      writes.push(sql("DELETE FROM task_edits WHERE id=?", old.id));
      writes.push(sql("DELETE FROM completions WHERE task=?", old.id));
      if (
        cur.programme.tasks.some((t) => t.id === old.id) ||
        cur.programme.blueprints.some((bp) => bp.taskId === old.id)
      ) {
        const nextProgramme = {
          ...cur.programme,
          tasks: cur.programme.tasks.filter((t) => t.id !== old.id),
          blueprints: cur.programme.blueprints.filter(
            (bp) => bp.taskId !== old.id,
          ),
        };
        writes.push(
          sql(
            "INSERT INTO settings(id,data) VALUES('programme',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
            JSON.stringify(nextProgramme),
          ),
        );
      }
      break;
    }

    case "blueprint": {
      staffOnly();
      const cur = await curriculum(db);
      demand(cur.programme.weeks.length, "Create a programme first.");
      const task = cur.tasks.find((t) => t.id === str(b.taskId, "activity"));
      demand(task, "Activity unavailable.", 404);
      const existingBp = b.id
        ? cur.programme.blueprints.find((x) => x.id === b.id)
        : null;
      demand(!b.id || existingBp, "Blueprint unavailable.", 404);
      const key = existingBp?.id || id();
      const bp = {
        id: key,
        taskId: task.id,
        releaseDay: task.dayNumber,
        instructions: str(b.instructions, "blueprint instructions", 4000),
        aiPrompt: str(b.aiPrompt, "blueprint prompt", 8000),
      };
      const blueprints = existingBp
        ? cur.programme.blueprints.map((x) => (x.id === key ? bp : x))
        : [...cur.programme.blueprints, bp];
      await guard("settings:programme", "Saved blueprint for " + task.title);
      writes.push(
        sql(
          "INSERT INTO settings(id,data) VALUES('programme',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
          JSON.stringify({ ...cur.programme, blueprints }),
        ),
      );
      break;
    }

    case "delete_blueprint": {
      staffOnly();
      const cur = await curriculum(db);
      const key = str(b.id, "blueprint");
      demand(
        cur.programme.blueprints.some((x) => x.id === key),
        "Blueprint unavailable.",
        404,
      );
      const blueprints = cur.programme.blueprints.filter((x) => x.id !== key);
      await guard("settings:programme", "Deleted blueprint");
      writes.push(
        sql(
          "INSERT INTO settings(id,data) VALUES('programme',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
          JSON.stringify({ ...cur.programme, blueprints }),
        ),
      );
      break;
    }

    case "prep": {
      staffOnly();
      const cur = await curriculum(db);
      const existingPrep = b.id
        ? cur.programme.prep.find((x) => x.id === b.id)
        : null;
      demand(!b.id || existingPrep, "Preparation item unavailable.", 404);
      const key = existingPrep?.id || id();
      const text = str(b.text, "preparation item", 300);
      const prep = existingPrep
        ? cur.programme.prep.map((x) => (x.id === key ? { id: key, text } : x))
        : [...cur.programme.prep, { id: key, text }];
      await guard("settings:programme", "Saved preparation item");
      writes.push(
        sql(
          "INSERT INTO settings(id,data) VALUES('programme',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
          JSON.stringify({ ...cur.programme, prep }),
        ),
      );
      break;
    }

    case "delete_prep": {
      staffOnly();
      const cur = await curriculum(db);
      const key = str(b.id, "preparation item");
      demand(
        cur.programme.prep.some((x) => x.id === key),
        "Preparation item unavailable.",
        404,
      );
      const prep = cur.programme.prep.filter((x) => x.id !== key);
      await guard("settings:programme", "Deleted preparation item");
      writes.push(
        sql(
          "INSERT INTO settings(id,data) VALUES('programme',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
          JSON.stringify({ ...cur.programme, prep }),
        ),
      );
      writes.push(sql("DELETE FROM completions WHERE task=?", key));
      break;
    }

    case "unlock": {
      staffOnly();
      const cur = await curriculum(db);
      const c = await cohort(b.cohort);
      const day = number(b.day, 1, cur.programme.totalDays);
      const open = Boolean(flag(b.open));
      await guard(
        "cohort:" + c.id,
        (open ? "Unlocked" : "Locked") +
          " day " +
          day +
          " early for " +
          c.name,
      );
      writes.push(
        open
          ? sql(
              "INSERT INTO cohort_unlocks(cohort, day_number) VALUES(?, ?) ON CONFLICT DO NOTHING",
              c.id,
              day,
            )
          : sql(
              "DELETE FROM cohort_unlocks WHERE cohort=? AND day_number=?",
              c.id,
              day,
            ),
      );
      break;
    }

    case "config": {
      staffOnly();
      const { config } = await curriculum(db);
      for (const k of ["mandatory", "optional", "blueprint"])
        config[k] = number(b[k], 0, 1000);
      if (financial)
        for (const k of ["initial", "monthly"])
          config[k] = number(b[k], 0, 1000000);
      await guard("settings:config", "Updated programme settings");
      writes.push(
        sql(
          "INSERT INTO settings(id,data) VALUES('config',?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
          JSON.stringify(config),
        ),
      );
      break;
    }

    case "payment": {
      financeOnly();
      const x = await person();
      const key = id();
      const amount = number(b.amount, 1, 100000000);
      const ref = str(b.reference, "payment reference", 100).toUpperCase();
      const day = date(b.date);
      const category = one(b.category, categories);
      const method = one(b.method, paymentMethods);
      demand(day <= today, "Payment date is in the future.");

      let refundOf = null;
      if (category === "Refund" && b.refundOf) {
        const orig = await first(
          db,
          "SELECT * FROM payments WHERE id=? AND person=? AND status='Verified' AND category!='Refund'",
          str(b.refundOf, "original payment"),
          x.id,
        );
        demand(orig, "Original verified payment unavailable.", 404);
        const alreadyRefunded = await first(
          db,
          "SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE refund_of=? AND status!='Rejected'",
          orig.id,
        );
        demand(
          Number(alreadyRefunded?.total ?? 0) + amount <= orig.amount,
          "Refund exceeds original payment amount.",
          400,
        );
        refundOf = orig.id;
      }

      const externalId = b.externalId
        ? str(b.externalId, "external payment ID", 120)
        : null;

      await guard("payment:" + key, "Recorded payment for " + x.name, "finance");
      writes.push(
        sql(
          "INSERT INTO payments(id,person,amount,category,date,reference,method,status,refund_of,external_id) VALUES(?,?,?,?,?,?,?,'Pending',?,?)",
          key,
          x.id,
          amount,
          category,
          day,
          ref,
          method,
          refundOf,
          externalId,
        ),
      );
      break;
    }

    case "edit_payment": {
      financeOnly();
      const pay = await first(
        db,
        "SELECT * FROM payments WHERE id=?",
        str(b.id, "payment"),
      );
      demand(pay, "Payment unavailable.", 404);
      demand(
        pay.status === "Pending",
        "Only pending payments can be edited.",
        409,
      );
      const amount = number(b.amount, 1, 100000000);
      const ref = str(b.reference, "payment reference", 100).toUpperCase();
      const day = date(b.date);
      const category = one(b.category, categories);
      const method = one(b.method, paymentMethods);
      demand(day <= today, "Payment date is in the future.");
      await guard(
        "payment:" + pay.id,
        "Edited pending payment " + ref,
        "finance",
      );
      writes.push(
        sql(
          "UPDATE payments SET amount=?,category=?,date=?,reference=?,method=? WHERE id=? AND status='Pending'",
          amount,
          category,
          day,
          ref,
          method,
          pay.id,
        ),
      );
      break;
    }

    case "review": {
      financeOnly();
      const pay = await first(
        db,
        "SELECT * FROM payments WHERE id=?",
        str(b.id, "payment"),
      );
      demand(
        pay?.status === "Pending",
        "This payment has already been reviewed or is unavailable.",
        409,
      );
      const status = one(b.status, ["Verified", "Rejected"]);
      await guard(
        "payment:" + pay.id,
        status + " payment " + pay.reference,
        "finance",
      );
      writes.push(
        sql(
          "UPDATE payments SET status=? WHERE id=? AND status='Pending'",
          status,
          pay.id,
        ),
      );
      if (status === "Verified") {
        const x = await first(
          db,
          "SELECT * FROM people WHERE id=?",
          pay.person,
        );
        demand(x, "Member unavailable.", 404);

        if (pay.category === "Initial programme") {
          demand(
            x.status === "Pending payment",
            "Initial programme payment can only activate a pending membership.",
            409,
          );
          demand(x.cohort, "Member must be assigned to a cohort first.", 409);
          await pr(x, "Activated programme for " + x.name);
          const c = await cohort(x.cohort);
          const cur = await curriculum(db);
          writes.push(
            sql(
              "UPDATE people SET status='Active programme',expiry=? WHERE id=?",
              scheduled(c, cur.programme.totalDays),
              x.id,
            ),
          );
          track(x.id);
        } else if (pay.category === "Continuation renewal") {
          demand(
            x.status !== "Cancelled" && x.status !== "Pending payment",
            "Continuation renewal requires an active or completed programme membership.",
            409,
          );
          await pr(x, "Renewed continuation for " + x.name);
          const baseDate =
            x.expiry && x.expiry > pay.date ? x.expiry : pay.date;
          writes.push(
            sql(
              "UPDATE people SET status='Active continuation',expiry=? WHERE id=?",
              addDays(baseDate, 30),
              x.id,
            ),
          );
          track(x.id);
        } else if (pay.category === "Refund" && b.cancelMembership === true) {
          await pr(x, "Cancelled membership after refund for " + x.name);
          writes.push(
            sql(
              "UPDATE people SET status='Cancelled' WHERE id=?",
              x.id,
            ),
          );
          track(x.id);
        }
      }
      break;
    }

    default:
      throw new Problem("Unknown action.");
  }

  try {
    await db.batch([...guards, ...writes]);
  } catch (error) {
    const code = error?.cause?.code || error?.code;
    const message = String(error?.cause?.message || error?.message);
    if (
      /UNIQUE constraint failed: people\.email/i.test(message) ||
      /people_email_key/i.test(message)
    )
      throw new Problem("That email already has an invitation.", 409);
    if (
      /UNIQUE constraint failed: payments\.reference/i.test(message) ||
      /payments_reference_active_unique/i.test(message)
    )
      throw new Problem("That payment reference already exists.", 409);
    if (
      /UNIQUE constraint failed: payments\.external_id/i.test(message) ||
      /payments_external_id_unique/i.test(message)
    )
      throw new Problem("That external payment has already been recorded.", 409);
    if (
      code === "23505" ||
      /duplicate key/i.test(message) ||
      /constraint/i.test(message)
    )
      throw new Problem("This record changed. Refresh and try again.", 409);
    throw error;
  }
}

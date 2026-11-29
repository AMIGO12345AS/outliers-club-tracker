const emptyProgramme = { weeks: [], days: [], tasks: [], prep: [], blueprints: [] };
import {
  active,
  addDays,
  categories,
  currentDate,
  financeAccess,
  metrics,
  roles,
  scheduled,
  statuses,
} from "./rules.mjs";

export class Problem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function demand(ok, message, status) {
  if (!ok) throw new Problem(message, status);
}
function str(value, label, max = 140, optional = false) {
  demand(
    typeof value === "string" &&
      value.trim().length <= max &&
      (optional || value.trim()),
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
const privateUser = (p) => ({
  id: p.id,
  name: p.name,
  alias: p.alias,
  role: p.role,
  email: p.email,
  cohort: p.cohort,
  status: p.status,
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
  const { userId } = identity,
    address = email(identity.email);
  if (address === founderEmail?.trim().toLowerCase()) {
    const id = crypto.randomUUID(),
      name = identity.fullName || "Founder";
    await statement(
      db,
      "INSERT OR IGNORE INTO people(id,subject,email,role,name,alias,status,joined) VALUES(?,?,?,'founder',?,?,'Staff',?)",
      id,
      userId,
      address,
      name,
      name,
      currentDate(),
    ).run();
  }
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
async function curriculum(db) {
  const changes = (await list(db, "SELECT data FROM task_edits")).map((r) =>
    JSON.parse(r.data),
  );
  const settings = Object.fromEntries(
    (await list(db, "SELECT * FROM settings")).map((r) => [
      r.id,
      JSON.parse(r.data),
    ]),
  );
  const programme = settings.programme || emptyProgramme;
  const config = { ...defaults, ...settings.config };
  const merged = new Map(
    [...programme.tasks, ...changes].map((t) => [t.id, t]),
  );
  const tasks = [...merged.values()].map((t) => ({
    ...t,
    status: t.type === "Video lesson" && !t.videoUrl && t.status === "Published" ? "Draft" : t.status,
    xpValue:
      t.customXP ??
      (t.type === "Personal blueprint"
        ? config.blueprint
        : t.isMandatory
          ? config.mandatory
          : config.optional),
  }));
  return { programme, tasks, early: settings.unlocks || {}, config };
}
export async function snapshot(db, p, today = currentDate()) {
  const staff = p.role !== "member",
    financial = financeAccess(p.role);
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
    allVersions.map((r) => [r.resource, r.v]),
  );
  if (!staff) {
    const a = await list(
      db,
      "SELECT resource,MAX(version) v FROM audit WHERE resource=? OR (actor=? AND scope='personal') GROUP BY resource",
      "person:" + p.id,
      p.id,
    );
    for (const r of a) versions[r.resource] = r.v;
  }
  const { programme, tasks, early, config } = await curriculum(db);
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
  const people = staff
    ? await list(
        db,
        "SELECT * FROM people WHERE role='member' ORDER BY joined DESC,name",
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
    const c = cohorts.find((c) => c.id === person.cohort);
    if (c)
      stats.set(
        person.id,
        metrics(tasks, byPerson.get(person.id) || [], c, today, early),
      );
  }
  const events = await list(
    db,
    staff
      ? "SELECT * FROM events ORDER BY date,time"
      : "SELECT * FROM events WHERE cohort=? ORDER BY date,time",
    ...(staff ? [] : [p.cohort]),
  );
  const result = {
    user: privateUser(p),
    today,
    cohorts,
    events,
    versions,
    programmeName: programme.name || "",
    weeks: programme.weeks,
    days: programme.days,
    prep: programme.prep,
    early,
  };
  if (!staff) {
    const own = stats.get(p.id),
      eligible = active(p, today);
    const open = new Set(
      own?.days.filter((d) => eligible && d.open).map((d) => d.number),
    );
    return {
      ...result,
      stats: own,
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
      const { days, ...summary } = stats.get(x.id) || {};
      return {
        ...privateUser(x),
        notes: x.notes,
        contact: x.contact,
        flagged: x.flagged,
        stats: summary,
        completedTasks: (byPerson.get(x.id) || []).map(r => r.task),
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
    payments: financial
      ? await list(db, "SELECT * FROM payments ORDER BY date DESC,id")
      : [],
    audit: await list(
      db,
      "SELECT a.id,a.at,a.action,a.resource,p.name actor FROM audit a JOIN people p ON p.id=a.actor WHERE a.scope IN ('operations'" +
        (financial ? ",'finance'" : "") +
        (p.role === "founder" ? ",'access'" : "") +
        ") ORDER BY a.id DESC LIMIT 100",
    ),
  };
}
export async function mutate(db, p, b, today = currentDate()) {
  demand(b && typeof b === "object" && !Array.isArray(b), "Invalid request.");
  const staff = p.role !== "member",
    financial = financeAccess(p.role);
  const sql = (s, ...args) => statement(db, s, ...args),
    writes = [],
    guards = [];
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
  const guard = (resource, action, scope = "operations") => {
    const previous = b.versions?.[resource] ?? 0;
    number(previous, 0, Number.MAX_SAFE_INTEGER - 1);
    guards.push(
      sql(
        "INSERT INTO audit(at,actor,action,resource,version,scope) VALUES(?,(SELECT id FROM people WHERE id=? AND enabled=1 AND role=? AND (?!='complete' OR (status IN ('Active programme','Active continuation','Programme completed') AND (expiry IS NULL OR expiry>=?))) AND (SELECT COALESCE(MAX(version),0) FROM audit WHERE resource=?)=?),?,?,?,?)",
        new Date().toISOString(),
        p.id,
        p.role,
        b.action,
        today,
        resource,
        previous,
        action,
        resource,
        previous + 1,
        scope,
      ),
    );
  };
  const person = async () => {
    const x = await first(
      db,
      "SELECT * FROM people WHERE id=? AND role='member'",
      str(b.person, "member"),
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
      const name = str(b.name, "name"),
        address = email(b.email),
        c = role === "member" ? await cohort(b.cohort) : null,
        key = id();
      guard(
        "person:" + key,
        "Invited " + name,
        role === "member" ? "operations" : "access",
      );
      writes.push(
        sql(
          "INSERT INTO people(id,email,name,alias,role,cohort,status,joined) VALUES(?,?,?,?,?,?,?,?)",
          key,
          address,
          name,
          name,
          role,
          c?.id ?? null,
          c ? "Pending payment" : "Staff",
          today,
        ),
      );
      if (c) track(key);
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
      pr(x, "Updated access for " + x.name, "access");
      writes.push(
        sql("UPDATE people SET enabled=? WHERE id=?", flag(b.enabled), x.id),
      );
      track(x.id);
      break;
    }
    case "profile": {
      demand(!staff, "Member access required.", 403);
      guard("profile:" + p.id, "Updated profile", "personal");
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
      const key = str(b.task, "task"),
        set = flag(b.done),
        c = await cohort(p.cohort);
      const cur = await curriculum(db),
        task = cur.tasks.find((t) => t.id === key && t.status === "Published");
      const prep = cur.programme.prep.some((x) => x.id === key);
      demand(prep || task, "Task unavailable.", 404);
      const release = prep ? today : scheduled(c, task.dayNumber);
      demand(
        release <= today || cur.early[task?.dayNumber],
        "This task is locked.",
        403,
      );
      guard(
        "completion:" + p.id + ":" + key,
        set ? "Completed task" : "Reopened task",
        "personal",
      );
      writes.push(
        set
          ? sql(
              "INSERT OR IGNORE INTO completions(person,task,day,ontime) VALUES(?,?,?,?)",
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
      const x = await person(),
        status = one(b.status, statuses);
      const expiry = b.expiry ? date(b.expiry) : null;
      demand(
        status !== "Active continuation" || expiry,
        "Continuation requires an expiry date.",
      );
      pr(x, "Updated membership for " + x.name);
      writes.push(
        sql(
          "UPDATE people SET notes=?,status=?,expiry=?,flagged=?,contact=? WHERE id=?",
          str(b.notes, "notes", 3000, true),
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
      const key = b.id ? (await cohort(b.id)).id : id(),
        name = str(b.name, "cohort name", 80);
      guard("cohort:" + key, "Saved cohort " + name);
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
    case "event": {
      staffOnly();
      const c = await cohort(b.cohort),
        key = id(),
        title = str(b.title, "event title");
      demand(/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time), "Choose an event time.");
      guard("event:" + key, "Scheduled " + title);
      writes.push(
        sql(
          "INSERT INTO events(id,cohort,title,date,time,location) VALUES(?,?,?,?,?,?)",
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
    case "programme": {
      staffOnly();
      const {programme} = await curriculum(db);
      const name = str(b.name, "programme name", 120);
      const weeks = Array.from({length: 4}, (_, i) => ({
        ...programme.weeks[i],
        id: programme.weeks[i]?.id || "week-" + (i + 1),
        weekNumber: i + 1,
        daysRange: [i * 7 + 1, i * 7 + 7],
        theme: str(b["week" + (i + 1)], "week title", 120),
      }));
      const days = programme.days.length ? programme.days : Array.from({length:28}, (_, i) => ({
        dayNumber: i + 1, weekNumber: Math.floor(i / 7) + 1, title: "Day " + (i + 1),
      }));
      guard("settings:programme", "Saved programme " + name);
      writes.push(sql("INSERT OR REPLACE INTO settings VALUES('programme',?)", JSON.stringify({...programme,name,weeks,days})));
      break;
    }
    case "task": {
      staffOnly();
      const cur = await curriculum(db);
      demand(cur.programme.weeks.length, "Create a programme first.");
      const old = b.id ? cur.tasks.find((x) => x.id === b.id) : null;
      demand(!b.id || old, "Task unavailable.", 404);
      const key = old?.id || id(),
        url = str(b.videoUrl || "", "resource link", 1500, true);
      demand(
        !url || /^https:\/\/[^\s]+$/i.test(url),
        "Use an HTTPS resource link.",
      );
      const data = {
        ...old,
        id: key,
        dayNumber: number(b.dayNumber, 1, 28),
        title: str(b.title, "task title"),
        type: one(b.type, [
          "Live workshop",
          "Video lesson",
          "Practical assignment",
          "Guest session",
          "Weekly reflection",
          "Personal blueprint",
        ]),
        instructions: str(b.instructions, "instructions", 4000),
        estimatedTime: str(b.estimatedTime, "duration", 30),
        isMandatory: Boolean(flag(b.isMandatory)),
        status: one(b.status, ["Draft", "Published", "Archived"]),
        videoUrl: url,
      };
      demand(
        data.type !== "Video lesson" || data.status !== "Published" || Boolean(url),
        "Add the video link before publishing this lesson.",
      );
      demand(
        !old?.blueprintId || data.dayNumber === old.dayNumber,
        "Keep the blueprint on its release day.",
      );
      guard("task:" + key, "Saved " + data.title);
      writes.push(
        sql(
          "INSERT OR REPLACE INTO task_edits(id,data) VALUES(?,?)",
          key,
          JSON.stringify(data),
        ),
      );
      break;
    }
    case "unlock": {
      staffOnly();
      const day = number(b.day, 1, 28),
        cur = await curriculum(db);
      cur.early[day] = Boolean(flag(b.open));
      guard("settings:unlocks", "Changed early release for day " + day);
      writes.push(
        sql(
          "INSERT OR REPLACE INTO settings VALUES('unlocks',?)",
          JSON.stringify(cur.early),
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
      guard("settings:config", "Updated programme settings");
      writes.push(
        sql(
          "INSERT OR REPLACE INTO settings VALUES('config',?)",
          JSON.stringify(config),
        ),
      );
      break;
    }
    case "payment": {
      financeOnly();
      const x = await person(),
        key = id(),
        amount = number(b.amount, 1, 100000000),
        ref = str(b.reference, "payment reference", 100).toUpperCase();
      const day = date(b.date);
      demand(day <= today, "Payment date is in the future.");
      guard("payment:" + key, "Recorded payment for " + x.name, "finance");
      writes.push(
        sql(
          "INSERT INTO payments(id,person,amount,category,date,reference,method,status) VALUES(?,?,?,?,?,?,?,'Pending')",
          key,
          x.id,
          amount,
          one(b.category, categories),
          day,
          ref,
          one(b.method, ["UPI", "Bank transfer", "Cash", "Card", "Other"]),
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
      guard(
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
        if (
          pay.category === "Initial programme" &&
          x.status === "Pending payment"
        ) {
          pr(x, "Activated programme for " + x.name);
          const c = await cohort(x.cohort);
          writes.push(
            sql(
              "UPDATE people SET status='Active programme',expiry=? WHERE id=?",
              scheduled(c, 28),
              x.id,
            ),
          );
          track(x.id);
        }
        if (pay.category === "Continuation renewal") {
          pr(x, "Renewed continuation for " + x.name);
          writes.push(
            sql(
              "UPDATE people SET status='Active continuation',expiry=? WHERE id=?",
              addDays(x.expiry > pay.date ? x.expiry : pay.date, 30),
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
    const message = String(error?.cause?.message || error?.message);
    if (/UNIQUE constraint failed: people.email/i.test(message))
      throw new Problem("That email already has an invitation.", 409);
    if (/UNIQUE constraint failed: payments.reference/i.test(message))
      throw new Problem("That payment reference already exists.", 409);
    if (/constraint/i.test(message))
      throw new Problem("This record changed. Refresh and try again.", 409);
    throw error;
  }
}

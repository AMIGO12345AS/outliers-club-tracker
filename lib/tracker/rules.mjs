export const roles = {
  founder: "Founder",
  developer: "Developer",
  manager: "Community Manager",
  member: "Member",
};

export const statuses = [
  "Pending payment",
  "Active programme",
  "Programme completed",
  "Active continuation",
  "Cancelled",
];

export const categories = [
  "Initial programme",
  "Continuation renewal",
  "Other",
  "Refund",
];

export const paymentMethods = ["UPI", "Bank transfer", "Cash", "Card", "Other"];

export const taskTypes = [
  "Live workshop",
  "Video lesson",
  "Practical assignment",
  "Guest session",
  "Weekly reflection",
  "Personal blueprint",
];

export const taskStatuses = ["Draft", "Published", "Archived"];

export const financeAccess = (role) =>
  role === "founder" || role === "developer";

export const addDays = (day, n) =>
  new Date(Date.parse(day + "T00:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);

export const scheduled = (cohort, day) =>
  addDays(cohort.start, day - 1 + (day > 18 ? cohort.pause : 0));

export const currentDate = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );

export const effectiveStatus = (p, today) => {
  if (p.status === "Active programme" && p.expiry && p.expiry < today) {
    return "Programme completed";
  }
  return p.status;
};

export const active = (p, today) =>
  ["Active programme", "Active continuation", "Programme completed"].includes(
    p.status,
  ) &&
  (!p.expiry || p.expiry >= today) &&
  Boolean(p.enabled);

export function metrics(tasks, records, cohort, today, early = {}, totalDays = 28) {
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const safeRecords = Array.isArray(records) ? records : [];
  const count =
    Number.isInteger(totalDays) && totalDays >= 7 && totalDays <= 90
      ? totalDays
      : 28;
  const done = new Map(safeRecords.map((x) => [x.task, x]));

  const days = Array.from({ length: count }, (_, i) => {
    const number = i + 1;
    const date = scheduled(cohort, number);
    const items = safeTasks.filter(
      (t) => t.dayNumber === number && t.status === "Published",
    );
    const mandatory = items.filter((t) => t.isMandatory);
    return {
      number,
      date,
      open: date <= today || Boolean(early[number]),
      required: mandatory.length,
      checked: mandatory.filter((t) => done.has(t.id)).length,
      complete: mandatory.length > 0 && mandatory.every((t) => done.has(t.id)),
      ontime:
        mandatory.length > 0 && mandatory.every((t) => done.get(t.id)?.ontime),
    };
  });

  const completed = days.filter((d) => d.complete).length;
  const required = days
    .filter((d) => d.open)
    .reduce((s, d) => s + d.required, 0);

  let streak = 0;
  let longest = 0;
  for (const d of days.filter((d) => d.date <= today)) {
    // Days with zero mandatory tasks are neutral rest days: they neither
    // increment nor break an active streak.
    if (d.required === 0) continue;
    if (d.ontime) {
      streak++;
      longest = Math.max(streak, longest);
    } else if (d.date < today) {
      streak = 0;
    }
  }

  const published = safeTasks.filter(
    (t) => t.status === "Published" && done.has(t.id),
  );

  return {
    days,
    totalDays: count,
    completed,
    streak,
    longest,
    percent: Math.round((completed / count) * 100),
    xp: published.reduce((n, t) => n + (t.xpValue || 0), 0),
    rate: required
      ? Math.round(
          (days.filter((d) => d.open).reduce((s, d) => s + d.checked, 0) /
            required) *
            100,
        )
      : 0,
    last:
      published
        .map((t) => done.get(t.id).day)
        .sort()
        .at(-1) || null,
  };
}

export function businessReport(s, month) {
  const people = s.members || [];
  const timeline = new Map();
  for (const change of s.history || []) {
    if (!timeline.has(change.person)) timeline.set(change.person, []);
    timeline.get(change.person).push(change);
  }

  function stateAt(id, day) {
    return timeline.get(id)?.findLast((row) => row.day <= day);
  }

  function programmeCompletionDay(id, end) {
    const history = timeline.get(id);
    if (!history?.length) return null;

    // 1. Explicit "Programme completed" transition on or before `end`
    const explicit = history.find(
      (h) => h.status === "Programme completed" && h.day <= end,
    );
    if (explicit) return explicit.day;

    // 2. Natural completion: "Active programme" whose expiry fell on or before `end`
    // and was not cancelled prior to expiry.
    const activeProg = history.find(
      (h) => h.status === "Active programme" && h.expiry && h.expiry <= end,
    );
    if (!activeProg) return null;
    const stateAtExpiry = stateAt(id, activeProg.expiry);
    if (stateAtExpiry && stateAtExpiry.status === "Cancelled") return null;
    return activeProg.expiry;
  }

  const endDate = new Date(month + "-01T12:00:00Z");
  const months = Array.from({ length: 6 }, (_, i) => {
    const start = new Date(
      Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth() - 5 + i, 1),
    )
      .toISOString()
      .slice(0, 10);
    const next = new Date(
      Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)), 1),
    )
      .toISOString()
      .slice(0, 10);
    const before = addDays(start, -1);
    const end = addDays(next, -1) > s.today ? s.today : addDays(next, -1);

    let initial = 0;
    let retained = 0;
    let current = 0;
    for (const p of people) {
      const old = stateAt(p.id, before);
      const last = stateAt(p.id, end);
      const was = old && active(old, before);
      const now = last && active(last, end);
      if (was) initial++;
      if (was && now) retained++;
      if (now) current++;
    }

    const eligible = [];
    let converted = 0;
    for (const p of people) {
      const completeDay = programmeCompletionDay(p.id, end);
      if (!completeDay) continue;
      eligible.push(p);
      const history = timeline.get(p.id) || [];
      const didConvert = history.some(
        (h) =>
          h.status === "Active continuation" &&
          h.day >= completeDay &&
          h.day <= addDays(completeDay, 30) &&
          h.day <= end,
      );
      if (didConvert) converted++;
    }

    return {
      month: start.slice(0, 7),
      current,
      joined: people.filter((p) => p.joined >= start && p.joined <= end).length,
      retention: initial ? Math.round((retained / initial) * 100) : null,
      churn: initial - retained,
      growth: initial
        ? Math.round(((current - initial) / initial) * 100)
        : null,
      conversion: eligible.length
        ? Math.round((converted / eligible.length) * 100)
        : null,
    };
  });

  return months;
}

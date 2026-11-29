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
export const active = (p, today) =>
  ["Active programme", "Active continuation", "Programme completed"].includes(
    p.status,
  ) &&
  (!p.expiry || p.expiry >= today) &&
  Boolean(p.enabled);
export function metrics(tasks, records, cohort, today, early = {}) {
  const done = new Map(records.map((x) => [x.task, x]));
  const days = Array.from({ length: 28 }, (_, i) => {
    const number = i + 1,
      date = scheduled(cohort, number);
    const items = tasks.filter(
      (t) => t.dayNumber === number && t.status === "Published",
    );
    const mandatory = items.filter((t) => t.isMandatory);
    return {
      number,
      date,
      open: date <= today || !!early[number],
      required: mandatory.length,
      checked: mandatory.filter((t) => done.has(t.id)).length,
      complete: mandatory.length > 0 && mandatory.every((t) => done.has(t.id)),
      ontime:
        mandatory.length > 0 && mandatory.every((t) => done.get(t.id)?.ontime),
    };
  });
  const completed = days.filter((d) => d.complete).length,
    required = days.filter((d) => d.open).reduce((s, d) => s + d.required, 0);
  let streak = 0,
    longest = 0;
  for (const d of days.filter((d) => d.date <= today)) {
    if (d.ontime) {
      streak++;
      longest = Math.max(streak, longest);
    } else if (d.date < today) streak = 0;
  }
  const published = tasks.filter(
    (t) => t.status === "Published" && done.has(t.id),
  );
  return {
    days,
    completed,
    streak,
    longest,
    percent: Math.round((completed / 28) * 100),
    xp: published.reduce((n, t) => n + t.xpValue, 0),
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
  const people = s.members;
  const timeline = new Map();
  for (const change of s.history) {
    if (!timeline.has(change.person)) timeline.set(change.person, []);
    timeline.get(change.person).push(change);
  }
  function stateAt(id, day) {
    return timeline.get(id)?.findLast((row) => row.day <= day);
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
    const before = addDays(start, -1),
      end = addDays(next, -1) > s.today ? s.today : addDays(next, -1);
    let initial = 0,
      retained = 0,
      current = 0;
    for (const p of people) {
      const old = stateAt(p.id, before),
        last = stateAt(p.id, end);
      const was = old && active(old, before),
        now = last && active(last, end);
      if (was) initial++;
      if (was && now) retained++;
      if (now) current++;
    }
    const eligible = people.filter((p) =>
      timeline
        .get(p.id)
        ?.some((h) => h.status === "Programme completed" && h.day <= end),
    );
    const converted = eligible.filter((p) => {
      const history = timeline.get(p.id),
        complete = history.find(
          (h) => h.status === "Programme completed" && h.day <= end,
        );
      return history.some(
        (h) =>
          h.status === "Active continuation" &&
          h.day >= complete.day &&
          h.day <= addDays(complete.day, 30) &&
          h.day <= end,
      );
    }).length;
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

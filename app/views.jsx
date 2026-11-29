"use client";
import { useState } from "react";
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Flag,
  Layers,
  LockKeyhole,
  Plus,
  Search,
  Users,
  Wallet,
  TrendingUp,
  Trophy,
  Download,
  CalendarCheck,
  Activity,
  Clipboard,
  ClipboardCheck,
} from "lucide-react";
import {
  active,
  addDays,
  financeAccess,
  roles,
  scheduled,
  categories,
  businessReport,
} from "../lib/tracker/rules.mjs";
export const dayLabel = (d) =>
  d
    ? new Date(d + "T12:00:00Z").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
const dayCount = (n) => n + (n === 1 ? " day" : " days");
const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);
const initials = (name) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
export function Avatar({ name }) {
  return <span className="avatar">{initials(name)}</span>;
}
function Blank({ children }) {
  return <p className="blank">{children}</p>;
}
function Panel({ title, action, children }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
function Badge({ children }) {
  return (
    <span
      className={
        "badge " +
        ([
          "Verified",
          "Active programme",
          "Active continuation",
          "Published",
          "Active",
        ].includes(children)
          ? "good"
          : ["Pending", "Pending payment", "Flagged"].includes(children)
            ? "amber"
            : "")
      }
    >
      {children}
    </span>
  );
}
function Add({ children, onClick, disabled }) {
  return (
    <button className="primary" disabled={disabled} onClick={onClick}>
      <Plus size={16} />
      {children}
    </button>
  );
}
function Stats({ items }) {
  return (
    <div className="stats">
      {items.map(([label, value, Icon]) => (
        <div className="stat" key={label}>
          <div>
            <span>{label}</span>
            <Icon size={17} />
          </div>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
function DataTable({ columns, rows, empty }) {
  if (!rows.length) return <Blank>{empty}</Blank>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([key, ...cells]) => (
            <tr key={key}>
              {cells.map((v, i) => (
                <td key={i} data-label={columns[i]}>
                  <div className="cell-value">{v}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function download(name, columns, rows) {
  const quote = (v) => {
    let t = String(v ?? "");
    if (/^[\s]*[=+@-]|^[\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replaceAll('"', '""') + '"';
  };
  const blob = new Blob(
    [
      "\uFEFF" +
        [columns, ...rows].map((row) => row.map(quote).join(",")).join("\r\n"),
    ],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Export({ onClick }) {
  return (
    <button onClick={onClick}>
      <Download size={15} />
      Export CSV
    </button>
  );
}
function WeekCards({ s, onPick }) {
  return (
    <div className="week-grid">
      {s.weeks.map((w, i) => (
        <button key={w.id} onClick={() => onPick(i + 1)}>
          <span className="week-n">Week {i + 1}</span>
          <strong>{w.theme}</strong>
          <span>Days {w.daysRange.join("–")}</span>
        </button>
      ))}
    </div>
  );
}
export function EventList({ events }) {
  return events.length ? (
    <div className="list">
      {events.map((e) => (
        <div className="row" key={e.id}>
          <div className="date-box">
            <small>
              {new Date(e.date + "T12:00Z").toLocaleDateString("en", {
                month: "short",
                timeZone: "UTC",
              })}
            </small>
            <b>{e.date.slice(-2)}</b>
          </div>
          <div>
            <strong>{e.title}</strong>
            <small>
              {e.time} IST ·{" "}
              {/^https:\/\//i.test(e.location) ? (
                <a href={e.location} target="_blank" rel="noreferrer">
                  Join event
                </a>
              ) : (
                e.location
              )}
            </small>
          </div>
        </div>
      ))}
    </div>
  ) : (
    <Blank>No upcoming events scheduled.</Blank>
  );
}
export function Overview({ s, go, edit, pickWeek }) {
  const isMember = s.user.role === "member",
    visible = s.members || [],
    stats = s.stats;
  const c = s.cohorts.find((x) => x.id === s.user.cohort),
    pending = (s.payments || []).filter((p) => p.status === "Pending").length;
  const upcoming = s.events.filter((e) => e.date >= s.today).slice(0, 4),
    attention = visible.filter((p) => p.flagged || inactive(p, s));
  return (
    <>
      {s.weeks.length > 0 && <div className="hero">
        <div>
          <span className="eyebrow light">The core programme</span>
          <h2>{s.programmeName || "Club programme"}</h2>
          <p>
            {isMember
              ? c?.name
              : "Four-week community programme"}
          </p>
          <button onClick={() => go(isMember ? "Programme" : "Curriculum")}>
            {isMember ? "Open my programme" : "View curriculum"}
            <BookOpen size={16} />
          </button>
        </div>
      </div>
      }<Stats
        items={
          isMember
            ? [
                ["Programme progress", (stats?.percent || 0) + "%", TrendingUp],
                ["Total XP", stats?.xp || 0, Trophy],
                ["Current streak", dayCount(stats?.streak || 0), Activity],
                [
                  "Days complete",
                  (stats?.completed || 0) + " / 28",
                  CalendarCheck,
                ],
              ]
            : [
                ["Members", visible.length, Users],
                [
                  "Active memberships",
                  visible.filter((p) => active(p, s.today)).length,
                  Activity,
                ],
                ["Cohorts", s.cohorts.length, Layers],
                financeAccess(s.user.role)
                  ? ["Payments to review", pending, Wallet]
                  : ["Follow-ups", attention.length, Flag],
              ]
        }
      />
      <div className="columns">
        <Panel title={isMember ? "My next activity" : "Community operations"}>
          {isMember ? (
            <NextTask s={s} go={go} />
          ) : (
            <div className="list">
              {[
                [
                  Users,
                  "Member directory",
                  visible.length + " registered",
                  "Members",
                ],
                [
                  CalendarDays,
                  "Cohorts & events",
                  s.cohorts.length + " cohorts",
                  "Cohorts",
                ],
                [
                  Flag,
                  "Member follow-ups",
                  attention.length + " to review",
                  "Follow-ups",
                ],
              ].map(([Icon, label, sub, target]) => (
                <button
                  className="row navrow"
                  onClick={() => go(target)}
                  key={label}
                >
                  <span className="tile">
                    <Icon size={18} />
                  </span>
                  <span>
                    <strong>{label}</strong>
                    <small>{sub}</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          )}
        </Panel>
        <Panel
          title="Upcoming events"
          action={
            !isMember && (
              <button className="link-btn" onClick={() => go("Cohorts")}>
                Manage
              </button>
            )
          }
        >
          <EventList events={upcoming} />
        </Panel>
      </div>
      {!isMember && <BusinessTrends s={s} />}
      {s.weeks.length > 0 && <Panel title="Programme weeks">
        <WeekCards s={s} onPick={pickWeek} />
      </Panel>}
    </>
  );
}
function BusinessTrends({ s }) {
  const [month, change] = useState(s.today.slice(0, 7));
  const months = businessReport(s, month),
    pct = (n) => (n == null ? "—" : n + "%");
  return (
    <Panel
      title="Membership trends"
      action={
        <input
          aria-label="Reporting month"
          type="month"
          value={month}
          max={s.today.slice(0, 7)}
          onChange={(e) => {
            if (e.target.value && e.target.value <= s.today.slice(0, 7))
              change(e.target.value);
          }}
        />
      }
    >
      <DataTable
        columns={[
          "Month",
          "Active",
          "Joined",
          "Net growth",
          "Retained",
          "Churned",
          "30-day conversion",
        ]}
        rows={months
          .toReversed()
          .map((m) => [
            m.month,
            m.month,
            m.current,
            m.joined,
            pct(m.growth),
            pct(m.retention),
            m.churn,
            pct(m.conversion),
          ])}
      />
    </Panel>
  );
}
function NextTask({ s, go }) {
  if (!s.eligible)
    return (
      <Blank>
        Your membership is {s.user.status.toLowerCase()}. Contact your community
        manager for programme access.
      </Blank>
    );
  const d = s.stats.days.find((d) => d.open && d.required > d.checked);
  return (
    <div className="panel-body">
      <h3>{d ? s.days[d.number - 1].title : "You’re up to date."}</h3>
      <p>
        {d
          ? "Day " +
            d.number +
            " · " +
            (d.required - d.checked) +
            " required activities remaining"
          : "Check your programme calendar for the next release."}
      </p>
      <button onClick={() => go("Programme")}>Open programme</button>
    </div>
  );
}
function inactive(p, s) {
  const c = s.cohorts.find((x) => x.id === p.cohort);
  return (
    c &&
    active(p, s.today) &&
    s.today <= scheduled(c, 28) &&
    s.today >= addDays(p.stats.last || c.start, 3)
  );
}
export function Directory({ s, tab, edit }) {
  const [q, search] = useState(""),
    [cid, cohort] = useState(""),
    [status, filter] = useState("");
  let members = s.members.filter(
    (p) =>
      (!cid || p.cohort === cid) &&
      (!status || p.status === status) &&
      (p.name + " " + p.email).toLowerCase().includes(q.toLowerCase()),
  );
  if (tab === "Follow-ups")
    members = members.filter((p) => inactive(p, s) || p.flagged);
  const cn = (id) => s.cohorts.find((c) => c.id === id)?.name || "—",
    expiries = s.members.filter(
      (p) =>
        p.expiry >= s.today &&
        p.expiry <= addDays(s.today, 14) &&
        active(p, s.today),
    );
  return (
    <>
      {tab === "Memberships" && (
        <Stats
          items={[
            ["Registered", s.members.length, Users],
            [
              "Active",
              s.members.filter((p) => active(p, s.today)).length,
              Activity,
            ],
            ["Expiring in 14 days", expiries.length, Clock3],
            [
              "Continuation",
              s.members.filter(
                (p) => p.status === "Active continuation" && active(p, s.today),
              ).length,
              CalendarCheck,
            ],
          ]}
        />
      )}
      {tab === "Memberships" && expiries.length > 0 && (
        <Panel title="Expiry watch">
          <div className="list">
            {expiries.map((p) => (
              <button
                className="row navrow"
                key={p.id}
                onClick={() => edit("member", p)}
              >
                <Avatar name={p.name} />
                <strong>{p.name}</strong>
                <small>{dayLabel(p.expiry)}</small>
              </button>
            ))}
          </div>
        </Panel>
      )}
      <Panel
        title={tab === "Follow-ups" ? "Follow-up queue" : "Member directory"}
        action={
          <Add disabled={!s.cohorts.length} onClick={() => edit("invite")}>
            Invite member
          </Add>
        }
      >
        <div className="filters">
          <label className="search">
            <Search size={17} />
            <input
              aria-label="Search members"
              placeholder="Search name or email"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter by cohort"
            value={cid}
            onChange={(e) => cohort(e.target.value)}
          >
            <option value="">All cohorts</option>
            {s.cohorts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All statuses</option>
            {[...new Set(s.members.map((p) => p.status))].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <DataTable
          columns={[
            "Member",
            "Cohort",
            "Membership",
            tab === "Follow-ups" ? "Last contact" : "Progress",
            "",
          ]}
          empty={
            s.cohorts.length
              ? "No members match this view."
              : "Create a cohort to invite your first member."
          }
          rows={members.map((p) => [
            p.id,
            <div className="identity">
              <Avatar name={p.name} />
              <div>
                <strong>{p.name}</strong>
                <small>{p.email}</small>
              </div>
            </div>,
            cn(p.cohort),
            <Badge>{p.status}</Badge>,
            tab === "Follow-ups" ? dayLabel(p.contact) : <details>
              <summary>{p.stats.percent}% · {p.stats.completed}/28 days</summary>
              <small>{p.stats.xp} XP · Last activity {dayLabel(p.stats.last)}</small>
              <ul>{s.tasks.filter(t=>t.status==="Published").map(t=><li key={t.id}>Day {t.dayNumber} · {t.title} · {p.completedTasks.includes(t.id)?"Complete":"Incomplete"}</li>)}</ul>
            </details>,
            <button onClick={() => edit("member", p)}>Manage</button>,
          ])}
        />
      </Panel>
      <Export
        onClick={() =>
          download(
            "outliers-member-progress",
            [
              "Member",
              "Email",
              "Cohort",
              "Membership",
              "Expiry",
              "Completed days",
              "XP",
              "On-time streak",
            ],
            members.map((p) => [
              p.name,
              p.email,
              cn(p.cohort),
              p.status,
              p.expiry,
              p.stats.completed,
              p.stats.xp,
              p.stats.streak,
            ]),
          )
        }
      />
    </>
  );
}
export function Cohorts({ s, edit }) {
  const [filter, set] = useState("");
  return (
    <>
      <Panel
        title="Programme cohorts"
        action={<Add onClick={() => edit("cohort")}>Create cohort</Add>}
      >
        <DataTable
          columns={[
            "Cohort",
            "Programme dates",
            "Members",
            "Offline break",
            "",
          ]}
          empty="Create your first cohort and choose when its 28-day programme begins."
          rows={s.cohorts.map((c) => [
            c.id,
            <strong>{c.name}</strong>,
            dayLabel(c.start) + " – " + dayLabel(scheduled(c, 28)),
            s.members.filter((p) => p.cohort === c.id).length,
            dayCount(c.pause),
            <button onClick={() => edit("cohort", c)}>Edit</button>,
          ])}
        />
      </Panel>
      <Panel
        title="Event calendar"
        action={
          <Add
            disabled={!s.cohorts.length}
            onClick={() => edit("event", { cohort: filter })}
          >
            Schedule event
          </Add>
        }
      >
        <div className="filters">
          <select
            value={filter}
            aria-label="Event cohort"
            onChange={(e) => set(e.target.value)}
          >
            <option value="">All cohorts</option>
            {s.cohorts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <EventList
          events={s.events.filter((e) => !filter || e.cohort === filter)}
        />
      </Panel>
    </>
  );
}
export function DayActivities({
  s,
  tasks,
  staff = false,
  available,
  edit,
  act,
  busy,
}) {
  const [copy, setCopy] = useState("");
  return tasks.map((t) => {
    const bp = s.blueprints.find((b) => b.taskId === t.id),
      done = s.completed?.includes(t.id);
    return (
      <article className="activity" key={t.id}>
        <div className="row">
          <span className="tile">
            {done ? <Check size={16} /> : <BookOpen size={16} />}
          </span>
          <div className="grow">
            <small>
              {t.type} · {t.isMandatory ? "Required" : "Optional"}
              {staff ? " · " + t.status : ""}
            </small>
            <strong>{t.title}</strong>
          </div>
          {staff && <button onClick={() => edit("task", t)}>Edit</button>}
        </div>
        {available && (
          <div className="task-body">
            <p>{t.instructions}</p>
            {t.videoUrl && (
              <a href={t.videoUrl} target="_blank" rel="noreferrer">
                Open resource
              </a>
            )}
            {bp && (
              <details>
                <summary>Blueprint instructions &amp; prompt</summary>
                <p>{bp.instructions}</p>
                <blockquote>{bp.aiPrompt}</blockquote>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(bp.aiPrompt);
                      setCopy(bp.id);
                    } catch {
                      setCopy("manual:" + bp.id);
                    }
                  }}
                >
                  {copy === bp.id ? (
                    <ClipboardCheck size={15} />
                  ) : (
                    <Clipboard size={15} />
                  )}{" "}
                  {copy === bp.id
                    ? "Copied"
                    : copy === "manual:" + bp.id
                      ? "Select the prompt above to copy"
                      : "Copy prompt"}
                </button>
              </details>
            )}
            {!staff && (
              <button
                className={done ? "" : "primary"}
                disabled={busy}
                onClick={() =>
                  act({
                    action: "complete",
                    task: t.id,
                    done: !done,
                  })
                }
              >
                {done ? "Mark incomplete" : "Mark complete"}
              </button>
            )}
          </div>
        )}
      </article>
    );
  });
}
export function Programme({ s, week, setWeek, edit, act, busy }) {
  const staff = s.user.role !== "member";
  const w = s.weeks[week - 1];
  return (
    <>
      {staff && <div className="panel-head"><h2>{s.programmeName || "Club programme"}</h2><button onClick={()=>edit("programme")}>Edit programme</button></div>}
      <div className="tabs" aria-label="Programme week">
        {s.weeks.map((w, i) => (
          <button
            aria-pressed={week === i + 1}
            onClick={() => setWeek(i + 1)}
            key={w.id}
          >
            Week {i + 1}
          </button>
        ))}
      </div>
      <div className="week-title">
        <div>
          <span className="eyebrow">Days {w.daysRange.join("–")}</span>
          <h2>{w.theme}</h2>
          <p>{w.objective}</p>
        </div>
        {staff && (
          <Add onClick={() => edit("task", { dayNumber: w.daysRange[0] })}>
            Add activity
          </Add>
        )}
      </div>
      {!staff && !s.eligible && (
        <p className="notice">
          Programme access requires an active membership. Contact your community
          manager.
        </p>
      )}
      {s.days
        .filter((d) => d.weekNumber === week)
        .map((d) => {
          const info = s.stats?.days[d.dayNumber - 1],
            available = staff || (s.eligible && info?.open);
          const tasks = s.tasks.filter(
            (t) =>
              t.dayNumber === d.dayNumber &&
              (staff || t.status === "Published"),
          );
          return (
            <details key={d.dayNumber} className="day">
              <summary>
                <span className="day-num">
                  {String(d.dayNumber).padStart(2, "0")}
                </span>
                <span className="grow">
                  <strong>{d.title}</strong>
                  <small>
                    {info ? dayLabel(info.date) + " · " : ""}
                    {tasks.length} activities
                  </small>
                </span>
                {!available ? (
                  <LockKeyhole size={16} />
                ) : info?.complete ? (
                  <Check size={18} />
                ) : null}
                <ChevronDown size={17} />
              </summary>
              <div className="day-body">
                {staff && (
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={!!s.early[d.dayNumber]}
                      disabled={busy}
                      onChange={(e) =>
                        act({
                          action: "unlock",
                          day: d.dayNumber,
                          open: e.target.checked,
                        })
                      }
                    />
                    Release this day early for all cohorts
                  </label>
                )}
                <DayActivities
                  {...{ s, tasks, staff, available, edit, act, busy }}
                />
              </div>
            </details>
          );
        })}
    </>
  );
}
export function Finance({ s, edit, act, busy }) {
  const [period, setPeriod] = useState(s.today.slice(0, 7)),
    [status, setStatus] = useState("");
  const periodRows = s.payments.filter(
      (p) => !period || p.date.slice(0, 7) === period,
    ),
    pays = periodRows.filter((p) => !status || p.status === status);
  const verified = periodRows.filter((p) => p.status === "Verified"),
    sum = (fn) => verified.filter(fn).reduce((a, p) => a + p.amount / 100, 0),
    gross = sum((p) => p.category !== "Refund"),
    refund = sum((p) => p.category === "Refund");
  const name = (id) => s.members.find((p) => p.id === id)?.name || "Member";
  return (
    <>
      <div className="filters standalone">
        <label>
          Reporting month{" "}
          <input
            type="month"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          />
        </label>
        <button onClick={() => setPeriod("")}>All time</button>
      </div>
      <Stats
        items={[
          ["Gross collected", money(gross), Wallet],
          ["Refunds", money(refund), Wallet],
          ["Net collections", money(gross - refund), TrendingUp],
          [
            "Monthly recurring",
            money(
              s.members.filter(
                (p) => p.status === "Active continuation" && active(p, s.today),
              ).length * s.config.monthly,
            ),
            Activity,
          ],
        ]}
      />
      <Panel
        title="Payment ledger"
        action={
          <Add disabled={!s.members.length} onClick={() => edit("payment")}>
            Record payment
          </Add>
        }
      >
        <div className="filters">
          <select
            value={status}
            aria-label="Payment status"
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {["Pending", "Verified", "Rejected"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <Export
            onClick={() =>
              download(
                "outliers-payments",
                [
                  "Date",
                  "Member",
                  "Reference",
                  "Category",
                  "Method",
                  "Amount INR",
                  "Status",
                ],
                pays.map((p) => [
                  p.date,
                  name(p.person),
                  p.reference,
                  p.category,
                  p.method,
                  p.amount / 100,
                  p.status,
                ]),
              )
            }
          />
        </div>
        <DataTable
          columns={[
            "Member / reference",
            "Date",
            "Category",
            "Amount",
            "Status",
            "Review",
          ]}
          empty="No payments in this period."
          rows={pays.map((p) => [
            p.id,
            <>
              <strong>{name(p.person)}</strong>
              <small>{p.reference}</small>
            </>,
            dayLabel(p.date),
            p.category,
            money(p.amount / 100),
            <Badge>{p.status}</Badge>,
            p.status === "Pending" ? (
              <div className="actions">
                {["Verified", "Rejected"].map((status) => (
                  <button
                    disabled={busy}
                    key={status}
                    onClick={() =>
                      act({
                        action: "review",
                        id: p.id,
                        status,
                        person: p.person,
                      })
                    }
                  >
                    {status === "Verified" ? "Verify" : "Reject"}
                  </button>
                ))}
              </div>
            ) : (
              "—"
            ),
          ])}
        />
      </Panel>
      <Panel title="Verified collections by category">
        <div className="list">
          {categories.map((c) => (
            <div className="row" key={c}>
              <strong className="grow">{c}</strong>
              <span>{money(sum((p) => p.category === c))}</span>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}
export function Preferences({ s, edit, act, busy, tab }) {
  if (tab === "Access")
    return (
      <Panel
        title="Workspace access"
        action={<Add onClick={() => edit("staff")}>Invite staff</Add>}
      >
        <DataTable
          columns={["Account", "Role", "Invitation", "Access", ""]}
          empty="No accounts."
          rows={s.access.map((p) => [
            p.id,
            <>
              <strong>{p.name}</strong>
              <small>{p.email}</small>
            </>,
            roles[p.role],
            p.claimed ? "Accepted" : "Awaiting sign-in",
            <Badge>{p.enabled ? "Active" : "Disabled"}</Badge>,
            p.role !== "founder" && (
              <button
                disabled={busy}
                onClick={() =>
                  act({ action: "access", person: p.id, enabled: !p.enabled })
                }
              >
                {p.enabled ? "Disable" : "Restore"}
              </button>
            ),
          ])}
        />
      </Panel>
    );
  if (tab === "Audit log")
    return (
      <Panel title="Recent changes">
        <DataTable
          columns={["Time (IST)", "Actor", "Action"]}
          empty="Staff activity will appear here."
          rows={s.audit.map((a) => [
            a.id,
            new Date(a.at).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            }),
            a.actor,
            a.action,
          ])}
        />
      </Panel>
    );
  if (tab === "Settings")
    return (
      <Panel
        title="Programme settings"
        action={<button onClick={() => edit("config")}>Edit settings</button>}
      >
        <div className="list">
          {Object.entries({
            mandatory: "Required activity XP",
            optional: "Optional activity XP",
            blueprint: "Blueprint XP",
            ...(financeAccess(s.user.role)
              ? { initial: "Programme price", monthly: "Monthly renewal" }
              : {}),
          }).map(([k, label]) => (
            <div className="row" key={k}>
              <strong className="grow">{label}</strong>
              {["initial", "monthly"].includes(k)
                ? money(s.config[k])
                : s.config[k] + " XP"}
            </div>
          ))}
        </div>
      </Panel>
    );
  if (tab === "Leaderboard")
    return (
      <Panel title="Cohort leaderboard">
        <DataTable
          columns={["Rank", "Display name", "XP", "Days complete"]}
          rows={s.leaderboard.map((x, i) => [
            i,
            1 + s.leaderboard.filter((p) => p.xp > x.xp).length,
            x.name,
            x.xp,
            x.days,
          ])}
          empty="No members have opted in yet. You can join from your profile."
        />
      </Panel>
    );
  if (tab === "My progress")
    return (
      <>
        <Stats
          items={[
            ["Days complete", s.stats.completed + "/28", CalendarCheck],
            ["Required tasks", s.stats.rate + "%", Check],
            ["Longest streak", dayCount(s.stats.longest), Activity],
            ["Total XP", s.stats.xp, Trophy],
          ]}
        />
        <Panel title="Weekly progress">
          <div className="list">
            {s.weeks.map((w, i) => {
              const ds = s.stats.days.slice(i * 7, i * 7 + 7),
                n = ds.reduce((s, d) => s + d.checked, 0),
                total = ds.reduce((s, d) => s + d.required, 0);
              return (
                <div className="progress-row" key={i}>
                  <div>
                    <strong>{w.theme}</strong>
                    <small>
                      {n} of {total} required activities
                    </small>
                  </div>
                  <progress value={n} max={total || 1} />
                </div>
              );
            })}
          </div>
        </Panel>
      </>
    );
  return (
    <>
      <Panel
        title="Member profile"
        action={<button onClick={() => edit("profile")}>Edit profile</button>}
      >
        <div className="panel-body">
          <h3>{s.user.alias}</h3>
          <p>{s.user.email}</p>
          <Badge>{s.user.status}</Badge>
          <p>
            {s.cohorts[0]?.name} · Expires {dayLabel(s.user.expiry)}
          </p>
          <small>
            Cohort leaderboard {s.user.opted ? "enabled" : "hidden"}
          </small>
        </div>
      </Panel>
      <Panel title="Preparation checklist">
        <div className="list">
          {s.prep.map((p) => (
            <label className="row check-field" key={p.id}>
              <input
                type="checkbox"
                checked={s.completed.includes(p.id)}
                disabled={busy || !s.eligible}
                onChange={(e) =>
                  act({
                    action: "complete",
                    task: p.id,
                    done: e.target.checked,
                  })
                }
              />
              {p.text}
            </label>
          ))}
        </div>
      </Panel>
    </>
  );
}

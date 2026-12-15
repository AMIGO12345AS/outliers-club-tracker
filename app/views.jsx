"use client";
/* eslint-disable @next/next/no-img-element */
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
  buildMemberCheckInMessage,
  buildWhatsAppUrl,
  businessReport,
  categories,
  extractPhone,
  financeAccess,
  memberEngagement,
  roles,
  scheduled,
} from "../lib/tracker/rules.mjs";
import { buildSandboxedHtml, parseVideoEmbed } from "../lib/media/embed";
import { CurriculumStudio } from "./curriculum-studio";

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
  (name || "?")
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

function Section({ title, action, children, plain = false }) {
  return (
    <section className="dash-section">
      <div className="dash-section-head">
        <h2>{title}</h2>
        {action}
      </div>
      {plain ? children : <div className="panel">{children}</div>}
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
          "Programme completed",
          "Published",
          "Active",
          "On track",
        ].includes(children)
          ? "good"
          : ["Pending", "Pending payment", "Flagged", "At risk", "Needs nudge", "Not started"].includes(children)
            ? "amber"
            : "")
      }
    >
      {children}
    </span>
  );
}

function WhatsAppIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m5.81 14.08c-.24.68-1.42 1.3-1.97 1.38-.5.08-1.15.11-1.85-.12-.43-.14-.98-.32-1.69-.62-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.83 2.04.9 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.18-.31.4-.45.54-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.05 1.13 1.01 2.09 1.32 2.39 1.47.3.15.47.12.64-.07.18-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.72.81 2.02.96.3.15.49.22.56.34.07.12.07.7-.17 1.38" />
    </svg>
  );
}

function WhatsAppAction({ member, cohort, today, totalDays, compact = false }) {
  const message = buildMemberCheckInMessage(member, cohort, today, totalDays);
  const url = buildWhatsAppUrl(member.notes, message);
  if (!url) {
    return (
      <button
        type="button"
        className="wa-btn disabled"
        disabled
        title="No phone number saved in member notes"
      >
        <WhatsAppIcon />
        {!compact && <span>No phone</span>}
      </button>
    );
  }
  return (
    <a
      className="button wa-btn"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Send WhatsApp check-in:\n${message}`}
    >
      <WhatsAppIcon />
      {!compact && <span>WhatsApp</span>}
    </a>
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
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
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

export function EventList({ events, edit, act, busy }) {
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
          <div className="grow">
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
          {edit && act && (
            <div className="actions">
              <button disabled={busy} onClick={() => edit("event", e)}>
                Edit
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Delete event "${e.title}"?`)) {
                    act({ action: "delete_event", id: e.id });
                  }
                }}
              >
                Delete
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  ) : (
    <Blank>No upcoming events scheduled.</Blank>
  );
}

export function Overview({ s, go, edit, pickWeek }) {
  const isMember = s.user.role === "member";
  const totalDays = s.totalDays || 28;
  const visible = s.members || [];
  const stats = s.stats;
  const c = s.cohorts.find((x) => x.id === s.user.cohort);
  const pending = (s.payments || []).filter((p) => p.status === "Pending").length;
  const upcoming = s.events.filter((e) => e.date >= s.today).slice(0, 4);
  const attention = visible.filter((p) => p.flagged || inactive(p, s));

  return (
    <>
      {s.weeks.length > 0 && (
        <div className="hero">
          <div>
            <span className="eyebrow light">The core programme</span>
            <h2>{s.programmeName || "Club programme"}</h2>
            <p>
              {isMember
                ? c?.name
                : `${s.weeks.length}-week (${totalDays}-day) community programme`}
            </p>
            <button onClick={() => go(isMember ? "Programme" : "Curriculum")}>
              {isMember ? "Open my programme" : "Open Curriculum Studio"}
              <BookOpen size={16} />
            </button>
          </div>
        </div>
      )}
      {!isMember && edit && (
        <div className="quick-actions" aria-label="Quick create actions">
          <span className="eyebrow">Quick create</span>
          <div className="actions">
            {s.weeks.length > 0 && (
              <button
                type="button"
                className="primary"
                onClick={() => edit("task", { dayNumber: 1 })}
              >
                <Plus size={15} />
                Add activity
              </button>
            )}
            <button type="button" onClick={() => edit("cohort")}>
              <Plus size={15} />
              Create cohort
            </button>
            <button
              type="button"
              disabled={!s.cohorts.length}
              onClick={() => edit("invite")}
            >
              <Plus size={15} />
              Invite member
            </button>
            <button
              type="button"
              disabled={!s.cohorts.length}
              onClick={() => edit("event")}
            >
              <Plus size={15} />
              Schedule event
            </button>
          </div>
        </div>
      )}
      <Stats
        items={
          isMember
            ? [
                ["Programme progress", (stats?.percent || 0) + "%", TrendingUp],
                ["Total XP", stats?.xp || 0, Trophy],
                ["Current streak", dayCount(stats?.streak || 0), Activity],
                [
                  "Days complete",
                  (stats?.completed || 0) + " / " + totalDays,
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
        <Section title={isMember ? "My next activity" : "Community operations"}>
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
        </Section>
        <Section
          title="Upcoming events"
          action={
            !isMember && (
              <button className="link-btn" onClick={() => go("Cohorts")}>
                Manage
              </button>
            )
          }
        >
          {upcoming.length ? (
            <EventList events={upcoming} />
          ) : (
            <div className="events-empty">
              <CalendarDays size={20} />
              <span>No upcoming events scheduled.</span>
            </div>
          )}
        </Section>
      </div>
      {!isMember && <BusinessTrends s={s} />}
      {s.weeks.length > 0 && (
        <Section title="Programme weeks" plain>
          <WeekCards s={s} onPick={pickWeek} />
        </Section>
      )}
    </>
  );
}

function BusinessTrends({ s }) {
  const [month, change] = useState(s.today.slice(0, 7));
  const months = businessReport(s, month);
  const pct = (n) => (n == null ? "—" : n + "%");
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
        Your membership is {(s.user.effectiveStatus || s.user.status).toLowerCase()}. Contact your community
        manager for programme access.
      </Blank>
    );
  const days = s.stats?.days || [];
  const d = days.find((x) => x.open && x.required > x.checked);
  const dayTitle = d ? s.days?.[d.number - 1]?.title || "Day " + d.number : null;
  const remaining = d ? d.required - d.checked : 0;
  const nextItem = d
    ? (s.tasks || []).find(
        (t) =>
          t.dayNumber === d.number &&
          t.status === "Published" &&
          !s.completed.includes(t.id),
      )
    : null;
  const preview = nextItem?.instructions
    ? nextItem.instructions.split("\n")[0].slice(0, 120)
    : null;

  return (
    <div className="panel-body next-task next-task-editorial">
      <div className="next-task-meta">
        <span className="next-pill">
          {d ? `Day ${String(d.number).padStart(2, "0")}` : "Up to date"}
        </span>
        {nextItem?.type && <Badge>{nextItem.type}</Badge>}
        {nextItem?.estimatedTime && (
          <span className="next-time">{nextItem.estimatedTime}</span>
        )}
      </div>
      <h3 className="next-title-single">
        {dayTitle || "You’re all caught up."}
      </h3>
      <p className="next-sub next-sub-single">
        {d
          ? `${remaining} required ${remaining === 1 ? "activity" : "activities"} remaining${preview ? ` · ${preview}` : ""}`
          : "Check your programme calendar for the next release."}
      </p>
      <div className="next-task-foot">
        <button className="primary" onClick={() => go("Programme")}>
          {d ? `Open Day ${d.number}` : "View programme"}
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

function inactive(p, s) {
  const c = s.cohorts.find((x) => x.id === p.cohort);
  return (
    c &&
    active(p, s.today) &&
    s.today <= scheduled(c, s.totalDays || 28) &&
    s.today >= addDays(p.stats?.last || c.start, 3)
  );
}

export function Directory({ s, tab, edit, act, busy }) {
  const [q, search] = useState("");
  const [cid, cohort] = useState("");
  const [status, filter] = useState("");
  let members = s.members.filter(
    (p) =>
      (!cid || p.cohort === cid) &&
      (!status || (p.effectiveStatus || p.status) === status) &&
      (p.name + " " + p.email).toLowerCase().includes(q.toLowerCase()),
  );
  if (tab === "Follow-ups")
    members = members.filter((p) => inactive(p, s) || p.flagged);
  const cn = (id) => s.cohorts.find((c) => c.id === id)?.name || "—";
  const expiries = s.members.filter(
    (p) =>
      p.expiry &&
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
            {[
              ...new Set(s.members.map((p) => p.effectiveStatus || p.status)),
            ].map((x) => (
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
            <div className="identity" key="id">
              <Avatar name={p.name} />
              <div>
                <strong>{p.name}</strong>
                <small>{p.email}</small>
              </div>
            </div>,
            cn(p.cohort),
            <Badge key="b">{p.effectiveStatus || p.status}</Badge>,
            tab === "Follow-ups" ? (
              dayLabel(p.contact)
            ) : (
              <details key="d">
                <summary>
                  {p.stats?.percent || 0}% · {p.stats?.completed || 0}/
                  {s.totalDays || 28} days
                </summary>
                <small>
                  {p.stats?.xp || 0} XP · Last activity{" "}
                  {dayLabel(p.stats?.last)}
                </small>
                <ul>
                  {s.tasks
                    .filter((t) => t.status === "Published")
                    .map((t) => (
                      <li key={t.id}>
                        Day {t.dayNumber} · {t.title} ·{" "}
                        {p.completedTasks.includes(t.id)
                          ? "Complete"
                          : "Incomplete"}
                      </li>
                    ))}
                </ul>
              </details>
            ),
            <div className="actions" key="a">
              {tab === "Follow-ups" && (
                <WhatsAppAction
                  member={p}
                  cohort={s.cohorts.find((c) => c.id === p.cohort)}
                  today={s.today}
                  totalDays={s.totalDays || 30}
                  compact
                />
              )}
              <button disabled={busy} onClick={() => edit("member", p)}>
                Manage
              </button>
              {!p.claimed && act && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Remove unclaimed invitation for ${p.name}?`)) {
                      act({ action: "delete_invite", person: p.id });
                    }
                  }}
                >
                  Remove
                </button>
              )}
            </div>,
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
              p.effectiveStatus || p.status,
              p.expiry,
              p.stats?.completed || 0,
              p.stats?.xp || 0,
              p.stats?.streak || 0,
            ]),
          )
        }
      />
    </>
  );
}

export function MemberProgress({ s, edit, act, busy }) {
  const [q, setQ] = useState("");
  const [cid, setCid] = useState("");
  const [health, setHealth] = useState("");
  const [sortBy, setSortBy] = useState("inactive");

  if (s.user.role === "member") return null;

  const totalDays = s.totalDays || 30;
  const cohortMap = new Map(s.cohorts.map((c) => [c.id, c]));

  const enriched = (s.members || []).map((p) => {
    const cohort = cohortMap.get(p.cohort) || null;
    const eng = memberEngagement(p, cohort, s.today, totalDays);
    const phone = extractPhone(p.notes);
    return { p, cohort, eng, phone };
  });

  const activeRows = enriched.filter((x) => x.eng.isActive);
  const onTrackCount = activeRows.filter((x) => x.eng.health === "On track").length;
  const atRiskCount = activeRows.filter(
    (x) => x.eng.health === "At risk" || x.eng.health === "Not started",
  ).length;
  const avgRate = activeRows.length
    ? Math.round(
        activeRows.reduce((sum, x) => sum + x.eng.rate, 0) / activeRows.length,
      )
    : 0;

  const filtered = enriched
    .filter(({ p, eng, phone }) => {
      if (cid && p.cohort !== cid) return false;
      if (health && eng.health !== health) return false;
      const needle = q.trim().toLowerCase();
      if (!needle) return true;
      return (
        p.name.toLowerCase().includes(needle) ||
        p.email.toLowerCase().includes(needle) ||
        (phone && phone.includes(needle.replace(/\D/g, "")))
      );
    })
    .sort((a, b) => {
      if (sortBy === "streak") return b.eng.streak - a.eng.streak || b.eng.xp - a.eng.xp;
      if (sortBy === "xp") return b.eng.xp - a.eng.xp || b.eng.rate - a.eng.rate;
      if (sortBy === "lowest") return a.eng.rate - b.eng.rate || b.eng.daysInactive - a.eng.daysInactive;
      if (sortBy === "name") return a.p.name.localeCompare(b.p.name);
      return b.eng.daysInactive - a.eng.daysInactive || a.eng.rate - b.eng.rate;
    });

  const lastActiveLabel = (eng) => {
    if (!eng.last) return "Never";
    if (eng.daysInactive === 0) return "Today";
    if (eng.daysInactive === 1) return "1d ago";
    return `${eng.daysInactive}d ago`;
  };

  return (
    <>
      <Stats
        items={[
          ["Active members", activeRows.length, Users],
          ["On track", onTrackCount, TrendingUp],
          ["Needs attention", atRiskCount, Flag],
          ["Avg on-track rate", avgRate + "%", Activity],
        ]}
      />
      <Panel title="Member streaks & engagement">
        <div className="filters">
          <label className="search">
            <Search size={17} />
            <input
              aria-label="Search member progress"
              placeholder="Search name, email or phone"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter by cohort"
            value={cid}
            onChange={(e) => setCid(e.target.value)}
          >
            <option value="">All cohorts</option>
            {s.cohorts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by engagement health"
            value={health}
            onChange={(e) => setHealth(e.target.value)}
          >
            <option value="">All health states</option>
            <option value="On track">On track</option>
            <option value="Needs nudge">Needs nudge</option>
            <option value="Not started">Not started</option>
            <option value="At risk">At risk</option>
            <option value="Pending">Pending</option>
            <option value="Inactive">Inactive</option>
          </select>
          <select
            aria-label="Sort members"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="inactive">Sort: Most inactive</option>
            <option value="lowest">Sort: Lowest completion</option>
            <option value="streak">Sort: Highest streak</option>
            <option value="xp">Sort: Highest XP</option>
            <option value="name">Sort: Name A–Z</option>
          </select>
        </div>
        <DataTable
          columns={[
            "Member",
            "Health",
            "Progress",
            "Streak",
            "XP",
            "Last active",
            "Check-in",
          ]}
          empty="No members match these filters."
          rows={filtered.map(({ p, cohort, eng, phone }) => [
            p.id,
            <div className="identity" key="m">
              <Avatar name={p.name} />
              <div>
                <strong>{p.name}</strong>
                <small>
                  {cohort?.name || "No cohort"}
                  {phone ? ` · +${phone}` : ""}
                </small>
              </div>
            </div>,
            <div key="h" style={{ display: "flex", flexDirection: "column", gap: "0.25rem", alignItems: "flex-start" }}>
              <Badge>{eng.health}</Badge>
              <small style={{ color: "var(--muted)", fontSize: "0.75rem" }}>
                {eng.effectiveStatus}
              </small>
            </div>,
            <div className="progress-mini" key="p">
              <div className="progress-mini-head">
                <strong>{eng.rate}%</strong>
                <small>
                  {eng.completed}/{totalDays}d
                </small>
              </div>
              <progress value={eng.rate} max={100} />
            </div>,
            <div key="s">
              <strong>{dayCount(eng.streak)}</strong>
              <small style={{ color: "var(--muted)" }}>
                Best: {dayCount(eng.longest)}
              </small>
            </div>,
            <strong key="x">{eng.xp} XP</strong>,
            <div key="l">
              <strong>{lastActiveLabel(eng)}</strong>
              <small style={{ color: "var(--muted)" }}>
                {p.contact ? `Contacted ${dayLabel(p.contact)}` : "No check-in logged"}
              </small>
            </div>,
            <div className="actions" key="a">
              <WhatsAppAction
                member={p}
                cohort={cohort}
                today={s.today}
                totalDays={totalDays}
              />
              {act && (
                <button
                  disabled={busy}
                  title="Log today as last check-in date"
                  onClick={() =>
                    act({
                      action: "member",
                      person: p.id,
                      name: p.name,
                      email: p.email,
                      cohort: p.cohort,
                      status: p.status,
                      expiry: p.expiry,
                      flagged: Boolean(p.flagged),
                      notes: p.notes || "",
                      contacted: true,
                    })
                  }
                >
                  <Check size={14} />
                  Log check-in
                </button>
              )}
              <button disabled={busy} onClick={() => edit("member", p)}>
                Manage
              </button>
            </div>,
          ])}
        />
      </Panel>
    </>
  );
}

export function Cohorts({ s, edit, act, busy }) {
  const [filter, set] = useState("");
  const totalDays = s.totalDays || 28;
  return (
    <>
      <Panel
        title="Programme cohorts"
        action={<Add onClick={() => edit("cohort")}>Create cohort</Add>}
      >
        {!s.cohorts.length ? (
          <Blank>
            Create your first cohort and choose when its {totalDays}-day
            programme begins.
          </Blank>
        ) : (
          <div className="cohort-grid">
            {s.cohorts.map((c) => {
              const cohortMembers = s.members.filter((p) => p.cohort === c.id);
              const count = cohortMembers.length;
              const activeCount = cohortMembers.filter((p) =>
                active(p, s.today),
              ).length;
              const upcomingEvents = s.events.filter(
                (e) => e.cohort === c.id && e.date >= s.today,
              ).length;
              const endDate = scheduled(c, totalDays);
              const phase =
                s.today < c.start
                  ? { label: "Upcoming", cls: "amber" }
                  : s.today > endDate
                    ? { label: "Completed", cls: "" }
                    : { label: "In progress", cls: "good" };
              let currentDay = 0;
              if (s.today >= c.start && s.today <= endDate) {
                for (let d = 1; d <= totalDays; d++) {
                  if (scheduled(c, d) <= s.today) currentDay = d;
                }
              }
              const pct = count ? Math.round((activeCount / count) * 100) : 0;
              return (
                <article className="cohort-card" key={c.id}>
                  <div className="cohort-card-head">
                    <div>
                      <span className="eyebrow">
                        {dayLabel(c.start)} – {dayLabel(endDate)}
                      </span>
                      <h3>{c.name}</h3>
                    </div>
                    <span className={"badge " + phase.cls}>
                      {phase.label}
                      {currentDay > 0 ? ` · Day ${currentDay}/${totalDays}` : ""}
                    </span>
                  </div>
                  <div className="cohort-meta">
                    <span>
                      <Users size={14} /> {count}{" "}
                      {count === 1 ? "member" : "members"} ({activeCount}{" "}
                      active)
                    </span>
                    <span>
                      <CalendarDays size={14} /> {upcomingEvents} upcoming{" "}
                      {upcomingEvents === 1 ? "event" : "events"}
                    </span>
                    <span>
                      <Clock3 size={14} /> Break: {dayCount(c.pause)}
                    </span>
                  </div>
                  <div className="cohort-bar">
                    <div>
                      <small>Active membership</small>
                      <small>{pct}%</small>
                    </div>
                    <progress value={activeCount} max={count || 1} />
                  </div>
                  <div className="cohort-card-foot">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => edit("invite", { cohort: c.id })}
                    >
                      <Plus size={14} />
                      Invite
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => edit("event", { cohort: c.id })}
                    >
                      <CalendarDays size={14} />
                      Event
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => edit("cohort", c)}
                    >
                      Edit
                    </button>
                    {count === 0 && act && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete cohort "${c.name}" and its events?`,
                            )
                          ) {
                            act({ action: "delete_cohort", id: c.id });
                          }
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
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
          edit={edit}
          act={act}
          busy={busy}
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
  preview = false,
  edit,
  act,
  busy,
}) {
  const [copy, setCopy] = useState("");
  return tasks.map((t) => {
    const bp = s.blueprints.find((b) => b.taskId === t.id);
    const done = s.completed?.includes(t.id);
    const video = parseVideoEmbed(t.videoUrl);
    return (
      <article className="activity" key={t.id}>
        <div className="row">
          <span className="tile">
            {done ? <Check size={16} /> : <BookOpen size={16} />}
          </span>
          <div className="grow">
            <small>
              {t.type} · {t.isMandatory ? "Required" : "Optional"}
              {t.xpValue != null ? " · " + t.xpValue + " XP" : ""}
              {staff || preview ? " · " + t.status : ""}
            </small>
            <strong>{t.title}</strong>
          </div>
          {staff && !preview && (
            <div className="actions">
              <button disabled={busy} onClick={() => edit("task", t)}>
                Edit
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  edit("blueprint", bp ? bp : { taskId: t.id })
                }
              >
                {bp ? "Edit blueprint" : "Add blueprint"}
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Delete activity "${t.title}"?`)) {
                    act({ action: "delete_task", id: t.id });
                  }
                }}
              >
                Delete
              </button>
            </div>
          )}
        </div>
        {available && (
          <div className="task-body">
            {t.imageUrl && (
              <figure className="activity-cover">
                <img src={t.imageUrl} alt={t.title} loading="lazy" />
              </figure>
            )}
            <p>{t.instructions}</p>
            {video ? (
              <div className="video-frame">
                <iframe
                  src={video.embedUrl}
                  title={t.title}
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              </div>
            ) : t.videoUrl ? (
              <a href={t.videoUrl} target="_blank" rel="noreferrer">
                Open resource
              </a>
            ) : null}
            {t.embedHtml && (
              <iframe
                className="html-embed"
                title={`${t.title} interactive embed`}
                sandbox="allow-scripts allow-popups allow-forms"
                srcDoc={buildSandboxedHtml(t.embedHtml)}
                loading="lazy"
              />
            )}
            {bp && (
              <details>
                <summary>Blueprint instructions &amp; prompt</summary>
                <p>{bp.instructions}</p>
                <blockquote>{bp.aiPrompt}</blockquote>
                <div className="actions">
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
                  {staff && !preview && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm("Delete this blueprint?")) {
                          act({ action: "delete_blueprint", id: bp.id });
                        }
                      }}
                    >
                      Remove blueprint
                    </button>
                  )}
                </div>
              </details>
            )}
            {(!staff || preview) && (
              <button
                className={done ? "" : "primary"}
                disabled={busy || preview}
                onClick={() =>
                  act({
                    action: "complete",
                    task: t.id,
                    done: !done,
                  })
                }
              >
                {preview
                  ? "Mark complete (preview)"
                  : done
                    ? "Mark incomplete"
                    : "Mark complete"}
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
  const safeWeek = Math.min(Math.max(1, week), Math.max(1, s.weeks.length));
  const w = s.weeks[safeWeek - 1];

  if (staff) {
    return (
      <CurriculumStudio
        {...{ s, week: safeWeek, setWeek, edit, act, busy, DayActivities }}
      />
    );
  }

  if (!w) {
    return <Blank>Programme schedule is not configured yet.</Blank>;
  }

  return (
    <>
      {staff && (
        <div className="panel-head">
          <h2>{s.programmeName || "Club programme"}</h2>
          <div className="actions">
            {s.cohorts.length > 0 && (
              <select
                aria-label="Cohort for early unlocks"
                value={activeCohortId}
                onChange={(e) => setUnlockCohort(e.target.value)}
              >
                {s.cohorts.map((c) => (
                  <option key={c.id} value={c.id}>
                    Early unlocks: {c.name}
                  </option>
                ))}
              </select>
            )}
            <button onClick={() => edit("programme")}>Edit programme</button>
          </div>
        </div>
      )}
      <div className="tabs" aria-label="Programme week">
        {s.weeks.map((wk, i) => (
          <button
            aria-pressed={week === i + 1}
            onClick={() => setWeek(i + 1)}
            key={wk.id}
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
          const info = s.stats?.days?.[d.dayNumber - 1];
          const available = staff || (s.eligible && info?.open);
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
                  <div className="row">
                    {activeCohortId ? (
                      <label className="check-field grow">
                        <input
                          type="checkbox"
                          checked={!!activeUnlocks[d.dayNumber]}
                          disabled={busy}
                          onChange={(e) =>
                            act({
                              action: "unlock",
                              cohort: activeCohortId,
                              day: d.dayNumber,
                              open: e.target.checked,
                            })
                          }
                        />
                        Release this day early for selected cohort
                      </label>
                    ) : (
                      <span className="grow" />
                    )}
                    <button
                      disabled={busy}
                      onClick={() => edit("day_title", d)}
                    >
                      Rename day
                    </button>
                  </div>
                )}
                <DayActivities
                  {...{ s, tasks, staff, available, edit, act, busy }}
                />
              </div>
            </details>
          );
        })}
      {staff && (
        <Panel
          title="Preparation checklist"
          action={<Add onClick={() => edit("prep")}>Add item</Add>}
        >
          {s.prep.length ? (
            <div className="list">
              {s.prep.map((p) => (
                <div className="row" key={p.id}>
                  <span className="grow">{p.text}</span>
                  <div className="actions">
                    <button disabled={busy} onClick={() => edit("prep", p)}>
                      Edit
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm("Remove this preparation item?")) {
                          act({ action: "delete_prep", id: p.id });
                        }
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Blank>No preparation checklist items yet.</Blank>
          )}
        </Panel>
      )}
    </>
  );
}

export function Finance({ s, edit, act, busy }) {
  const [period, setPeriod] = useState(s.today.slice(0, 7));
  const [status, setStatus] = useState("");
  const periodRows = s.payments.filter(
    (p) => !period || p.date.slice(0, 7) === period,
  );
  const pays = periodRows.filter((p) => !status || p.status === status);
  const verified = periodRows.filter((p) => p.status === "Verified");
  const sum = (fn) => verified.filter(fn).reduce((a, p) => a + p.amount / 100, 0);
  const gross = sum((p) => p.category !== "Refund");
  const refund = sum((p) => p.category === "Refund");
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
            <Badge key="b">{p.status}</Badge>,
            p.status === "Pending" ? (
              <div className="actions" key="a">
                <button
                  disabled={busy}
                  onClick={() => edit("edit_payment", p)}
                >
                  Edit
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    act({
                      action: "review",
                      id: p.id,
                      status: "Verified",
                      person: p.person,
                    })
                  }
                >
                  Verify
                </button>
                {p.category === "Refund" && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Verify refund and cancel this member's membership?",
                        )
                      ) {
                        act({
                          action: "review",
                          id: p.id,
                          status: "Verified",
                          person: p.person,
                          cancelMembership: true,
                        });
                      }
                    }}
                  >
                    Verify &amp; Cancel
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() =>
                    act({
                      action: "review",
                      id: p.id,
                      status: "Rejected",
                      person: p.person,
                    })
                  }
                >
                  Reject
                </button>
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
            <Badge key="b">{p.enabled ? "Active" : "Disabled"}</Badge>,
            p.role !== "founder" && (
              <div className="actions" key="a">
                <button
                  disabled={busy}
                  onClick={() =>
                    act({ action: "access", person: p.id, enabled: !p.enabled })
                  }
                >
                  {p.enabled ? "Disable" : "Restore"}
                </button>
                {!p.claimed && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Remove unclaimed invite for ${p.name}?`)) {
                        act({ action: "delete_invite", person: p.id });
                      }
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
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
      <Panel
        title="Cohort leaderboard"
        action={
          s.user.opted ? (
            <button
              disabled={busy}
              onClick={() =>
                act({
                  action: "profile",
                  alias: s.user.alias || s.user.name,
                  opted: false,
                })
              }
            >
              Leave leaderboard
            </button>
          ) : null
        }
      >
        {!s.user.opted && (
          <div
            className="panel-body"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "1rem",
              flexWrap: "wrap",
              borderBottom: s.leaderboard.length
                ? "1px solid var(--line)"
                : "none",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
              <span
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 8,
                  border: "1px solid var(--line-strong)",
                  background: "rgba(255, 255, 255, 0.03)",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <Trophy size={18} style={{ color: "var(--muted)" }} />
              </span>
              <div>
                <strong style={{ display: "block", fontSize: "0.94rem" }}>
                  Join your cohort leaderboard
                </strong>
                <small style={{ color: "var(--muted)" }}>
                  Share your display name ({s.user.alias || s.user.name}), XP, and
                  completed days with your cohort.
                </small>
              </div>
            </div>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                act({
                  action: "profile",
                  alias: s.user.alias || s.user.name,
                  opted: true,
                })
              }
            >
              Join leaderboard
            </button>
          </div>
        )}
        {Boolean(s.leaderboard.length > 0 || s.user.opted) && (
          <DataTable
            columns={["Rank", "Display name", "XP", "Days complete"]}
            rows={s.leaderboard.map((x, i) => [
              i,
              "#" + (1 + s.leaderboard.filter((p) => p.xp > x.xp).length),
              x.name,
              x.xp + " XP",
              x.days,
            ])}
            empty="No other members have opted in yet."
          />
        )}
      </Panel>
    );

  if (tab === "My progress") {
    const totalDays = s.totalDays || 28;
    const stats = s.stats || {
      completed: 0,
      rate: 0,
      longest: 0,
      xp: 0,
      days: [],
    };
    return (
      <>
        <Stats
          items={[
            ["Days complete", stats.completed + "/" + totalDays, CalendarCheck],
            ["Required tasks", stats.rate + "%", Check],
            ["Longest streak", dayCount(stats.longest), Activity],
            ["Total XP", stats.xp, Trophy],
          ]}
        />
        <Panel title="Weekly progress">
          <div className="list">
            {s.weeks.map((w, i) => {
              const ds = (stats.days || []).slice(i * 7, i * 7 + 7);
              const n = ds.reduce((sum, d) => sum + d.checked, 0);
              const total = ds.reduce((sum, d) => sum + d.required, 0);
              return (
                <div className="progress-row" key={w.id || i}>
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
  }

  return (
    <>
      <Panel
        title="Member profile"
        action={<button onClick={() => edit("profile")}>Edit profile</button>}
      >
        <div className="panel-body">
          <h3>{s.user.alias}</h3>
          <p>{s.user.email}</p>
          <Badge>{s.user.effectiveStatus || s.user.status}</Badge>
          <p>
            {s.cohorts[0]?.name} · Expires {dayLabel(s.user.expiry)}
          </p>
          <small>
            Cohort leaderboard {s.user.opted ? "enabled" : "hidden"}
          </small>
        </div>
      </Panel>
      <Panel title="Preparation checklist">
        {s.prep.length ? (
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
        ) : (
          <Blank>No preparation items yet.</Blank>
        )}
      </Panel>
    </>
  );
}

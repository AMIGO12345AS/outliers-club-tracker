"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Flag,
  House,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  TrendingUp,
  Trophy,
  UserRound,
  Users,
  Wallet,
  X,
  RefreshCw,
  IdCard,
} from "lucide-react";
import { financeAccess, roles } from "../lib/tracker/rules.mjs";
import Brand from "./brand";
import { PhoneNav, Today, usePhone } from "./phone";
import { Editor, formFor } from "./forms";
import {
  Avatar,
  Cohorts,
  Directory,
  Finance,
  MemberProgress,
  Overview,
  Preferences,
  Programme,
  dayLabel,
} from "./views";

const icons = {
  Overview: LayoutDashboard,
  Home: House,
  Members: Users,
  Memberships: IdCard,
  Finance: Wallet,
  Curriculum: BookOpen,
  "Member progress": TrendingUp,
  Programme: BookOpen,
  Cohorts: CalendarDays,
  "Follow-ups": Flag,
  Settings: Settings,
  Access: ShieldCheck,
  "Audit log": ClipboardList,
  Profile: UserRound,
  "My progress": Activity,
  Leaderboard: Trophy,
};
const subtitles = {
  Overview: "Your community at a glance.",
  Members: "Member records, cohort assignments and programme progress.",
  Memberships: "Track programme access, renewals and upcoming expiries.",
  Finance: "Record and reconcile community payments.",
  Cohorts: "Manage cohort dates, offline breaks and events.",
  Curriculum: "Manage programme activities, blueprints and preparation.",
  "Member progress": "Track member streaks, completion rates and send WhatsApp check-ins.",
  "Follow-ups": "Members who need support or have been flagged by staff.",
  Settings: "Set programme rewards and membership defaults.",
  Access: "Manage staff invitations and account access.",
  "Audit log": "The most recent staff changes in this workspace.",
  Programme: "Your weekly activities and blueprints.",
  "My progress": "Track completion, consistency and XP.",
  Leaderboard: "Opted-in members from your cohort.",
  Profile: "Your membership, preferences and preparation.",
};

export default function Workspace({
  signOutUrl = "/signout-with-chatgpt?return_to=%2F",
}) {
  const [s, set] = useState(null);
  const [problem, fail] = useState("");
  const [tab, setTab] = useState("");
  const [week, setWeek] = useState(1);
  const [spec, form] = useState(null);
  const [busy, lock] = useState(false);
  const [notice, notify] = useState("");
  const phone = usePhone();
  const pending = useRef(false);

  const refresh = useCallback(async () => {
    const r = await fetch("/api/tracker", { cache: "no-store" });
    const data = await r.json();
    if (!r.ok) throw Error(data.error || "Unable to load workspace.");
    set(data);
    fail("");
    return data;
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/tracker", { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Error(data.error || "Unable to load workspace.");
        if (!cancelled) {
          set(data);
          fail("");
        }
      })
      .catch((e) => {
        if (!cancelled) fail(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 5500);
    return () => clearTimeout(timer);
  }, [notice]);

  const role = s?.user.role;
  const member = role === "member";
  const groups = member
    ? [
        [
          "Member workspace",
          ["Home", "Programme", "My progress", "Leaderboard", "Profile"],
        ],
      ]
    : [
        [
          "Community",
          [
            "Overview",
            "Members",
            "Memberships",
            ...(financeAccess(role) ? ["Finance"] : []),
          ],
        ],
        ["Programme", ["Curriculum", "Member progress", "Cohorts", "Follow-ups"]],
        [
          "Administration",
          ["Settings", ...(role === "founder" ? ["Access"] : []), "Audit log"],
        ],
      ];
  const allowed = groups.flatMap((g) => g[1]);
  const current = allowed.includes(tab) ? tab : allowed[0];

  useEffect(() => {
    const sync = () => {
      try {
        setTab(decodeURIComponent(location.hash.slice(1)));
      } catch {
        setTab("");
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  function go(t) {
    location.hash = encodeURIComponent(t);
    setTab(t);
    window.scrollTo(0, 0);
  }

  async function save(body) {
    if (pending.current) throw Error("A change is being saved.");
    pending.current = true;
    lock(true);
    // Only the affected records' versions travel with each write.
    const resources = [
      "settings:programme",
      "settings:config",
      "profile:" + s.user.id,
      "completion:" + s.user.id + ":" + body.task,
      "person:" + body.person,
      "cohort:" + body.cohort,
      ...["task", "payment", "cohort", "event"].map((t) => t + ":" + body.id),
    ];
    const versions = Object.fromEntries(
      resources.map((k) => [k, s.versions[k] || 0]),
    );
    try {
      const r = await fetch("/api/tracker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, versions }),
      });
      const result = await r.json();
      if (!r.ok) {
        if (r.status === 409) {
          await refresh();
          if (result.error?.includes("changed")) {
            form(null);
            notify(
              "This record changed. Open it again to edit the latest version.",
            );
          }
        }
        throw Error(result.error || "Save failed.");
      }
      try {
        if (result.snapshot) {
          set(result.snapshot);
          fail("");
        } else {
          await refresh();
        }
      } catch {
        fail("Your change was saved. Reload to see the latest records.");
        set(null);
      }
      notify(
        body.action === "complete"
          ? body.done
            ? "Activity completed."
            : "Activity reopened."
          : body.action?.startsWith("delete_")
            ? "Record removed."
            : "Changes saved.",
      );
    } finally {
      pending.current = false;
      lock(false);
    }
  }

  const act = (body) => save(body).catch((e) => notify(e.message));
  const edit = (kind, row) => form(formFor(kind, s, row));

  if (!s)
    return (
      <main className="state-screen">
        {problem ? (
          <div className="state-card splash-card">
            <div className="splash-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/outliers-emblem.png"
                alt="Outliers Club"
                width="48"
                height="48"
                className="splash-logo"
              />
              <span className="eyebrow">Outliers Club</span>
            </div>
            <h1>Workspace access</h1>
            <p role="alert">{problem}</p>
            <div className="splash-actions">
              <button
                className="primary"
                onClick={() => refresh().catch((e) => fail(e.message))}
              >
                Try again
              </button>
              <a className="button" href={signOutUrl} target="_top">
                Switch account
              </a>
            </div>
          </div>
        ) : (
          <div className="splash-modern" role="status" aria-live="polite">
            <div className="splash-glow" aria-hidden="true" />
            <div className="splash-orb">
              <span className="splash-ring" aria-hidden="true" />
              <div className="splash-emblem">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/outliers-emblem.png"
                  alt="Outliers Club"
                  width="46"
                  height="46"
                  fetchPriority="high"
                />
              </div>
            </div>
            <span className="splash-wordmark">OUTLIERS CLUB</span>
            <h1 className="splash-heading">Opening your workspace</h1>
            <p className="splash-tagline">
              Syncing cohort schedule &amp; progress
              <span className="splash-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </p>
          </div>
        )}
      </main>
    );

  return (
    <div className="shell">
      {phone && (
        <header className="phone-head">
          <Brand />
          {member ? (
            <button
              className="profile-shortcut"
              aria-label="Open profile"
              onClick={() => go("Profile")}
            >
              <Avatar name={s.user.alias || s.user.name} />
            </button>
          ) : (
            <span>{roles[role]}</span>
          )}
        </header>
      )}
      <aside id="workspace-navigation" className="sidebar">
        <Brand />
        <nav>
          {groups.map(([label, tabs]) => (
            <div className="navgroup" key={label}>
              <span className="eyebrow">{label}</span>
              {tabs.map((t) => {
                const Icon = icons[t];
                return (
                  <a
                    key={t}
                    href={"#" + encodeURIComponent(t)}
                    className={current === t ? "selected" : ""}
                    aria-current={current === t ? "page" : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      go(t);
                    }}
                  >
                    <Icon size={18} />
                    {t}
                  </a>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="account">
          <Avatar name={s.user.name} />
          <div>
            <strong>{s.user.name}</strong>
            <small>{roles[role]}</small>
          </div>
          <a
            href={signOutUrl}
            target="_top"
            aria-label="Sign out"
          >
            <LogOut size={17} />
          </a>
        </div>
      </aside>
      <main className="main">
        <div className="topbar">
          <span>
            Outliers Club <b>/</b> {member ? "Member" : "Management"} workspace
          </span>
          <span>
            <CalendarDays size={15} />
            {dayLabel(s.today)}
          </span>
        </div>
        <div className={"content" + (phone ? " phone-content" : "")}>
          <div className="page-title">
            <div>
              {phone && ["Home", "Overview"].includes(current) && (
                <time dateTime={s.today}>
                  {new Date(s.today + "T12:00Z").toLocaleDateString("en-IN", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    timeZone: "UTC",
                  })}
                </time>
              )}
              <h1>
                {current === "Home"
                  ? phone
                    ? "Today"
                    : "Welcome back, " + s.user.alias.split(" ")[0] + "."
                  : current === "Overview"
                    ? "Community overview"
                    : current === "Cohorts"
                      ? "Cohorts & events"
                      : current}
              </h1>
              <p>
                {subtitles[current] ||
                  "Your programme, activities and upcoming events."}
              </p>
            </div>
            <button
              className="icon-button"
              aria-label="Refresh data"
              onClick={() => refresh().catch((e) => notify(e.message))}
            >
              <RefreshCw size={17} />
            </button>
          </div>
          {!s.weeks.length &&
          [
            "Home",
            "Programme",
            "Curriculum",
            "My progress",
            "Leaderboard",
          ].includes(current) ? (
            <section className="panel">
              <div className="panel-body">
                <h2>No programme yet</h2>
                {current === "Curriculum" ? (
                  <>
                    <p>
                      Create the four-week plan, then add activities for your
                      members.
                    </p>
                    <button
                      className="primary"
                      onClick={() => edit("programme")}
                    >
                      Create programme
                    </button>
                  </>
                ) : (
                  <p>Your programme will appear here once staff create it.</p>
                )}
              </div>
            </section>
          ) : phone && current === "Home" ? (
            <Today {...{ s, act, busy, go }} />
          ) : ["Home", "Overview"].includes(current) ? (
            <Overview
              s={s}
              go={go}
              edit={edit}
              pickWeek={(n) => {
                setWeek(n);
                go(member ? "Programme" : "Curriculum");
              }}
            />
          ) : ["Members", "Memberships", "Follow-ups"].includes(current) ? (
            <Directory
              key={current}
              s={s}
              tab={current}
              edit={edit}
              act={act}
              busy={busy}
            />
          ) : current === "Member progress" ? (
            <MemberProgress s={s} edit={edit} act={act} busy={busy} />
          ) : current === "Cohorts" ? (
            <Cohorts s={s} edit={edit} act={act} busy={busy} />
          ) : ["Programme", "Curriculum"].includes(current) ? (
            <Programme {...{ s, week, setWeek, edit, act, busy }} />
          ) : current === "Finance" ? (
            <Finance {...{ s, edit, act, busy }} />
          ) : (
            <Preferences {...{ s, edit, act, busy }} tab={current} />
          )}
          {phone && current === "Profile" && (
            <a
              className="signout-row"
              href={signOutUrl}
              target="_top"
            >
              <LogOut size={18} />
              Sign out
            </a>
          )}
        </div>
      </main>
      {phone && (
        <PhoneNav
          {...{ member, current, groups, icons, go, signOutUrl }}
          user={s.user}
        />
      )}
      {spec && (
        <Editor spec={spec} close={() => form(null)} save={save} busy={busy} />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button aria-label="Dismiss" onClick={() => notify("")}>
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

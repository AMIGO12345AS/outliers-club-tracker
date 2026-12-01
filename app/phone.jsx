"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  BookOpen,
  Check,
  ChevronRight,
  Flame,
  LockKeyhole,
  LogOut,
  Menu,
  Play,
  UserRound,
  X,
} from "lucide-react";
import { DayActivities, EventList, dayLabel } from "./views";
import { roles } from "../lib/tracker/rules.mjs";

const phoneQuery = "(max-width: 780px)";
function watchWidth(onChange) {
  const media = window.matchMedia(phoneQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
export function usePhone() {
  return useSyncExternalStore(
    watchWidth,
    () => window.matchMedia(phoneQuery).matches,
    () => false,
  );
}
const shortDate = (date, options) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("en-IN", {
    ...options,
    timeZone: "UTC",
  });

function Sheet({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const sheet = ref.current;
    const previous = document.body.style.overflow;
    sheet.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      sheet.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      className="phone-sheet"
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect();
          if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right)
            close();
        }
      }}
    >
      <header>
        <h2>{title}</h2>
        <button
          autoFocus
          className="icon-button"
          aria-label="Close"
          onClick={close}
        >
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function PhoneNav({
  member,
  current,
  groups,
  icons,
  go,
  user,
  signOutUrl = "/signout-with-chatgpt?return_to=%2F",
}) {
  const [more, setMore] = useState(false);
  const tabs = member
    ? [
        ["Home", "Today"],
        ["Programme", "Programme"],
        ["My progress", "Progress"],
        ["Leaderboard", "Ranks"],
        ["Profile", "Profile"],
      ]
    : [
        ["Overview", "Overview"],
        ["Members", "Members"],
        ["Cohorts", "Cohorts"],
      ];
  const primary = tabs.map(([t]) => t);
  return (
    <>
      <nav className="phone-tabs" aria-label="Main sections">
        {tabs.map(([t, label]) => {
          const Icon = icons[t];
          return (
            <a
              key={t}
              href={"#" + encodeURIComponent(t)}
              aria-current={current === t ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                go(t);
              }}
            >
              <Icon size={21} />
              <span>{label}</span>
            </a>
          );
        })}
        {!member && (
          <button
            aria-expanded={more}
            aria-haspopup="dialog"
            className={!primary.includes(current) ? "selected" : ""}
            onClick={() => setMore(true)}
          >
            <Menu size={21} />
            Workspace
          </button>
        )}
      </nav>
      {more && (
        <Sheet title="Workspace" close={() => setMore(false)}>
          <div className="sheet-account">
            <UserRound size={18} />
            <span>
              {user.name} · {roles[user.role]}
            </span>
          </div>
          {groups.map(([group, items]) => (
            <section className="sheet-links" key={group}>
              <h3>{group}</h3>
              {items
                .filter((t) => !primary.includes(t))
                .map((t) => {
                  const Icon = icons[t];
                  return (
                    <button
                      key={t}
                      aria-current={current === t ? "page" : undefined}
                      onClick={() => {
                        setMore(false);
                        go(t);
                      }}
                    >
                      <Icon size={18} />
                      {t}
                      <ChevronRight size={16} />
                    </button>
                  );
                })}
            </section>
          ))}
          <a
            className="signout-row"
            href={signOutUrl}
            target="_top"
          >
            <LogOut size={18} />
            Sign out
          </a>
        </Sheet>
      )}
    </>
  );
}

export function Today({ s, act, busy, go }) {
  const days = s.stats?.days || [];
  const now = days.find((d) => d.date === s.today);
  const defaultDay =
    now ||
    days.find((d) => d.open && !d.complete) ||
    days.find((d) => d.date > s.today) ||
    days.at(-1);
  const [choice, select] = useState(null);
  const [detail, open] = useState(null);
  const day = days.find((d) => d.number === choice) || defaultDay;
  const week = day ? Math.floor((day.number - 1) / 7) : 0;
  const tasks = s.tasks.filter((t) => t.dayNumber === day?.number);
  const canWork = s.eligible && day?.open;
  const selectedTask = tasks.find((t) => t.id === detail);
  const upcoming = s.events.filter((e) => e.date >= s.today).slice(0, 3);
  const complete = s.stats?.completed || 0;
  const totalDays = s.totalDays || 28;
  const weekDone = days
    .slice(week * 7, week * 7 + 7)
    .filter((d) => d.complete).length;

  return (
    <div className="today-feed">
      <section className="field-cover" aria-label="Current programme week">
        <div className="cover-copy">
          <span>
            Week {week + 1} of {s.weeks.length || 4}
          </span>
          <h2>
            {s.weeks[week]?.theme || s.programmeName || "Club programme"}
          </h2>
          <small>{s.cohorts[0]?.name}</small>
        </div>
        <div className="cover-track">
          <div>
            <span>Programme progress</span>
            <strong>{complete} / {totalDays} days</strong>
          </div>
          <progress value={complete} max={totalDays} aria-label="Programme progress" />
        </div>
      </section>
      {day && (
        <section className="day-picker">
          <div className="feed-heading">
            <h2>This week</h2>
            <small>{weekDone} of 7 done</small>
          </div>
          <div className="date-strip">
            {days.slice(week * 7, week * 7 + 7).map((d) => (
              <button
                key={d.number}
                className={d.date === s.today ? "is-today" : ""}
                aria-label={
                  dayLabel(d.date) +
                  ", day " +
                  d.number +
                  (d.complete ? ", completed" : "")
                }
                aria-pressed={day.number === d.number}
                onClick={() => select(d.number)}
              >
                <small>{shortDate(d.date, { weekday: "short" })}</small>
                <b>{Number(d.date.slice(-2))}</b>
                {d.complete ? <Check size={12} /> : <i aria-hidden="true" />}
              </button>
            ))}
          </div>
        </section>
      )}
      <section>
        <div className="feed-heading">
          <h2>
            {day?.date === s.today
              ? "Today’s activities"
              : day
                ? "Day " + day.number + " activities"
                : "Activities"}
          </h2>
          {tasks.length > 0 && (
            <small>
              {tasks.filter((t) => s.completed.includes(t.id)).length} /{" "}
              {tasks.length}
            </small>
          )}
        </div>
        {!s.eligible ? (
          <p className="quiet-state">
            {s.user.expiry && s.user.expiry < s.today
              ? "Your membership has expired."
              : "Membership status: " +
                (s.user.effectiveStatus || s.user.status) +
                "."}{" "}
            Contact your community manager for access.
          </p>
        ) : !day ? (
          <p className="quiet-state">Your cohort schedule will appear here.</p>
        ) : null}
        <div className="activity-list">
          {tasks.map((t) => {
            const done = s.completed.includes(t.id);
            const Icon = done
              ? Check
              : !canWork
                ? LockKeyhole
                : t.type === "Video lesson" || t.type === "Live workshop"
                  ? Play
                  : BookOpen;
            return (
              <button
                className="activity-entry"
                key={t.id}
                onClick={() => open(t.id)}
                disabled={!canWork}
              >
                <span className={"task-symbol " + (done ? "finished" : "")}>
                  <Icon size={20} />
                </span>
                <span>
                  <small>
                    {t.type}
                    {t.estimatedTime ? " · " + t.estimatedTime : ""}
                  </small>
                  <strong>{t.title}</strong>
                  {done && <small className="completed-label">Completed</small>}
                  {!day.open && <small>Opens {dayLabel(day.date)}</small>}
                </span>
                {canWork && <ChevronRight size={17} />}
              </button>
            );
          })}
        </div>
        {!tasks.length && day && (
          <p className="quiet-state">No activities scheduled for this day.</p>
        )}
      </section>
      <button className="streak-line" onClick={() => go("My progress")}>
        <Flame size={22} />
        <strong>{s.stats?.streak || 0}-day streak</strong>
        <span>{s.stats?.xp || 0} XP</span>
        <ChevronRight size={17} />
      </button>
      {upcoming.length > 0 && (
        <section>
          <div className="feed-heading">
            <h2>Upcoming events</h2>
          </div>
          <EventList events={upcoming} />
        </section>
      )}
      {selectedTask && canWork && (
        <Sheet
          title={"Day " + day.number + " activity"}
          close={() => open(null)}
        >
          <DayActivities
            s={s}
            tasks={[selectedTask]}
            available
            act={act}
            busy={busy}
          />
        </Sheet>
      )}
    </div>
  );
}

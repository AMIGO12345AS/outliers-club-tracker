"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  Film,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Unlock,
} from "lucide-react";
import { parseVideoEmbed } from "../lib/media/embed";

export function CurriculumStudio({
  s,
  week,
  setWeek,
  edit,
  act,
  busy,
  DayActivities,
}) {
  const totalDays = s.totalDays || s.days.length || 28;
  const safeWeek = Math.min(Math.max(1, week), s.weeks.length || 1);
  const w = s.weeks[safeWeek - 1];
  const weekDays = s.days.filter((d) => d.weekNumber === safeWeek);

  const [selectedDayNum, setSelectedDayNum] = useState(
    weekDays[0]?.dayNumber || 1,
  );
  const [previewMode, setPreviewMode] = useState(false);
  const [unlockCohort, setUnlockCohort] = useState(s.cohorts[0]?.id || "");

  const activeCohortId = s.cohorts.some((c) => c.id === unlockCohort)
    ? unlockCohort
    : s.cohorts[0]?.id || "";
  const activeUnlocks = s.cohortUnlocks?.[activeCohortId] || {};

  const activeDay =
    weekDays.find((d) => d.dayNumber === selectedDayNum) || weekDays[0];
  const dayTasks = activeDay
    ? s.tasks.filter((t) => t.dayNumber === activeDay.dayNumber)
    : [];

  function jumpToDay(dayNum) {
    const clamped = Math.min(Math.max(1, dayNum), totalDays);
    const targetDay = s.days.find((d) => d.dayNumber === clamped);
    if (!targetDay) return;
    if (targetDay.weekNumber !== safeWeek) setWeek(targetDay.weekNumber);
    setSelectedDayNum(clamped);
  }

  function togglePublish(t) {
    const nextStatus = t.status === "Published" ? "Draft" : "Published";
    act({
      action: "task",
      id: t.id,
      title: t.title,
      type: t.type,
      instructions: t.instructions,
      estimatedTime: t.estimatedTime,
      dayNumber: t.dayNumber,
      isMandatory: t.isMandatory,
      status: nextStatus,
      videoUrl: t.videoUrl || "",
      imageUrl: t.imageUrl || "",
      embedHtml: t.embedHtml || "",
      customXP: t.customXP ?? null,
    });
  }

  if (!w) {
    return (
      <section className="panel">
        <div className="panel-body">
          <h2>No programme yet</h2>
          <p>
            Create your programme plan, set its duration (7–90 days), and start
            building rich daily activities.
          </p>
          <button className="primary" onClick={() => edit("programme")}>
            <Plus size={16} />
            Create programme
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="studio-toolbar">
        <div>
          <span className="eyebrow">
            {totalDays} days · {s.weeks.length}{" "}
            {s.weeks.length === 1 ? "week" : "weeks"} ·{" "}
            {s.tasks.filter((t) => t.status === "Published").length} published
            activities
          </span>
          <h2>{s.programmeName || "Club programme"}</h2>
        </div>
        <div className="actions">
          {s.cohorts.length > 0 && (
            <select
              aria-label="Cohort for early unlocks"
              value={activeCohortId}
              onChange={(e) => setUnlockCohort(e.target.value)}
            >
              {s.cohorts.map((c) => (
                <option key={c.id} value={c.id}>
                  Unlocks: {c.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            aria-pressed={previewMode}
            className={previewMode ? "primary" : ""}
            onClick={() => setPreviewMode((v) => !v)}
          >
            <Eye size={15} />
            {previewMode ? "Exit preview" : "Member preview"}
          </button>
          <button type="button" onClick={() => edit("programme")}>
            <Layers size={15} />
            Edit programme
          </button>
        </div>
      </div>

      <div className="tabs" aria-label="Programme week">
        {s.weeks.map((wk, i) => {
          const wkTasks = s.tasks.filter(
            (t) =>
              t.dayNumber >= wk.daysRange[0] && t.dayNumber <= wk.daysRange[1],
          );
          return (
            <button
              type="button"
              aria-pressed={safeWeek === i + 1}
              onClick={() => {
                const nextWeek = i + 1;
                setWeek(nextWeek);
                const firstDay = s.days.find((d) => d.weekNumber === nextWeek);
                if (firstDay) setSelectedDayNum(firstDay.dayNumber);
              }}
              key={wk.id}
            >
              Week {i + 1}
              <span className="tab-count">{wkTasks.length}</span>
            </button>
          );
        })}
      </div>

      <div className="studio-grid">
        <aside className="studio-rail">
          <div className="studio-week-meta">
            <span className="eyebrow">Days {w.daysRange.join("–")}</span>
            <h3>{w.theme}</h3>
            {w.objective && <small>{w.objective}</small>}
          </div>
          <div className="studio-day-list">
            {weekDays.map((d) => {
              const dTasks = s.tasks.filter((t) => t.dayNumber === d.dayNumber);
              const publishedCount = dTasks.filter(
                (t) => t.status === "Published",
              ).length;
              const draftCount = dTasks.filter(
                (t) => t.status === "Draft",
              ).length;
              const isSelected = activeDay?.dayNumber === d.dayNumber;
              const isUnlocked = Boolean(activeUnlocks[d.dayNumber]);
              return (
                <button
                  type="button"
                  key={d.dayNumber}
                  className={
                    "studio-day-btn" + (isSelected ? " selected" : "")
                  }
                  onClick={() => setSelectedDayNum(d.dayNumber)}
                >
                  <span className="day-num">
                    {String(d.dayNumber).padStart(2, "0")}
                  </span>
                  <span className="grow">
                    <strong>{d.title}</strong>
                    <small>
                      {dTasks.length === 0
                        ? "Empty"
                        : `${publishedCount} live${draftCount ? ` · ${draftCount} draft` : ""}`}
                      {isUnlocked ? " · Early unlock" : ""}
                    </small>
                  </span>
                  {isUnlocked && <Unlock size={14} className="light" />}
                </button>
              );
            })}
          </div>
        </aside>

        <section className="studio-canvas panel">
          {activeDay && (
            <>
              <div className="panel-head">
                <div>
                  <span className="eyebrow">
                    Week {safeWeek} · Day{" "}
                    {String(activeDay.dayNumber).padStart(2, "0")} of{" "}
                    {totalDays}
                  </span>
                  <h2>{activeDay.title}</h2>
                </div>
                <div className="actions">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Previous day"
                    disabled={activeDay.dayNumber <= 1}
                    onClick={() => jumpToDay(activeDay.dayNumber - 1)}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Next day"
                    disabled={activeDay.dayNumber >= totalDays}
                    onClick={() => jumpToDay(activeDay.dayNumber + 1)}
                  >
                    <ChevronRight size={16} />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => edit("day_title", activeDay)}
                  >
                    <Pencil size={14} />
                    Rename
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      edit("task", { dayNumber: activeDay.dayNumber })
                    }
                  >
                    <Plus size={15} />
                    Add activity
                  </button>
                </div>
              </div>

              {activeCohortId && (
                <div className="filters">
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={!!activeUnlocks[activeDay.dayNumber]}
                      disabled={busy}
                      onChange={(e) =>
                        act({
                          action: "unlock",
                          cohort: activeCohortId,
                          day: activeDay.dayNumber,
                          open: e.target.checked,
                        })
                      }
                    />
                    Release Day {activeDay.dayNumber} early for selected cohort
                  </label>
                </div>
              )}

              <div className="panel-body">
                {!dayTasks.length ? (
                  <div className="studio-empty">
                    <BookOpen size={24} />
                    <h3>No activities on Day {activeDay.dayNumber} yet</h3>
                    <p>
                      Add a video lesson, practical assignment, cover image,
                      HTML widget, or blueprint prompt.
                    </p>
                    <button
                      type="button"
                      className="primary"
                      onClick={() =>
                        edit("task", { dayNumber: activeDay.dayNumber })
                      }
                    >
                      <Plus size={15} />
                      Add first activity
                    </button>
                  </div>
                ) : previewMode ? (
                  <div className="studio-preview-wrap">
                    <p className="notice">
                      Member preview — showing how Day {activeDay.dayNumber}{" "}
                      renders for active members (includes Draft items for
                      review).
                    </p>
                    <DayActivities
                      s={s}
                      tasks={dayTasks}
                      staff={false}
                      available
                      preview
                      edit={edit}
                      act={act}
                      busy={busy}
                    />
                  </div>
                ) : (
                  <div className="studio-cards">
                    {dayTasks.map((t) => {
                      const bp = s.blueprints.find((b) => b.taskId === t.id);
                      const embed = parseVideoEmbed(t.videoUrl);
                      return (
                        <article className="studio-card" key={t.id}>
                          {t.imageUrl && (
                            <img
                              src={t.imageUrl}
                              alt={t.title}
                              className="studio-card-thumb"
                            />
                          )}
                          <div className="studio-card-body">
                            <div className="studio-card-top">
                              <div>
                                <small>
                                  {t.type} ·{" "}
                                  {t.isMandatory ? "Required" : "Optional"} ·{" "}
                                  {t.xpValue} XP · {t.estimatedTime}
                                </small>
                                <h3>{t.title}</h3>
                              </div>
                              <span
                                className={
                                  "badge " +
                                  (t.status === "Published"
                                    ? "good"
                                    : t.status === "Draft"
                                      ? "amber"
                                      : "")
                                }
                              >
                                {t.status}
                              </span>
                            </div>
                            <p className="studio-card-desc">{t.instructions}</p>
                            <div className="studio-media-chips">
                              {t.imageUrl && (
                                <span className="badge">
                                  <ImageIcon size={12} /> Cover image
                                </span>
                              )}
                              {embed && (
                                <span className="badge">
                                  <Film size={12} /> {embed.provider} video
                                </span>
                              )}
                              {t.videoUrl && !embed && (
                                <span className="badge">Resource link</span>
                              )}
                              {t.embedHtml && (
                                <span className="badge">
                                  <Code2 size={12} /> HTML embed
                                </span>
                              )}
                              {bp && (
                                <span className="badge">
                                  <Sparkles size={12} /> Blueprint
                                </span>
                              )}
                            </div>
                            <div className="actions">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => edit("task", t)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => togglePublish(t)}
                              >
                                <Send size={13} />
                                {t.status === "Published"
                                  ? "Unpublish"
                                  : "Publish"}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  edit("task", {
                                    ...t,
                                    id: undefined,
                                    title: t.title + " (copy)",
                                    status: "Draft",
                                  })
                                }
                              >
                                <Copy size={13} />
                                Duplicate
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  edit("blueprint", bp ? bp : { taskId: t.id })
                                }
                              >
                                {bp ? "Edit blueprint" : "Add blueprint"}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Delete activity "${t.title}"?`,
                                    )
                                  ) {
                                    act({ action: "delete_task", id: t.id });
                                  }
                                }}
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Preparation checklist</h2>
          <button
            type="button"
            className="primary"
            onClick={() => edit("prep")}
          >
            <Plus size={15} />
            Add item
          </button>
        </div>
        {s.prep.length ? (
          <div className="list">
            {s.prep.map((p) => (
              <div className="row" key={p.id}>
                <span className="grow">{p.text}</span>
                <div className="actions">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => edit("prep", p)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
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
          <p className="blank">No preparation checklist items yet.</p>
        )}
      </section>
    </>
  );
}

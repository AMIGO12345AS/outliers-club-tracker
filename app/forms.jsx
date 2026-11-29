"use client";
import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { roles, statuses, categories, addDays } from "../lib/tracker/rules.mjs";
const opt = (name, items, value) => ({ name, items, value });
const field = (name, label, value = "", type = "text", extra = {}) => ({
  name,
  label,
  value,
  type,
  ...extra,
});
const choice = (name, label, items, value) => ({
  ...opt(name, items, value),
  label,
  type: "select",
});
const check = (name, label, value = false) =>
  field(name, label, !!value, "checkbox");
const options = (xs) => xs.map((x) => [x, x]);
export function formFor(kind, s, row = {}) {
  const cs = s.cohorts.map((c) => [c.id, c.name]),
    members = s.members?.map((p) => [p.id, p.name]) || [],
    fin = ["founder", "developer"].includes(s.user.role);
  switch (kind) {
    case "invite":
      return {
        title: "Invite a member",
        action: "invite",
        base: { role: "member" },
        fields: [
          field("name", "Full name"),
          field("email", "Sign-in email", "", "email"),
          choice("cohort", "Cohort", cs, cs[0]?.[0]),
        ],
        save: "Create invitation",
        note: "The member can sign in with this email once they have access to the site. Share the site link with them.",
      };
    case "staff":
      return {
        title: "Invite staff",
        action: "invite",
        fields: [
          field("name", "Full name"),
          field("email", "Sign-in email", "", "email"),
          choice(
            "role",
            "Workspace role",
            [
              ["manager", roles.manager],
              ["developer", roles.developer],
            ],
            "manager",
          ),
        ],
        save: "Create invitation",
      };
    case "member":
      return {
        title: row.name,
        action: "member",
        base: { person: row.id },
        fields: [
          choice("status", "Membership", options(statuses), row.status),
          field("expiry", "Expiry date", row.expiry || "", "date", {
            optional: true,
          }),
          field("notes", "Staff notes", row.notes, "textarea", {
            optional: true,
          }),
          check("flagged", "Flag for follow-up", row.flagged),
          check("contacted", "Mark contacted today"),
        ],
        extend: true,
      };
    case "cohort":
      return {
        title: row.id ? "Edit cohort" : "Create cohort",
        action: "cohort",
        base: { id: row.id },
        fields: [
          field("name", "Cohort name", row.name),
          field("start", "First programme day", row.start || s.today, "date"),
          choice(
            "pause",
            "Offline break after day 18",
            [
              [0, "No break"],
              [1, "1 day"],
              [2, "2 days"],
            ],
            row.pause || 0,
          ),
        ],
        numeric: ["pause"],
      };
    case "event":
      return {
        title: "Schedule an event",
        action: "event",
        fields: [
          field("title", "Event title"),
          choice("cohort", "Cohort", cs, row.cohort || cs[0]?.[0]),
          field("date", "Event date", s.today, "date"),
          field("time", "Time in India", "20:00", "time"),
          field("location", "Location or meeting link"),
        ],
      };
    case "programme":
      return {
        title: s.weeks.length ? "Edit programme" : "Create programme",
        action: "programme",
        fields: [
          field("name", "Programme name", s.programmeName),
          ...Array.from({length:4}, (_, i) => field("week"+(i+1), "Week "+(i+1)+" title", s.weeks[i]?.theme)),
        ],
      };
    case "task":
      return {
        title: row.id ? "Edit activity" : "Add activity",
        action: "task",
        base: { id: row.id },
        fields: [
          field("title", "Title", row.title),
          field("dayNumber", "Programme day", row.dayNumber || 1, "number", {
            min: 1,
            max: 28,
          }),
          choice(
            "type",
            "Activity type",
            options([
              "Live workshop",
              "Video lesson",
              "Practical assignment",
              "Guest session",
              "Weekly reflection",
              "Personal blueprint",
            ]),
            row.type || "Practical assignment",
          ),
          field("instructions", "Instructions", row.instructions, "textarea"),
          field("estimatedTime", "Duration", row.estimatedTime || "15 min"),
          field("videoUrl", "Resource URL", row.videoUrl || "", "url", {
            optional: true,
          }),
          choice(
            "status",
            "Publication",
            options(["Published", "Draft", "Archived"]),
            row.status || "Draft",
          ),
          check(
            "isMandatory",
            "Required for daily completion",
            row.isMandatory ?? true,
          ),
        ],
        numeric: ["dayNumber"],
      };
    case "payment":
      return {
        title: "Record payment",
        action: "payment",
        fields: [
          choice("person", "Member", members, members[0]?.[0]),
          choice("category", "Category", options(categories), categories[0]),
          field("amount", "Amount in rupees", s.config.initial, "number", {
            min: 0.01,
            max: 1000000,
            step: 0.01,
          }),
          field("reference", "Unique transaction reference"),
          choice(
            "method",
            "Payment method",
            options(["UPI", "Bank transfer", "Cash", "Card", "Other"]),
            "UPI",
          ),
          field("date", "Payment date", s.today, "date", { max: s.today }),
        ],
        convert: (v) => ({ ...v, amount: Math.round(Number(v.amount) * 100) }),
        save: "Record for review",
      };
    case "config":
      return {
        title: "Programme settings",
        action: "config",
        fields: [
          ...Object.entries({
            mandatory: "Required activity XP",
            optional: "Optional activity XP",
            blueprint: "Blueprint XP",
            ...(fin
              ? {
                  initial: "Programme price (₹)",
                  monthly: "Monthly renewal price (₹)",
                }
              : {}),
          }).map(([k, l]) =>
            field(k, l, s.config[k], "number", {
              min: 0,
              max: ["initial", "monthly"].includes(k) ? 1000000 : 1000,
            }),
          ),
        ],
        numeric: Object.keys(s.config),
      };
    case "profile":
      return {
        title: "Profile preferences",
        action: "profile",
        fields: [
          field("alias", "Display name", s.user.alias),
          check(
            "opted",
            "Show my display name and XP on the cohort leaderboard",
            s.user.opted,
          ),
        ],
      };
    default:
      throw Error("Unknown form");
  }
}
export function Editor({ spec, close, save, busy }) {
  const ref = useRef(null),
    id = useId(),
    [values, set] = useState(() =>
      Object.fromEntries(spec.fields.map((f) => [f.name, f.value ?? ""])),
    ),
    [error, setError] = useState("");
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  const change = (k, v) => set((old) => ({ ...old, [k]: v }));
  async function submit(e) {
    e.preventDefault();
    setError("");
    let body = { ...values, ...spec.base, action: spec.action };
    for (const key of spec.numeric || []) body[key] = Number(body[key]);
    if (spec.convert) body = spec.convert(body);
    try {
      await save(body);
      close();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <div className="dialog-head">
          <h2 id={id}>{spec.title}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close"
            onClick={close}
            disabled={busy}
          >
            <X size={19} />
          </button>
        </div>
        {spec.note && <p>{spec.note}</p>}
        <div className="form-grid">
          {spec.fields.map((f) => (
            <label
              key={f.name}
              className={f.type === "checkbox" ? "check-field" : "field"}
            >
              {f.type !== "checkbox" && <span>{f.label}</span>}
              {f.type === "select" ? (
                <select
                  aria-label={f.label}
                  value={values[f.name]}
                  onChange={(e) => change(f.name, e.target.value)}
                  required
                >
                  {f.items.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : f.type === "checkbox" ? (
                <>
                  <input
                    type="checkbox"
                    checked={values[f.name]}
                    onChange={(e) => change(f.name, e.target.checked)}
                  />
                  {f.label}
                </>
              ) : f.type === "textarea" ? (
                <textarea
                  rows={3}
                  value={values[f.name]}
                  onChange={(e) => change(f.name, e.target.value)}
                  required={!f.optional}
                />
              ) : (
                <input
                  type={f.type}
                  value={values[f.name]}
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  onChange={(e) => change(f.name, e.target.value)}
                  required={!f.optional}
                />
              )}
            </label>
          ))}
        </div>
        {spec.extend && (
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              const today = new Intl.DateTimeFormat("sv-SE", {
                timeZone: "Asia/Kolkata",
              }).format(new Date());
              change(
                "expiry",
                addDays(values.expiry > today ? values.expiry : today, 30),
              );
              change("status", "Active continuation");
            }}
          >
            Extend continuation by 30 days
          </button>
        )}
        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
        <div className="dialog-foot">
          <button type="button" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : spec.save || "Save changes"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

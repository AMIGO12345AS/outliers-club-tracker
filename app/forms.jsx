"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useId, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import {
  roles,
  statuses,
  categories,
  paymentMethods,
  taskStatuses,
  taskTypes,
  addDays,
} from "../lib/tracker/rules.mjs";
import { buildSandboxedHtml, parseVideoEmbed } from "../lib/media/embed";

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

async function compressImageToDataUrl(file) {
  const bitmap = await createImageBitmap(file);
  const maxWidth = 1200;
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const webp = canvas.toDataURL("image/webp", 0.8);
  if (webp.length <= 380000) return webp;
  return canvas.toDataURL("image/jpeg", 0.72);
}

export function formFor(kind, s, row = {}) {
  const cs = s.cohorts.map((c) => [c.id, c.name]);
  const members = s.members?.map((p) => [p.id, p.name]) || [];
  const fin = ["founder", "developer"].includes(s.user.role);
  const totalDays = s.totalDays || 28;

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
        today: s.today,
        fields: [
          field("name", "Full name", row.name),
          ...(!row.claimed || s.user.role === "founder"
            ? [field("email", "Sign-in email", row.email, "email")]
            : []),
          ...(cs.length
            ? [choice("cohort", "Cohort", cs, row.cohort || cs[0]?.[0])]
            : []),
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
        title: row.id ? "Edit event" : "Schedule an event",
        action: "event",
        base: { id: row.id },
        fields: [
          field("title", "Event title", row.title || ""),
          choice("cohort", "Cohort", cs, row.cohort || cs[0]?.[0]),
          field("date", "Event date", row.date || s.today, "date"),
          field("time", "Time in India", row.time || "20:00", "time"),
          field("location", "Location or meeting link", row.location || ""),
        ],
      };
    case "programme": {
      const initialDays = s.totalDays || 28;
      return {
        title: s.weeks.length ? "Edit programme" : "Create programme",
        action: "programme",
        dynamicWeeks: true,
        existingWeeks: s.weeks || [],
        fields: [
          field("name", "Programme name", s.programmeName),
          field("totalDays", "Programme duration (days)", initialDays, "number", {
            min: 7,
            max: 90,
          }),
          ...Array.from({ length: Math.ceil(initialDays / 7) }, (_, i) => [
            field(
              "week" + (i + 1),
              "Week " + (i + 1) + " title",
              s.weeks[i]?.theme || "Week " + (i + 1),
            ),
            field(
              "objective" + (i + 1),
              "Week " + (i + 1) + " objective",
              s.weeks[i]?.objective || "",
              "text",
              { optional: true },
            ),
          ]).flat(),
        ],
        numeric: ["totalDays"],
      };
    }
    case "day_title":
      return {
        title: "Rename Day " + row.dayNumber,
        action: "day_title",
        base: { dayNumber: row.dayNumber },
        fields: [
          field("title", "Day title", row.title || "Day " + row.dayNumber),
        ],
      };
    case "task":
      return {
        title: row.id ? "Edit activity" : "Add activity",
        action: "task",
        wide: true,
        base: { id: row.id },
        fields: [
          field("title", "Title", row.title),
          field("dayNumber", "Programme day", row.dayNumber || 1, "number", {
            min: 1,
            max: totalDays,
          }),
          choice(
            "type",
            "Activity type",
            options(taskTypes),
            row.type || "Practical assignment",
          ),
          field("instructions", "Instructions", row.instructions, "textarea"),
          field("estimatedTime", "Duration", row.estimatedTime || "15 min"),
          field("imageUrl", "Cover image (upload or HTTPS URL)", row.imageUrl || "", "image", {
            optional: true,
          }),
          field(
            "videoUrl",
            "Video or resource URL (YouTube, Vimeo, Loom, or HTTPS link)",
            row.videoUrl || "",
            "video",
            { optional: true },
          ),
          field(
            "embedHtml",
            "Embedded HTML widget (optional, rendered in sandbox)",
            row.embedHtml || "",
            "html",
            { optional: true },
          ),
          field(
            "customXP",
            "Custom XP (leave blank for default)",
            row.customXP ?? "",
            "number",
            { min: 0, max: 1000, optional: true },
          ),
          choice(
            "status",
            "Publication",
            options(taskStatuses),
            row.status || "Draft",
          ),
          check(
            "isMandatory",
            "Required for daily completion",
            row.isMandatory ?? true,
          ),
        ],
        numeric: ["dayNumber"],
        convert: (v) => ({
          ...v,
          customXP:
            v.customXP === "" || v.customXP === null || v.customXP === undefined
              ? null
              : Number(v.customXP),
        }),
      };
    case "blueprint":
      return {
        title: row.id ? "Edit blueprint" : "Add blueprint",
        action: "blueprint",
        base: { id: row.id, taskId: row.taskId },
        fields: [
          field(
            "instructions",
            "Blueprint instructions",
            row.instructions || "",
            "textarea",
          ),
          field("aiPrompt", "AI prompt", row.aiPrompt || "", "textarea"),
        ],
      };
    case "prep":
      return {
        title: row.id ? "Edit preparation item" : "Add preparation item",
        action: "prep",
        base: { id: row.id },
        fields: [field("text", "Checklist item", row.text || "")],
      };
    case "payment": {
      const verifiedPayments = (s.payments || [])
        .filter((p) => p.status === "Verified" && p.category !== "Refund")
        .map((p) => {
          const memberName =
            s.members?.find((m) => m.id === p.person)?.name || "Member";
          return [
            p.id,
            `${memberName} · ${p.reference} (₹${(p.amount / 100).toFixed(2)})`,
          ];
        });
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
          choice("method", "Payment method", options(paymentMethods), "UPI"),
          field("date", "Payment date", s.today, "date", { max: s.today }),
          ...(verifiedPayments.length
            ? [
                {
                  ...choice(
                    "refundOf",
                    "Original payment (only if Refund)",
                    [["", "None / Not linked"], ...verifiedPayments],
                    "",
                  ),
                  optional: true,
                },
              ]
            : []),
        ],
        convert: (v) => ({
          ...v,
          amount: Math.round(Number(v.amount) * 100),
          refundOf:
            v.category === "Refund" && v.refundOf ? v.refundOf : undefined,
        }),
        save: "Record for review",
      };
    }
    case "edit_payment":
      return {
        title: "Edit pending payment",
        action: "edit_payment",
        base: { id: row.id },
        fields: [
          choice("category", "Category", options(categories), row.category),
          field("amount", "Amount in rupees", row.amount / 100, "number", {
            min: 0.01,
            max: 1000000,
            step: 0.01,
          }),
          field("reference", "Unique transaction reference", row.reference),
          choice("method", "Payment method", options(paymentMethods), row.method),
          field("date", "Payment date", row.date, "date", { max: s.today }),
        ],
        convert: (v) => ({ ...v, amount: Math.round(Number(v.amount) * 100) }),
        save: "Update payment",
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
  const ref = useRef(null);
  const id = useId();
  const [values, set] = useState(() =>
    Object.fromEntries(spec.fields.map((f) => [f.name, f.value ?? ""])),
  );
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [showHtmlPreview, setShowHtmlPreview] = useState(false);

  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);

  const change = (k, v) => set((old) => ({ ...old, [k]: v }));

  async function handleImageFile(fieldName, file) {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (res.ok && data.url) {
        change(fieldName, data.url);
      } else if (data.fallback) {
        const compressed = await compressImageToDataUrl(file);
        change(fieldName, compressed);
      } else {
        throw new Error(data.error || "Image upload failed.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
    }
  }

  // Dynamically expand/shrink week fields when programme duration changes.
  const activeFields = spec.dynamicWeeks
    ? [
        spec.fields[0],
        spec.fields[1],
        ...Array.from(
          {
            length: Math.min(
              13,
              Math.max(1, Math.ceil(Number(values.totalDays || 28) / 7)),
            ),
          },
          (_, i) => [
            field(
              "week" + (i + 1),
              "Week " + (i + 1) + " title",
              spec.existingWeeks?.[i]?.theme || "Week " + (i + 1),
            ),
            field(
              "objective" + (i + 1),
              "Week " + (i + 1) + " objective",
              spec.existingWeeks?.[i]?.objective || "",
              "text",
              { optional: true },
            ),
          ],
        ).flat(),
      ]
    : spec.fields;

  async function submit(e) {
    e.preventDefault();
    setError("");
    let body = { ...values, ...spec.base, action: spec.action };
    if (spec.dynamicWeeks) {
      const weekCount = Math.min(
        13,
        Math.max(1, Math.ceil(Number(values.totalDays || 28) / 7)),
      );
      for (let i = 1; i <= weekCount; i++) {
        if (!body["week" + i]) body["week" + i] = "Week " + i;
      }
    }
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
      className={spec.wide ? "wide-dialog" : ""}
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
          {activeFields.map((f) => {
            const val = values[f.name] ?? f.value ?? "";
            const videoEmbed = f.type === "video" ? parseVideoEmbed(val) : null;
            return (
              <div
                key={f.name}
                className={f.type === "checkbox" ? "check-field" : "field"}
              >
                {f.type !== "checkbox" && <label>{f.label}</label>}
                {f.type === "select" ? (
                  <select
                    aria-label={f.label}
                    value={val}
                    onChange={(e) => change(f.name, e.target.value)}
                    required={!f.optional}
                  >
                    {f.items.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                ) : f.type === "checkbox" ? (
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={Boolean(val)}
                      onChange={(e) => change(f.name, e.target.checked)}
                    />
                    {f.label}
                  </label>
                ) : f.type === "image" ? (
                  <div className="media-field">
                    <div className="media-upload-row">
                      <input
                        type="text"
                        placeholder="https://... or upload an image"
                        value={val.startsWith("data:") ? "(Uploaded image)" : val}
                        onChange={(e) => change(f.name, e.target.value)}
                      />
                      <label className="button">
                        <Upload size={14} />
                        {uploading ? "Uploading…" : "Upload"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          hidden
                          disabled={uploading || busy}
                          onChange={(e) =>
                            handleImageFile(f.name, e.target.files?.[0])
                          }
                        />
                      </label>
                      {val && (
                        <button
                          type="button"
                          onClick={() => change(f.name, "")}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    {val && (
                      <img
                        src={val}
                        alt="Cover preview"
                        className="media-preview-img"
                      />
                    )}
                  </div>
                ) : f.type === "video" ? (
                  <div className="media-field">
                    <input
                      type="url"
                      placeholder="https://youtube.com/watch?v=... or https://vimeo.com/..."
                      value={val}
                      onChange={(e) => change(f.name, e.target.value)}
                      required={!f.optional}
                    />
                    {videoEmbed && (
                      <div className="video-frame compact">
                        <iframe
                          src={videoEmbed.embedUrl}
                          title={`${videoEmbed.provider} preview`}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    )}
                  </div>
                ) : f.type === "html" ? (
                  <div className="media-field">
                    <textarea
                      rows={4}
                      className="code-input"
                      placeholder="<div>Paste a small HTML snippet or interactive widget...</div>"
                      value={val}
                      onChange={(e) => change(f.name, e.target.value)}
                    />
                    {val.trim() && (
                      <>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => setShowHtmlPreview((v) => !v)}
                        >
                          {showHtmlPreview
                            ? "Hide HTML preview"
                            : "Preview HTML embed"}
                        </button>
                        {showHtmlPreview && (
                          <iframe
                            className="html-embed"
                            title="HTML embed preview"
                            sandbox="allow-scripts allow-popups allow-forms"
                            srcDoc={buildSandboxedHtml(val)}
                          />
                        )}
                      </>
                    )}
                  </div>
                ) : f.type === "textarea" ? (
                  <textarea
                    rows={3}
                    value={val}
                    onChange={(e) => change(f.name, e.target.value)}
                    required={!f.optional}
                  />
                ) : (
                  <input
                    type={f.type}
                    value={val}
                    min={f.min}
                    max={f.max}
                    step={f.step}
                    onChange={(e) => change(f.name, e.target.value)}
                    required={!f.optional}
                  />
                )}
              </div>
            );
          })}
        </div>
        {spec.extend && (
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              const today = spec.today;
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
          <button className="primary" disabled={busy || uploading}>
            {busy ? "Saving…" : spec.save || "Save changes"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

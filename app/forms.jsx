"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useId, useRef, useState } from "react";
import {
  CalendarDays,
  Code2,
  Eye,
  Film,
  Image as ImageIcon,
  Layers,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  roles,
  statuses,
  categories,
  paymentMethods,
  taskStatuses,
  taskTypes,
  addDays,
  scheduled,
  extractPhone,
  mergePhoneInNotes,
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

const DURATION_PRESETS = [
  [14, "14d · 2 wks"],
  [21, "21d · 3 wks"],
  [28, "28d · 4 wks"],
  [45, "45d · 7 wks"],
  [60, "60d · 9 wks"],
];

const HTML_SNIPPETS = [
  [
    "Callout card",
    `<div style="padding:14px 16px;border-left:3px solid #38bdf8;background:#101827;border-radius:6px;color:#e2e8f0;font-family:sans-serif;font-size:14px;">
  <strong style="color:#fff;display:block;margin-bottom:4px;">Key takeaway</strong>
  Focus on shipping one concrete deliverable before midnight today.
</div>`,
  ],
  [
    "Quick checklist",
    `<div style="padding:14px 16px;background:#10131a;border:1px solid #1f2430;border-radius:6px;color:#e2e8f0;font-family:sans-serif;font-size:14px;">
  <strong style="color:#fff;display:block;margin-bottom:8px;">Before you finish</strong>
  <label style="display:flex;gap:8px;margin:6px 0;"><input type="checkbox" /> Watch the lesson video</label>
  <label style="display:flex;gap:8px;margin:6px 0;"><input type="checkbox" /> Post your takeaway in the club</label>
</div>`,
  ],
  [
    "Action button",
    `<div style="padding:16px;background:#10131a;border:1px solid #1f2430;border-radius:6px;font-family:sans-serif;display:flex;align-items:center;justify-content:space-between;gap:12px;">
  <div>
    <strong style="color:#fff;display:block;font-size:14px;">Worksheet template</strong>
    <span style="color:#94a3b8;font-size:12px;">Make a copy to complete today's exercise</span>
  </div>
  <a href="https://outliersclub.in" target="_blank" rel="noreferrer" style="background:#2563eb;color:#fff;padding:8px 14px;border-radius:6px;text-decoration:none;font-weight:600;font-size:13px;">Open</a>
</div>`,
  ],
];

const shortDate = (d) =>
  d
    ? new Date(d + "T12:00:00Z").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";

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
          field("phone", "WhatsApp / Phone", "", "tel", {
            optional: true,
            placeholder: "+91 9876543210",
          }),
          choice("cohort", "Cohort", cs, row.cohort || cs[0]?.[0]),
        ],
        convert: (body) => {
          const notes = mergePhoneInNotes("", body.phone);
          const next = { ...body, notes };
          delete next.phone;
          return next;
        },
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
    case "member": {
      const currentPhone = extractPhone(row.notes);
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
          field(
            "phone",
            "WhatsApp / Phone",
            currentPhone ? `+${currentPhone}` : "",
            "tel",
            {
              optional: true,
              placeholder: "+91 9876543210",
            },
          ),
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
        convert: (body) => {
          const notes = mergePhoneInNotes(body.notes, body.phone);
          const next = { ...body, notes };
          delete next.phone;
          return next;
        },
        extend: true,
      };
    }
    case "cohort":
      return {
        title: row.id ? "Edit cohort" : "Create cohort",
        action: "cohort",
        cohortTimeline: true,
        totalDays,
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
        save: row.id ? "Save cohort" : "Create cohort",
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
        wide: true,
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
        taskComposer: true,
        totalDays,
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
          field(
            "imageUrl",
            "Cover image (upload or HTTPS URL)",
            row.imageUrl || "",
            "image",
            { optional: true },
          ),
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
        save: row.id ? "Save activity" : "Create activity",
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
  const [dragging, setDragging] = useState(false);
  const [showHtmlPreview, setShowHtmlPreview] = useState(false);
  const [composerTab, setComposerTab] = useState("basics");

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

  function renderField(f) {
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
            <div
              className={"dropzone" + (dragging ? " dragging" : "")}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) handleImageFile(f.name, dropped);
              }}
            >
              <ImageIcon size={18} className="light" />
              <div className="grow">
                <strong>
                  {uploading
                    ? "Uploading image…"
                    : "Drag & drop cover image or browse"}
                </strong>
                <small>PNG, JPEG, WebP, or GIF · max 5 MB</small>
              </div>
              <label className="button">
                <Upload size={14} />
                {uploading ? "Uploading…" : "Upload"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  disabled={uploading || busy}
                  onChange={(e) => handleImageFile(f.name, e.target.files?.[0])}
                />
              </label>
            </div>
            <div className="media-upload-row">
              <input
                type="text"
                className="grow"
                placeholder="Or paste an HTTPS image URL..."
                value={val.startsWith("data:") ? "(Uploaded image)" : val}
                onChange={(e) => change(f.name, e.target.value)}
              />
              {val && (
                <button type="button" onClick={() => change(f.name, "")}>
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
            <div className="media-upload-row">
              <input
                type="url"
                className="grow"
                placeholder="https://youtube.com/watch?v=... or https://vimeo.com/..."
                value={val}
                onChange={(e) => change(f.name, e.target.value)}
                required={!f.optional}
              />
              {videoEmbed && (
                <span className="badge good">
                  <Film size={12} /> {videoEmbed.provider}
                </span>
              )}
            </div>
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
            <div className="preset-pills">
              <small>Quick snippets:</small>
              {HTML_SNIPPETS.map(([label, code]) => (
                <button
                  type="button"
                  key={label}
                  className="pill-btn"
                  onClick={() => {
                    change(f.name, code);
                    setShowHtmlPreview(true);
                  }}
                >
                  <Sparkles size={12} />
                  {label}
                </button>
              ))}
            </div>
            <textarea
              rows={4}
              className="code-input"
              placeholder="<div>Paste a small HTML snippet or interactive widget...</div>"
              value={val}
              onChange={(e) => change(f.name, e.target.value)}
            />
            {val.trim() && (
              <>
                <div className="actions">
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setShowHtmlPreview((v) => !v)}
                  >
                    {showHtmlPreview
                      ? "Hide HTML preview"
                      : "Preview HTML embed"}
                  </button>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => change(f.name, "")}
                  >
                    Clear HTML
                  </button>
                </div>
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
            rows={4}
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
  }

  const byName = Object.fromEntries(spec.fields.map((f) => [f.name, f]));
  const mediaCount =
    (values.imageUrl ? 1 : 0) +
    (values.videoUrl ? 1 : 0) +
    (values.embedHtml?.trim() ? 1 : 0);

  const weekCount = spec.dynamicWeeks
    ? Math.min(13, Math.max(1, Math.ceil(Number(values.totalDays || 28) / 7)))
    : 0;
  const totalProgrammeDays = spec.dynamicWeeks
    ? Math.min(90, Math.max(7, Number(values.totalDays || 28)))
    : spec.totalDays || 28;

  const cohortPreview =
    spec.cohortTimeline && values.start
      ? {
          start: values.start,
          pause: Number(values.pause || 0),
          end: scheduled(
            { start: values.start, pause: Number(values.pause || 0) },
            spec.totalDays || 28,
          ),
          day18: scheduled(
            { start: values.start, pause: Number(values.pause || 0) },
            Math.min(18, spec.totalDays || 28),
          ),
        }
      : null;

  const previewVideo = spec.taskComposer
    ? parseVideoEmbed(values.videoUrl)
    : null;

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

        {spec.taskComposer ? (
          <>
            <div className="modal-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={composerTab === "basics"}
                onClick={() => setComposerTab("basics")}
              >
                <Layers size={14} />
                Basics
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={composerTab === "media"}
                onClick={() => setComposerTab("media")}
              >
                <ImageIcon size={14} />
                Media &amp; embeds
                {mediaCount > 0 && (
                  <span className="badge good">{mediaCount}</span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={composerTab === "preview"}
                onClick={() => setComposerTab("preview")}
              >
                <Eye size={14} />
                Live preview
              </button>
            </div>

            <div className="form-grid">
              {composerTab === "basics" && (
                <>
                  {renderField(byName.title)}
                  <div className="field-row-2">
                    {renderField(byName.dayNumber)}
                    {renderField(byName.type)}
                  </div>
                  {renderField(byName.instructions)}
                  <div className="field-row-2">
                    {renderField(byName.estimatedTime)}
                    {renderField(byName.customXP)}
                  </div>
                  <div className="field-row-2 align-end">
                    {renderField(byName.status)}
                    {renderField(byName.isMandatory)}
                  </div>
                </>
              )}

              {composerTab === "media" && (
                <>
                  {renderField(byName.imageUrl)}
                  {renderField(byName.videoUrl)}
                  {renderField(byName.embedHtml)}
                </>
              )}

              {composerTab === "preview" && (
                <div className="preview-card">
                  <div className="preview-card-head">
                    <span className="eyebrow">
                      Day {values.dayNumber || 1} · {values.type} ·{" "}
                      {values.isMandatory ? "Required" : "Optional"} ·{" "}
                      {values.estimatedTime || "15 min"}
                    </span>
                    <h3>{values.title || "Untitled activity"}</h3>
                  </div>
                  {values.imageUrl && (
                    <figure className="activity-cover">
                      <img
                        src={values.imageUrl}
                        alt={values.title || "Cover"}
                      />
                    </figure>
                  )}
                  <p>
                    {values.instructions ||
                      "Add instructions in the Basics tab to preview them here."}
                  </p>
                  {previewVideo ? (
                    <div className="video-frame">
                      <iframe
                        src={previewVideo.embedUrl}
                        title="Video preview"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  ) : values.videoUrl ? (
                    <a
                      href={values.videoUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open resource
                    </a>
                  ) : null}
                  {values.embedHtml?.trim() && (
                    <iframe
                      className="html-embed"
                      title="HTML embed preview"
                      sandbox="allow-scripts allow-popups allow-forms"
                      srcDoc={buildSandboxedHtml(values.embedHtml)}
                    />
                  )}
                  {!values.imageUrl &&
                    !values.videoUrl &&
                    !values.embedHtml?.trim() && (
                      <small>
                        <Code2 size={13} /> Add a cover image, video, or HTML
                        widget in the Media &amp; embeds tab.
                      </small>
                    )}
                </div>
              )}
            </div>
          </>
        ) : spec.dynamicWeeks ? (
          <div className="form-grid">
            <div className="field-row-2">
              {renderField(spec.fields[0])}
              {renderField(spec.fields[1])}
            </div>
            <div className="preset-pills">
              <small>Quick presets:</small>
              {DURATION_PRESETS.map(([days, label]) => (
                <button
                  type="button"
                  key={days}
                  className={
                    "pill-btn" +
                    (Number(values.totalDays) === days ? " active" : "")
                  }
                  onClick={() => change("totalDays", days)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="week-editor-grid">
              {Array.from({ length: weekCount }, (_, i) => {
                const startDay = i * 7 + 1;
                const endDay = Math.min(totalProgrammeDays, (i + 1) * 7);
                const wkKey = "week" + (i + 1);
                const objKey = "objective" + (i + 1);
                return (
                  <div className="week-editor-card" key={wkKey}>
                    <span className="eyebrow">
                      Week {i + 1} · Days {startDay}–{endDay}
                    </span>
                    <div className="field-row-2">
                      <div className="field">
                        <label>Theme title</label>
                        <input
                          type="text"
                          value={
                            values[wkKey] ??
                            spec.existingWeeks?.[i]?.theme ??
                            "Week " + (i + 1)
                          }
                          onChange={(e) => change(wkKey, e.target.value)}
                          required
                        />
                      </div>
                      <div className="field">
                        <label>Objective (optional)</label>
                        <input
                          type="text"
                          placeholder="What members achieve this week"
                          value={
                            values[objKey] ??
                            spec.existingWeeks?.[i]?.objective ??
                            ""
                          }
                          onChange={(e) => change(objKey, e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="form-grid">
            {spec.fields.map((f) => renderField(f))}
            {cohortPreview && (
              <div className="timeline-preview">
                <div className="timeline-preview-head">
                  <CalendarDays size={15} className="light" />
                  <strong>Live schedule preview ({spec.totalDays} days)</strong>
                </div>
                <div className="timeline-stops">
                  <div>
                    <small>Day 1 · Start</small>
                    <strong>{shortDate(cohortPreview.start)}</strong>
                  </div>
                  {cohortPreview.pause > 0 && (
                    <div>
                      <small>Offline break</small>
                      <strong>
                        {cohortPreview.pause}{" "}
                        {cohortPreview.pause === 1 ? "day" : "days"} after{" "}
                        {shortDate(cohortPreview.day18)}
                      </strong>
                    </div>
                  )}
                  <div>
                    <small>Day {spec.totalDays} · Finish</small>
                    <strong>{shortDate(cohortPreview.end)}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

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

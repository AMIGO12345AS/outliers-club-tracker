import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  index,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

export const cohorts = sqliteTable("cohorts", {
  id: text().primaryKey(),
  name: text().notNull(),
  start: text().notNull(),
  pause: integer().notNull().default(0),
});

export const cohortUnlocks = sqliteTable(
  "cohort_unlocks",
  {
    cohort: text()
      .notNull()
      .references(() => cohorts.id, { onDelete: "cascade" }),
    dayNumber: integer("day_number").notNull(),
  },
  (t) => [primaryKey({ columns: [t.cohort, t.dayNumber] })],
);

export const people = sqliteTable(
  "people",
  {
    id: text().primaryKey(),
    subject: text().unique(),
    email: text().notNull().unique(),
    role: text().notNull(),
    name: text().notNull(),
    alias: text().notNull(),
    cohort: text().references(() => cohorts.id),
    status: text().notNull(),
    joined: text().notNull(),
    expiry: text(),
    opted: integer().notNull().default(0),
    enabled: integer().notNull().default(1),
    notes: text().notNull().default(""),
    contact: text(),
    flagged: integer().notNull().default(0),
  },
  (t) => [index("people_cohort").on(t.cohort)],
);

export const tasks = sqliteTable("task_edits", {
  id: text().primaryKey(),
  data: text().notNull(),
});

export const settings = sqliteTable("settings", {
  id: text().primaryKey(),
  data: text().notNull(),
});

export const completions = sqliteTable(
  "completions",
  {
    person: text()
      .notNull()
      .references(() => people.id),
    task: text().notNull(),
    day: text().notNull(),
    ontime: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.person, t.task] }),
    index("completions_person").on(t.person),
  ],
);

export const events = sqliteTable(
  "events",
  {
    id: text().primaryKey(),
    cohort: text()
      .notNull()
      .references(() => cohorts.id),
    title: text().notNull(),
    date: text().notNull(),
    time: text().notNull(),
    location: text().notNull(),
  },
  (t) => [index("events_cohort_date").on(t.cohort, t.date, t.time)],
);

export const payments = sqliteTable(
  "payments",
  {
    id: text().primaryKey(),
    person: text()
      .notNull()
      .references(() => people.id),
    amount: integer().notNull(),
    category: text().notNull(),
    date: text().notNull(),
    reference: text().notNull(),
    method: text().notNull(),
    status: text().notNull(),
    refundOf: text("refund_of").references((): AnySQLiteColumn => payments.id),
    externalId: text("external_id"),
  },
  (t) => [
    uniqueIndex("payments_reference_active_unique")
      .on(t.reference)
      .where(sql`${t.status} != 'Rejected'`),
    uniqueIndex("payments_external_id_unique")
      .on(t.externalId)
      .where(sql`${t.externalId} IS NOT NULL`),
    index("payments_person").on(t.person),
    index("payments_date").on(t.date),
  ],
);

export const audit = sqliteTable(
  "audit",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    at: text().notNull(),
    actor: text().notNull(),
    action: text().notNull(),
    resource: text().notNull(),
    version: integer().notNull(),
    scope: text().notNull(),
  },
  (t) => [
    uniqueIndex("resource_revision").on(t.resource, t.version),
    index("audit_scope_id").on(t.scope, t.id),
    index("audit_actor_scope").on(t.actor, t.scope),
  ],
);

export const membershipChanges = sqliteTable(
  "membership_changes",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    person: text()
      .notNull()
      .references(() => people.id),
    day: text().notNull(),
    status: text().notNull(),
    expiry: text(),
    enabled: integer().notNull(),
  },
  (t) => [index("member_timeline").on(t.person, t.day)],
);

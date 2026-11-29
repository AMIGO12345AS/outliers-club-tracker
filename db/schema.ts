import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const cohorts = sqliteTable("cohorts", {
  id: text().primaryKey(),
  name: text().notNull(),
  start: text().notNull(),
  pause: integer().notNull().default(0),
});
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
  (t) => [primaryKey({ columns: [t.person, t.task] })],
);
export const events = sqliteTable("events", {
  id: text().primaryKey(),
  cohort: text()
    .notNull()
    .references(() => cohorts.id),
  title: text().notNull(),
  date: text().notNull(),
  time: text().notNull(),
  location: text().notNull(),
});
export const payments = sqliteTable("payments", {
  id: text().primaryKey(),
  person: text()
    .notNull()
    .references(() => people.id),
  amount: integer().notNull(),
  category: text().notNull(),
  date: text().notNull(),
  reference: text().notNull().unique(),
  method: text().notNull(),
  status: text().notNull(),
});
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
  (t) => [uniqueIndex("resource_revision").on(t.resource, t.version)],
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

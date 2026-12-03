import { index, integer, pgTable, serial, text, timestamp, uniqueIndex, boolean } from "drizzle-orm/pg-core";
import { organisationsTable } from "./organisations";

export const eventsTable = pgTable(
  "events",
  {
    id: serial("id").primaryKey(),
    organisationId: integer("organisation_id").notNull().references(() => organisationsTable.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    venue: text("venue"),
    onlineUrl: text("online_url"),
    pricePence: integer("price_pence").notNull().default(0),
    capacity: integer("capacity").notNull().default(20),
    waitlistEnabled: boolean("waitlist_enabled").notNull().default(true),
    status: text("status").notNull().default("draft"),
    description: text("description").notNull().default(""),
    costPence: integer("cost_pence").notNull().default(0),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("events_org_slug_unique").on(table.organisationId, table.slug),
    index("events_org_start_idx").on(table.organisationId, table.startsAt),
  ],
);

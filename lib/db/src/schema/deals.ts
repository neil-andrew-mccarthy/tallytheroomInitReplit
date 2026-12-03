import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { organisationsTable } from "./organisations";
import { contactsTable } from "./contacts";
import { eventsTable } from "./events";

export const dealsTable = pgTable("deals", {
  id: serial("id").primaryKey(),
  organisationId: integer("organisation_id").notNull().references(() => organisationsTable.id, { onDelete: "cascade" }),
  contactId: integer("contact_id").notNull().references(() => contactsTable.id, { onDelete: "cascade" }),
  sourceEventId: integer("source_event_id").references(() => eventsTable.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  valuePence: integer("value_pence").notNull().default(0),
  stage: text("stage").notNull().default("new"),
  ownerClerkId: text("owner_clerk_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

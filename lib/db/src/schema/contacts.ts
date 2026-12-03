import { boolean, index, integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { organisationsTable } from "./organisations";

export const contactsTable = pgTable(
  "contacts",
  {
    id: serial("id").primaryKey(),
    organisationId: integer("organisation_id").notNull().references(() => organisationsTable.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    phone: text("phone"),
    company: text("company"),
    jobTitle: text("job_title"),
    tags: text("tags").array().notNull().default([]),
    warmthScore: integer("warmth_score").notNull().default(10),
    inHouseInterest: boolean("in_house_interest").notNull().default(false),
    unsubscribed: boolean("unsubscribed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("contacts_org_email_unique").on(table.organisationId, table.email),
    index("contacts_org_warmth_idx").on(table.organisationId, table.warmthScore),
  ],
);

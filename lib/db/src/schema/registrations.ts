import { boolean, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { organisationsTable } from "./organisations";
import { eventsTable } from "./events";
import { contactsTable } from "./contacts";

export const registrationsTable = pgTable(
  "registrations",
  {
    id: serial("id").primaryKey(),
    organisationId: integer("organisation_id").notNull().references(() => organisationsTable.id, { onDelete: "cascade" }),
    eventId: integer("event_id").notNull().references(() => eventsTable.id, { onDelete: "cascade" }),
    contactId: integer("contact_id").notNull().references(() => contactsTable.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("confirmed"),
    amountPaidPence: integer("amount_paid_pence").notNull().default(0),
    inHouseInterest: boolean("in_house_interest").notNull().default(false),
    lateCancel: boolean("late_cancel").notNull().default(false),
    answers: jsonb("answers").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("registrations_event_contact_unique").on(table.eventId, table.contactId),
  ],
);

import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { organisationsTable } from "./organisations";

export const campaignsTable = pgTable("campaigns", {
  id: serial("id").primaryKey(),
  organisationId: integer("organisation_id").notNull().references(() => organisationsTable.id, { onDelete: "cascade" }),
  subject: text("subject").notNull(),
  body: text("body").notNull().default(""),
  audience: text("audience").notNull(),
  recipientCount: integer("recipient_count").notNull().default(0),
  status: text("status").notNull().default("draft"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

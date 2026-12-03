import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { organisationsTable } from "./organisations";

export const activityTable = pgTable("activity_log", {
  id: serial("id").primaryKey(),
  organisationId: integer("organisation_id").notNull().references(() => organisationsTable.id, { onDelete: "cascade" }),
  actorClerkId: text("actor_clerk_id").notNull(),
  action: text("action").notNull(),
  detail: text("detail").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

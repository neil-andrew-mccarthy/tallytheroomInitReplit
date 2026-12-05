import { integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { organisationsTable } from "./organisations";

// People the owner has given access to. Role is "admin" or "registrar".
// clerkUserId stays empty until the person signs in with the invited email.
export const teamMembersTable = pgTable(
  "team_members",
  {
    id: serial("id").primaryKey(),
    organisationId: integer("organisation_id").notNull().references(() => organisationsTable.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    name: text("name").notNull(),
    role: text("role").notNull().default("registrar"),
    clerkUserId: text("clerk_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("team_members_email_unique").on(table.email)],
);

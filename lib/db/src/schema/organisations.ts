import { pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const organisationsTable = pgTable(
  "organisations",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    ownerClerkId: text("owner_clerk_id").notNull(),
    brandColour: text("brand_colour").notNull().default("#10B981"),
    timezone: text("timezone").notNull().default("Europe/London"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("organisations_slug_unique").on(table.slug),
    uniqueIndex("organisations_owner_clerk_unique").on(table.ownerClerkId),
  ],
);

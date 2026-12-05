import { clerkClient, getAuth } from "@clerk/express";
import type { Request } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  activityTable,
  contactsTable,
  db,
  dealsTable,
  eventsTable,
  organisationsTable,
  registrationsTable,
  teamMembersTable,
} from "@workspace/db";

type Event = typeof eventsTable.$inferSelect;
type Contact = typeof contactsTable.$inferSelect;

export function userIdFromRequest(req: Request): string {
  const userId = getAuth(req).userId;
  if (!userId) throw new Error("Authentication required");
  return userId;
}

export type Role = "owner" | "admin" | "registrar";

// Works out which workspace a signed-in person belongs to and what they may do.
// Owners come from the organisation itself; everyone else from the team list.
export async function getAccess(userId: string) {
  const [owned] = await db
    .select()
    .from(organisationsTable)
    .where(eq(organisationsTable.ownerClerkId, userId))
    .limit(1);
  if (owned) return { organisation: owned, role: "owner" as Role };

  const findMember = async () => {
    const [row] = await db
      .select({ organisation: organisationsTable, role: teamMembersTable.role })
      .from(teamMembersTable)
      .innerJoin(organisationsTable, eq(organisationsTable.id, teamMembersTable.organisationId))
      .where(eq(teamMembersTable.clerkUserId, userId))
      .limit(1);
    return row;
  };
  const known = await findMember();
  if (known) return { organisation: known.organisation, role: known.role as Role };

  // First sign-in of an invited person: match their email to the invite.
  const user = await clerkClient.users.getUser(userId);
  const emails = user.emailAddresses.map((e) => e.emailAddress.toLowerCase());
  for (const email of emails) {
    const linked = await db
      .update(teamMembersTable)
      .set({ clerkUserId: userId })
      .where(and(eq(teamMembersTable.email, email), sql`${teamMembersTable.clerkUserId} is null`))
      .returning({ id: teamMembersTable.id });
    if (linked.length) break;
  }
  const joined = await findMember();
  return joined ? { organisation: joined.organisation, role: joined.role as Role } : null;
}

export async function getOrganisationForUser(userId: string) {
  return (await getAccess(userId))?.organisation ?? null;
}

export function warmthStatus(score: number): "hot" | "warm" | "cold" {
  if (score >= 70) return "hot";
  if (score >= 40) return "warm";
  return "cold";
}

export async function recordActivity(
  organisationId: number,
  actorClerkId: string,
  action: string,
  detail: string,
) {
  await db.insert(activityTable).values({
    organisationId,
    actorClerkId,
    action,
    detail,
  });
}

export async function serializeEvent(event: Event) {
  const [rollup] = await db
    .select({
      registered: sql<number>`count(*) filter (where ${registrationsTable.status} in ('confirmed', 'attended', 'no_show'))::int`,
      attended: sql<number>`count(*) filter (where ${registrationsTable.status} = 'attended')::int`,
      waitlisted: sql<number>`count(*) filter (where ${registrationsTable.status} = 'waitlisted')::int`,
      ticketRevenuePence: sql<number>`coalesce(sum(${registrationsTable.amountPaidPence}) filter (where ${registrationsTable.status} in ('confirmed', 'attended')), 0)::int`,
    })
    .from(registrationsTable)
    .where(eq(registrationsTable.eventId, event.id));

  const [dealRevenue] = await db
    .select({
      value: sql<number>`coalesce(sum(${dealsTable.valuePence}), 0)::int`,
    })
    .from(dealsTable)
    .where(
      and(
        eq(dealsTable.sourceEventId, event.id),
        eq(dealsTable.stage, "won"),
      ),
    );

  const totalRevenue = Number(rollup?.ticketRevenuePence ?? 0) + Number(dealRevenue?.value ?? 0);
  const roiPct =
    event.costPence > 0
      ? Math.round(((totalRevenue - event.costPence) / event.costPence) * 100)
      : null;

  return {
    id: event.id,
    title: event.title,
    slug: event.slug,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    venue: event.venue,
    onlineUrl: event.onlineUrl,
    pricePence: event.pricePence,
    capacity: event.capacity,
    waitlistEnabled: event.waitlistEnabled,
    status: event.status,
    description: event.description,
    costPence: event.costPence,
    registered: Number(rollup?.registered ?? 0),
    attended: Number(rollup?.attended ?? 0),
    waitlisted: Number(rollup?.waitlisted ?? 0),
    revenuePence: totalRevenue,
    roiPct,
    createdAt: event.createdAt.toISOString(),
  };
}

export async function serializeContact(contact: Contact) {
  const [count] = await db
    .select({
      value: sql<number>`count(*) filter (where ${registrationsTable.status} not in ('cancelled', 'waitlisted'))::int`,
    })
    .from(registrationsTable)
    .where(eq(registrationsTable.contactId, contact.id));

  return {
    id: contact.id,
    firstName: contact.firstName,
    lastName: contact.lastName,
    email: contact.email,
    phone: contact.phone,
    company: contact.company,
    jobTitle: contact.jobTitle,
    tags: contact.tags,
    warmthScore: contact.warmthScore,
    warmthStatus: warmthStatus(contact.warmthScore),
    registrationsCount: Number(count?.value ?? 0),
    inHouseInterest: contact.inHouseInterest,
    unsubscribed: contact.unsubscribed,
    lastActivityAt: contact.lastActivityAt?.toISOString() ?? null,
  };
}

export async function listEventsForOrganisation(organisationId: number) {
  const events = await db
    .select()
    .from(eventsTable)
    .where(eq(eventsTable.organisationId, organisationId))
    .orderBy(desc(eventsTable.startsAt));
  return Promise.all(events.map(serializeEvent));
}

export async function listContactsForOrganisation(organisationId: number) {
  const contacts = await db
    .select()
    .from(contactsTable)
    .where(eq(contactsTable.organisationId, organisationId))
    .orderBy(desc(contactsTable.updatedAt));
  return Promise.all(contacts.map(serializeContact));
}

export async function countEventStatuses(eventId: number) {
  const [counts] = await db
    .select({
      confirmed: sql<number>`count(*) filter (where ${registrationsTable.status} = 'confirmed')::int`,
      attended: sql<number>`count(*) filter (where ${registrationsTable.status} = 'attended')::int`,
      waitlisted: sql<number>`count(*) filter (where ${registrationsTable.status} = 'waitlisted')::int`,
    })
    .from(registrationsTable)
    .where(eq(registrationsTable.eventId, eventId));
  return {
    confirmed: Number(counts?.confirmed ?? 0),
    attended: Number(counts?.attended ?? 0),
    waitlisted: Number(counts?.waitlisted ?? 0),
  };
}

export async function promoteWaitlist(eventId: number, organisationId: number) {
  const [next] = await db
    .select()
    .from(registrationsTable)
    .where(
      and(
        eq(registrationsTable.eventId, eventId),
        eq(registrationsTable.organisationId, organisationId),
        eq(registrationsTable.status, "waitlisted"),
      ),
    )
    .orderBy(registrationsTable.createdAt)
    .limit(1);
  if (!next) return false;
  await db
    .update(registrationsTable)
    .set({ status: "confirmed" })
    .where(eq(registrationsTable.id, next.id));
  return true;
}

export async function getEventInOrganisation(eventId: number, organisationId: number) {
  const [event] = await db
    .select()
    .from(eventsTable)
    .where(
      and(
        eq(eventsTable.id, eventId),
        eq(eventsTable.organisationId, organisationId),
      ),
    )
    .limit(1);
  return event ?? null;
}

export async function getContactInOrganisation(contactId: number, organisationId: number) {
  const [contact] = await db
    .select()
    .from(contactsTable)
    .where(
      and(
        eq(contactsTable.id, contactId),
        eq(contactsTable.organisationId, organisationId),
      ),
    )
    .limit(1);
  return contact ?? null;
}

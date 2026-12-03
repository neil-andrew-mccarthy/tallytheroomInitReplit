import { and, eq, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  GetPublicEventParams,
  GetPublicEventResponse,
  RegisterForPublicEventBody,
  RegisterForPublicEventParams,
  RegisterForPublicEventResponse,
} from "@workspace/api-zod";
import {
  contactsTable,
  db,
  eventsTable,
  organisationsTable,
  registrationsTable,
} from "@workspace/db";

const router: IRouter = Router();

router.get("/public/:orgSlug/:eventSlug", async (req, res): Promise<void> => {
  const params = GetPublicEventParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [row] = await db
    .select({ organisation: organisationsTable, event: eventsTable })
    .from(organisationsTable)
    .innerJoin(eventsTable, eq(eventsTable.organisationId, organisationsTable.id))
    .where(
      and(
        eq(organisationsTable.slug, params.data.orgSlug),
        eq(eventsTable.slug, params.data.eventSlug),
        eq(eventsTable.status, "live"),
      ),
    )
    .limit(1);
  if (!row) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  const [count] = await db
    .select({
      registered: sql<number>`count(*) filter (where ${registrationsTable.status} in ('confirmed', 'attended', 'no_show'))::int`,
    })
    .from(registrationsTable)
    .where(eq(registrationsTable.eventId, row.event.id));
  const placesLeft = Math.max(0, row.event.capacity - Number(count?.registered ?? 0));
  res.json(
    GetPublicEventResponse.parse({
      organisationName: row.organisation.name,
      brandColour: row.organisation.brandColour,
      title: row.event.title,
      description: row.event.description,
      startsAt: row.event.startsAt.toISOString(),
      endsAt: row.event.endsAt?.toISOString() ?? null,
      venue: row.event.venue,
      onlineUrl: row.event.onlineUrl,
      pricePence: row.event.pricePence,
      capacity: row.event.capacity,
      placesLeft,
      waitlistEnabled: row.event.waitlistEnabled,
    }),
  );
});

router.post("/public/:orgSlug/:eventSlug/register", async (req, res): Promise<void> => {
  const params = RegisterForPublicEventParams.safeParse(req.params);
  const parsed = RegisterForPublicEventBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const result = await db.transaction(async (tx) => {
    const [organisation] = await tx
      .select()
      .from(organisationsTable)
      .where(eq(organisationsTable.slug, params.data.orgSlug))
      .limit(1);
    if (!organisation) return { kind: "not_found" as const };
    const [event] = await tx
      .select()
      .from(eventsTable)
      .where(
        and(
          eq(eventsTable.organisationId, organisation.id),
          eq(eventsTable.slug, params.data.eventSlug),
          eq(eventsTable.status, "live"),
        ),
      )
      .for("update")
      .limit(1);
    if (!event) return { kind: "not_found" as const };

    const [count] = await tx
      .select({
        registered: sql<number>`count(*) filter (where ${registrationsTable.status} in ('confirmed', 'attended', 'no_show'))::int`,
      })
      .from(registrationsTable)
      .where(eq(registrationsTable.eventId, event.id));
    const full = Number(count?.registered ?? 0) >= event.capacity;
    if (full && !event.waitlistEnabled) return { kind: "full" as const };
    const status = full ? "waitlisted" : "confirmed";
    const email = parsed.data.email.toLowerCase().trim();
    const [contactByEmail] = await tx
      .select()
      .from(contactsTable)
      .where(
        and(
          eq(contactsTable.organisationId, organisation.id),
          eq(contactsTable.email, email),
        ),
      )
      .limit(1);
    if (contactByEmail) {
      const [prior] = await tx
        .select()
        .from(registrationsTable)
        .where(
          and(
            eq(registrationsTable.eventId, event.id),
            eq(registrationsTable.contactId, contactByEmail.id),
          ),
        )
        .limit(1);
      if (prior && prior.status !== "cancelled") {
        return { kind: "duplicate" as const };
      }
    }

    const interest = parsed.data.inHouseInterest ?? false;
    const [contact] = contactByEmail
      ? await tx
          .update(contactsTable)
          .set({
            firstName: parsed.data.firstName.trim(),
            lastName: parsed.data.lastName.trim(),
            phone: parsed.data.phone ?? contactByEmail.phone,
            company: parsed.data.company ?? contactByEmail.company,
            jobTitle: parsed.data.jobTitle ?? contactByEmail.jobTitle,
            inHouseInterest: interest || contactByEmail.inHouseInterest,
            warmthScore: Math.min(
              100,
              contactByEmail.warmthScore + 10 + (interest && !contactByEmail.inHouseInterest ? 25 : 0),
            ),
            updatedAt: new Date(),
            lastActivityAt: new Date(),
          })
          .where(eq(contactsTable.id, contactByEmail.id))
          .returning()
      : await tx
          .insert(contactsTable)
          .values({
            organisationId: organisation.id,
            email,
            firstName: parsed.data.firstName.trim(),
            lastName: parsed.data.lastName.trim(),
            phone: parsed.data.phone ?? null,
            company: parsed.data.company ?? null,
            jobTitle: parsed.data.jobTitle ?? null,
            inHouseInterest: interest,
            warmthScore: 10 + (interest ? 25 : 0),
            lastActivityAt: new Date(),
          })
          .returning();

    await tx
      .insert(registrationsTable)
      .values({
        organisationId: organisation.id,
        eventId: event.id,
        contactId: contact.id,
        status,
        inHouseInterest: interest,
      })
      .onConflictDoUpdate({
        target: [registrationsTable.eventId, registrationsTable.contactId],
        set: { status, inHouseInterest: interest, lateCancel: false },
      });

    return {
      kind: "registered" as const,
      status,
      eventTitle: event.title,
      startsAt: event.startsAt.toISOString(),
      venue: event.venue,
    };
  });

  if (result.kind === "not_found") {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  if (result.kind === "full") {
    res.status(409).json({ error: "This event is full and does not have a waitlist" });
    return;
  }
  if (result.kind === "duplicate") {
    res.status(409).json({ error: "This email is already registered for the event" });
    return;
  }
  res.status(201).json(
    RegisterForPublicEventResponse.parse({
      status: result.status,
      eventTitle: result.eventTitle,
      startsAt: result.startsAt,
      venue: result.venue,
    }),
  );
});

export default router;

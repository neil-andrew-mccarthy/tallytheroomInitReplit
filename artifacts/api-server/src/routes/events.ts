import { getAuth } from "@clerk/express";
import { and, asc, eq, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CloseEventParams,
  CloseEventResponse,
  CreateEventBody,
  CreateEventResponse,
  CreateRegistrationBody,
  CreateRegistrationParams,
  CreateRegistrationResponse,
  GetEventParams,
  GetEventRegistrationsParams,
  GetEventRegistrationsResponse,
  GetEventResponse,
  GetEventsResponse,
  PublishEventParams,
  PublishEventResponse,
  UpdateEventBody,
  UpdateEventParams,
  UpdateEventResponse,
  UpdateRegistrationBody,
  UpdateRegistrationParams,
  UpdateRegistrationResponse,
} from "@workspace/api-zod";
import {
  contactsTable,
  db,
  eventsTable,
  registrationsTable,
} from "@workspace/db";
import {
  getEventInOrganisation,
  getOrganisationForUser,
  promoteWaitlist,
  recordActivity,
  serializeEvent,
  userIdFromRequest,
} from "../lib/tally";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

function slugBase(title: string) {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64) || "event";
}

async function uniqueEventSlug(organisationId: number, title: string) {
  const base = slugBase(title);
  let slug = base;
  let suffix = 2;
  while (true) {
    const [existing] = await db
      .select({ id: eventsTable.id })
      .from(eventsTable)
      .where(and(eq(eventsTable.organisationId, organisationId), eq(eventsTable.slug, slug)))
      .limit(1);
    if (!existing) return slug;
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
}

router.get("/events", async (req, res): Promise<void> => {
  const organisation = await getOrganisationForUser(userIdFromRequest(req));
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const events = await db
    .select()
    .from(eventsTable)
    .where(eq(eventsTable.organisationId, organisation.id))
    .orderBy(asc(eventsTable.startsAt));
  const result = await Promise.all(events.map(serializeEvent));
  res.json(GetEventsResponse.parse(result));
});

router.post("/events", async (req, res): Promise<void> => {
  const parsed = CreateEventBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = userIdFromRequest(req);
  const organisation = await getOrganisationForUser(userId);
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const slug = await uniqueEventSlug(organisation.id, parsed.data.title);
  const [event] = await db
    .insert(eventsTable)
    .values({
      organisationId: organisation.id,
      title: parsed.data.title,
      slug,
      startsAt: new Date(parsed.data.startsAt),
      endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
      venue: parsed.data.venue ?? null,
      onlineUrl: parsed.data.onlineUrl ?? null,
      pricePence: parsed.data.pricePence,
      capacity: parsed.data.capacity,
      waitlistEnabled: parsed.data.waitlistEnabled,
      description: parsed.data.description ?? "",
      costPence: parsed.data.costPence ?? 0,
      createdBy: userId,
    })
    .returning();
  await recordActivity(organisation.id, userId, "event.created", `Created ${event.title}`);
  req.log.info({ eventId: event.id, organisationId: organisation.id }, "Event draft created");
  res.status(201).json(CreateEventResponse.parse(await serializeEvent(event)));
});

router.get("/events/:eventId", async (req, res): Promise<void> => {
  const params = GetEventParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const organisation = await getOrganisationForUser(userIdFromRequest(req));
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const event = await getEventInOrganisation(params.data.eventId, organisation.id);
  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  res.json(GetEventResponse.parse(await serializeEvent(event)));
});

router.patch("/events/:eventId", async (req, res): Promise<void> => {
  const params = UpdateEventParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateEventBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = userIdFromRequest(req);
  const organisation = await getOrganisationForUser(userId);
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const existing = await getEventInOrganisation(params.data.eventId, organisation.id);
  if (!existing) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  const update: Partial<typeof eventsTable.$inferInsert> = {};
  const body = parsed.data;
  if (body.title !== undefined) update.title = body.title;
  if (body.startsAt !== undefined) update.startsAt = new Date(body.startsAt);
  if (body.endsAt !== undefined) update.endsAt = body.endsAt ? new Date(body.endsAt) : null;
  if (body.venue !== undefined) update.venue = body.venue;
  if (body.onlineUrl !== undefined) update.onlineUrl = body.onlineUrl;
  if (body.pricePence !== undefined) update.pricePence = body.pricePence;
  if (body.capacity !== undefined) update.capacity = body.capacity;
  if (body.waitlistEnabled !== undefined) update.waitlistEnabled = body.waitlistEnabled;
  if (body.status !== undefined) update.status = body.status;
  if (body.description !== undefined) update.description = body.description;
  if (body.costPence !== undefined) update.costPence = body.costPence;

  const [event] = await db
    .update(eventsTable)
    .set(update)
    .where(and(eq(eventsTable.id, existing.id), eq(eventsTable.organisationId, organisation.id)))
    .returning();
  await recordActivity(organisation.id, userId, "event.updated", `Updated ${event.title}`);
  res.json(UpdateEventResponse.parse(await serializeEvent(event)));
});

router.post("/events/:eventId/publish", async (req, res): Promise<void> => {
  const params = PublishEventParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const userId = userIdFromRequest(req);
  const organisation = await getOrganisationForUser(userId);
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const event = await getEventInOrganisation(params.data.eventId, organisation.id);
  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  if ((event.endsAt ?? event.startsAt).getTime() > Date.now()) {
    res.status(409).json({ error: "An event can only be closed after it has ended" });
    return;
  }
  const [published] = await db
    .update(eventsTable)
    .set({ status: "live" })
    .where(eq(eventsTable.id, event.id))
    .returning();
  await recordActivity(organisation.id, userId, "event.published", `Published ${published.title}`);
  res.json(PublishEventResponse.parse(await serializeEvent(published)));
});

router.post("/events/:eventId/close", async (req, res): Promise<void> => {
  const params = CloseEventParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const userId = userIdFromRequest(req);
  const organisation = await getOrganisationForUser(userId);
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const event = await getEventInOrganisation(params.data.eventId, organisation.id);
  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }

  await db.transaction(async (tx) => {
    const missed = await tx
      .select({ contactId: registrationsTable.contactId })
      .from(registrationsTable)
      .where(
        and(
          eq(registrationsTable.eventId, event.id),
          eq(registrationsTable.organisationId, organisation.id),
          eq(registrationsTable.status, "confirmed"),
        ),
      );
    await tx
      .update(registrationsTable)
      .set({ status: "no_show" })
      .where(
        and(
          eq(registrationsTable.eventId, event.id),
          eq(registrationsTable.organisationId, organisation.id),
          eq(registrationsTable.status, "confirmed"),
        ),
      );
    for (const attendee of missed) {
      await tx
        .update(contactsTable)
        .set({
          warmthScore: sql`greatest(0, ${contactsTable.warmthScore} - 10)`,
          updatedAt: new Date(),
          lastActivityAt: new Date(),
        })
        .where(eq(contactsTable.id, attendee.contactId));
    }
    await tx
      .update(eventsTable)
      .set({ status: "closed" })
      .where(eq(eventsTable.id, event.id));
  });

  const [closed] = await db.select().from(eventsTable).where(eq(eventsTable.id, event.id)).limit(1);
  await recordActivity(organisation.id, userId, "event.closed", `Closed ${closed.title}`);
  res.json(CloseEventResponse.parse(await serializeEvent(closed)));
});

router.get("/events/:eventId/registrations", async (req, res): Promise<void> => {
  const params = GetEventRegistrationsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const organisation = await getOrganisationForUser(userIdFromRequest(req));
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const event = await getEventInOrganisation(params.data.eventId, organisation.id);
  if (!event) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  const rows = await db
    .select({
      id: registrationsTable.id,
      eventId: registrationsTable.eventId,
      contactId: contactsTable.id,
      firstName: contactsTable.firstName,
      lastName: contactsTable.lastName,
      email: contactsTable.email,
      company: contactsTable.company,
      status: registrationsTable.status,
      amountPaidPence: registrationsTable.amountPaidPence,
      createdAt: registrationsTable.createdAt,
      warmthScore: contactsTable.warmthScore,
      inHouseInterest: registrationsTable.inHouseInterest,
    })
    .from(registrationsTable)
    .innerJoin(contactsTable, eq(registrationsTable.contactId, contactsTable.id))
    .where(
      and(
        eq(registrationsTable.eventId, event.id),
        eq(registrationsTable.organisationId, organisation.id),
      ),
    )
    .orderBy(asc(registrationsTable.createdAt));
  res.json(
    GetEventRegistrationsResponse.parse(
      rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
    ),
  );
});

router.post("/events/:eventId/registrations", async (req, res): Promise<void> => {
  const params = CreateRegistrationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateRegistrationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = userIdFromRequest(req);
  const organisation = await getOrganisationForUser(userId);
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }

  let result:
    | { code: "not_found" }
    | { code: "full" }
    | { code: "duplicate" }
    | { code: "created"; registrationId: number };
  result = await db.transaction(async (tx) => {
    const [event] = await tx
      .select()
      .from(eventsTable)
      .where(
        and(
          eq(eventsTable.id, params.data.eventId),
          eq(eventsTable.organisationId, organisation.id),
        ),
      )
      .for("update")
      .limit(1);
    if (!event) return { code: "not_found" as const };

    const [counts] = await tx
      .select({
        confirmed: sql<number>`count(*) filter (where ${registrationsTable.status} = 'confirmed')::int`,
        attended: sql<number>`count(*) filter (where ${registrationsTable.status} = 'attended')::int`,
      })
      .from(registrationsTable)
      .where(
        and(
          eq(registrationsTable.eventId, event.id),
          eq(registrationsTable.organisationId, organisation.id),
        ),
      );
    const isFull = Number(counts?.confirmed ?? 0) + Number(counts?.attended ?? 0) >= event.capacity;
    if (isFull && !event.waitlistEnabled) return { code: "full" as const };
    const status = isFull ? "waitlisted" : "confirmed";

    const [existingContact] = await tx
      .select()
      .from(contactsTable)
      .where(
        and(
          eq(contactsTable.organisationId, organisation.id),
          eq(contactsTable.email, parsed.data.email.toLowerCase()),
        ),
      )
      .limit(1);
    const [priorRegistration] = existingContact
      ? await tx
          .select()
          .from(registrationsTable)
          .where(
            and(
              eq(registrationsTable.eventId, event.id),
              eq(registrationsTable.contactId, existingContact.id),
            ),
          )
          .limit(1)
      : [];
    if (priorRegistration && priorRegistration.status !== "cancelled") {
      return { code: "duplicate" as const };
    }
    const [contact] = existingContact
      ? await tx
          .update(contactsTable)
          .set({
            firstName: parsed.data.firstName,
            lastName: parsed.data.lastName,
            company: parsed.data.company ?? existingContact.company,
            inHouseInterest: parsed.data.inHouseInterest ?? existingContact.inHouseInterest,
            warmthScore: Math.min(
              100,
              existingContact.warmthScore + 10 + (parsed.data.inHouseInterest && !existingContact.inHouseInterest ? 25 : 0),
            ),
            updatedAt: new Date(),
            lastActivityAt: new Date(),
          })
          .where(eq(contactsTable.id, existingContact.id))
          .returning()
      : await tx
          .insert(contactsTable)
          .values({
            organisationId: organisation.id,
            email: parsed.data.email.toLowerCase(),
            firstName: parsed.data.firstName,
            lastName: parsed.data.lastName,
            company: parsed.data.company ?? null,
            warmthScore: 10 + (parsed.data.inHouseInterest ? 25 : 0),
            inHouseInterest: parsed.data.inHouseInterest ?? false,
            lastActivityAt: new Date(),
          })
          .returning();

    const [registration] = await tx
      .insert(registrationsTable)
      .values({
        organisationId: organisation.id,
        eventId: event.id,
        contactId: contact.id,
        status,
        amountPaidPence: parsed.data.amountPaidPence ?? 0,
        inHouseInterest: parsed.data.inHouseInterest ?? false,
      })
      .onConflictDoUpdate({
        target: [registrationsTable.eventId, registrationsTable.contactId],
        set: {
          status,
          amountPaidPence: parsed.data.amountPaidPence ?? 0,
          inHouseInterest: parsed.data.inHouseInterest ?? false,
          lateCancel: false,
        },
      })
      .returning();
    return { code: "created" as const, registrationId: registration.id };
  });

  if (result.code === "not_found") {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  if (result.code === "full") {
    res.status(409).json({ error: "This event is full and the waitlist is disabled" });
    return;
  }
  if (result.code === "duplicate") {
    res.status(409).json({ error: "This person is already registered for this event" });
    return;
  }
  const [registration] = await db
    .select({
      id: registrationsTable.id,
      eventId: registrationsTable.eventId,
      contactId: contactsTable.id,
      firstName: contactsTable.firstName,
      lastName: contactsTable.lastName,
      email: contactsTable.email,
      company: contactsTable.company,
      status: registrationsTable.status,
      amountPaidPence: registrationsTable.amountPaidPence,
      createdAt: registrationsTable.createdAt,
      warmthScore: contactsTable.warmthScore,
      inHouseInterest: registrationsTable.inHouseInterest,
    })
    .from(registrationsTable)
    .innerJoin(contactsTable, eq(registrationsTable.contactId, contactsTable.id))
    .where(eq(registrationsTable.id, result.registrationId))
    .limit(1);
  const [event] = await db.select().from(eventsTable).where(eq(eventsTable.id, params.data.eventId)).limit(1);
  await recordActivity(organisation.id, userId, "registration.created", `Added ${registration.firstName} ${registration.lastName} to ${event.title}`);
  res.status(201).json(
    CreateRegistrationResponse.parse({
      ...registration,
      createdAt: registration.createdAt.toISOString(),
    }),
  );
});

router.patch("/registrations/:registrationId", async (req, res): Promise<void> => {
  const params = UpdateRegistrationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateRegistrationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = userIdFromRequest(req);
  const organisation = await getOrganisationForUser(userId);
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }

  const [existing] = await db
    .select({
      registration: registrationsTable,
      event: eventsTable,
      contact: contactsTable,
    })
    .from(registrationsTable)
    .innerJoin(eventsTable, eq(registrationsTable.eventId, eventsTable.id))
    .innerJoin(contactsTable, eq(registrationsTable.contactId, contactsTable.id))
    .where(
      and(
        eq(registrationsTable.id, params.data.registrationId),
        eq(registrationsTable.organisationId, organisation.id),
      ),
    )
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "Registration not found" });
    return;
  }

  const nextStatus = parsed.data.status ?? existing.registration.status;
  const lateCancel =
    nextStatus === "cancelled" &&
    existing.event.startsAt.getTime() - Date.now() <= 48 * 60 * 60 * 1000 &&
    existing.event.startsAt.getTime() >= Date.now();
  const [updated] = await db
    .update(registrationsTable)
    .set({
      ...parsed.data,
      lateCancel,
    })
    .where(
      and(
        eq(registrationsTable.id, existing.registration.id),
        eq(registrationsTable.organisationId, organisation.id),
      ),
    )
    .returning();

  if (nextStatus === "cancelled" && existing.registration.status !== "cancelled") {
    await promoteWaitlist(existing.event.id, organisation.id);
  }
  if (nextStatus === "attended" && existing.registration.status !== "attended") {
    await db
      .update(contactsTable)
      .set({
        warmthScore: sql`least(100, ${contactsTable.warmthScore} + 30)`,
        updatedAt: new Date(),
        lastActivityAt: new Date(),
      })
      .where(eq(contactsTable.id, existing.contact.id));
  } else if (nextStatus === "no_show" && existing.registration.status !== "no_show") {
    await db
      .update(contactsTable)
      .set({
        warmthScore: sql`greatest(0, ${contactsTable.warmthScore} - 10)`,
        updatedAt: new Date(),
        lastActivityAt: new Date(),
      })
      .where(eq(contactsTable.id, existing.contact.id));
  }

  const [response] = await db
    .select({
      id: registrationsTable.id,
      eventId: registrationsTable.eventId,
      contactId: contactsTable.id,
      firstName: contactsTable.firstName,
      lastName: contactsTable.lastName,
      email: contactsTable.email,
      company: contactsTable.company,
      status: registrationsTable.status,
      amountPaidPence: registrationsTable.amountPaidPence,
      createdAt: registrationsTable.createdAt,
      warmthScore: contactsTable.warmthScore,
      inHouseInterest: registrationsTable.inHouseInterest,
    })
    .from(registrationsTable)
    .innerJoin(contactsTable, eq(registrationsTable.contactId, contactsTable.id))
    .where(eq(registrationsTable.id, updated.id))
    .limit(1);
  await recordActivity(
    organisation.id,
    userId,
    `registration.${nextStatus}`,
    `Updated ${response.firstName} ${response.lastName} to ${nextStatus}`,
  );
  res.json(
    UpdateRegistrationResponse.parse({
      ...response,
      createdAt: response.createdAt.toISOString(),
    }),
  );
});

export default router;

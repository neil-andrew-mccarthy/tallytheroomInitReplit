import { getAuth } from "@clerk/express";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateCampaignBody,
  CreateCampaignResponse,
  CreateDealBody,
  CreateDealResponse,
  GetActivityResponse,
  GetCampaignsResponse,
  GetDashboardQueryParams,
  GetDashboardResponse,
  GetDealsResponse,
  UpdateDealBody,
  UpdateDealParams,
  UpdateDealResponse,
} from "@workspace/api-zod";
import {
  activityTable,
  campaignsTable,
  contactsTable,
  db,
  dealsTable,
  eventsTable,
  registrationsTable,
} from "@workspace/db";
import {
  getContactInOrganisation,
  getEventInOrganisation,
  getOrganisationForUser,
  listContactsForOrganisation,
  listEventsForOrganisation,
  recordActivity,
  userIdFromRequest,
} from "../lib/tally";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

async function serializeDeal(
  deal: typeof dealsTable.$inferSelect,
  contact: typeof contactsTable.$inferSelect,
  eventTitle: string | null,
) {
  return {
    id: deal.id,
    contactId: contact.id,
    contactName: `${contact.firstName} ${contact.lastName}`,
    company: contact.company,
    sourceEventId: deal.sourceEventId,
    eventTitle,
    ownerName: "You",
    title: deal.title,
    valuePence: deal.valuePence,
    stage: deal.stage,
    createdAt: deal.createdAt.toISOString(),
  };
}

async function dealWithRelations(dealId: number, organisationId: number) {
  const [row] = await db
    .select({ deal: dealsTable, contact: contactsTable, event: eventsTable })
    .from(dealsTable)
    .innerJoin(contactsTable, eq(dealsTable.contactId, contactsTable.id))
    .leftJoin(eventsTable, eq(dealsTable.sourceEventId, eventsTable.id))
    .where(
      and(
        eq(dealsTable.id, dealId),
        eq(dealsTable.organisationId, organisationId),
      ),
    )
    .limit(1);
  return row ? serializeDeal(row.deal, row.contact, row.event?.title ?? null) : null;
}

router.get("/dashboard", async (req, res): Promise<void> => {
  const query = GetDashboardQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }
  const organisation = await getOrganisationForUser(userIdFromRequest(req));
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const range = query.data.range ?? 30;
  const since = new Date(Date.now() - range * 24 * 60 * 60 * 1000);
  const [rollup] = await db
    .select({
      registrations: sql<number>`count(*) filter (where ${registrationsTable.status} not in ('cancelled', 'waitlisted'))::int`,
      attended: sql<number>`count(*) filter (where ${registrationsTable.status} = 'attended')::int`,
      noShows: sql<number>`count(*) filter (where ${registrationsTable.status} = 'no_show')::int`,
    })
    .from(registrationsTable)
    .where(
      and(
        eq(registrationsTable.organisationId, organisation.id),
        gte(registrationsTable.createdAt, since),
      ),
    );
  const eligible = Number(rollup?.attended ?? 0) + Number(rollup?.noShows ?? 0);

  // Signups per day for the last 7 days (today included), in the workspace's timezone.
  const timezone = organisation.timezone;
  const dayKey = (time: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date(time));
  const dayMs = 24 * 60 * 60 * 1000;
  const last7Days = Array.from({ length: 7 }, (_, i) => dayKey(Date.now() - (6 - i) * dayMs));
  const dailyRows = await db
    .select({
      date: sql<string>`to_char(${registrationsTable.createdAt} at time zone ${timezone}, 'YYYY-MM-DD')`,
      count: sql<number>`count(*)::int`,
    })
    .from(registrationsTable)
    .where(
      and(
        eq(registrationsTable.organisationId, organisation.id),
        gte(registrationsTable.createdAt, new Date(Date.now() - 8 * dayMs)),
        sql`${registrationsTable.status} not in ('cancelled', 'waitlisted')`,
      ),
    )
    .groupBy(sql`1`);
  const countsByDay = new Map(dailyRows.map((row) => [row.date, Number(row.count)]));
  const signupsLast7Days = last7Days.map((date) => ({ date, count: countsByDay.get(date) ?? 0 }));
  const deals = await db
    .select()
    .from(dealsTable)
    .where(eq(dealsTable.organisationId, organisation.id));
  const pipelinePence = deals
    .filter((deal) => ["new", "contacted", "proposal"].includes(deal.stage))
    .reduce((total, deal) => total + deal.valuePence, 0);
  const wonPence = deals
    .filter((deal) => deal.stage === "won")
    .reduce((total, deal) => total + deal.valuePence, 0);

  const events = await listEventsForOrganisation(organisation.id);
  const contacts = await listContactsForOrganisation(organisation.id);
  const activity = await db
    .select()
    .from(activityTable)
    .where(eq(activityTable.organisationId, organisation.id))
    .orderBy(desc(activityTable.createdAt))
    .limit(6);
  const eventPayload = events.map((event) => ({
    ...event,
    startsAt: event.startsAt,
  }));
  const now = Date.now();
  const upcoming = eventPayload
    .filter((event) => event.status !== "closed" && new Date(event.startsAt).getTime() >= now)
    .slice(0, 4);
  const topEvents = [...eventPayload]
    .sort((a, b) => (b.roiPct ?? -Infinity) - (a.roiPct ?? -Infinity))
    .slice(0, 3);

  res.json(
    GetDashboardResponse.parse({
      registrations: Number(rollup?.registrations ?? 0),
      signupsLast7Days,
      attendanceRate: eligible ? Math.round((Number(rollup?.attended ?? 0) / eligible) * 100) : 0,
      noShowRate: eligible ? Math.round((Number(rollup?.noShows ?? 0) / eligible) * 100) : 0,
      pipelinePence,
      wonPence,
      upcomingEvents: upcoming,
      hotLeads: contacts.filter((contact) => contact.warmthStatus === "hot").slice(0, 5),
      topEvents,
      recentActivity: activity.map((entry) => ({
        id: entry.id,
        action: entry.action,
        detail: entry.detail,
        actor: entry.actorClerkId === userIdFromRequest(req) ? "You" : "Team member",
        createdAt: entry.createdAt.toISOString(),
      })),
    }),
  );
});

router.get("/deals", async (req, res): Promise<void> => {
  const organisation = await getOrganisationForUser(userIdFromRequest(req));
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const rows = await db
    .select({ deal: dealsTable, contact: contactsTable, event: eventsTable })
    .from(dealsTable)
    .innerJoin(contactsTable, eq(dealsTable.contactId, contactsTable.id))
    .leftJoin(eventsTable, eq(dealsTable.sourceEventId, eventsTable.id))
    .where(eq(dealsTable.organisationId, organisation.id))
    .orderBy(desc(dealsTable.createdAt));
  const result = await Promise.all(
    rows.map((row) => serializeDeal(row.deal, row.contact, row.event?.title ?? null)),
  );
  res.json(GetDealsResponse.parse(result));
});

router.post("/deals", async (req, res): Promise<void> => {
  const parsed = CreateDealBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = getAuth(req).userId!;
  const organisation = await getOrganisationForUser(userId);
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const contact = await getContactInOrganisation(parsed.data.contactId, organisation.id);
  if (!contact) {
    res.status(404).json({ error: "Contact not found" });
    return;
  }
  if (parsed.data.sourceEventId != null) {
    const event = await getEventInOrganisation(parsed.data.sourceEventId, organisation.id);
    if (!event) {
      res.status(404).json({ error: "Source event not found" });
      return;
    }
  }
  const [deal] = await db
    .insert(dealsTable)
    .values({
      organisationId: organisation.id,
      contactId: contact.id,
      sourceEventId: parsed.data.sourceEventId ?? null,
      title: parsed.data.title,
      valuePence: parsed.data.valuePence,
      stage: parsed.data.stage ?? "new",
      ownerClerkId: userId,
    })
    .returning();
  await recordActivity(organisation.id, userId, "deal.created", `Created ${deal.title}`);
  const response = await dealWithRelations(deal.id, organisation.id);
  res.status(201).json(CreateDealResponse.parse(response));
});

router.patch("/deals/:dealId", async (req, res): Promise<void> => {
  const params = UpdateDealParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateDealBody.safeParse(req.body);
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
    .select()
    .from(dealsTable)
    .where(
      and(
        eq(dealsTable.id, params.data.dealId),
        eq(dealsTable.organisationId, organisation.id),
      ),
    )
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "Deal not found" });
    return;
  }
  const [deal] = await db
    .update(dealsTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(dealsTable.id, existing.id), eq(dealsTable.organisationId, organisation.id)))
    .returning();
  await recordActivity(organisation.id, userId, "deal.updated", `Updated ${deal.title}`);
  const response = await dealWithRelations(deal.id, organisation.id);
  res.json(UpdateDealResponse.parse(response));
});

router.get("/campaigns", async (req, res): Promise<void> => {
  const organisation = await getOrganisationForUser(userIdFromRequest(req));
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const campaigns = await db
    .select()
    .from(campaignsTable)
    .where(eq(campaignsTable.organisationId, organisation.id))
    .orderBy(desc(campaignsTable.createdAt));
  res.json(
    GetCampaignsResponse.parse(
      campaigns.map((campaign) => ({
        id: campaign.id,
        subject: campaign.subject,
        audience: campaign.audience,
        body: campaign.body,
        recipientCount: campaign.recipientCount,
        status: campaign.status,
        scheduledAt: campaign.scheduledAt?.toISOString() ?? null,
        sentAt: campaign.sentAt?.toISOString() ?? null,
        createdAt: campaign.createdAt.toISOString(),
      })),
    ),
  );
});

router.post("/campaigns", async (req, res): Promise<void> => {
  const parsed = CreateCampaignBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.scheduledAt) {
    res.status(503).json({ error: "Email sending is not connected. Save this campaign as a draft instead." });
    return;
  }
  const userId = userIdFromRequest(req);
  const organisation = await getOrganisationForUser(userId);
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const contacts = await db
    .select()
    .from(contactsTable)
    .where(and(eq(contactsTable.organisationId, organisation.id), eq(contactsTable.unsubscribed, false)));
  const segment = parsed.data.audience.toLowerCase();
  const recipientCount =
    segment === "hot" || segment === "hot leads"
      ? contacts.filter((contact) => contact.warmthScore >= 70).length
      : segment === "warm" || segment === "warm leads"
        ? contacts.filter((contact) => contact.warmthScore >= 40 && contact.warmthScore < 70).length
        : contacts.length;
  const [campaign] = await db
    .insert(campaignsTable)
    .values({
      organisationId: organisation.id,
      subject: parsed.data.subject,
      body: parsed.data.body,
      audience: parsed.data.audience,
      recipientCount,
      status: "draft",
    })
    .returning();
  await recordActivity(organisation.id, userId, "campaign.draft_saved", `Saved campaign: ${campaign.subject}`);
  res.status(201).json(
    CreateCampaignResponse.parse({
      id: campaign.id,
      subject: campaign.subject,
      audience: campaign.audience,
      body: campaign.body,
      recipientCount: campaign.recipientCount,
      status: campaign.status,
      scheduledAt: null,
      sentAt: null,
      createdAt: campaign.createdAt.toISOString(),
    }),
  );
});

router.get("/activity", async (req, res): Promise<void> => {
  const userId = userIdFromRequest(req);
  const organisation = await getOrganisationForUser(userId);
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const rows = await db
    .select()
    .from(activityTable)
    .where(eq(activityTable.organisationId, organisation.id))
    .orderBy(desc(activityTable.createdAt))
    .limit(100);
  res.json(
    GetActivityResponse.parse(
      rows.map((entry) => ({
        id: entry.id,
        action: entry.action,
        detail: entry.detail,
        actor: entry.actorClerkId === userId ? "You" : "Team member",
        createdAt: entry.createdAt.toISOString(),
      })),
    ),
  );
});

export default router;

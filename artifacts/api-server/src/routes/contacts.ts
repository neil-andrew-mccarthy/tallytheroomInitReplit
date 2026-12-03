import { getAuth } from "@clerk/express";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateContactBody,
  CreateContactResponse,
  GetContactsQueryParams,
  GetContactsResponse,
  UpdateContactBody,
  UpdateContactParams,
  UpdateContactResponse,
} from "@workspace/api-zod";
import { contactsTable, db } from "@workspace/db";
import {
  getOrganisationForUser,
  recordActivity,
  serializeContact,
  userIdFromRequest,
  warmthStatus,
} from "../lib/tally";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

router.get("/contacts", async (req, res): Promise<void> => {
  const query = GetContactsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }
  const organisation = await getOrganisationForUser(userIdFromRequest(req));
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const filters = [eq(contactsTable.organisationId, organisation.id)];
  if (query.data.search?.trim()) {
    const search = `%${query.data.search.trim()}%`;
    filters.push(
      or(
        ilike(contactsTable.firstName, search),
        ilike(contactsTable.lastName, search),
        ilike(contactsTable.email, search),
        ilike(contactsTable.company, search),
      )!,
    );
  }
  const contacts = await db
    .select()
    .from(contactsTable)
    .where(and(...filters))
    .orderBy(desc(contactsTable.warmthScore), desc(contactsTable.updatedAt));
  const withCounts = await Promise.all(contacts.map(serializeContact));
  const filtered =
    query.data.warmth === undefined
      ? withCounts
      : withCounts.filter((contact) => contact.warmthStatus === query.data.warmth);
  res.json(GetContactsResponse.parse(filtered));
});

router.post("/contacts", async (req, res): Promise<void> => {
  const parsed = CreateContactBody.safeParse(req.body);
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
  const email = parsed.data.email.toLowerCase().trim();
  const [existing] = await db
    .select({ id: contactsTable.id })
    .from(contactsTable)
    .where(and(eq(contactsTable.organisationId, organisation.id), eq(contactsTable.email, email)))
    .limit(1);
  if (existing) {
    res.status(409).json({ error: "A contact with this email already exists" });
    return;
  }

  const [contact] = await db
    .insert(contactsTable)
    .values({
      organisationId: organisation.id,
      email,
      firstName: parsed.data.firstName.trim(),
      lastName: parsed.data.lastName.trim(),
      phone: parsed.data.phone ?? null,
      company: parsed.data.company ?? null,
      jobTitle: parsed.data.jobTitle ?? null,
      tags: parsed.data.tags ?? [],
      inHouseInterest: parsed.data.inHouseInterest ?? false,
      warmthScore: parsed.data.inHouseInterest ? 35 : 10,
      lastActivityAt: new Date(),
    })
    .returning();
  await recordActivity(organisation.id, userId, "contact.created", `Added ${contact.firstName} ${contact.lastName}`);
  res.status(201).json(CreateContactResponse.parse(await serializeContact(contact)));
});

router.patch("/contacts/:contactId", async (req, res): Promise<void> => {
  const params = UpdateContactParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateContactBody.safeParse(req.body);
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
    .from(contactsTable)
    .where(
      and(
        eq(contactsTable.id, params.data.contactId),
        eq(contactsTable.organisationId, organisation.id),
      ),
    )
    .limit(1);
  if (!existing) {
    res.status(404).json({ error: "Contact not found" });
    return;
  }

  const update: Partial<typeof contactsTable.$inferInsert> = { ...parsed.data };
  if (parsed.data.inHouseInterest !== undefined && parsed.data.inHouseInterest !== existing.inHouseInterest) {
    update.warmthScore = Math.max(
      0,
      Math.min(100, existing.warmthScore + (parsed.data.inHouseInterest ? 25 : -25)),
    );
  }
  update.updatedAt = new Date();
  update.lastActivityAt = new Date();
  const [contact] = await db
    .update(contactsTable)
    .set(update)
    .where(and(eq(contactsTable.id, existing.id), eq(contactsTable.organisationId, organisation.id)))
    .returning();
  await recordActivity(organisation.id, userId, "contact.updated", `Updated ${contact.firstName} ${contact.lastName}`);
  const response = await serializeContact(contact);
  res.json(
    UpdateContactResponse.parse({
      ...response,
      warmthStatus: warmthStatus(response.warmthScore),
    }),
  );
});

export default router;

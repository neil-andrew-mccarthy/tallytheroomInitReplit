import { getAuth } from "@clerk/express";
import { and, eq, ne } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateWorkspaceBody,
  CreateWorkspaceResponse,
  GetWorkspaceResponse,
  UpdateWorkspaceBody,
  UpdateWorkspaceResponse,
} from "@workspace/api-zod";
import { db, organisationsTable } from "@workspace/db";
import { getAccess, getOrganisationForUser, recordActivity } from "../lib/tally";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

router.get("/workspace", async (req, res): Promise<void> => {
  const userId = getAuth(req).userId!;
  const organisation = await getOrganisationForUser(userId);

  if (!organisation) {
    res.status(404).json({ error: "Create your workspace to get started" });
    return;
  }

  res.json(
    GetWorkspaceResponse.parse({
      id: organisation.id,
      name: organisation.name,
      slug: organisation.slug,
      brandColour: organisation.brandColour,
      timezone: organisation.timezone,
    }),
  );
});

router.post("/workspace", async (req, res): Promise<void> => {
  const parsed = CreateWorkspaceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const userId = getAuth(req).userId!;
  const [existingOwner] = await db
    .select({ id: organisationsTable.id })
    .from(organisationsTable)
    .where(eq(organisationsTable.ownerClerkId, userId))
    .limit(1);
  if (existingOwner || (await getOrganisationForUser(userId))) {
    res.status(409).json({ error: "This account already has a workspace" });
    return;
  }

  const [existingSlug] = await db
    .select({ id: organisationsTable.id })
    .from(organisationsTable)
    .where(eq(organisationsTable.slug, parsed.data.slug))
    .limit(1);
  if (existingSlug) {
    res.status(409).json({ error: "That workspace address is already taken" });
    return;
  }

  const [organisation] = await db
    .insert(organisationsTable)
    .values({
      name: parsed.data.name,
      slug: parsed.data.slug,
      ownerClerkId: userId,
    })
    .returning();

  await recordActivity(organisation.id, userId, "workspace.created", "Created the workspace");
  req.log.info({ organisationId: organisation.id }, "Workspace created");
  res.status(201).json(
    CreateWorkspaceResponse.parse({
      id: organisation.id,
      name: organisation.name,
      slug: organisation.slug,
      brandColour: organisation.brandColour,
      timezone: organisation.timezone,
    }),
  );
});

router.patch("/workspace", async (req, res): Promise<void> => {
  const parsed = UpdateWorkspaceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = getAuth(req).userId!;
  const access = await getAccess(userId);
  if (!access) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  if (access.role === "registrar") {
    res.status(403).json({ error: "Only an owner or admin can change workspace settings" });
    return;
  }
  const organisation = access.organisation;

  if (parsed.data.slug) {
    const [slugTaken] = await db
      .select({ id: organisationsTable.id })
      .from(organisationsTable)
      .where(
        and(
          eq(organisationsTable.slug, parsed.data.slug),
          ne(organisationsTable.id, organisation.id),
        ),
      )
      .limit(1);
    if (slugTaken) {
      res.status(409).json({ error: "That workspace address is already taken" });
      return;
    }
  }

  const [updated] = await db
    .update(organisationsTable)
    .set(parsed.data)
    .where(eq(organisationsTable.id, organisation.id))
    .returning();
  await recordActivity(organisation.id, userId, "workspace.updated", "Updated workspace settings");

  res.json(
    UpdateWorkspaceResponse.parse({
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      brandColour: updated.brandColour,
      timezone: updated.timezone,
    }),
  );
});

export default router;

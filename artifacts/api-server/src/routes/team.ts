import { clerkClient, getAuth } from "@clerk/express";
import { and, asc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { AddTeamMemberBody, UpdateTeamMemberBody } from "@workspace/api-zod";
import { db, teamMembersTable } from "@workspace/db";
import { getAccess, recordActivity, type Role } from "../lib/tally";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

// Owner can manage admins and registrars. Admin can manage registrars only.
function canManage(myRole: Role, targetRole: string) {
  if (myRole === "owner") return true;
  return myRole === "admin" && targetRole === "registrar";
}

router.get("/team", async (req, res): Promise<void> => {
  const userId = getAuth(req).userId!;
  const access = await getAccess(userId);
  if (!access) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const me = await clerkClient.users.getUser(userId);
  const myName = [me.firstName, me.lastName].filter(Boolean).join(" ") || me.emailAddresses[0]?.emailAddress || "You";
  const myEmail = me.emailAddresses[0]?.emailAddress ?? "";

  const rows = await db
    .select()
    .from(teamMembersTable)
    .where(eq(teamMembersTable.organisationId, access.organisation.id))
    .orderBy(asc(teamMembersTable.createdAt));

  // Registrars only need to know their own role, not who else has access.
  const members = access.role === "registrar" ? [] : [
    ...(access.role === "owner"
      ? [{ id: 0, name: myName, email: myEmail, role: "owner", joined: true }]
      : []),
    ...rows.map((m) => ({ id: m.id, name: m.name, email: m.email, role: m.role, joined: !!m.clerkUserId })),
  ];
  if (access.role === "admin") {
    // Admins can't see the owner's row from their own account, so add it by name.
    const owner = await clerkClient.users.getUser(access.organisation.ownerClerkId);
    members.unshift({
      id: 0,
      name: [owner.firstName, owner.lastName].filter(Boolean).join(" ") || owner.emailAddresses[0]?.emailAddress || "Owner",
      email: owner.emailAddresses[0]?.emailAddress ?? "",
      role: "owner",
      joined: true,
    });
  }
  res.json({ me: { name: myName, email: myEmail, role: access.role }, members });
});

router.post("/team", async (req, res): Promise<void> => {
  const parsed = AddTeamMemberBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a name, a valid email and a role" });
    return;
  }
  const userId = getAuth(req).userId!;
  const access = await getAccess(userId);
  if (!access || !canManage(access.role, parsed.data.role)) {
    res.status(403).json({ error: "You don't have permission to add this kind of team member" });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const [taken] = await db.select({ id: teamMembersTable.id }).from(teamMembersTable).where(eq(teamMembersTable.email, email)).limit(1);
  if (taken) {
    res.status(409).json({ error: "That email already has access" });
    return;
  }
  const [member] = await db.insert(teamMembersTable).values({ ...parsed.data, email, organisationId: access.organisation.id }).returning();
  await recordActivity(access.organisation.id, userId, "team.added", `Gave ${member.name} ${member.role} access`);
  res.status(201).json({ id: member.id, name: member.name, email: member.email, role: member.role, joined: false });
});

router.patch("/team/:id", async (req, res): Promise<void> => {
  const parsed = UpdateTeamMemberBody.safeParse(req.body);
  const id = Number(req.params.id);
  if (!parsed.success || !Number.isInteger(id)) {
    res.status(400).json({ error: "Choose a role" });
    return;
  }
  const userId = getAuth(req).userId!;
  const access = await getAccess(userId);
  const [member] = access
    ? await db.select().from(teamMembersTable).where(and(eq(teamMembersTable.id, id), eq(teamMembersTable.organisationId, access.organisation.id))).limit(1)
    : [];
  if (!access || !member) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }
  if (!canManage(access.role, member.role) || !canManage(access.role, parsed.data.role)) {
    res.status(403).json({ error: "You don't have permission to change this role" });
    return;
  }
  await db.update(teamMembersTable).set({ role: parsed.data.role }).where(eq(teamMembersTable.id, id));
  await recordActivity(access.organisation.id, userId, "team.updated", `Changed ${member.name} to ${parsed.data.role}`);
  res.json({ id, name: member.name, email: member.email, role: parsed.data.role, joined: !!member.clerkUserId });
});

router.delete("/team/:id", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  const userId = getAuth(req).userId!;
  const access = await getAccess(userId);
  const [member] = access && Number.isInteger(id)
    ? await db.select().from(teamMembersTable).where(and(eq(teamMembersTable.id, id), eq(teamMembersTable.organisationId, access.organisation.id))).limit(1)
    : [];
  if (!access || !member) {
    res.status(404).json({ error: "Team member not found" });
    return;
  }
  if (!canManage(access.role, member.role)) {
    res.status(403).json({ error: "You don't have permission to remove this person" });
    return;
  }
  await db.delete(teamMembersTable).where(eq(teamMembersTable.id, id));
  await recordActivity(access.organisation.id, userId, "team.removed", `Removed ${member.name}'s access`);
  res.status(204).end();
});

export default router;

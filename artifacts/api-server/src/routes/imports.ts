import { getAuth } from "@clerk/express";
import { and, eq, inArray } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CommitContactImportBody,
  CommitContactImportResponse,
  PreviewContactImportBody,
  PreviewContactImportResponse,
} from "@workspace/api-zod";
import { contactsTable, db } from "@workspace/db";
import { getOrganisationForUser, recordActivity, userIdFromRequest } from "../lib/tally";
import { requireAuth } from "../middlewares/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

type CsvRow = Record<string, string>;
type ContactField = "email" | "firstName" | "lastName" | "phone" | "company" | "jobTitle";
type ColumnMapping = Partial<Record<ContactField, string | null>>;

function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index];
    if (char === '"') {
      if (quoted && csv[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && csv[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}

function normaliseHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function suggestMapping(headers: string[]): ColumnMapping {
  const aliases: Record<ContactField, string[]> = {
    email: ["email", "emailaddress", "e-mail", "mail"],
    firstName: ["firstname", "first", "givenname", "forename"],
    lastName: ["lastname", "last", "surname", "familyname"],
    phone: ["phone", "phonenumber", "mobile", "telephone"],
    company: ["company", "organisation", "organization", "employer", "business"],
    jobTitle: ["jobtitle", "title", "role", "position"],
  };
  const result: ColumnMapping = {};
  for (const [target, names] of Object.entries(aliases) as [ContactField, string[]][]) {
    const found = headers.find((header) => names.includes(normaliseHeader(header)));
    if (found) result[target] = found;
  }
  return result;
}

function rowsAsRecords(csv: string): { headers: string[]; rows: CsvRow[] } {
  const parsed = parseCsv(csv);
  const headers = (parsed[0] ?? []).map((header) => header.trim());
  const rows = parsed.slice(1).map((values) =>
    Object.fromEntries(headers.map((header, index) => [header, (values[index] ?? "").trim()])),
  );
  return { headers, rows };
}

function mappedValue(row: CsvRow, mapping: ColumnMapping, field: ContactField) {
  const column = mapping[field];
  return column ? row[column]?.trim() ?? "" : "";
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

router.post("/import/preview", async (req, res): Promise<void> => {
  const parsed = PreviewContactImportBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const organisation = await getOrganisationForUser(userIdFromRequest(req));
  if (!organisation) {
    res.status(404).json({ error: "Workspace not found" });
    return;
  }
  const { headers, rows } = rowsAsRecords(parsed.data.csv);
  const mapping = suggestMapping(headers);
  const existing = mapping.email
    ? await db
        .select({ email: contactsTable.email })
        .from(contactsTable)
        .where(eq(contactsTable.organisationId, organisation.id))
    : [];
  const existingEmails = new Set(existing.map((contact) => contact.email.toLowerCase()));
  const seen = new Set<string>();
  let duplicates = 0;
  for (const row of rows) {
    const email = mappedValue(row, mapping, "email").toLowerCase();
    if (!email) continue;
    if (seen.has(email) || existingEmails.has(email)) duplicates += 1;
    seen.add(email);
  }
  res.json(
    PreviewContactImportResponse.parse({
      headers,
      mapping,
      rows: rows.slice(0, 10),
      totalRows: rows.length,
      duplicates,
    }),
  );
});

router.post("/import/commit", async (req, res): Promise<void> => {
  const parsed = CommitContactImportBody.safeParse(req.body);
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
  const { rows } = rowsAsRecords(parsed.data.csv);
  const mapping = parsed.data.mapping as ColumnMapping;
  if (!mapping.email) {
    res.status(400).json({ error: "Map an email column before importing" });
    return;
  }

  const uniqueRows = new Map<string, CsvRow>();
  let skipped = 0;
  for (const row of rows) {
    const email = mappedValue(row, mapping, "email").toLowerCase();
    if (!isEmail(email)) {
      skipped += 1;
      continue;
    }
    if (uniqueRows.has(email)) {
      skipped += 1;
      continue;
    }
    uniqueRows.set(email, row);
  }

  const emails = [...uniqueRows.keys()];
  const existing = emails.length
    ? await db
        .select()
        .from(contactsTable)
        .where(
          and(
            eq(contactsTable.organisationId, organisation.id),
            inArray(contactsTable.email, emails),
          ),
        )
    : [];
  const existingByEmail = new Map(existing.map((contact) => [contact.email.toLowerCase(), contact]));
  let created = 0;
  let updated = 0;

  await db.transaction(async (tx) => {
    for (const [email, row] of uniqueRows) {
      const old = existingByEmail.get(email);
      const firstName = mappedValue(row, mapping, "firstName");
      const lastName = mappedValue(row, mapping, "lastName");
      const nameColumn = Object.entries(row).find(([key]) =>
        ["name", "fullname", "contactname"].includes(normaliseHeader(key)),
      )?.[1];
      const nameParts = nameColumn?.split(/\s+/).filter(Boolean) ?? [];
      const first = firstName || nameParts[0] || "";
      const last = lastName || nameParts.slice(1).join(" ") || "";
      if (!first || !last) {
        skipped += 1;
        continue;
      }
      const values = {
        firstName: first,
        lastName: last,
        phone: mappedValue(row, mapping, "phone") || old?.phone || null,
        company: mappedValue(row, mapping, "company") || old?.company || null,
        jobTitle: mappedValue(row, mapping, "jobTitle") || old?.jobTitle || null,
        updatedAt: new Date(),
        lastActivityAt: new Date(),
      };
      if (old) {
        await tx.update(contactsTable).set(values).where(eq(contactsTable.id, old.id));
        updated += 1;
      } else {
        await tx.insert(contactsTable).values({
          organisationId: organisation.id,
          email,
          firstName: first,
          lastName: last,
          phone: values.phone,
          company: values.company,
          jobTitle: values.jobTitle,
          warmthScore: 10,
          lastActivityAt: new Date(),
        });
        created += 1;
      }
    }
  });

  await recordActivity(
    organisation.id,
    userId,
    "contacts.imported",
    `Imported ${created} contacts, updated ${updated}, skipped ${skipped}`,
  );
  req.log.info({ organisationId: organisation.id, created, updated, skipped }, "Contact import completed");
  res.json(CommitContactImportResponse.parse({ created, updated, skipped }));
});

export default router;

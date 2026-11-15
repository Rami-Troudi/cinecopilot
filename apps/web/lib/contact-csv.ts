import { normalize } from "../data/demo";
import type { Contact } from "../components/workspace-provider";

const columns = [
  ["Nom", "name"],
  ["Fonction", "role"],
  ["Organisation", "company"],
  ["Pays", "country"],
  ["E-mail", "email"],
  ["Notes", "specialty"],
] as const;

type ContactRow = Omit<Contact, "id" | "initials">;

// Adapted from DME's companies-import CSV reader, with semicolon support.
function readRows(text: string, delimiter: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[index + 1] === '"') {
        field += '"';
        index++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === delimiter || char === "\r" || char === "\n") {
      row.push(field);
      field = "";
      closed = false;
      if (char !== delimiter) {
        if (char === "\r" && text[index + 1] === "\n") index++;
        if (row.some((value) => value.trim())) rows.push(row);
        row = [];
      }
    } else if (char === '"' && !field && !closed) {
      quoted = true;
    } else if (char === '"' || closed) {
      throw new Error("Vérifiez les guillemets dans le fichier CSV.");
    } else field += char;
  }
  if (quoted)
    throw new Error("Un champ CSV contient des guillemets non fermés.");
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function parseContactsCsv(input: string): {
  contacts: ContactRow[];
  errors: string[];
} {
  const text = input.replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n|\r/, 1)[0];
  const delimiter = first.includes(";") ? ";" : ",";
  const [header, ...body] = readRows(text, delimiter);
  if (!header) throw new Error("Le fichier CSV est vide.");
  const mapped = columns.map(
    ([label, key]) =>
      [
        key,
        header.findIndex(
          (value) => normalize(value.trim()) === normalize(label),
        ),
      ] as const,
  );
  if (mapped[0][1] < 0 || mapped[1][1] < 0)
    throw new Error("Le fichier doit contenir les colonnes Nom et Fonction.");
  if (body.length > 500)
    throw new Error("Importez 500 contacts au maximum par fichier.");
  const errors: string[] = [];
  const contacts: ContactRow[] = [];
  for (const [index, raw] of body.entries()) {
    const row = Object.fromEntries(
      mapped.map(([key, i]) => [key, raw[i]?.trim() || ""]),
    ) as ContactRow;
    const valid =
      row.name.length > 0 &&
      row.name.length <= 160 &&
      row.role.length > 0 &&
      row.role.length <= 120 &&
      row.company.length <= 160 &&
      row.country.length <= 80 &&
      row.specialty.length <= 3000 &&
      (!row.email ||
        (row.email.length <= 254 &&
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)));
    if (valid) contacts.push(row);
    else
      errors.push(
        "Enregistrement " +
          (index + 1) +
          " · vérifiez le nom, la fonction et l’e-mail.",
      );
  }
  return { contacts, errors };
}

export function mergeImportedContacts(
  existing: Contact[],
  imported: ContactRow[],
): Contact[] {
  const identity = (item: ContactRow) =>
    item.email?.toLowerCase() || normalize(item.name + "|" + item.company);
  const result = [...existing];
  const lookup = new Map(
    existing.map((item, index) => [identity(item), index]),
  );
  for (const row of imported) {
    const key = identity(row);
    const index = lookup.get(key) ?? result.length;
    const contact = {
      ...row,
      id: result[index]?.id ?? crypto.randomUUID(),
      initials: row.name
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase(),
    };
    lookup.set(key, index);
    result[index] = contact;
  }
  return result;
}

export function exportContactsCsv(contacts: Contact[]) {
  const encode = (value: string) => {
    const protectedText = /^\s*[=+\-@\t\r]/.test(value) ? "'" + value : value;
    return '"' + protectedText.replace(/"/g, '""') + '"';
  };
  return (
    "\uFEFF" +
    [
      columns.map(([label]) => encode(label)).join(";"),
      ...contacts.map((item) =>
        columns.map(([, key]) => encode(item[key] ?? "")).join(";"),
      ),
    ].join("\r\n")
  );
}

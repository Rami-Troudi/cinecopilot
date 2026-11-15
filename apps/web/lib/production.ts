import { localDate } from "./workspace";

export const crewStatuses = ["À confirmer", "Confirmée", "Terminée"] as const;
export const visitStatuses = ["Planifiée", "Effectuée", "Annulée"] as const;
export const ticketStatuses = ["Nouveau", "En cours", "Résolu"] as const;
export const priorities = ["Basse", "Normale", "Haute", "Urgente"] as const;
export const ticketCategories = [
  "Logistique",
  "Matériel",
  "Autorisations",
  "Équipe",
  "Autre",
] as const;
export const reportStatuses = [
  "Brouillon",
  "Soumis",
  "En relecture",
  "À corriger",
  "Validé",
] as const;

export type CrewAssignment = {
  id: string;
  name: string;
  contactId: string;
  role: string;
  mission: string;
  status: (typeof crewStatuses)[number];
};

export type ScoutingVisit = {
  id: string;
  title: string;
  locationId: string;
  location: string;
  date: string;
  time: string;
  duration: number;
  crewId: string;
  notes: string;
  status: (typeof visitStatuses)[number];
};

export type ProductionTicket = {
  id: string;
  subject: string;
  description: string;
  category: (typeof ticketCategories)[number];
  priority: (typeof priorities)[number];
  crewId: string;
  status: (typeof ticketStatuses)[number];
};

export type FieldReport = {
  id: string;
  title: string;
  visitId: string;
  observations: string;
  followUp: string;
  reviews: { date: string; text: string }[];
  status: (typeof reportStatuses)[number];
};

export type ProductionData = {
  crew: CrewAssignment[];
  visits: ScoutingVisit[];
  tickets: ProductionTicket[];
  reports: FieldReport[];
};

export const emptyProduction: ProductionData = {
  crew: [],
  visits: [],
  tickets: [],
  reports: [],
};

function hasStrings(value: unknown, keys: string[]): boolean {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return keys.every((key) => typeof item[key] === "string");
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00");
  return Number.isFinite(date.getTime()) && localDate(date) === value;
}

export function readProduction(value: unknown): ProductionData | null {
  if (!value || typeof value !== "object") return null;
  const { crew, visits, tickets, reports } = value as Partial<ProductionData>;
  if (
    !Array.isArray(crew) ||
    !crew.every(
      (item) =>
        hasStrings(item, ["id", "name", "contactId", "role", "mission"]) &&
        crewStatuses.includes(item.status),
    ) ||
    !Array.isArray(visits) ||
    !visits.every(
      (item) =>
        hasStrings(item, [
          "id",
          "title",
          "locationId",
          "location",
          "date",
          "time",
          "crewId",
          "notes",
        ]) &&
        visitStatuses.includes(item.status) &&
        validDate(item.date) &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) &&
        Number.isInteger(item.duration) &&
        item.duration >= 5 &&
        item.duration <= 720,
    ) ||
    !Array.isArray(tickets) ||
    !tickets.every(
      (item) =>
        hasStrings(item, ["id", "subject", "description", "crewId"]) &&
        ticketStatuses.includes(item.status) &&
        priorities.includes(item.priority) &&
        ticketCategories.includes(item.category),
    ) ||
    !Array.isArray(reports) ||
    !reports.every(
      (item) =>
        hasStrings(item, [
          "id",
          "title",
          "visitId",
          "observations",
          "followUp",
        ]) &&
        reportStatuses.includes(item.status) &&
        Array.isArray(item.reviews) &&
        item.reviews.every(
          (note) => hasStrings(note, ["date", "text"]) && validDate(note.date),
        ),
    )
  )
    return null;
  return { crew, visits, tickets, reports };
}

export function replaceRecord<T extends { id: string }>(list: T[], record: T) {
  return list.some(({ id }) => id === record.id)
    ? list.map((item) => (item.id === record.id ? record : item))
    : [...list, record];
}

export function reportTransition(
  report: FieldReport,
  next: FieldReport["status"],
  note = "",
) {
  const permitted: Partial<
    Record<FieldReport["status"], FieldReport["status"][]>
  > = {
    Brouillon: ["Soumis"],
    "À corriger": ["Soumis"],
    Soumis: ["En relecture"],
    "En relecture": ["À corriger", "Validé"],
  };
  const text = note.trim();
  if (
    !permitted[report.status]?.includes(next) ||
    (next === "À corriger" && !text)
  )
    return report;
  return {
    ...report,
    status: next,
    reviews: text
      ? [...report.reviews, { date: localDate(), text }]
      : report.reviews,
  };
}

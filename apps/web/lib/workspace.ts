import {
  documentNames,
  festivals,
  funding,
  normalize,
  type Funding,
  type Project,
} from "../data/demo";

export const formats = [
  "Documentaire",
  "Fiction",
  "Court métrage",
  "Animation",
];
export const stages = [
  "En écriture",
  "En développement",
  "En production",
  "En postproduction",
  "Terminé",
];
export const premiereStatuses = [
  "À renseigner",
  "Jamais diffusé",
  "Déjà diffusé",
] as const;
export const trackingStatuses = [
  "À préparer",
  "Déposé",
  "Accepté",
  "Refusé",
] as const;
export type TrackingStatus = (typeof trackingStatuses)[number];
export type PremiereStatus = (typeof premiereStatuses)[number];

export type Source = {
  url: string;
  checkedOn: string;
  excerpt: string;
  retrievedAt?: string;
  checksum?: string;
};
export type Rules = {
  format?: string;
  stage?: string;
  country?: string;
  minDuration?: number;
  maxDuration?: number;
  worldPremiere?: boolean;
};
export type Festival = (typeof festivals)[number] & {
  source?: Source;
  rules?: Rules;
};
export type FundingCall = Funding & { source?: Source; rules?: Rules };

const sampleRules: Record<string, Rules> = {
  cnci: {
    format: "Documentaire",
    country: "Tunisie",
    stage: "En développement",
  },
  if: { format: "Documentaire", stage: "En production" },
  med: { format: "Documentaire", stage: "En écriture" },
  sud: { country: "Tunisie" },
};
export const sampleFunding: FundingCall[] = funding.map((call) => ({
  ...call,
  rules: sampleRules[call.id],
}));

export function localDate(date = new Date()) {
  const part = (number: number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())}`;
}

export function matchCall(
  call: { deadline: string; rules?: Rules },
  project: Project,
) {
  const rules = call.rules ?? {};
  const failures: string[] = [];
  const unknown: string[] = [];
  const checks: string[] = [];
  if (call.deadline && call.deadline < localDate())
    failures.push("L’échéance est passée.");
  for (const [expected, actual, label] of [
    [rules.format, project.format, "Format"],
    [rules.stage, project.stage, "Stade"],
    [rules.country, project.country, "Pays"],
  ]) {
    if (!expected) continue;
    if (!actual)
      unknown.push(`${label} du projet à renseigner (requis : ${expected}).`);
    else if (normalize(expected.trim()) === normalize(actual.trim()))
      checks.push(`${label} compatible (${actual}).`);
    else failures.push(`${label} requis : ${expected}.`);
  }
  if (rules.minDuration || rules.maxDuration) {
    if (!project.duration) unknown.push("Durée du film à renseigner.");
    else if (rules.minDuration && project.duration < rules.minDuration)
      failures.push(`Durée minimale : ${rules.minDuration} min.`);
    else if (rules.maxDuration && project.duration > rules.maxDuration)
      failures.push(`Durée maximale : ${rules.maxDuration} min.`);
    else checks.push("Durée compatible.");
  }
  if (rules.worldPremiere) {
    if (project.premiere === "Déjà diffusé")
      failures.push("Une première mondiale est exigée.");
    else if (project.premiere === "Jamais diffusé")
      checks.push("Première mondiale disponible.");
    else unknown.push("Statut de première du projet à renseigner.");
  }
  const label = failures.length
    ? "Non compatible"
    : unknown.length || !checks.length
      ? "À vérifier"
      : "Critères compatibles";
  return {
    label,
    failures,
    unknown,
    checks,
    eligible: label === "Critères compatibles",
  };
}

export function blankProject(title: string): Project {
  return {
    id: crypto.randomUUID(),
    title,
    format: formats[0],
    country: "",
    stage: stages[0],
    duration: 0,
    budget: 0,
    financed: 0,
    genre: "",
    languages: "",
    synopsis: "",
    team: "",
    goals: "",
    premiere: "À renseigner",
  };
}

export const blankDocuments = () =>
  Object.fromEntries(documentNames.map((name) => [name, "Manquant"]));

export function downloadText(
  filename: string,
  content: string,
  type = "text/plain;charset=utf-8",
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

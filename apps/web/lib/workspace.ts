import {
  documentNames,
  festivals,
  funding,
  normalize,
  type Funding,
  type Project,
} from "../data/demo";

export const formats = ["Documentary", "Fiction", "Short film", "Animation"];
export const stages = [
  "Writing",
  "In development",
  "In production",
  "In post-production",
  "Finished",
];
export const premiereStatuses = [
  "To enter",
  "Never shown",
  "Already shown",
] as const;
export const trackingStatuses = [
  "To prepare",
  "Submitted",
  "Accepted",
  "Rejected",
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
    format: "Documentary",
    country: "Tunisia",
    stage: "In development",
  },
  if: { format: "Documentary", stage: "In production" },
  med: { format: "Documentary", stage: "Writing" },
  sud: { country: "Tunisia" },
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
    failures.push("The deadline has passed.");
  for (const [expected, actual, label] of [
    [rules.format, project.format, "Format"],
    [rules.stage, project.stage, "Stage"],
    [rules.country, project.country, "Country"],
  ]) {
    if (!expected) continue;
    if (!actual)
      unknown.push(`${label} of the project to enter (required: ${expected}).`);
    else if (normalize(expected.trim()) === normalize(actual.trim()))
      checks.push(`${label} compatible (${actual}).`);
    else failures.push(`${label} required: ${expected}.`);
  }
  if (rules.minDuration || rules.maxDuration) {
    if (!project.duration) unknown.push("Running time of the film to enter.");
    else if (rules.minDuration && project.duration < rules.minDuration)
      failures.push(`Minimum running time: ${rules.minDuration} min.`);
    else if (rules.maxDuration && project.duration > rules.maxDuration)
      failures.push(`Maximum running time: ${rules.maxDuration} min.`);
    else checks.push("Running time compatible.");
  }
  if (rules.worldPremiere) {
    if (project.premiere === "Already shown")
      failures.push("A world premiere is required.");
    else if (project.premiere === "Never shown")
      checks.push("World premiere available.");
    else unknown.push("Premiere status of the project to enter.");
  }
  const label = failures.length
    ? "Not compatible"
    : unknown.length || !checks.length
      ? "To check"
      : "Criteria met";
  return {
    label,
    failures,
    unknown,
    checks,
    eligible: label === "Criteria met",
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
    premiere: "To enter",
  };
}

export const blankDocuments = () =>
  Object.fromEntries(documentNames.map((name) => [name, "Missing"]));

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

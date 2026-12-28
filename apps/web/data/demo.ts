export interface Project {
  id: string;
  title: string;
  format: string;
  country: string;
  duration: number;
  budget: number;
  financed: number;
  stage: string;
  genre: string;
  languages: string;
  synopsis: string;
  team: string;
  goals: string;
  premiere?: "To enter" | "Never shown" | "Already shown";
}
export interface Funding {
  id: string;
  organization: string;
  short: string;
  country: string;
  name: string;
  amount: number;
  stage: string;
  deadline: string;
  criteria: string[];
}
export interface Location {
  id: string;
  name: string;
  coordinates: [number, number];
  category: string;
  description: string;
  image: string;
}
export const initialProject: Project = {
  id: "sud",
  title: "Voices of the South",
  format: "Documentary",
  country: "Tunisia",
  duration: 72,
  budget: 120000,
  financed: 28000,
  stage: "In development",
  genre: "Creative documentary",
  languages: "Arabic, Tunisian, French",
  synopsis:
    "Through the voices of three generations, a journey across southern Tunisia explores memory, landscapes and the ties between a land and its people.",
  team: "Emna Gharbi, director\nYoussef Ben Ali, producer",
  goals: "Mediterranean documentary festivals, then cinemas and television.",
};
export const projects: Project[] = [
  initialProject,
  {
    ...initialProject,
    id: "rivages",
    title: "Shores",
    duration: 26,
    budget: 45000,
    financed: 10000,
    stage: "Writing",
    synopsis:
      "A sensitive portrait of the communities along the Tunisian coast.",
  },
];
export const funding: Funding[] = [
  {
    id: "cnci",
    organization: "Centre National du Cinéma et de l’Image",
    short: "CNCI",
    country: "Tunisia",
    name: "Documentary development support",
    amount: 40000,
    stage: "Development",
    deadline: "2026-12-15",
    criteria: [
      "Tunisian documentary project",
      "Project at the development stage",
      "Detailed budget to attach",
      "Statement of intent to attach",
    ],
  },
  {
    id: "if",
    organization: "Institut Français",
    short: "Institut Français",
    country: "French-speaking countries",
    name: "Documentary production support",
    amount: 60000,
    stage: "Production",
    deadline: "2027-01-30",
    criteria: [
      "Project at the production stage",
      "Co-production to confirm",
      "Complete artistic file",
    ],
  },
  {
    id: "med",
    organization: "Atelier Méditerranée (demonstration)",
    short: "Atelier Méditerranée",
    country: "Mediterranean",
    name: "Documentary writing residency",
    amount: 8000,
    stage: "Development",
    deadline: "2026-12-08",
    criteria: [
      "Creative documentary",
      "Available for the residency",
      "Synopsis and director's note",
    ],
  },
  {
    id: "sud",
    organization: "Southern Stories Fund (demonstration)",
    short: "Southern Stories",
    country: "Tunisia",
    name: "Research and scouting grant",
    amount: 12000,
    stage: "Development",
    deadline: "2027-02-12",
    criteria: ["Tunisian project", "Scouting schedule", "Provisional budget"],
  },
];
export const locations: Location[] = [
  {
    id: "tunis",
    name: "Tunis",
    coordinates: [10.1815, 36.8065],
    category: "Town",
    description:
      "Medina, alleys and urban architecture. Check filming permits with the competent authorities.",
    image: "/assets/tunis.jpg",
  },
  {
    id: "sidi",
    name: "Sidi Bou Saïd",
    coordinates: [10.3472, 36.8702],
    category: "Coast",
    description:
      "White houses, blue doors and views of the Mediterranean. Scouting suggestion for the demonstration.",
    image: "/assets/sidi.jpg",
  },
  {
    id: "korba",
    name: "Korba",
    coordinates: [10.8586, 36.5786],
    category: "Coast",
    description:
      "Cap Bon coast, seaside landscapes and farmland. Access conditions to confirm.",
    image: "/assets/korba.jpg",
  },
  {
    id: "zaghouan",
    name: "Zaghouan",
    coordinates: [10.1429, 36.4029],
    category: "Nature",
    description:
      "Relief, heritage and open landscapes at the foot of Djebel Zaghouan. Illustrative photograph to check on site.",
    image: "/assets/zaghouan.jpg",
  },
];
export const festivals = [
  {
    id: "jcc",
    name: "Carthage Film Festival",
    country: "Tunisia",
    type: "Mediterranean",
    deadline: "2027-02-01",
    premiere: "Premiere conditions to check",
    description: "A meeting place for African and Arab cinema.",
  },
  {
    id: "fid",
    name: "FIDMarseille",
    country: "France",
    type: "Documentary",
    deadline: "2027-01-20",
    premiere: "International premiere to check",
    description: "Documentary cinema and distinctive voices.",
  },
  {
    id: "visions",
    name: "Visions du Réel",
    country: "Switzerland",
    type: "Documentary",
    deadline: "2026-12-20",
    premiere: "Premiere priority to confirm",
    description: "Cinema of the real and contemporary work.",
  },
];
export const professionals = [
  {
    id: "amina",
    name: "Amina Ben Salem",
    role: "Producer",
    company: "Sud Films (fictional profile)",
    country: "Tunisia",
    specialty: "Creative documentary",
    initials: "AB",
  },
  {
    id: "karim",
    name: "Karim Mansour",
    role: "Service company",
    company: "Lumière Services (fictional profile)",
    country: "Tunisia",
    specialty: "Scouting and line production",
    initials: "KM",
  },
  {
    id: "lea",
    name: "Léa Martin",
    role: "Distributor",
    company: "Regards Croisés (fictional profile)",
    country: "France",
    specialty: "Distribution and festivals",
    initials: "LM",
  },
  {
    id: "sami",
    name: "Sami Haddad",
    role: "Agency",
    company: "Atlas Créatif (fictional profile)",
    country: "Tunisia",
    specialty: "Support and co-production",
    initials: "SH",
  },
];
export const documentNames = [
  "Synopsis",
  "Team presentation",
  "Detailed budget",
  "Statement of intent",
  "Production schedule",
];
export const money = (n: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);
export const dateLabel = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

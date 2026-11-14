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
  score: number;
  eligible: boolean;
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
  title: "Les voix du Sud",
  format: "Documentaire",
  country: "Tunisie",
  duration: 72,
  budget: 120000,
  financed: 28000,
  stage: "En développement",
  genre: "Documentaire de création",
  languages: "Arabe, tunisien, français",
  synopsis:
    "À travers les voix de trois générations, un voyage dans le sud tunisien explore la mémoire, les paysages et les liens qui unissent un territoire à ses habitants.",
  team: "Emna Gharbi — Réalisation\nYoussef Ben Ali — Production",
  goals:
    "Festivals documentaires méditerranéens, puis diffusion en salles et télévision.",
};
export const projects: Project[] = [
  initialProject,
  {
    ...initialProject,
    id: "rivages",
    title: "Rivages",
    duration: 26,
    budget: 45000,
    financed: 10000,
    stage: "En écriture",
    synopsis: "Portrait sensible des communautés du littoral tunisien.",
  },
];
export const funding: Funding[] = [
  {
    id: "cnci",
    organization: "Centre National du Cinéma et de l’Image",
    short: "CNCI",
    country: "Tunisie",
    name: "Aide au développement documentaire",
    amount: 40000,
    stage: "Développement",
    deadline: "2026-12-15",
    score: 94,
    eligible: true,
    criteria: [
      "Projet documentaire tunisien",
      "Projet au stade de développement",
      "Budget détaillé à joindre",
      "Note d’intention à joindre",
    ],
  },
  {
    id: "if",
    organization: "Institut Français",
    short: "Institut Français",
    country: "Francophonie",
    name: "Soutien à la production documentaire",
    amount: 60000,
    stage: "Production",
    deadline: "2027-01-30",
    score: 87,
    eligible: false,
    criteria: [
      "Projet au stade de production",
      "Coproduction à confirmer",
      "Dossier artistique complet",
    ],
  },
  {
    id: "med",
    organization: "Atelier Méditerranée — Démonstration",
    short: "Atelier Méditerranée",
    country: "Méditerranée",
    name: "Résidence d’écriture documentaire",
    amount: 8000,
    stage: "Développement",
    deadline: "2026-12-08",
    score: 91,
    eligible: true,
    criteria: [
      "Documentaire de création",
      "Disponibilité pour la résidence",
      "Synopsis et note de réalisation",
    ],
  },
  {
    id: "sud",
    organization: "Fonds des récits du Sud — Démonstration",
    short: "Récits du Sud",
    country: "Tunisie",
    name: "Bourse de recherche et repérage",
    amount: 12000,
    stage: "Développement",
    deadline: "2027-02-12",
    score: 88,
    eligible: true,
    criteria: [
      "Projet tunisien",
      "Calendrier de repérage",
      "Budget prévisionnel",
    ],
  },
];
export const locations: Location[] = [
  {
    id: "tunis",
    name: "Tunis",
    coordinates: [10.1815, 36.8065],
    category: "Ville",
    description:
      "Médina, ruelles et architecture urbaine. Autorisations de tournage à vérifier auprès des autorités compétentes.",
    image: "/assets/tunis.jpg",
  },
  {
    id: "sidi",
    name: "Sidi Bou Saïd",
    coordinates: [10.3472, 36.8702],
    category: "Littoral",
    description:
      "Maisons blanches, portes bleues et vues sur la Méditerranée. Repérage proposé à titre de démonstration.",
    image: "/assets/sidi.jpg",
  },
  {
    id: "korba",
    name: "Korba",
    coordinates: [10.8586, 36.5786],
    category: "Littoral",
    description:
      "Littoral du Cap Bon, paysages côtiers et espaces agricoles. Conditions d’accès à confirmer.",
    image: "/assets/korba.jpg",
  },
  {
    id: "zaghouan",
    name: "Zaghouan",
    coordinates: [10.1429, 36.4029],
    category: "Nature",
    description:
      "Reliefs, patrimoine et paysages ouverts au pied du Djebel Zaghouan. Photographie illustrative à vérifier sur place.",
    image: "/assets/zaghouan.jpg",
  },
];
export const festivals = [
  {
    id: "jcc",
    name: "Journées cinématographiques de Carthage",
    country: "Tunisie",
    type: "Méditerranée",
    score: 95,
    deadline: "2027-02-01",
    premiere: "Conditions de première à vérifier",
    description: "Rencontre des cinématographies africaines et arabes.",
  },
  {
    id: "fid",
    name: "FIDMarseille",
    country: "France",
    type: "Documentaire",
    score: 89,
    deadline: "2027-01-20",
    premiere: "Première internationale à vérifier",
    description: "Cinéma documentaire et écritures singulières.",
  },
  {
    id: "visions",
    name: "Visions du Réel",
    country: "Suisse",
    type: "Documentaire",
    score: 92,
    deadline: "2026-12-20",
    premiere: "Priorité de première à confirmer",
    description: "Cinéma du réel et création contemporaine.",
  },
];
export const professionals = [
  {
    id: "amina",
    name: "Amina Ben Salem",
    role: "Productrice",
    company: "Sud Films — profil fictif",
    country: "Tunisie",
    specialty: "Documentaire de création",
    initials: "AB",
  },
  {
    id: "karim",
    name: "Karim Mansour",
    role: "Société de services",
    company: "Lumière Services — profil fictif",
    country: "Tunisie",
    specialty: "Repérage et production exécutive",
    initials: "KM",
  },
  {
    id: "lea",
    name: "Léa Martin",
    role: "Distributrice",
    company: "Regards Croisés — profil fictif",
    country: "France",
    specialty: "Diffusion et festivals",
    initials: "LM",
  },
  {
    id: "sami",
    name: "Sami Haddad",
    role: "Agence",
    company: "Atlas Créatif — profil fictif",
    country: "Tunisie",
    specialty: "Accompagnement et coproduction",
    initials: "SH",
  },
];
export const steps = [
  {
    title: "Pré-sélection",
    date: "Nov. 2026",
    detail:
      "Identifier les festivals adaptés au format, aux langues et aux objectifs du film. Constituer une première sélection.",
  },
  {
    title: "Soumission",
    date: "Déc. 2026 – Fév. 2027",
    detail:
      "Préparer les dossiers, vérifier chaque règlement et réserver les premières avant toute soumission.",
  },
  {
    title: "Résultats",
    date: "Mars – Mai 2027",
    detail:
      "Suivre les réponses, comparer les sélections et mettre à jour les engagements de diffusion.",
  },
  {
    title: "Diffusion",
    date: "Été 2027",
    detail:
      "Préparer le matériel de projection, les sous-titres et les rencontres avec les professionnels.",
  },
];
export const documentNames = [
  "Synopsis",
  "Présentation de l’équipe",
  "Budget détaillé",
  "Note d’intention",
  "Calendrier de production",
];
export const money = (n: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n);
export const dateLabel = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

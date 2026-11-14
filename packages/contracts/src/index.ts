export type ProjectStage = 'IDEA' | 'DEVELOPMENT' | 'PRODUCTION' | 'POST_PRODUCTION' | 'DISTRIBUTION';
export type ProjectFormat = 'SHORT' | 'FEATURE' | 'DOCUMENTARY' | 'ANIMATION' | 'SERIES';
export type OpportunityType = 'FUNDING' | 'FESTIVAL' | 'MARKET' | 'LOCATION' | 'INDUSTRY_CONTACT';

export interface FilmProject {
  id: string;
  title: string;
  format: ProjectFormat;
  stage: ProjectStage;
  country: string;
  languages: string[];
  runtimeMinutes?: number;
  budgetEur?: number;
  financedEur?: number;
  synopsis: string;
  themes: string[];
  premiereStatus: 'UNPREMIERED' | 'PREMIERED' | 'UNKNOWN';
}

export interface Evidence {
  sourceUrl: string;
  sourceLabel: string;
  retrievedAt: string;
  confidence: number;
  excerpt?: string;
  inferred: boolean;
  demo?: boolean;
}

export interface Opportunity {
  id: string;
  type: OpportunityType;
  name: string;
  organization?: string;
  country?: string;
  deadline?: string;
  summary: string;
  tags: string[];
  details?: Record<string, unknown>;
  evidence: Evidence[];
}

export interface OpportunityMatch {
  projectId: string;
  opportunity: Opportunity;
  eligible: boolean;
  score: number;
  reasons: string[];
  warnings: string[];
}

export interface FilmingLocation {
  id: string;
  name: string;
  governorate: string;
  longitude: number;
  latitude: number;
  tags: string[];
  description: string;
  matchScore?: number;
}

export interface DashboardStats {
  total: number;
  eligible: number;
  funding: number;
  festivals: number;
  contacts: number;
  locations: number;
  bestScore: number;
}

export interface DashboardData {
  project: FilmProject;
  priorityMatches: OpportunityMatch[];
  stats: DashboardStats;
}

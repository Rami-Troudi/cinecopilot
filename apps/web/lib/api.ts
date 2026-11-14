import type { DashboardData, FilmProject, OpportunityMatch } from '@cine/contracts';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
export const DEFAULT_PROJECT_ID = 'les-voix-de-carthage';
export { API_URL };

async function api<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`api_error_${response.status}`);
  }
  return response.json() as Promise<T>;
}

export interface LocationResult {
  id: string;
  name: string;
  governorate: string;
  longitude: number;
  latitude: number;
  tags: string[];
  description: string;
  matchScore: number;
  reasons: string[];
  warnings: string[];
}

export function getDashboard(projectId = DEFAULT_PROJECT_ID) {
  return api<DashboardData>(`/projects/${projectId}/dashboard`);
}

export function getProject(projectId = DEFAULT_PROJECT_ID) {
  return api<FilmProject>(`/projects/${projectId}`);
}

export async function updateProject(
  updates: Partial<Omit<FilmProject, 'id'>>,
  projectId = DEFAULT_PROJECT_ID,
) {
  const response = await fetch(`${API_URL}/api/projects/${projectId}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(`project_update_error_${response.status}:${JSON.stringify(payload).slice(0, 300)}`);
  }
  return response.json() as Promise<FilmProject>;
}

export function getOpportunities(projectId = DEFAULT_PROJECT_ID, type?: string) {
  const params = new URLSearchParams({ projectId });
  if (type) params.set('type', type);
  return api<OpportunityMatch[]>(`/opportunities?${params}`);
}

export function getNetwork(projectId = DEFAULT_PROJECT_ID) {
  return api<OpportunityMatch[]>(`/network?projectId=${encodeURIComponent(projectId)}`);
}

export function getLocations(projectId = DEFAULT_PROJECT_ID) {
  return api<LocationResult[]>(`/locations?projectId=${encodeURIComponent(projectId)}`);
}

export interface IntelligenceHealth {
  status: string;
  service: string;
  model: string;
  dependencies: {
    searxng: { reachable: boolean; status?: number; error?: string };
    ollama: { reachable: boolean; status?: number; error?: string };
  };
}

export function getIntelligenceHealth() {
  return api<IntelligenceHealth>('/intelligence/health');
}

export async function runResearch(kind: string, projectId = DEFAULT_PROJECT_ID) {
  const response = await fetch(`${API_URL}/api/intelligence/research`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ projectId, kind }),
  });
  if (!response.ok) throw new Error(`research_error_${response.status}`);
  return response.json() as Promise<{
    queries: string[];
    results: Array<{ title: string; url: string; content: string; engine?: string }>;
    warnings: string[];
    providerAvailable: boolean;
  }>;
}

export async function askCopilot(question: string, projectId = DEFAULT_PROJECT_ID) {
  const response = await fetch(`${API_URL}/api/intelligence/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ projectId, question }),
  });
  if (!response.ok) throw new Error(`copilot_error_${response.status}`);
  return response.json() as Promise<{ text: string; mode: 'local-llm' | 'deterministic-fallback' }>;
}

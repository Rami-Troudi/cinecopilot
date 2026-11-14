import { BadGatewayException, Injectable } from '@nestjs/common';
import type { FilmProject, OpportunityMatch } from '@cine/contracts';

@Injectable()
export class IntelligenceService {
  private readonly baseUrl = process.env.INTELLIGENCE_URL ?? 'http://localhost:3100';

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    try {
      const response = await fetch(new URL(path, this.baseUrl), {
        ...init,
        signal: AbortSignal.timeout(15_000),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error('intelligence_' + response.status + ':' + JSON.stringify(payload).slice(0, 300));
      }
      return payload as T;
    } catch (error) {
      throw new BadGatewayException({
        error: 'intelligence_unavailable',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  health() {
    return this.request<{
      status: 'ok' | 'degraded';
      service: string;
      model: string;
      dependencies: {
        searxng: { reachable: boolean; status?: number; error?: string };
        ollama: { reachable: boolean; status?: number; error?: string };
      };
    }>('/health');
  }

  discover(project: FilmProject, kind: string) {
    return this.request<{
      queries: string[];
      results: Array<{ title: string; url: string; content: string; engine?: string }>;
      warnings: string[];
    }>('/research/discover', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ project, kind }),
    });
  }

  explain(match: OpportunityMatch) {
    return this.request<{ text: string }>('/local/explain', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(match),
    });
  }

  chat(project: FilmProject, matches: OpportunityMatch[], question: string) {
    return this.request<{ text: string; mode: 'local-llm' | 'deterministic-fallback' }>('/local/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ project, matches: matches.slice(0, 12), question }),
    });
  }
}

export type ResearchMode = "locations" | "funding" | "festivals";
export type ResearchResult = {
  title: string;
  source: string;
  url: string;
  excerpt: string;
  kind: "document" | "index" | "place";
  checkedAt?: string;
  page?: number;
  coordinates?: { latitude: number; longitude: number };
};
export type ResearchResponse = {
  mode: ResearchMode;
  results: ResearchResult[];
  warnings: string[];
};
export function runResearchCommand(
  input: unknown,
  options?: { signal?: AbortSignal },
): Promise<ResearchResponse>;

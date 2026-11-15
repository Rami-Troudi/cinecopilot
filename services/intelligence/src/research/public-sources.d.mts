export interface CollectedPage {
  url: string;
  title: string;
  excerpt: string;
  retrievedAt: string;
  checksum: string;
}
export type DiscoveryResult = Pick<CollectedPage, "url" | "title" | "excerpt">;
export class SourceInputError extends Error {}
export function collectPublicPages(
  input: unknown,
  options?: { signal?: AbortSignal },
): Promise<{ pages: CollectedPage[]; warnings: string[] }>;
export function discoverPublicSources(
  kind: unknown,
  raw: unknown,
  options?: { signal?: AbortSignal },
): Promise<{ results: DiscoveryResult[] }>;

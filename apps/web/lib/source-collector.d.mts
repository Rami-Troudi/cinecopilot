export interface CollectedPage {
  url: string;
  title: string;
  excerpt: string;
  retrievedAt: string;
  checksum: string;
}
export class SourceInputError extends Error {}
export function collectPublicPages(input: unknown): Promise<{
  pages: CollectedPage[];
  warnings: string[];
}>;

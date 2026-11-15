import { SourceInputError } from "@cine/intelligence/public-sources";

export class ResearchRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function isResearchRequest(request: Request) {
  const host = request.headers.get("host") ?? "";
  const site = request.headers.get("sec-fetch-site");
  const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
  return (
    loopback.test(host) &&
    request.headers.get("origin") === "http://" + host &&
    (!site || site === "same-origin" || site === "none") &&
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ===
      "application/json"
  );
}

export async function readResearchRequest(
  request: Request,
  maxBytes = 8192,
): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader();
  if (!reader) throw new ResearchRequestError("Requête vide.", 400);
  const buffer = Buffer.alloc(maxBytes);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > buffer.length) {
        await reader.cancel();
        throw new ResearchRequestError("Requête trop volumineuse.", 413);
      }
      buffer.set(value, size);
      size += value.byteLength;
    }
    const value = JSON.parse(buffer.subarray(0, size).toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new SyntaxError();
    return value;
  } finally {
    reader.releaseLock();
  }
}

export function researchError(
  error: unknown,
  fallback: string,
  status: number,
) {
  if (error instanceof ResearchRequestError)
    return Response.json({ error: error.message }, { status: error.status });
  if (error instanceof SourceInputError)
    return Response.json({ error: error.message }, { status: 400 });
  if (error instanceof SyntaxError)
    return Response.json({ error: "Requête invalide." }, { status: 400 });
  return Response.json({ error: fallback }, { status });
}

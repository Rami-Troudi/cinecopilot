import { collectPublicPages } from "@cine/intelligence/public-sources";
import {
  isResearchRequest,
  readResearchRequest,
  researchError,
} from "../../../lib/public-research-request";

export const runtime = "nodejs";
let activeCollections = 0;

export async function POST(request: Request) {
  if (!isResearchRequest(request))
    return Response.json(
      { error: "Collection must be started from Agora." },
      { status: 403 },
    );
  if (activeCollections >= 3)
    return Response.json(
      { error: "Collection is busy. Try again in a few seconds." },
      { status: 429 },
    );
  activeCollections++;
  try {
    const input = await readResearchRequest(request);
    return Response.json(
      await collectPublicPages(input.url, { signal: request.signal }),
    );
  } catch (error) {
    return researchError(
      error,
      "Collection did not succeed. Check the URL or enter the excerpt by hand.",
      502,
    );
  } finally {
    activeCollections--;
  }
}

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
      { error: "La collecte doit être lancée depuis Agora." },
      { status: 403 },
    );
  if (activeCollections >= 3)
    return Response.json(
      { error: "Collecte occupée. Réessayez dans quelques secondes." },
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
      "La collecte n’a pas abouti. Vérifiez l’URL ou saisissez l’extrait manuellement.",
      502,
    );
  } finally {
    activeCollections--;
  }
}

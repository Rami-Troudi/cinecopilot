import { discoverPublicSources } from "@cine/intelligence/public-sources";
import {
  isResearchRequest,
  readResearchRequest,
  researchError,
} from "../../../lib/public-research-request";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isResearchRequest(request))
    return Response.json(
      { error: "La recherche doit être lancée depuis Agora." },
      { status: 403 },
    );
  try {
    const input = await readResearchRequest(request);
    return Response.json(
      await discoverPublicSources(input.kind, input.terms, {
        signal: request.signal,
      }),
    );
  } catch (error) {
    return researchError(
      error,
      "SearXNG est indisponible. Vous pouvez saisir directement l’adresse d’une source.",
      503,
    );
  }
}

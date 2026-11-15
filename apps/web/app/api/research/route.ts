import { runResearchCommand } from "@cine/intelligence/research-command";
import {
  isResearchRequest,
  readResearchRequest,
  researchError,
} from "../../../lib/public-research-request";

export const runtime = "nodejs";
let active = 0;

export async function POST(request: Request) {
  if (!isResearchRequest(request))
    return Response.json(
      { error: "Lancez la recherche depuis Agora." },
      { status: 403 },
    );
  if (active >= 2)
    return Response.json(
      { error: "Recherche occupée. Réessayez dans un instant." },
      { status: 429 },
    );
  active++;
  try {
    const input = await readResearchRequest(request);
    return Response.json(
      await runResearchCommand(input, { signal: request.signal }),
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    return researchError(
      error,
      "La recherche n’a pas abouti. Réessayez avec une demande plus précise.",
      502,
    );
  } finally {
    active--;
  }
}

import { collectMonitoredSource } from "@cine/intelligence/source-monitor";
import {
  isResearchRequest,
  readResearchRequest,
  researchError,
} from "../../../lib/public-research-request";

export const runtime = "nodejs";
let activeChecks = 0;

export async function POST(request: Request) {
  if (!isResearchRequest(request)) {
    return Response.json(
      { error: "La vérification doit être lancée depuis Agora." },
      { status: 403 },
    );
  }
  if (activeChecks >= 2) {
    return Response.json(
      { error: "Collecte occupée. Réessayez dans quelques secondes." },
      { status: 429 },
    );
  }
  activeChecks++;
  try {
    const { url } = await readResearchRequest(request);
    return Response.json(
      await collectMonitoredSource(url, { signal: request.signal }),
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return researchError(error, "La vérification n’a pas abouti.", 502);
  } finally {
    activeChecks--;
  }
}

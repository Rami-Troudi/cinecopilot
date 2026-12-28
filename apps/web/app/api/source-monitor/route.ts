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
      { error: "The check must be started from Agora." },
      { status: 403 },
    );
  }
  if (activeChecks >= 2) {
    return Response.json(
      { error: "Collection is busy. Try again in a few seconds." },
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
    return researchError(error, "The check did not succeed.", 502);
  } finally {
    activeChecks--;
  }
}

import {
  isResearchRequest,
  readResearchRequest,
  researchError,
} from "../../../../lib/public-research-request";

type Context = { params: Promise<{ action: string }> };
const actions = new Set([
  "status",
  "bootstrap",
  "login",
  "accept",
  "logout",
  "create-project",
  "project",
  "edit-project",
  "invite",
  "remove-member",
]);
const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

export async function POST(request: Request, context: Context) {
  if (!isResearchRequest(request))
    return Response.json(
      { message: "Utilisez le portail local Agora." },
      { status: 403 },
    );
  const { action } = await context.params;
  if (!actions.has(action))
    return Response.json({ message: "Action introuvable." }, { status: 404 });
  try {
    const api = new URL(process.env.CINE_API_URL ?? "http://127.0.0.1:3001");
    if (
      api.protocol !== "http:" ||
      !loopback.test(api.host) ||
      api.username ||
      api.password ||
      api.pathname !== "/" ||
      api.search ||
      api.hash
    ) {
      return Response.json(
        { message: "L’API locale Agora est indisponible." },
        { status: 503 },
      );
    }
    const headers = new Headers({ "Content-Type": "application/json" });
    const cookie = request.headers
      .get("cookie")
      ?.split(/;\s*/)
      .find((item) => /^agora_team=[a-zA-Z0-9_-]{43}$/.test(item));
    if (cookie) headers.set("Cookie", cookie);
    const body = await readResearchRequest(request, 72000);
    const upstream = await fetch(new URL("/api/team/" + action, api), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]),
    });
    const response = new Headers({
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    const session = upstream.headers.get("set-cookie");
    if (session) response.set("Set-Cookie", session);
    return new Response(upstream.body, {
      status: upstream.status,
      headers: response,
    });
  } catch (error) {
    return researchError(error, "L’API locale Agora est indisponible.", 503);
  }
}

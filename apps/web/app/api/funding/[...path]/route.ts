import { officialProjectId } from "../../../../lib/funding-api";

type Context = { params: Promise<{ path: string[] }> };
const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const resource = /^[a-zA-Z0-9_-]{1,128}$/;
const apiRoot = "/api/projects/" + officialProjectId;

function response(message: string, status: number) {
  return Response.json(
    { message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function proxy(request: Request, { params }: Context) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (
    !loopback.test(host) ||
    (origin && origin !== "http://" + host) ||
    (site && site !== "same-origin" && site !== "none")
  ) {
    return response("funding_api_local_only", 403);
  }

  const { path } = await params;
  const [kind, id] = path;
  const query = new URL(request.url).searchParams;
  const isPost = request.method === "POST";
  let endpoint: string;
  if (kind === "project" && path.length === 1 && !isPost) endpoint = apiRoot;
  else if (
    kind === "runs" &&
    ((isPost && path.length === 1) ||
      (!isPost && path.length === 2 && resource.test(id)))
  ) {
    endpoint = apiRoot + "/funding-runs" + (id ? "/" + id : "");
  } else if (
    kind === "opportunities" &&
    !isPost &&
    (path.length === 1 || (path.length === 2 && resource.test(id)))
  ) {
    endpoint = apiRoot + "/funding-opportunities" + (id ? "/" + id : "");
  } else return response("funding_route_not_found", 404);

  if (query.size) {
    const callId = query.get("callId");
    if (
      kind !== "opportunities" ||
      id ||
      query.size !== 2 ||
      query.get("history") !== "1" ||
      !callId ||
      !resource.test(callId)
    )
      return response("invalid_funding_history", 400);
    endpoint += "?" + query.toString();
  }

  try {
    const upstream = new URL(
      process.env.CINE_API_URL ?? "http://127.0.0.1:3001",
    );
    if (
      upstream.protocol !== "http:" ||
      !loopback.test(upstream.host) ||
      upstream.username ||
      upstream.password ||
      upstream.pathname !== "/" ||
      upstream.search ||
      upstream.hash
    ) {
      return response("funding_api_unavailable", 503);
    }
    const headers = new Headers();
    if (process.env.CINE_WRITE_TOKEN)
      headers.set("X-Cine-Write-Token", process.env.CINE_WRITE_TOKEN);
    let body: string | undefined;
    if (isPost) {
      if (
        request.headers.get("content-type")?.split(";")[0] !==
        "application/json"
      ) {
        return response("invalid_funding_eligibility_profile", 415);
      }
      // Limit the stream even without a Content-Length header.
      const fragments: Uint8Array[] = [];
      let size = 0;
      const reader = request.body?.getReader();
      if (reader) {
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 8192) {
              void reader.cancel();
              return response("invalid_funding_eligibility_profile", 413);
            }
            fragments.push(value);
          }
        } finally {
          reader.releaseLock();
        }
      }
      body = Buffer.concat(fragments).toString("utf8");
      headers.set("Content-Type", "application/json");
      const key = request.headers.get("idempotency-key");
      if (key) headers.set("Idempotency-Key", key);
    }
    const result = await fetch(new URL(endpoint, upstream), {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
    });
    if (kind === "project" && result.ok) {
      const { id: projectId, title } = await result.json();
      return Response.json(
        { id: projectId, title },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    return new Response(result.body, {
      status: result.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return response("funding_api_unavailable", 503);
  }
}

export const GET = proxy;
export const POST = proxy;

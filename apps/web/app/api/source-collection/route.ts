import {
  collectPublicPages,
  SourceInputError,
} from "../../../lib/source-collector.mjs";

export const runtime = "nodejs";
let activeCollections = 0;

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (
    origin !== new URL(request.url).origin ||
    !request.headers.get("content-type")?.startsWith("application/json")
  ) {
    return Response.json(
      { error: "La collecte doit être lancée depuis Agora." },
      { status: 403 },
    );
  }
  if (activeCollections >= 3) {
    return Response.json(
      { error: "Collecte occupée. Réessayez dans quelques secondes." },
      { status: 429 },
    );
  }
  const reader = request.body?.getReader();
  if (!reader)
    return Response.json(
      { error: "URL de source manquante." },
      { status: 400 },
    );
  activeCollections++;
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return Response.json(
          { error: "Requête trop volumineuse." },
          { status: 413 },
        );
      }
      chunks.push(value);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return Response.json(await collectPublicPages(input?.url));
  } catch (error) {
    const message =
      error instanceof SourceInputError
        ? error.message
        : "La collecte n’a pas abouti. Vérifiez l’URL ou saisissez l’extrait manuellement.";
    return Response.json(
      { error: message },
      {
        status:
          error instanceof SourceInputError || error instanceof SyntaxError
            ? 400
            : 502,
      },
    );
  } finally {
    activeCollections--;
  }
}

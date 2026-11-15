import assert from "node:assert/strict";
import test from "node:test";
import {
  collectMonitoredSource,
  createSourceMonitor,
} from "../src/research/source-monitor.mjs";

const url = "https://festival.cinema.fr/appel";

test("refreshes the original bytes even when the first collection was recent", async () => {
  let deadline = "3 mai";
  const monitor = createSourceMonitor({
    minIntervalMs: 0,
    http: async (raw, { authorize }) => {
      const current = new URL(raw);
      if (current.pathname === "/robots.txt") {
        return { status: 404, body: Buffer.alloc(0) };
      }
      await authorize(current);
      return {
        status: 200,
        headers: { "content-type": "text/html" },
        finalUrl: current.href,
        body: Buffer.from(
          `<main><h1>Festival</h1><p>Candidatures jusqu’au ${deadline} pour les courts métrages documentaires.</p></main>`,
        ),
      };
    },
  });

  const first = await monitor(url);
  deadline = "6 mai";
  const second = await monitor(url);
  assert.match(first.pages[0].excerpt, /3 mai/);
  assert.match(second.pages[0].excerpt, /6 mai/);
  assert.notEqual(first.pages[0].checksum, second.pages[0].checksum);
});

test("excludes linked documents outside the original source origin", async () => {
  const result = await collectMonitoredSource(url, {
    collect: async (raw, allowed) => {
      assert.equal(raw, url);
      assert.equal(
        allowed(new URL("https://festival.cinema.fr/reglement.pdf")),
        true,
      );
      assert.equal(
        allowed(new URL("http://festival.cinema.fr/reglement.pdf")),
        false,
      );
      assert.equal(
        allowed(new URL("https://cdn.cinema.fr/reglement.pdf")),
        false,
      );
      return {
        title: "Festival",
        sections: [{ text: "Nouveau règlement" }],
        retrievedAt: "2026-11-15T08:00:00.000Z",
        sha256: "b".repeat(64),
        finalUrl: raw,
        links: [
          {
            url: "http://festival.cinema.fr/reglement.pdf",
            label: "Règlement",
          },
        ],
      };
    },
  });
  assert.deepEqual(
    result.pages.map((page) => page.url),
    [url],
  );
  assert.deepEqual(result.warnings, []);
});

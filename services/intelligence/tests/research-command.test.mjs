import test from "node:test";
import assert from "node:assert/strict";
import { runResearchCommand } from "../src/research/research-command.mjs";

test("a request collects festival and distribution sources even without a general index", async () => {
  const lookedUp = [];
  const result = await runResearchCommand(
    { command: "Trouve des festivals et des marchés pour mon documentaire" },
    {
      search: async () => {
        throw new Error("index unavailable");
      },
      collect: async (url, allowed) => {
        lookedUp.push(url);
        assert(allowed(new URL(url)));
        return {
          finalUrl: url,
          title: new URL(url).hostname,
          retrievedAt: "2026-11-15T12:00:00.000Z",
          sections: [
            {
              text: "Appel public pour les films documentaires et les producteurs.",
              page: null,
            },
          ],
        };
      },
    },
  );
  assert.equal(result.mode, "festivals");
  assert(lookedUp.some((url) => url.includes("visionsdureel.ch")));
  assert(lookedUp.some((url) => url.includes("marchedufilm.com")));
  assert(
    result.results.every((item) => item.kind === "document" && item.checkedAt),
  );
  assert(result.warnings.length);
});

test("a location request combines place results and sources without duplicate URLs", async () => {
  const result = await runResearchCommand(
    {
      command: "Trouve des villages troglodytes en Tunisie",
      mode: "locations",
    },
    {
      search: async () => [
        {
          title: "Matmata",
          url: "https://en.wikipedia.org/wiki/Matmata?utm_source=test",
          content: "index",
        },
      ],
      places: async (terms) => {
        assert.match(terms, /troglodytes/i);
        return [
          {
            title: "Matmata",
            url: "https://en.wikipedia.org/wiki/Matmata",
            excerpt: "Village en Tunisie.",
            coordinates: { latitude: 33.54, longitude: 9.96 },
          },
        ];
      },
      collect: async (url) => ({
        finalUrl: url,
        title: "Guide de Tunisie",
        retrievedAt: "2026-11-15T12:00:00.000Z",
        sections: [
          {
            text: "Le relief et les habitations troglodytes de la région.",
            page: null,
          },
        ],
      }),
    },
  );
  assert.equal(
    result.results.filter((item) => item.url.includes("wiki/Matmata")).length,
    1,
  );
  assert(result.results.some((item) => item.coordinates?.latitude === 33.54));
  assert(result.results.some((item) => item.kind === "document"));
});

test("the type of search is recognised in English and in French", async () => {
  const offline = {
    search: async () => [],
    places: async () => [],
    collect: async () => {
      throw new Error("offline");
    },
  };
  for (const [command, mode] of [
    ["Look for festivals and markets for a short documentary", "festivals"],
    ["Find funds for a Tunisian documentary in development", "funding"],
    ["Find filming locations with troglodyte villages", "locations"],
    ["Cherche des fonds pour un documentaire", "funding"],
    ["Trouve un lieu de tournage dans le désert", "locations"],
  ])
    assert.equal((await runResearchCommand({ command }, offline)).mode, mode);
});

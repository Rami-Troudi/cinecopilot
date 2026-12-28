import test from "node:test";
import assert from "node:assert/strict";
import { IntelligenceError } from "../src/common/errors.mjs";
import {
  collectPublicPages,
  discoverPublicSources,
} from "../src/research/public-sources.mjs";

const host = "https://festival.cinema.fr";

test("collects a public document and the rules of the same site with their original fingerprints", async () => {
  const requests = [];
  const capture = {
    title: "Édition 2027",
    sections: [{ text: "Les documentaires de création sont admis." }],
    retrievedAt: "2026-11-15T08:00:00.000Z",
    sha256: "f".repeat(64),
  };
  const result = await collectPublicPages(host + "/appel", {
    collect: async (url, allowed) => {
      requests.push(url);
      assert(allowed(new URL(url)));
      assert(!allowed(new URL("https://unrelated.cinema.fr/reglement")));
      return {
        ...capture,
        finalUrl: url,
        links: url.endsWith("/appel")
          ? [
              { url: "/reglement.pdf", label: "Règlement" },
              { url: "/partenaires", label: "Partenaires" },
              {
                url: "https://unrelated.cinema.fr/reglement",
                label: "Règlement externe",
              },
            ]
          : [],
      };
    },
  });
  assert.deepEqual(requests, [host + "/appel", host + "/reglement.pdf"]);
  assert.equal(result.pages.length, 2);
  assert.equal(result.pages[1].checksum, capture.sha256);
  assert.equal(result.pages[1].excerpt, capture.sections[0].text);
});

test("rejects invalid public URLs and keeps the blocked source warning", async () => {
  await assert.rejects(collectPublicPages("file:///reglement"), /URL/);
  await assert.rejects(collectPublicPages("http://127.0.0.1"), /public/);
  const result = await collectPublicPages(host + "/private", {
    collect: async () => {
      throw new IntelligenceError(
        "SOURCE_ACCESS_RESTRICTED",
        "Disallowed by robots.txt.",
        422,
      );
    },
  });
  assert.equal(result.pages.length, 0);
  assert.match(result.warnings[0], /robots.txt/);
});

test("discovery targets the request and removes duplicate public candidates", async () => {
  const result = await discoverPublicSources(
    "festivals",
    "documentaire tunisien",
    {
      search: async (query) => {
        assert.equal(
          query,
          "film festival call for entries rules appel à films règlement documentaire tunisien",
        );
        return [
          {
            url: host + "/reglement?utm_source=demo",
            title: "Règlement",
            content: "Appel public",
          },
          { url: host + "/reglement", title: "Doublon", content: "" },
          {
            url: "https://localhost/private",
            title: "Introuvable",
            content: "",
          },
        ];
      },
    },
  );
  assert.deepEqual(result.results, [
    { url: host + "/reglement", title: "Règlement", excerpt: "Appel public" },
  ]);
});

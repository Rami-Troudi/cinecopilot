import test from "node:test";
import assert from "node:assert/strict";
import { collectPublicPages } from "../apps/web/lib/source-collector.mjs";

test("collects evidenced text from an official page and a relevant same-site link", async () => {
  const requests = [];
  const fixtures = {
    "https://example.org/robots.txt": {
      status: 200,
      type: "text/plain",
      body: "User-agent: *\nDisallow: /archive",
    },
    "https://example.org/call": {
      status: 200,
      type: "text/html",
      body: '<title>Appel &amp; règlement</title><main><script>hidden content</script><p>Le festival accueille les documentaires et les films d’animation.</p><a href="/reglement">Règlement</a><a href="/archive">Règlement 2020</a><a href="https://invalid.test/reglement">Règlement externe</a></main>',
    },
    "https://example.org/reglement": {
      status: 200,
      type: "text/html",
      body: "<title>Règlement officiel</title><p>Les dossiers sont réservés aux œuvres documentaires et d’animation.</p>",
    },
  };
  const result = await collectPublicPages("https://example.org/call", {
    fetchPage: async (url) => {
      requests.push(String(url));
      return { ...fixtures[String(url)], url: String(url) };
    },
  });
  assert.deepEqual(requests, [
    "https://example.org/robots.txt",
    "https://example.org/call",
    "https://example.org/reglement",
  ]);
  assert.equal(result.pages.length, 2);
  assert.equal(result.pages[0].title, "Appel & règlement");
  assert.doesNotMatch(result.pages[0].excerpt, /hidden content/);
  assert.match(result.pages[1].checksum, /^[a-f0-9]{64}$/);
  assert.match(result.pages[1].excerpt, /réservés/);
});

test("accepts only public web destinations and honors a blocked source", async () => {
  await assert.rejects(collectPublicPages("file:///reglement"), /URL/);
  await assert.rejects(
    collectPublicPages("http://127.0.0.1", {
      fetchPage: () => assert.fail("no request"),
    }),
    /publique/,
  );
  const requests = [];
  const result = await collectPublicPages("https://example.org/private", {
    fetchPage: async (url) => {
      requests.push(String(url));
      return {
        url: String(url),
        status: 200,
        body: "User-agent: *\nDisallow: /private",
        type: "text/plain",
      };
    },
  });
  assert.equal(result.pages.length, 0);
  assert.match(result.warnings[0], /robots.txt/);
  assert.deepEqual(requests, ["https://example.org/robots.txt"]);
});

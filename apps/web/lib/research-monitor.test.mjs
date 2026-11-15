import assert from "node:assert/strict";
import test from "node:test";
import { recordRun, addSource, dueSources } from "./research-monitor.mjs";

const url = "https://festival.cinema.fr/appel";
const pdf = "https://festival.cinema.fr/reglement.pdf";
const now = "2026-11-15T08:00:00.000Z";
const later = "2026-11-15T09:00:00.000Z";
const page = (url, checksum, retrievedAt = now) => ({
  url,
  checksum: checksum.repeat(64),
  title: url.endsWith("pdf") ? "Règlement" : "Appel à films",
  excerpt: "Règlement public",
  retrievedAt,
});

test("la première capture sert de référence et des documents réordonnés ou réhorodatés restent égaux", () => {
  const source = addSource([], url)[0];
  const first = recordRun(
    source,
    { pages: [page(url, "a"), page(pdf, "c")], warnings: [] },
    now,
    "manual",
  );
  assert.equal(first.runs[0].status, "baseline");
  assert.equal(first.runs[0].unread, false);
  const next = recordRun(
    first,
    { pages: [page(pdf, "c", later), page(url, "a", later)], warnings: [] },
    later,
    "manual",
  );
  assert.equal(next.runs[0].status, "unchanged");
  assert.deepEqual(next.runs[0].changes, []);
});

test("une nouvelle tentative compare avec la dernière preuve réussie après une vérification partielle", () => {
  const source = addSource([], url)[0];
  const first = recordRun(
    source,
    { pages: [page(url, "a"), page(pdf, "b")], warnings: [] },
    now,
    "manual",
  );
  const partial = recordRun(
    first,
    {
      pages: [page(url, "a")],
      warnings: ["Le règlement a expiré en cours de collecte."],
    },
    later,
    "manual",
  );
  assert.equal(partial.runs[0].status, "partial");
  assert.equal(
    partial.documents.find((document) => document.url === pdf)?.checksum,
    "b".repeat(64),
  );
  const failed = recordRun(
    partial,
    { pages: [], warnings: ["Site indisponible"] },
    later,
    "retry",
  );
  assert.equal(failed.runs[0].status, "failed");
  const retry = recordRun(
    failed,
    { pages: [page(url, "a"), page(pdf, "c")], warnings: [] },
    later,
    "retry",
  );
  assert.equal(retry.runs[0].unread, true);
  assert.deepEqual(
    retry.runs[0].changes.map(({ kind, url }) => [kind, url]),
    [["modified", pdf]],
  );
  assert.deepEqual(
    retry.runs.map(({ status }) => status),
    ["changed", "failed", "partial", "baseline"],
  );
});

test("dédoublonne les variantes de fragment et de suivi et planifie depuis la dernière tentative", () => {
  const sources = addSource([], url + "?utm_source=bulletin#details");
  assert.equal(sources[0].url, url);
  assert.throws(() => addSource(sources, url), /suivie/);
  assert.throws(() => addSource(sources, "javascript:alert(1)"), /HTTP/);
  const failed = recordRun(
    sources[0],
    { pages: [], warnings: ["Site indisponible"] },
    now,
    "manual",
  );
  assert.deepEqual(dueSources([failed], 60, Date.parse(later) - 1), []);
  assert.deepEqual(
    dueSources([failed], 60, Date.parse(later)).map((source) => source.url),
    [url],
  );
  assert.deepEqual(dueSources(sources, 0, Date.parse(later)), []);
});

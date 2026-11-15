import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const projectId = "les-voix-de-carthage";
const proxy = "/api/funding";
const output = process.env.CINE_FUNDING_SCREENSHOTS;

async function capture(page: Page, name: string) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: join(output, name + ".png"), animations: "disabled", fullPage: name === "funding-official" });
}

test("consulte les évaluations officielles et réutilise les preuves sans recherche web", async ({ page }) => {
  test.skip(process.env.CINE_FUNDING_E2E !== "1", "Requires a fresh import of the official Phase 5 capture.");
  await page.goto("/espace");
  await page.getByRole("link", { name: "Financements", exact: true }).first().click();
  await expect(page.getByText("exemples illustratifs")).toBeVisible();
  await page.getByLabel("Projet de financement").selectOption(projectId);
  await expect(page.getByText("5 évaluations officielles enregistrées")).toBeVisible();
  await expect(page.locator(".funding-row")).toHaveCount(5);
  await expect(page.getByText("Éligibilité · À vérifier", { exact: true })).toHaveCount(4);
  await expect(page.getByText("Éligibilité · Inéligible", { exact: true })).toHaveCount(1);
  await expect(page.locator(".funding-row .compatibility")).toHaveCount(0);
  await capture(page, "funding-official");

  await page.getByRole("button", { name: /Détails de IBF Europe/i }).click();
  const dialog = page.getByRole("dialog");
  const idfa = dialog.locator('[data-rule="january-2027-post-production-required"]');
  await expect(idfa).toHaveAttribute("data-status", "FAIL");
  await expect(idfa.getByText("Développement", { exact: true })).toBeVisible();
  await expect(idfa.getByText("Post-production", { exact: true })).toBeVisible();
  await expect(idfa.getByText("projects must be in post-production, from the editing stage through to rough cut.")).toBeVisible();
  await expect(idfa.getByRole("link", { name: "Source officielle" })).toHaveAttribute("href", /^https:\/\/professionals\.idfa\.nl\//);
  await capture(page, "funding-idfa");
  await dialog.getByRole("button", { name: "Fermer" }).click();

  const initial = await (await page.request.get(proxy + "/opportunities")).json();
  const original = initial.find((item: { program: { id: string } }) => item.program.id === "eacea:tv-online-documentary");
  expect(original.archive).toMatchObject({ scenario: "ORIGINAL" });
  const openEacea = () => page.getByRole("button", { name: /Détails de Creative Europe MEDIA/i }).click();
  await openEacea();
  const duration = dialog.locator('[data-rule="documentary-runtime"]');
  await expect(duration).toHaveAttribute("data-status", "UNKNOWN");
  await expect(duration.getByRole("link", { name: "Source officielle · page 12" }))
    .toHaveAttribute("href", /call-fiche_crea-media-2027-tvonline_en\.pdf#page=12$/);
  await expect(duration.getByText("of a total duration of minimum 50 minutes.", { exact: true })).toBeVisible();
  await duration.scrollIntoViewIfNeeded();
  await capture(page, "funding-eacea-source");

  await dialog.getByLabel("Quelle est la destination principale de diffusion du film ?").selectOption("TV");
  await dialog.getByLabel("Le projet est-il un documentaire de création ?").selectOption("true");
  await dialog.getByLabel("La demande porte-t-elle sur une activité de production ?").selectOption("true");
  await dialog.getByRole("heading", { name: "Questions sur le projet" }).scrollIntoViewIfNeeded();
  await capture(page, "funding-eacea-questions");
  const started = page.waitForResponse((response) => response.url().endsWith(proxy + "/runs") && response.request().method() === "POST");
  await dialog.getByRole("button", { name: "Réévaluer avec ces réponses" }).click();
  const response = await started;
  expect(response.status()).toBe(202);
  expect(response.request().postDataJSON()).toEqual({
    reuseRunId: original.runId,
    eligibilityProfile: { primaryExploitation: "TV", creativeDocumentary: true, fundingForProduction: true },
  });
  const job = await response.json();
  await expect(duration).toHaveAttribute("data-status", "PASS", { timeout: 20_000 });
  await expect(duration.getByText("72 min", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Éligibilité · À vérifier", { exact: true })).toBeVisible();
  await expect(dialog.getByText("La liste des conditions obligatoires reste incomplète.")).toBeVisible();
  const finished = await (await page.request.get(proxy + "/runs/" + job.id)).json();
  expect(["COMPLETED", "PARTIAL_SUCCESS"]).toContain(finished.status);
  expect(finished.diagnostics.reuseRunId).toBe(original.runId);
  await duration.scrollIntoViewIfNeeded();
  await capture(page, "funding-eacea-reviewed");

  await page.reload();
  await openEacea();
  await expect(duration).toHaveAttribute("data-status", "PASS");
  const history = dialog.getByLabel("Historique des évaluations");
  await expect(history.locator("option").filter({ hasText: "À vérifier" })).not.toHaveCount(0);
  await history.selectOption(original.id);
  await expect(duration).toHaveAttribute("data-status", "UNKNOWN");
  await dialog.getByRole("button", { name: "Fermer" }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByLabel("Projet de financement")).toBeVisible();
  expect(await page.locator("html").evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: /Détails de IBF Europe/i }).click();
  await expect(idfa).toHaveAttribute("data-status", "FAIL");
  await idfa.scrollIntoViewIfNeeded();
  await capture(page, "funding-mobile");

  await dialog.getByRole("button", { name: "Fermer" }).click();
  // Avec les services d’IA actifs, la recherche aboutit : ce contrôle hors ligne est alors couvert par le test réel.
  if (process.env.CINE_FUNDING_LIVE === "1") return;
  await page.getByRole("button", { name: "Rechercher des financements" }).click();
  await expect(page.getByText(/^L’analyse a échoué/)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".funding-row")).toHaveCount(5);
});

test("limite la passerelle de financement au projet local", async ({ request }) => {
  test.skip(process.env.CINE_FUNDING_E2E !== "1", "Requires the running local application.");
  expect((await request.get(proxy + "/project", { headers: { Origin: "https://example.com" } })).status()).toBe(403);
  expect((await request.get(proxy + "/projects/sud/opportunities")).status()).toBe(404);
  expect((await request.get(proxy + "/opportunities?history=1")).status()).toBe(400);
  expect((await request.post(proxy + "/runs", { data: { invalidProfile: true } })).status()).toBe(400);
});

test("lance une recherche réelle, reprend le suivi après rechargement et actualise les résultats", async ({ page }) => {
  test.skip(process.env.CINE_FUNDING_LIVE !== "1", "Requires local Ollama, SearXNG and Intelligence Engine.");
  test.setTimeout(16 * 60 * 1000);
  await page.goto("/financements?project=" + projectId);
  const button = page.getByRole("button", { name: "Rechercher des financements" });
  const start = page.waitForResponse((response) => response.url().endsWith(proxy + "/runs") && response.request().method() === "POST");
  const startedAt = Date.now();
  await button.click();
  const result = await start;
  expect(result.status()).toBe(202);
  const { id } = await result.json();
  await expect(button).toBeDisabled();
  await expect(page.getByText(/Recherche en file d’attente|Analyse en cours/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Recherche en file d’attente|Analyse en cours|Analyse terminée/)).toBeVisible();
  await expect(page.getByText(/^Analyse terminée/)).toBeVisible({ timeout: 15 * 60 * 1000 });
  await expect(button).toBeEnabled();
  const job = await (await page.request.get(proxy + "/runs/" + id)).json();
  expect(["COMPLETED", "PARTIAL_SUCCESS"]).toContain(job.status);
  const evaluations = await (await page.request.get(proxy + "/opportunities")).json();
  expect(evaluations.some((item: { runId: string; demo: boolean }) => item.runId === id && !item.demo)).toBe(true);
  await capture(page, "funding-live");
  if (output) {
    await writeFile(join(output, "funding-live-report.json"), JSON.stringify({
      elapsedMs: Date.now() - startedAt,
      job, evaluations: evaluations.map((item: { id: string; runId: string; eligibility: string; program: { id: string } }) =>
        ({ id: item.id, runId: item.runId, eligibility: item.eligibility, program: item.program.id })),
    }, null, 2));
  }
});

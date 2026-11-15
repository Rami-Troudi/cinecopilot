import { expect, test } from "@playwright/test";

test("relit un extrait collecté avant d’enregistrer un appel de festival", async ({
  page,
}) => {
  const source = "https://example.org/festival";
  await page.route("**/api/source-collection", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ url: source });
    await route.fulfill({
      json: {
        pages: [
          {
            url: source,
            title: "Festival de la médina",
            excerpt:
              "Les courts métrages documentaires sont admis pour cette édition.",
            retrievedAt: "2026-11-15T08:00:00.000Z",
            checksum: "a".repeat(64),
          },
        ],
        warnings: [],
      },
    });
  });
  await page.goto("/festivals");
  await page.getByRole("button", { name: "Ajouter un festival" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("URL de la source").fill(source);
  await form.getByRole("button", { name: "Collecter la source" }).click();
  await expect(
    form.getByText("Festival de la médina", { exact: true }),
  ).toBeVisible();
  await expect(form.getByLabel("Nom de l’appel")).toHaveValue("");
  await form.getByRole("button", { name: "Utiliser cet extrait" }).click();
  await expect(form.getByLabel("Nom de l’appel")).toHaveValue(
    "Festival de la médina",
  );
  await form.getByLabel("Échéance").fill("2027-03-15");
  await form.getByRole("button", { name: "Enregistrer l’appel" }).click();
  await page.reload();
  const card = page
    .locator(".catalog-card")
    .filter({ hasText: "Festival de la médina" });
  await card.getByRole("button", { name: "Conditions & détails" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "courts métrages documentaires",
  );
  await expect(
    page.getByRole("link", { name: "Ouvrir le règlement" }),
  ).toHaveAttribute("href", source);
});

test("la carte avancée partage le repérage et exporte le GeoJSON du projet", async ({
  page,
}) => {
  await page.goto("/carte");
  await page.getByRole("button", { name: "Ajouter au repérage" }).click();
  await page.getByRole("link", { name: "Outils cartographiques" }).click();
  await expect(
    page.getByRole("heading", { name: "Outils cartographiques" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Rechercher un lieu/ }).click();
  await page
    .getByRole("button", { name: /^Tunis\b/ })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Retirer du repérage" }),
  ).toBeVisible();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Exporter les données en GeoJSON" })
    .click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/\.geojson$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(chunk);
  expect(
    JSON.parse(Buffer.concat(chunks).toString("utf8")).features[0].properties
      .name,
  ).toBe("Tunis");
});

test("découvre une source candidate sans envoyer le profil du projet", async ({
  page,
}) => {
  await page.route("**/api/source-discovery", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      kind: "funding",
      terms: "documentaire tunisien",
    });
    await route.fulfill({
      json: {
        results: [
          {
            title: "Règlement du fonds",
            url: "https://example.org/reglement",
            excerpt: "Appel à projets",
          },
        ],
        warnings: [],
      },
    });
  });
  await page.goto("/financements");
  await page.getByRole("button", { name: "Ajouter un financement" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Rechercher des sources" }).click();
  await dialog.getByLabel("Mots-clés publics").fill("documentaire tunisien");
  await dialog.getByRole("button", { name: "Lancer la recherche" }).click();
  await dialog
    .getByRole("button", { name: "Sélectionner Règlement du fonds" })
    .click();
  await expect(dialog.getByLabel("URL de la source")).toHaveValue(
    "https://example.org/reglement",
  );
  await expect(dialog.getByLabel("Extrait du règlement")).toHaveValue("");
});

test("enregistre une vue et une annotation sans tuiles en ligne", async ({
  page,
  baseURL,
}) => {
  const external: string[] = [];
  page.on("request", (request) => {
    if (
      /^https?:/.test(request.url()) &&
      new URL(request.url()).origin !== new URL(baseURL!).origin
    )
      external.push(request.url());
  });
  await page.goto("/carte/outils");
  const canvas = page.locator(".maplibregl-canvas");
  await expect(canvas).toBeVisible();
  await page.getByRole("button", { name: "Outils spatiaux" }).click();
  await page.getByRole("button", { name: "Annotation", exact: true }).click();
  await canvas.click({ position: { x: 410, y: 300 } });
  await expect(
    page.getByRole("button", { name: "Annuler la dernière géométrie" }),
  ).toBeEnabled();
  page.once("dialog", (dialog) => dialog.accept("Repérage est"));
  await page.getByRole("button", { name: "Sauvegarder la vue" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Repérage est", exact: true }),
  ).toBeVisible();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Exporter les données en GeoJSON" })
    .click();
  const file = await pending;
  const chunks: Buffer[] = [];
  for await (const chunk of (await file.createReadStream())!)
    chunks.push(chunk);
  expect(
    JSON.parse(Buffer.concat(chunks).toString("utf8")).features,
  ).toHaveLength(1);
  expect(external).toEqual([]);
});

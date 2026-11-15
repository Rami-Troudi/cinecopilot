import { test, expect } from "@playwright/test";

test("creates a project, keeps its selections scoped, and downloads a local draft", async ({
  page,
}) => {
  await page.goto("/projets");
  await page.getByRole("button", { name: "Nouveau projet" }).click();
  const form = page.getByRole("dialog", { name: "Nouveau projet" });
  await form.getByLabel("Titre du projet").fill("La vallée");
  await form.getByRole("button", { name: "Créer le projet" }).click();
  await expect(page.getByLabel("Titre du projet")).toHaveValue("La vallée");
  await page.getByRole("button", { name: "Dossier de candidature" }).click();
  await expect(page.getByLabel("État : Synopsis")).toHaveValue("Manquant");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter le brouillon" }).click();
  expect((await download).suggestedFilename()).toBe(
    "brouillon-candidature.txt",
  );
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await page.goto("/carte");
  await page.getByRole("button", { name: "Ajouter au repérage" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Retirer du repérage" }),
  ).toBeVisible();
  await page.goto("/projets");
  await page.getByLabel("Projet actif", { exact: true }).selectOption("sud");
  await page.goto("/carte");
  await expect(
    page.getByRole("button", { name: "Ajouter au repérage" }),
  ).toBeVisible();
});

test("records a funding call with its evidence and applies the required stage", async ({
  page,
}) => {
  await page.goto("/financements");
  await page.getByRole("button", { name: "Ajouter un financement" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Nom de l’appel").fill("Fonds test");
  await form.getByLabel("Organisme", { exact: true }).fill("Association test");
  await form.getByLabel("Échéance").fill("2027-03-15");
  await form.getByLabel("Stade requis").selectOption("En production");
  await form
    .getByLabel("URL de la source")
    .fill("https://example.org/reglement");
  await form.getByLabel("Date de vérification").fill("2026-11-15");
  await form
    .getByLabel("Extrait du règlement")
    .fill("Le projet doit être en production.");
  await form.getByRole("button", { name: "Enregistrer l’appel" }).click();
  const card = page.locator(".funding-row").filter({ hasText: "Fonds test" });
  await expect(card).toContainText("Non compatible");
  await card.getByRole("button", { name: "Voir la source" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Le projet doit être en production.",
  );
  await page.goto("/projets");
  await page.getByLabel("Stade de production").selectOption("En production");
  await page.getByRole("button", { name: "Enregistrer le projet" }).click();
  await page.goto("/financements");
  await expect(card).toContainText("Critères compatibles");
});

test("finds a world-premiere conflict in the saved festival strategy", async ({
  page,
}) => {
  await page.goto("/festivals");
  for (const name of ["Festival A", "Festival B"]) {
    await page.getByRole("button", { name: "Ajouter un festival" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Nom de l’appel").fill(name);
    await form.getByLabel("Échéance").fill("2027-03-15");
    await form.getByLabel("Première mondiale exigée").check();
    await form
      .getByLabel("URL de la source")
      .fill("https://example.org/festival");
    await form
      .getByLabel("Extrait du règlement")
      .fill("Première mondiale obligatoire.");
    await form.getByRole("button", { name: "Enregistrer l’appel" }).click();
    await page
      .getByRole("button", { name: "Ajouter " + name + " à la sélection" })
      .click();
  }
  await page.reload();
  await expect(
    page.getByText("Conflit potentiel de première mondiale"),
  ).toBeVisible();
  await expect(page.locator(".festival-strategy")).toContainText("Festival A");
  await expect(page.locator(".festival-strategy")).toContainText("Festival B");
});

test("adds a private contact and finds it through global search", async ({
  page,
}) => {
  await page.goto("/reseau");
  await page.getByRole("button", { name: "Nouveau contact" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Nom du contact").fill("Contact projet");
  await form.getByLabel("Fonction").fill("Production");
  await form.getByRole("button", { name: "Enregistrer le contact" }).click();
  await page.getByLabel("Recherche globale").fill("Contact projet");
  await page.getByLabel("Recherche globale").press("Enter");
  await page.getByRole("link", { name: /Contact projet/ }).click();
  await expect(
    page.getByPlaceholder("Rechercher un partenaire..."),
  ).toHaveValue("Contact projet");
  await expect(
    page.getByRole("heading", { name: "Contact projet" }),
  ).toBeVisible();
});

test("adds a scouting location and opens it from global search", async ({
  page,
}) => {
  await page.goto("/carte");
  await page.getByRole("button", { name: "Nouveau lieu" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Nom du lieu").fill("Atelier du lac");
  await form.getByLabel("Environnement").fill("Intérieur");
  await form.getByLabel("Latitude").fill("36.81");
  await form.getByLabel("Longitude").fill("10.22");
  await form.getByRole("button", { name: "Enregistrer le lieu" }).click();
  await expect(page.locator(".location-inspector")).toContainText(
    "Atelier du lac",
  );
  await page.getByLabel("Recherche globale").fill("Atelier du lac");
  await page.getByLabel("Recherche globale").press("Enter");
  await page.getByRole("link", { name: /Atelier du lac/ }).click();
  await expect(page.locator(".location-inspector")).toContainText("36.8100");
});

test("exports the local workspace and restores it in a fresh browser context", async ({
  page,
  browser,
}, testInfo) => {
  await page.goto("/projets");
  await page.getByLabel("Titre du projet").fill("Projet à sauvegarder");
  await page.getByRole("button", { name: "Enregistrer le projet" }).click();
  await page.getByRole("button", { name: "À propos & crédits" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter l’espace" }).click();
  const backup = testInfo.outputPath("workspace.json");
  await (await download).saveAs(backup);

  const context = await browser.newContext({
    baseURL: "http://localhost:3000",
  });
  try {
    const clean = await context.newPage();
    await clean.goto("/projets");
    await clean.getByRole("button", { name: "À propos & crédits" }).click();
    await clean.getByLabel("Importer une sauvegarde").setInputFiles(backup);
    await clean
      .getByRole("button", { name: "Remplacer l’espace local" })
      .click();
    await expect(clean.getByLabel("Titre du projet")).toHaveValue(
      "Projet à sauvegarder",
    );
    await clean.reload();
    await expect(clean.getByLabel("Titre du projet")).toHaveValue(
      "Projet à sauvegarder",
    );
  } finally {
    await context.close();
  }
});

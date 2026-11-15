import { expect, test } from "@playwright/test";

test("garde les affectations d’équipe avec leur projet", async ({
  page,
}) => {
  await page.goto("/production");
  await page.getByRole("button", { name: "Ajouter une affectation" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Membre de l’équipe").fill("Nour Saïdi");
  await form.getByLabel("Fonction").fill("Régie");
  await form.getByLabel("Mission").fill("Coordonner le plateau");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await page.reload();
  await expect(page.getByText("Nour Saïdi")).toBeVisible();
  await expect(page.getByText("Coordonner le plateau")).toBeVisible();

  await page.goto("/projets");
  await page
    .getByLabel("Projet actif", { exact: true })
    .selectOption("rivages");
  await page.goto("/production");
  await expect(page.getByText("Aucune affectation")).toBeVisible();
  await expect(page.getByText("Nour Saïdi")).toHaveCount(0);

  await page.goto("/projets");
  await page.getByLabel("Projet actif", { exact: true }).selectOption("sud");
  await page.goto("/production");
  await expect(page.getByText("Nour Saïdi")).toBeVisible();
});

test("planifie un repérage du catalogue et met à jour la visite dans le calendrier", async ({
  page,
}) => {
  await page.goto("/production");
  await page.getByRole("button", { name: "Calendrier" }).click();
  await page.getByRole("button", { name: "Planifier une visite" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Objet de la visite").fill("Contrôle du son direct");
  await form.getByLabel("Lieu de repérage").selectOption("korba");
  await form.getByLabel("Date", { exact: true }).fill("2027-03-12");
  await form.getByLabel("Heure", { exact: true }).fill("09:30");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "mars 2027" })).toBeVisible();
  const visit = page
    .getByRole("listitem")
    .filter({ hasText: "Contrôle du son direct" });
  await expect(visit).toContainText("Korba");
  await expect(visit).toContainText("09:30");
  await visit.getByLabel("État de la visite").selectOption("Effectuée");
  await expect(visit.getByLabel("État de la visite")).toHaveValue("Effectuée");
});

test("suit un ticket urgent jusqu’à sa résolution", async ({
  page,
}) => {
  await page.goto("/production");
  await page.getByRole("button", { name: "Tickets" }).click();
  await page.getByRole("button", { name: "Nouveau ticket" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Sujet").fill("Réserver un second enregistreur");
  await form
    .getByLabel("Description")
    .fill("La prise de son nécessite huit pistes.");
  await form.getByLabel("Priorité").selectOption("Urgente");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  const ticket = page
    .getByRole("listitem")
    .filter({ hasText: "Réserver un second enregistreur" });
  await expect(ticket).toContainText("Urgente");
  await ticket.getByLabel("État du ticket").selectOption("En cours");
  await ticket.getByLabel("État du ticket").selectOption("Résolu");
  await page.reload();
  await page.getByRole("button", { name: "Tickets" }).click();
  await expect(ticket.getByLabel("État du ticket")).toHaveValue("Résolu");
});

test("relit un rapport de terrain et prépare le rapport choisi pour le PDF", async ({
  page,
}) => {
  await page.goto("/production");
  await page.getByRole("button", { name: "Rapports" }).click();
  await page.getByRole("button", { name: "Nouveau rapport" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Titre du rapport").fill("Repérage du décor côtier");
  await form
    .getByLabel("Observations")
    .fill("Le vent rend le son direct difficile.");
  await form
    .getByLabel("Suite à donner")
    .fill("Prévoir des protections anti-vent.");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  const report = page
    .getByRole("listitem")
    .filter({ hasText: "Repérage du décor côtier" });
  await report.getByRole("button", { name: "Ouvrir le rapport" }).click();
  await page.getByRole("button", { name: "Soumettre à la relecture" }).click();
  await page.getByRole("button", { name: "Commencer la relecture" }).click();
  await page
    .getByLabel("Note de relecture")
    .fill("Accord pour tourner le matin.");
  await page.getByRole("button", { name: "Valider le rapport" }).click();
  await expect(report).toContainText("Validé");
  await expect(
    page.getByRole("button", { name: "Imprimer / enregistrer en PDF" }),
  ).toBeVisible();
  await page.emulateMedia({ media: "print" });
  const print = page.locator(".production-print-sheet");
  await expect(print).toBeVisible();
  await expect(print).toContainText("Repérage du décor côtier");
  await expect(print).toContainText("Les voix du Sud");
  await expect(print).toContainText("Accord pour tourner le matin.");
  expect((await page.pdf()).subarray(0, 4).toString()).toBe("%PDF");
});

test("conserve une demande de correction et efface la note pour la relecture suivante", async ({
  page,
}) => {
  await page.goto("/production");
  await page.getByRole("button", { name: "Rapports" }).click();
  await page.getByRole("button", { name: "Nouveau rapport" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Titre du rapport").fill("Vérification des accès");
  await form.getByLabel("Observations").fill("La rampe reste à mesurer.");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("button", { name: "Ouvrir le rapport" }).click();
  await page.getByRole("button", { name: "Soumettre à la relecture" }).click();
  await page.getByRole("button", { name: "Commencer la relecture" }).click();
  await expect(
    page.getByRole("button", { name: "Demander des corrections" }),
  ).toBeDisabled();
  await page
    .getByLabel("Note de relecture")
    .fill("Indiquer la pente de la rampe.");
  await page.getByRole("button", { name: "Demander des corrections" }).click();
  await page.getByRole("button", { name: "Modifier le rapport" }).click();
  await form
    .getByLabel("Observations")
    .fill("La rampe présente une pente de 5 %.");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("button", { name: "Soumettre à la relecture" }).click();
  await page.getByRole("button", { name: "Commencer la relecture" }).click();
  await expect(page.getByLabel("Note de relecture")).toHaveValue("");
  const report = page
    .getByRole("listitem")
    .filter({ hasText: "Vérification des accès" });
  await expect(report).toContainText("Indiquer la pente de la rampe.");
  await expect(report).toContainText("La rampe présente une pente de 5 %.");
});

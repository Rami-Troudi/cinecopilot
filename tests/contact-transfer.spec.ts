import { expect, test } from "@playwright/test";

test("importe et exporte les contacts de production en CSV", async ({ page }) => {
  await page.goto("/reseau");
  await page
    .getByRole("button", { name: "Importer ou exporter des contacts" })
    .click();
  const form = page.getByRole("dialog");
  await form
    .getByLabel("Fichier CSV")
    .setInputFiles({
      name: "contacts.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        'Nom;Fonction;Organisation;Pays;E-mail;Notes\n"Chef de repérage";Repérages;"Atlas; équipe";Tunisie;scout@example.org;"Deux lignes\navec des ""guillemets"""',
      ),
    });
  await expect(form.getByText("1 contact à importer")).toBeVisible();
  await form.getByRole("button", { name: "Importer les contacts" }).click();
  await expect(form.getByText("1 contact importé")).toBeVisible();
  const pending = page.waitForEvent("download");
  await form.getByRole("button", { name: "Exporter les contacts" }).click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe("agora-contacts.csv");
  const chunks: Buffer[] = [];
  for await (const chunk of (await file.createReadStream())!)
    chunks.push(chunk);
  expect(Buffer.concat(chunks).toString("utf8")).toContain('"Atlas; équipe"');
  await form.getByRole("button", { name: "Fermer", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Chef de repérage" }),
  ).toBeVisible();
});

import { expect, test } from "@playwright/test";

test("imports and exports production contacts as CSV", async ({ page }) => {
  await page.goto("/reseau");
  await page
    .getByRole("button", { name: "Import or export contacts" })
    .click();
  const form = page.getByRole("dialog");
  // French headings, as exported by earlier versions
  await form
    .getByLabel("CSV file")
    .setInputFiles({
      name: "contacts.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        'Nom;Fonction;Organisation;Pays;E-mail;Notes\n"Chef de repérage";Repérages;"Atlas; équipe";Tunisie;scout@example.org;"Deux lignes\navec des ""guillemets"""',
      ),
    });
  await expect(form.getByText("1 contact to import")).toBeVisible();
  await form.getByRole("button", { name: "Import the contacts" }).click();
  await expect(form.getByText("1 contact imported")).toBeVisible();
  const pending = page.waitForEvent("download");
  await form.getByRole("button", { name: "Export the contacts" }).click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe("agora-contacts.csv");
  const chunks: Buffer[] = [];
  for await (const chunk of (await file.createReadStream())!)
    chunks.push(chunk);
  const csv = Buffer.concat(chunks).toString("utf8");
  expect(csv).toContain('"Atlas; équipe"');
  expect(csv).toContain('"Name";"Role";"Company";"Country";"Email";"Notes"');
  await form.getByRole("button", { name: "Close", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Chef de repérage" }),
  ).toBeVisible();
});

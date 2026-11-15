import { expect, test } from "@playwright/test";

test("local team account invites a reader and restricts their project access", async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(
    process.env.CINE_TEAM_E2E !== "1",
    "Requires a fresh isolated team database.",
  );
  const owner = {
    name: "Responsable de test",
    email: "agora.owner@example.org",
    password: "Open a local team safely",
  };
  const reader = {
    name: "Lectrice de test",
    email: "agora.reader@example.org",
    password: "Open a local reader safely",
  };
  await page.goto("/equipe");
  await page.getByLabel("Nom", { exact: true }).fill(owner.name);
  await page.getByLabel("E-mail", { exact: true }).fill(owner.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(owner.password);
  await page.getByRole("button", { name: "Créer le compte" }).click();
  await expect(page.getByText(owner.name, { exact: true })).toBeVisible();
  const cookie = (await page.context().cookies()).find(
    (item) => item.name === "agora_team",
  );
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Strict" });
  await page.getByLabel("Titre du nouveau dossier").fill("Projet équipe E2E");
  await page.getByLabel("Notes à partager").fill("Repérage dimanche matin");
  await page.getByRole("button", { name: "Créer le dossier" }).click();
  await page.getByLabel("E-mail à inviter").fill(reader.email);
  await page.getByLabel("Rôle").selectOption("READER");
  await page
    .getByRole("button", { name: "Créer le code d’invitation" })
    .click();
  const code = await page.locator("code").textContent();
  expect(code).toMatch(/^[\w-]{43}$/);
  const context = await browser.newContext({ baseURL });
  try {
    const invitee = await context.newPage();
    await invitee.goto("/equipe");
    await invitee
      .getByRole("button", { name: "J’ai un code d’invitation" })
      .click();
    await invitee.getByLabel("Nom", { exact: true }).fill(reader.name);
    await invitee.getByLabel("E-mail", { exact: true }).fill(reader.email);
    await invitee
      .getByLabel("Mot de passe", { exact: true })
      .fill(reader.password);
    await invitee.getByLabel("Code d’invitation").fill(code!);
    await invitee.getByRole("button", { name: "Rejoindre le projet" }).click();
    await invitee.getByRole("button", { name: "Ouvrir" }).click();
    await expect(
      invitee.getByText("Repérage dimanche matin", { exact: true }),
    ).toBeVisible();
    await expect(
      invitee.getByRole("button", { name: "Enregistrer le dossier" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Recharger le dossier" }).click();
    await page.getByRole("button", { name: "Retirer " + reader.name }).click();
    await invitee.reload();
    await expect(invitee.getByText(reader.name, { exact: true })).toBeVisible();
    await expect(invitee.getByRole("button", { name: "Ouvrir" })).toHaveCount(
      0,
    );
  } finally {
    await context.close();
  }
});

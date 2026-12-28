import { expect, test } from "@playwright/test";

test("a local team account invites a reader and limits their access", async ({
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
  await page.getByLabel("Name", { exact: true }).fill(owner.name);
  await page.getByLabel("Email", { exact: true }).fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await page.getByRole("button", { name: "Create the account" }).click();
  await expect(page.getByText(owner.name, { exact: true })).toBeVisible();
  const cookie = (await page.context().cookies()).find(
    (item) => item.name === "agora_team",
  );
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Strict" });
  await page.getByLabel("Title of the new file").fill("Team project E2E");
  await page.getByLabel("Notes to share").fill("Scouting on Sunday morning");
  await page.getByRole("button", { name: "Create the file" }).click();
  await page.getByLabel("Email to invite").fill(reader.email);
  await page.getByLabel("Role").selectOption("READER");
  await page
    .getByRole("button", { name: "Create the invitation code" })
    .click();
  const code = await page.locator("code").textContent();
  expect(code).toMatch(/^[\w-]{43}$/);
  const context = await browser.newContext({ baseURL });
  try {
    const invitee = await context.newPage();
    await invitee.goto("/equipe");
    await invitee
      .getByRole("button", { name: "I have an invitation code" })
      .click();
    await invitee.getByLabel("Name", { exact: true }).fill(reader.name);
    await invitee.getByLabel("Email", { exact: true }).fill(reader.email);
    await invitee
      .getByLabel("Password", { exact: true })
      .fill(reader.password);
    await invitee.getByLabel("Invitation code").fill(code!);
    await invitee.getByRole("button", { name: "Join the project" }).click();
    await invitee.getByRole("button", { name: "Open" }).click();
    await expect(
      invitee.getByText("Scouting on Sunday morning", { exact: true }),
    ).toBeVisible();
    await expect(
      invitee.getByRole("button", { name: "Save the file" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Reload the file" }).click();
    await page.getByRole("button", { name: "Remove " + reader.name }).click();
    await invitee.reload();
    await expect(invitee.getByText(reader.name, { exact: true })).toBeVisible();
    await expect(invitee.getByRole("button", { name: "Open" })).toHaveCount(
      0,
    );
  } finally {
    await context.close();
  }
});

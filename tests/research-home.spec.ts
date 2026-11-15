import { expect, test } from "@playwright/test";

test("lance une recherche depuis l’accueil et renvoie des preuves", async ({
  page,
}) => {
  await page.route("**/api/research", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      command: "Cherche des festivals pour mon documentaire",
      mode: "festivals",
    });
    await route.fulfill({
      json: {
        mode: "festivals",
        results: [
          {
            title: "Visions du Réel",
            url: "https://www.visionsdureel.ch/en/call-for-entries/",
            source: "Visions du Réel",
            kind: "document",
            checkedAt: "2026-11-15T12:00:00.000Z",
            excerpt: "Appel aux documentaires.",
          },
        ],
        warnings: [],
      },
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Lieux", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Production", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Festivals et diffusion" }).click();
  await page
    .getByLabel("Votre demande")
    .fill("Cherche des festivals pour mon documentaire");
  await page.getByRole("button", { name: "Lancer la recherche" }).click();
  await expect(
    page.getByRole("heading", { name: "Visions du Réel" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ouvrir la source" }),
  ).toHaveAttribute(
    "href",
    "https://www.visionsdureel.ch/en/call-for-entries/",
  );
  await expect(page.getByText("Appel aux documentaires.")).toBeVisible();
});

import { expect, test } from "@playwright/test";

test("starts a search from the home page and returns evidence", async ({
  page,
}) => {
  await page.route("**/api/research", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      command: "Look for festivals for my documentary",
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
    page.getByRole("button", { name: "Locations", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Production", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Festivals and distribution" }).click();
  await page
    .getByLabel("Your request")
    .fill("Look for festivals for my documentary");
  await page.getByRole("button", { name: "Start the search" }).click();
  await expect(
    page.getByRole("heading", { name: "Visions du Réel" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open the source" }),
  ).toHaveAttribute(
    "href",
    "https://www.visionsdureel.ch/en/call-for-entries/",
  );
  await expect(page.getByText("Appel aux documentaires.")).toBeVisible();
});

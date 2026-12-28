import { expect, test } from "@playwright/test";

test("reads a collected excerpt again before saving a festival call", async ({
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
            title: "Medina festival",
            excerpt:
              "Short documentary films are accepted for this edition.",
            retrievedAt: "2026-11-15T08:00:00.000Z",
            checksum: "a".repeat(64),
          },
        ],
        warnings: [],
      },
    });
  });
  await page.goto("/festivals");
  await page.getByRole("button", { name: "Add a festival" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Source URL").fill(source);
  await form.getByRole("button", { name: "Collect the source" }).click();
  await expect(
    form.getByText("Medina festival", { exact: true }),
  ).toBeVisible();
  await expect(form.getByLabel("Name of the call")).toHaveValue("");
  await form.getByRole("button", { name: "Use this excerpt" }).click();
  await expect(form.getByLabel("Name of the call")).toHaveValue(
    "Medina festival",
  );
  await form.getByLabel("Deadline").fill("2027-03-15");
  await form.getByRole("button", { name: "Save the call" }).click();
  await page.reload();
  const card = page
    .locator(".catalog-card")
    .filter({ hasText: "Medina festival" });
  await card.getByRole("button", { name: "Conditions & details" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Short documentary films",
  );
  await expect(
    page.getByRole("link", { name: "Open the rules" }),
  ).toHaveAttribute("href", source);
});

test("the advanced map shares the scouting list and exports the project GeoJSON", async ({
  page,
}) => {
  await page.goto("/carte");
  await page.getByRole("button", { name: "Add to scouting" }).click();
  await page.getByRole("link", { name: "Map tools" }).click();
  await expect(
    page.getByRole("heading", { name: "Map tools" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Search for a location/ }).click();
  await page
    .getByRole("button", { name: /^Tunis\b/ })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Remove from scouting" }),
  ).toBeVisible();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export the data as GeoJSON" })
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

test("finds a candidate source without sending the project profile", async ({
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
            title: "Fund rules",
            url: "https://example.org/reglement",
            excerpt: "Call for projects",
          },
        ],
        warnings: [],
      },
    });
  });
  await page.goto("/financements");
  await page.getByRole("button", { name: "Add funding" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Search for sources" }).click();
  await dialog.getByLabel("Public keywords").fill("documentaire tunisien");
  await dialog.getByRole("button", { name: "Start the search" }).click();
  await dialog
    .getByRole("button", { name: "Select Fund rules" })
    .click();
  await expect(dialog.getByLabel("Source URL")).toHaveValue(
    "https://example.org/reglement",
  );
  await expect(dialog.getByLabel("Excerpt from the rules")).toHaveValue("");
});

test("saves a view and an annotation without online tiles", async ({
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
  await page.getByRole("button", { name: "Spatial tools" }).click();
  await page.getByRole("button", { name: "Annotation", exact: true }).click();
  await canvas.click({ position: { x: 410, y: 300 } });
  await expect(
    page.getByRole("button", { name: "Undo the last shape" }),
  ).toBeEnabled();
  page.once("dialog", (dialog) => dialog.accept("Eastern scouting"));
  await page.getByRole("button", { name: "Save the view" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Eastern scouting", exact: true }),
  ).toBeVisible();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export the data as GeoJSON" })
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

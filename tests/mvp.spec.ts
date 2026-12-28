import { test, expect } from "@playwright/test";

test("creates a project, keeps its own selections and downloads a local draft", async ({
  page,
}) => {
  await page.goto("/projets");
  await page.getByRole("button", { name: "New project" }).click();
  const form = page.getByRole("dialog", { name: "New project" });
  await form.getByLabel("Project title").fill("The valley");
  await form.getByRole("button", { name: "Create the project" }).click();
  await expect(page.getByLabel("Project title")).toHaveValue("The valley");
  await page.getByRole("button", { name: "Application file" }).click();
  await expect(page.getByLabel("Status: Synopsis")).toHaveValue("Missing");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export the draft" }).click();
  expect((await download).suggestedFilename()).toBe(
    "brouillon-candidature.txt",
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.goto("/carte");
  await page.getByRole("button", { name: "Add to scouting" }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Remove from scouting" }),
  ).toBeVisible();
  await page.goto("/projets");
  await page.getByLabel("Active project", { exact: true }).selectOption("sud");
  await page.goto("/carte");
  await expect(
    page.getByRole("button", { name: "Add to scouting" }),
  ).toBeVisible();
});

test("saves a call with its evidence and applies the required stage", async ({
  page,
}) => {
  await page.goto("/financements");
  await page.getByRole("button", { name: "Add funding" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Name of the call").fill("Fonds test");
  await form.getByLabel("Organisation", { exact: true }).fill("Association test");
  await form.getByLabel("Deadline").fill("2027-03-15");
  await form.getByLabel("Required stage").selectOption("In production");
  await form
    .getByLabel("Source URL")
    .fill("https://example.org/reglement");
  await form.getByLabel("Date checked").fill("2026-11-15");
  await form
    .getByLabel("Excerpt from the rules")
    .fill("The project must be in production.");
  await form.getByRole("button", { name: "Save the call" }).click();
  const card = page.locator(".funding-row").filter({ hasText: "Fonds test" });
  await expect(card).toContainText("Not compatible");
  await card.getByRole("button", { name: "View the source" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "The project must be in production.",
  );
  await page.goto("/projets");
  await page.getByLabel("Production stage").selectOption("In production");
  await page.getByRole("button", { name: "Save the project" }).click();
  await page.goto("/financements");
  await expect(card).toContainText("Criteria met");
});

test("detects a world premiere conflict in the festival strategy", async ({
  page,
}) => {
  await page.goto("/festivals");
  for (const name of ["Festival A", "Festival B"]) {
    await page.getByRole("button", { name: "Add a festival" }).click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Name of the call").fill(name);
    await form.getByLabel("Deadline").fill("2027-03-15");
    await form.getByLabel("World premiere required").check();
    await form
      .getByLabel("Source URL")
      .fill("https://example.org/festival");
    await form
      .getByLabel("Excerpt from the rules")
      .fill("World premiere mandatory.");
    await form.getByRole("button", { name: "Save the call" }).click();
    await page
      .getByRole("button", { name: "Add " + name + " to the selection" })
      .click();
  }
  await page.reload();
  await expect(
    page.getByText("Possible world premiere conflict"),
  ).toBeVisible();
  await expect(page.locator(".festival-strategy")).toContainText("Festival A");
  await expect(page.locator(".festival-strategy")).toContainText("Festival B");
});

test("adds a private contact and finds it through the global search", async ({
  page,
}) => {
  await page.goto("/reseau");
  await page.getByRole("button", { name: "New contact" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Contact name").fill("Project contact");
  await form.getByLabel("Role").fill("Production");
  await form.getByRole("button", { name: "Save the contact" }).click();
  await page.getByLabel("Global search").fill("Project contact");
  await page.getByLabel("Global search").press("Enter");
  await page.getByRole("link", { name: /Project contact/ }).click();
  await expect(
    page.getByPlaceholder("Search for a partner..."),
  ).toHaveValue("Project contact");
  await expect(
    page.getByRole("heading", { name: "Project contact" }),
  ).toBeVisible();
});

test("adds a scouting location and opens it from the global search", async ({
  page,
}) => {
  await page.goto("/carte");
  await page.getByRole("button", { name: "New location" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Location name").fill("Lake workshop");
  await form.getByLabel("Setting").fill("Interior");
  await form.getByLabel("Latitude").fill("36.81");
  await form.getByLabel("Longitude").fill("10.22");
  await form.getByRole("button", { name: "Save the location" }).click();
  await expect(page.locator(".location-inspector")).toContainText(
    "Lake workshop",
  );
  await page.getByLabel("Global search").fill("Lake workshop");
  await page.getByLabel("Global search").press("Enter");
  await page.getByRole("link", { name: /Lake workshop/ }).click();
  await expect(page.locator(".location-inspector")).toContainText("36.8100");
});

test("exports the local workspace and restores it in a clean browser", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  await page.goto("/projets");
  await page.getByLabel("Project title").fill("Project to back up");
  await page.getByRole("button", { name: "Save the project" }).click();
  const production = { crew: [], visits: [], tickets: [], reports: [] };
  await page.evaluate((value) => {
    localStorage.setItem(
      "cinecopilot.production.v1.backup-check",
      JSON.stringify(value),
    );
    localStorage.setItem(
      "cinecopilot.saved-map-views.v1:backup-check",
      JSON.stringify([{ name: "Vue" }]),
    );
    localStorage.setItem(
      "agora:source-monitor:v1",
      JSON.stringify({ sources: [], minutes: 60 }),
    );
  }, production);
  await page.getByRole("button", { name: "About & credits" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export the workspace" }).click();
  const backup = testInfo.outputPath("workspace.json");
  await (await download).saveAs(backup);

  const context = await browser.newContext({
    baseURL,
  });
  try {
    const clean = await context.newPage();
    await clean.goto("/projets");
    await clean.getByRole("button", { name: "About & credits" }).click();
    await clean.getByLabel("Import a backup").setInputFiles(backup);
    await clean
      .getByRole("button", { name: "Replace the local workspace" })
      .click();
    await expect(clean.getByLabel("Project title")).toHaveValue(
      "Project to back up",
    );
    await clean.reload();
    await expect(clean.getByLabel("Project title")).toHaveValue(
      "Project to back up",
    );
    expect(
      await clean.evaluate(() => [
        localStorage.getItem("cinecopilot.production.v1.backup-check"),
        localStorage.getItem("cinecopilot.saved-map-views.v1:backup-check"),
        localStorage.getItem("agora:source-monitor:v1"),
      ]),
    ).toEqual([
      JSON.stringify(production),
      JSON.stringify([{ name: "Vue" }]),
      JSON.stringify({ sources: [], minutes: 60 }),
    ]);
  } finally {
    await context.close();
  }
});

import { expect, test } from "@playwright/test";

test("keeps team assignments with their project", async ({
  page,
}) => {
  await page.goto("/production");
  await page.getByRole("button", { name: "Add an assignment" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Team member").fill("Nour Saïdi");
  await form.getByLabel("Role").fill("Stage management");
  await form.getByLabel("Task").fill("Coordinate the set");
  await form.getByRole("button", { name: "Save" }).click();
  await page.reload();
  await expect(page.getByText("Nour Saïdi")).toBeVisible();
  await expect(page.getByText("Coordinate the set")).toBeVisible();

  await page.goto("/projets");
  await page
    .getByLabel("Active project", { exact: true })
    .selectOption("rivages");
  await page.goto("/production");
  await expect(page.getByText("No assignment")).toBeVisible();
  await expect(page.getByText("Nour Saïdi")).toHaveCount(0);

  await page.goto("/projets");
  await page.getByLabel("Active project", { exact: true }).selectOption("sud");
  await page.goto("/production");
  await expect(page.getByText("Nour Saïdi")).toBeVisible();
});

test("plans a scouting visit from the catalogue and updates it in the calendar", async ({
  page,
}) => {
  await page.goto("/production");
  await page.getByRole("button", { name: "Calendar" }).click();
  await page.getByRole("button", { name: "Plan a visit" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Purpose of the visit").fill("Direct sound check");
  await form.getByLabel("Scouting location").selectOption("korba");
  await form.getByLabel("Date", { exact: true }).fill("2027-03-12");
  await form.getByLabel("Time", { exact: true }).fill("09:30");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "March 2027" })).toBeVisible();
  const visit = page
    .getByRole("listitem")
    .filter({ hasText: "Direct sound check" });
  await expect(visit).toContainText("Korba");
  await expect(visit).toContainText("09:30");
  await visit.getByLabel("Visit status").selectOption("Done");
  await expect(visit.getByLabel("Visit status")).toHaveValue("Done");
});

test("follows an urgent ticket until it is resolved", async ({
  page,
}) => {
  await page.goto("/production");
  await page.getByRole("button", { name: "Tickets" }).click();
  await page.getByRole("button", { name: "New ticket" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Subject").fill("Book a second recorder");
  await form
    .getByLabel("Description")
    .fill("Sound recording needs eight tracks.");
  await form.getByLabel("Priority").selectOption("Urgent");
  await form.getByRole("button", { name: "Save" }).click();
  const ticket = page
    .getByRole("listitem")
    .filter({ hasText: "Book a second recorder" });
  await expect(ticket).toContainText("Urgent");
  await ticket.getByLabel("Ticket status").selectOption("In progress");
  await ticket.getByLabel("Ticket status").selectOption("Resolved");
  await page.reload();
  await page.getByRole("button", { name: "Tickets" }).click();
  await expect(ticket.getByLabel("Ticket status")).toHaveValue("Resolved");
});

test("reviews a field report and prepares the chosen report for PDF", async ({
  page,
}) => {
  await page.goto("/production");
  await page.getByRole("button", { name: "Reports" }).click();
  await page.getByRole("button", { name: "New report" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Report title").fill("Scouting of the coastal set");
  await form
    .getByLabel("Observations")
    .fill("The wind makes direct sound difficult.");
  await form
    .getByLabel("Follow-up")
    .fill("Bring wind protection.");
  await form.getByRole("button", { name: "Save" }).click();
  const report = page
    .getByRole("listitem")
    .filter({ hasText: "Scouting of the coastal set" });
  await report.getByRole("button", { name: "Open the report" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await page.getByRole("button", { name: "Start the review" }).click();
  await page
    .getByLabel("Review note")
    .fill("Agreement to shoot in the morning.");
  await page.getByRole("button", { name: "Approve the report" }).click();
  await expect(report).toContainText("Approved");
  await expect(
    page.getByRole("button", { name: "Print / save as PDF" }),
  ).toBeVisible();
  await page.emulateMedia({ media: "print" });
  const print = page.locator(".production-print-sheet");
  await expect(print).toBeVisible();
  await expect(print).toContainText("Scouting of the coastal set");
  await expect(print).toContainText("Voices of the South");
  await expect(print).toContainText("Agreement to shoot in the morning.");
  expect((await page.pdf()).subarray(0, 4).toString()).toBe("%PDF");
});

test("keeps a correction request and clears the note for the next review", async ({
  page,
}) => {
  await page.goto("/production");
  await page.getByRole("button", { name: "Reports" }).click();
  await page.getByRole("button", { name: "New report" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Report title").fill("Access check");
  await form.getByLabel("Observations").fill("The ramp still has to be measured.");
  await form.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Open the report" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await page.getByRole("button", { name: "Start the review" }).click();
  await expect(
    page.getByRole("button", { name: "Ask for corrections" }),
  ).toBeDisabled();
  await page
    .getByLabel("Review note")
    .fill("State the slope of the ramp.");
  await page.getByRole("button", { name: "Ask for corrections" }).click();
  await page.getByRole("button", { name: "Edit the report" }).click();
  await form
    .getByLabel("Observations")
    .fill("The ramp has a slope of 5%.");
  await form.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await page.getByRole("button", { name: "Start the review" }).click();
  await expect(page.getByLabel("Review note")).toHaveValue("");
  const report = page
    .getByRole("listitem")
    .filter({ hasText: "Access check" });
  await expect(report).toContainText("State the slope of the ramp.");
  await expect(report).toContainText("The ramp has a slope of 5%.");
});

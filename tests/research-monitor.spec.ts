import { expect, test } from "@playwright/test";

const source = "https://festival.cinema.fr/appel";
const regulation = "https://festival.cinema.fr/reglement.pdf";
const document = (url: string, checksum: string, excerpt: string) => ({
  url,
  checksum: checksum.repeat(64),
  excerpt,
  title: url === source ? "Call for films" : "Official rules",
  retrievedAt: "2026-11-15T08:00:00.000Z",
});

test("keeps the reference after a reload and reports the changed document after a new attempt", async ({
  page,
}) => {
  const program = document(source, "a", "Call for films open.");
  let attempt = 0;
  await page.route("**/api/source-monitor", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ url: source });
    attempt++;
    if (attempt === 2) {
      await route.fulfill({
        json: {
          pages: [program],
          warnings: ["The rules are not available."],
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        pages: [
          program,
          attempt === 1
            ? document(regulation, "b", "Deadline 3 May.")
            : document(regulation, "c", "Deadline 6 May."),
        ],
        warnings: [],
      },
    });
  });
  await page.goto("/veille");
  await page.getByLabel("Source name").fill("Medina festival");
  await page.getByLabel("Public URL").fill(source);
  await page.getByRole("button", { name: "Follow the source" }).click();
  const tracked = page.getByRole("article", { name: "Medina festival" });
  await tracked.getByRole("button", { name: "Check", exact: true }).click();
  await expect(
    tracked
      .getByText("First collection", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await page.reload();
  await tracked.getByRole("button", { name: "Check", exact: true }).click();
  await expect(
    tracked
      .getByText("Partial collection", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(
    tracked
      .getByText("The rules are not available.")
      .filter({ visible: true }),
  ).toBeVisible();
  await tracked.getByRole("button", { name: "Try again" }).click();
  await expect(
    tracked
      .getByText("Change detected", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText("1 change to review")).toBeVisible();
  await expect(
    tracked.getByText("Document changed", { exact: true }),
  ).toBeVisible();
  await tracked.getByText(/Documents found/).click();
  await expect(tracked.getByText("Deadline 6 May.")).toBeVisible();
  await page
    .getByRole("button", { name: "Mark the alerts as read" })
    .click();
  await page.reload();
  await expect(page.getByText("1 change to review")).toHaveCount(0);
  await tracked.getByText(/Check history/).click();
  await expect(
    tracked.getByText("Partial collection", { exact: true }),
  ).toBeVisible();
});

test("the monitoring route refuses requests from other origins and blocked URLs", async ({
  request,
  baseURL,
}) => {
  const origin = new URL(baseURL!);
  const blocked = await request.post("/api/source-monitor", {
    headers: {
      origin: "https://different.org",
      "content-type": "application/json",
    },
    data: { url: source },
  });
  expect(blocked.status()).toBe(403);
  const privateSource = await request.post("/api/source-monitor", {
    headers: { origin: origin.origin, "content-type": "application/json" },
    data: { url: "http://127.0.0.1" },
  });
  expect(privateSource.status()).toBe(400);
});

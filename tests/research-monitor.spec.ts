import { expect, test } from "@playwright/test";

const source = "https://festival.cinema.fr/appel";
const regulation = "https://festival.cinema.fr/reglement.pdf";
const document = (url: string, checksum: string, excerpt: string) => ({
  url,
  checksum: checksum.repeat(64),
  excerpt,
  title: url === source ? "Appel à films" : "Règlement officiel",
  retrievedAt: "2026-11-15T08:00:00.000Z",
});

test("garde la référence après rechargement et signale le document modifié après une nouvelle tentative", async ({
  page,
}) => {
  const program = document(source, "a", "Appel à films ouvert.");
  let attempt = 0;
  await page.route("**/api/source-monitor", async (route) => {
    expect(route.request().postDataJSON()).toEqual({ url: source });
    attempt++;
    if (attempt === 2) {
      await route.fulfill({
        json: {
          pages: [program],
          warnings: ["Le règlement est indisponible."],
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        pages: [
          program,
          attempt === 1
            ? document(regulation, "b", "Date limite 3 mai.")
            : document(regulation, "c", "Date limite 6 mai."),
        ],
        warnings: [],
      },
    });
  });
  await page.goto("/veille");
  await page.getByLabel("Nom de la source").fill("Festival de la médina");
  await page.getByLabel("URL publique").fill(source);
  await page.getByRole("button", { name: "Suivre la source" }).click();
  const tracked = page.getByRole("article", { name: "Festival de la médina" });
  await tracked.getByRole("button", { name: "Vérifier", exact: true }).click();
  await expect(
    tracked
      .getByText("Première collecte", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await page.reload();
  await tracked.getByRole("button", { name: "Vérifier", exact: true }).click();
  await expect(
    tracked
      .getByText("Collecte partielle", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(
    tracked
      .getByText("Le règlement est indisponible.")
      .filter({ visible: true }),
  ).toBeVisible();
  await tracked.getByRole("button", { name: "Réessayer" }).click();
  await expect(
    tracked
      .getByText("Changement détecté", { exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText("1 changement à consulter")).toBeVisible();
  await expect(
    tracked.getByText("Document modifié", { exact: true }),
  ).toBeVisible();
  await tracked.getByText(/Documents relevés/).click();
  await expect(tracked.getByText("Date limite 6 mai.")).toBeVisible();
  await page
    .getByRole("button", { name: "Marquer les alertes comme lues" })
    .click();
  await page.reload();
  await expect(page.getByText("1 changement à consulter")).toHaveCount(0);
  await tracked.getByText(/Historique des vérifications/).click();
  await expect(
    tracked.getByText("Collecte partielle", { exact: true }),
  ).toBeVisible();
});

test("la route de veille refuse les requêtes d’autres origines et les URL bloquées", async ({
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

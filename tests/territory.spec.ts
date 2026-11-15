import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const pointLayer = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { name: "Base Médina", service: "Régie" },
      geometry: { type: "Point", coordinates: [10.1815, 36.8065] },
    },
    {
      type: "Feature",
      properties: { name: "Base Cap Bon", service: "Transport" },
      geometry: { type: "Point", coordinates: [10.8586, 36.5786] },
    },
  ],
};

async function fillImport(page: Page, content: unknown) {
  await page
    .getByRole("button", { name: "Importer une couche GeoJSON" })
    .click();
  await page.getByLabel("Fichier GeoJSON").setInputFiles({
    name: "bases.geojson",
    mimeType: "application/geo+json",
    buffer: Buffer.from(JSON.stringify(content)),
  });
  await page.getByLabel("Nom de la couche").fill("Bases de production");
  await page.getByLabel("Source ou organisme").fill("Équipe de repérage");
  await page.getByLabel("Licence ou droits d’usage").fill("Usage interne");
  await page.getByRole("button", { name: "Ajouter la couche" }).click();
}

test("inspecte un point de service importé et compare la logistique des repérages", async ({
  page,
}) => {
  await page.goto("/carte");
  await page.getByRole("button", { name: "Ajouter au repérage" }).click();
  await page.getByRole("link", { name: "Territoire et logistique" }).click();
  await expect(
    page.getByRole("heading", { name: "Territoire et logistique" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Couches" })
      .getByText("OpenStreetMap et Wambacher", { exact: false }),
  ).toBeVisible();

  await fillImport(page, pointLayer);
  const inspector = page.getByRole("region", { name: "Inspection" });
  await inspector.getByLabel("Entité").selectOption({ label: "Base Médina" });
  await expect(inspector.getByText("Régie")).toBeVisible();
  await expect(inspector.getByText("Équipe de repérage")).toBeVisible();
  const checksum = createHash("sha256")
    .update(JSON.stringify(pointLayer))
    .digest("hex");
  await expect(inspector.getByText(checksum)).toBeVisible();

  const logistics = page.getByRole("region", { name: "Logistique du projet" });
  await logistics
    .getByLabel("Couche de services")
    .selectOption({ label: "Bases de production" });
  await expect(
    logistics.getByRole("row", { name: /Tunis.*Base Médina.*0 m/ }),
  ).toBeVisible();
  await expect(logistics.getByText(/à vol d’oiseau/i)).toBeVisible();
});

test("rejette une coordonnée WGS84 invalide sans ajouter la couche", async ({
  page,
}) => {
  await page.goto("/carte/territoire");
  const invalidLayer = structuredClone(pointLayer);
  invalidLayer.features[1].geometry.coordinates = [10, 100];
  await fillImport(page, invalidLayer);
  await expect(
    page.getByRole("region", { name: "Couches" }).getByRole("alert"),
  ).toContainText(/coordonnées/i);
  await expect(
    page.getByRole("button", { name: "Inspecter Bases de production" }),
  ).toHaveCount(0);
});

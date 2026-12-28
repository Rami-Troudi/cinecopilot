import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const pointLayer = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { name: "Medina base", service: "Stage management" },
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
    .getByRole("button", { name: "Import a GeoJSON layer" })
    .click();
  await page.getByLabel("GeoJSON file").setInputFiles({
    name: "bases.geojson",
    mimeType: "application/geo+json",
    buffer: Buffer.from(JSON.stringify(content)),
  });
  await page.getByLabel("Layer name").fill("Production bases");
  await page.getByLabel("Source or organisation").fill("Scouting team");
  await page.getByLabel("Licence or usage rights").fill("Usage interne");
  await page.getByRole("button", { name: "Add the layer" }).click();
}

test("inspects an imported service point and compares the scouting logistics", async ({
  page,
}) => {
  await page.goto("/carte");
  await page.getByRole("button", { name: "Add to scouting" }).click();
  await page.getByRole("link", { name: "Territory and logistics" }).click();
  await expect(
    page.getByRole("heading", { name: "Territory and logistics" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Layers" })
      .getByText("OpenStreetMap and Wambacher", { exact: false }),
  ).toBeVisible();

  await fillImport(page, pointLayer);
  const inspector = page.getByRole("region", { name: "Inspection" });
  await inspector.getByLabel("Feature").selectOption({ label: "Medina base" });
  await expect(inspector.getByText("Stage management")).toBeVisible();
  await expect(inspector.getByText("Scouting team")).toBeVisible();
  const checksum = createHash("sha256")
    .update(JSON.stringify(pointLayer))
    .digest("hex");
  await expect(inspector.getByText(checksum)).toBeVisible();

  const logistics = page.getByRole("region", { name: "Project logistics" });
  await logistics
    .getByLabel("Service layer")
    .selectOption({ label: "Production bases" });
  await expect(
    logistics.getByRole("row", { name: /Tunis.*Medina base.*0 m/ }),
  ).toBeVisible();
  await expect(logistics.getByText(/straight line/i)).toBeVisible();
});

test("rejects an invalid WGS84 coordinate without adding the layer", async ({
  page,
}) => {
  await page.goto("/carte/territoire");
  const invalidLayer = structuredClone(pointLayer);
  invalidLayer.features[1].geometry.coordinates = [10, 100];
  await fillImport(page, invalidLayer);
  await expect(
    page.getByRole("region", { name: "Layers" }).getByRole("alert"),
  ).toContainText(/coordinates/i);
  await expect(
    page.getByRole("button", { name: "Inspect Production bases" }),
  ).toHaveCount(0);
});

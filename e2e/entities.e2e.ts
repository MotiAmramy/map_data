import { expect, test, type Page } from "@playwright/test";
import { BASEMAP_STYLE_URL } from "../src/components/map/map-config";
import { deleteE2EEntities, insertPointEntity, uniqueEntityName } from "./support/database";

// A spot in the Negev far from every seeded city, so the map shows only the test entity there.
const ISOLATED_POINT = { lon: 35.1, lat: 30.6 };

const table = (page: Page) => page.getByRole("region", { name: "טבלת ישויות" });
const details = (page: Page) => page.getByRole("complementary", { name: "פרטי ישות" });
const dialog = (page: Page) => page.getByRole("dialog");

// Saving re-renders the page (revalidatePath). The server answers in well under a second, but
// headless Chromium with software WebGL can take 10+ s to apply the update on a loaded machine.
const SAVE_TIMEOUT_MS = 30_000;

async function searchFor(page: Page, text: string) {
  await page.getByLabel("חיפוש", { exact: true }).fill(text);
  await expect(page).toHaveURL(/search=/);
}

async function pickOption(page: Page, triggerName: string, optionName: string) {
  await page.getByRole("combobox", { name: triggerName, exact: true }).click();
  await page.getByRole("option", { name: optionName, exact: true }).click();
}

/**
 * Headless Chromium renders WebGL in software; a full basemap keeps its main thread busy for tens of
 * seconds. The tests need only our entity layers, so serve a bare style (glyphs for cluster labels).
 */
const BARE_BASEMAP_STYLE = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#f4f4f4" } }],
};

test.beforeEach(async ({ page }) => {
  await page.route(BASEMAP_STYLE_URL, (route) => route.fulfill({ json: BARE_BASEMAP_STYLE }));
});

test.afterAll(async () => {
  await deleteE2EEntities();
});

test("creates, edits and deletes an entity through the dialogs", async ({ page }) => {
  const name = uniqueEntityName("CRUD");
  const renamed = `${name} עודכן`;
  await page.goto("/entities");

  await page.getByRole("button", { name: "ישות חדשה" }).click();
  await dialog(page).getByLabel("שם").fill(name);
  await pickOption(page, "קטגוריה", "פארק");
  await dialog(page).getByLabel("Longitude").fill(String(ISOLATED_POINT.lon));
  await dialog(page).getByLabel("Latitude").fill(String(ISOLATED_POINT.lat));
  await dialog(page).getByRole("button", { name: "יצירה" }).click();
  await expect(dialog(page)).toBeHidden({ timeout: SAVE_TIMEOUT_MS });

  await searchFor(page, name);
  const createdRow = table(page).getByRole("row", { name: new RegExp(name) });
  await expect(createdRow).toHaveCount(1);
  await expect(createdRow).toContainText("פארק");

  await page.getByRole("button", { name: `עריכת ${name}` }).click();
  const nameInput = dialog(page).getByLabel("שם");
  await expect(nameInput).toHaveValue(name);
  await nameInput.fill(renamed);
  await dialog(page).getByRole("button", { name: "שמירת שינויים" }).click();
  await expect(dialog(page)).toBeHidden({ timeout: SAVE_TIMEOUT_MS });
  await expect(table(page).getByRole("row", { name: new RegExp(renamed) })).toHaveCount(1);

  await page.getByRole("button", { name: `מחיקת ${renamed}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "מחיקה" }).click();
  await expect(table(page).getByText("לא נמצאו ישויות.")).toBeVisible({ timeout: SAVE_TIMEOUT_MS });
});

test("keeps the create dialog open and shows field errors for invalid input", async ({ page }) => {
  await page.goto("/entities");
  await page.getByRole("button", { name: "ישות חדשה" }).click();
  await dialog(page).getByRole("button", { name: "יצירה" }).click();

  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByLabel("שם")).toHaveAttribute("aria-invalid", "true");
});

test("selecting a row highlights it, shows details, and centers the map on it", async ({ page }) => {
  const name = uniqueEntityName("Selection");
  await insertPointEntity(name, ISOLATED_POINT.lon, ISOLATED_POINT.lat);
  await page.goto("/entities");
  await searchFor(page, name);

  const row = table(page).getByRole("row", { name: new RegExp(name) });
  await row.click();
  await expect(row).toHaveAttribute("aria-selected", "true");
  await expect(details(page).getByRole("heading", { name })).toBeVisible();

  // Close the panel, then pick the entity on the map: the row click centered the map on it.
  await details(page).getByRole("button", { name: "סגירת פרטי הישות" }).click();
  await expect(row).toHaveAttribute("aria-selected", "false");

  const map = page.getByRole("region", { name: "מפת ישויות" }).locator("canvas").first();
  // Tiles load and the fly-to animation runs asynchronously: retry the click until it hits.
  await expect(async () => {
    await map.click({ position: await canvasCenter(map) });
    await expect(details(page).getByRole("heading", { name })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expect(row).toHaveAttribute("aria-selected", "true");
});

test("filters and pagination live in the URL and work with Back", async ({ page }) => {
  await page.goto("/entities");

  await pickOption(page, "סינון לפי קטגוריה", "בית ספר");
  await expect(page).toHaveURL(/category=school/);

  await page.getByRole("button", { name: "העמוד הבא" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(table(page).getByText(/^עמוד 2 מתוך/)).toBeVisible();

  await page.goBack();
  await expect(page).not.toHaveURL(/page=2/);
  await expect(page).toHaveURL(/category=school/);

  // Changing a filter resets to the first page.
  await page.getByRole("button", { name: "העמוד הבא" }).click();
  await expect(page).toHaveURL(/page=2/);
  await pickOption(page, "סינון לפי סטטוס", "פעיל");
  await expect(page).toHaveURL(/status=active/);
  await expect(page).not.toHaveURL(/page=/);
});

async function canvasCenter(canvas: ReturnType<Page["locator"]>) {
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Map canvas is not visible");
  return { x: box.width / 2, y: box.height / 2 };
}

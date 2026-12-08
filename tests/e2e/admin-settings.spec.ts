import { test, expect } from "@playwright/test";
import { openAdminSection } from "./admin-nav";
import { unlockAdmin } from "./admin-unlock";

/** Settings rework + overview uptime e2e. One pill change is saved with the single Save, shows
 * "Saved" that hides by itself, survives a reload, and is restored afterwards so no other spec
 * sees a different week start. Time zone and language are never touched.
 */

const ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN ?? "mpg-e2e-access-token";
const BOOTSTRAP_KEY = process.env.MP_BOOTSTRAP_KEY ?? "mpk-e2e-bootstrap-key";
const MP_ADMIN_PIN = process.env.MP_ADMIN_PIN ?? "1234";

type LocaleBody = { locale: { timezone: string; language: string; weekStartDay: number } };

test("settings: pill change saves in one click and survives a reload; overview shows uptime", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("access-gate-form")).toBeVisible();
  await page.getByTestId("access-gate-form").locator('input[name="token"]').fill(ACCESS_TOKEN);
  await page.getByRole("button", { name: "Enter" }).click();
  await expect(page.getByRole("button", { name: "Provision device" })).toBeVisible({
    timeout: 15000,
  });
  await page.getByLabel("Bootstrap key").fill(BOOTSTRAP_KEY);
  await page.getByRole("button", { name: "Provision device" }).click();
  await expect(page.getByTestId("home-surface")).toBeVisible({ timeout: 15_000 });
  await unlockAdmin(page, MP_ADMIN_PIN);
  await expect(page.getByTestId("admin-overview")).toBeVisible({ timeout: 10_000 });

  await expect(page.getByTestId("admin-overview-uptime")).toHaveText(/\d/);

  const before = (await (await page.request.get("/api/settings")).json()) as LocaleBody;
  const target = before.locale.weekStartDay === 1 ? 0 : 1;
  try {
    await openAdminSection(page, "admin-nav-settings");
    const settingsPanel = page.getByTestId("settings-columns").locator("> *").first();
    const weatherPanel = page.getByTestId("weather-management");
    await expect(weatherPanel).toBeVisible();
    const a = (await settingsPanel.boundingBox())!;
    const b = (await weatherPanel.boundingBox())!;
    expect(Math.abs(a.y - b.y)).toBeLessThan(1); // same row, side by side
    expect(b.x).toBeGreaterThan(a.x + a.width - 1);
    const boxes = await Promise.all(
      ["weather-lat-input", "weather-lon-input", "weather-label-input"].map(
        async (id) => (await page.getByTestId(id).boundingBox())!
      )
    );
    // Grouped list rows: each control sits at the right edge of its row.
    for (const box of boxes) {
      expect(Math.abs(box.x + box.width - (boxes[0].x + boxes[0].width))).toBeLessThan(1);
    }
    // One save bar, only while something changed (pattern contract S-1, S-2).
    await expect(page.getByTestId("settings-save")).toHaveCount(0);
    await page.getByTestId(`settings-week-start-${target}`).click();
    await expect(page.getByTestId("settings-save")).toBeEnabled();
    await page.getByTestId(`settings-week-start-${before.locale.weekStartDay}`).click();
    await expect(page.getByTestId("settings-save")).toHaveCount(0);
    await page.getByTestId(`settings-week-start-${target}`).click();
    // Leaving with the change unsaved asks first; Keep editing stays on the page with the change
    // (pattern contract S-3).
    await page.getByTestId("admin-nav-backups").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByTestId("admin-unsaved-stay").click();
    await expect(page.getByTestId("settings-management")).toBeVisible();
    await expect(page.getByTestId(`settings-week-start-${target}`)).toBeChecked();
    const put = page.waitForResponse(
      (res) => res.url().includes("/api/settings") && res.request().method() === "PUT"
    );
    await page.getByTestId("settings-save").click();
    expect((await put).status()).toBe(200);
    await expect(page.getByTestId("settings-saved")).toBeVisible();
    await expect(page.getByTestId("settings-saved")).toBeHidden({ timeout: 6000 });

    const after = (await (await page.request.get("/api/settings")).json()) as LocaleBody;
    expect(after.locale.weekStartDay).toBe(target);
    expect(after.locale.timezone).toBe(before.locale.timezone);

    await page.reload();
    await unlockAdmin(page, MP_ADMIN_PIN);
    await openAdminSection(page, "admin-nav-settings");
    await expect(page.getByTestId(`settings-week-start-${target}`)).toBeChecked();
  } finally {
    await page.request.put("/api/settings", {
      data: { object: "locale", settings: before.locale },
    });
  }
});

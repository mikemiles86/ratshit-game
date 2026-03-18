import { expect, test } from "@playwright/test";

test("landing and single-player setup flow", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /roll smart\. bank big\. don’t bust\./i })).toBeVisible();
  await expect(page.getByRole("link", { name: "Single Player" })).toBeVisible();

  await page.getByRole("link", { name: "Single Player" }).click();
  await expect(page.getByRole("heading", { name: "Single Player" })).toBeVisible();

  await page.getByRole("button", { name: "Start Match" }).click();
  await expect(page.getByRole("heading", { name: "Single Player Table" })).toBeVisible();
  await expect(page.getByText(/Turn Subtotal/i)).toBeVisible();
});

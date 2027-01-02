import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const route = "./?prototype=night-crossing";

test("the crossing connects an actual retry and a player policy to the ferry and receipt", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.clock.install();
  await page.goto(route);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByRole("heading", { name: "Hold at Marker Six" })).toBeVisible();
  await expect(page.getByText("Holding at Marker Six")).toBeVisible();
  await page.screenshot({
    path: `shots/${info.project.name}-night-crossing.png`,
    fullPage: true,
  });
  const axe = await new AxeBuilder({ page }).include("main.nc").analyze();
  expect(axe.violations).toEqual([]);
  await page.getByRole("button", { name: "Promise an update" }).click();
  await page.getByRole("button", { name: "Begin shift" }).click();
  await page.clock.runFor(6_300);
  await expect(page.getByRole("button", { name: "Resume shift" })).toBeVisible();
  await page.getByText("Follow clearance", { exact: true }).click();
  await expect(page.getByText("Attempt 1 timed out at the desk")).toBeVisible();
  await expect(page.getByText("Attempt 2 scheduled")).toBeVisible();
  await page.getByText("Follow clearance", { exact: true }).click();

  const refuse = page.getByRole("button", { name: /Refuse overflow/ });
  await refuse.focus();
  await refuse.press("Space");
  await expect(refuse).toHaveAttribute("aria-pressed", "true");
  await page.clock.runFor(20_300);
  await expect(
    page.getByText("Clearances still waiting after the slowdown."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Send update" }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const progress = page.getByRole("progressbar");
  const pausedAt = await progress.getAttribute("value");
  await page.clock.runFor(2_000);
  await expect(progress).toHaveAttribute("value", pausedAt ?? "");
  await page.getByRole("button", { name: "Resume shift" }).click();
  await page.clock.runFor(35_000);
  await expect(page.getByText("Cleared to cross")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shift receipt" })).toBeFocused();
  await expect(page.getByText(/I heard you/)).toBeVisible();
  await page.getByRole("button", { name: "Compare untreated" }).click();
  const resubmission = page.getByRole("row", { name: /Kestrel’s resubmission/ });
  await expect(resubmission.getByRole("cell").allTextContents()).resolves.toEqual([
    "Cleared",
    "Unanswered",
  ]);
  await page.getByRole("button", { name: "Open next watch" }).click();
  await expect(page.getByText(/Different timestamps/)).toBeVisible();

  await page.getByRole("button", { name: "Share receipt" }).click();
  const shared = await page.getByRole("textbox", { name: "Receipt link" }).inputValue();
  await page.goto(shared);
  await expect(page.getByRole("heading", { name: "Shift receipt" })).toBeVisible();
  await expect(page.getByText(/I heard you/)).toBeVisible();
  await expect(page.getByText("Cleared to cross")).toBeVisible();

  await page.getByRole("button", { name: "Try the same shift" }).click();
  await expect(page.getByRole("button", { name: "Begin shift" })).toBeVisible();
  await expect(progress).toHaveAttribute("value", "0");
  expect(errors).toEqual([]);
});

test("the neutral control fits a 320px viewport and offers the same policies", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.clock.install();
  await page.goto(`${route}&mode=control`);
  await expect(page.getByRole("heading", { name: "Relay pressure drill" })).toBeVisible();
  await expect(page.getByText("Kestrel", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Begin shift" }).click();
  await page.clock.runFor(6_300);
  await page.getByRole("button", { name: /Limit repeats/ }).click();
  await expect(page.getByRole("button", { name: /Limit repeats/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: /Keep relay open/ }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeInViewport();
  await page.clock.runFor(55_000);
  await expect(page.getByRole("heading", { name: "Shift receipt" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Resubmission Cleared/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

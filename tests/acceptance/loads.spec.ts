import { expect, test } from "@playwright/test";

// Runs against the built files before a merge and against the live site after a release.
test("the page loads and shows its name, with no errors", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });

  await page.goto("./");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Faultline");
  if (process.env.EXPECT_SHA) {
    await expect(page.locator("[data-commit]")).toHaveAttribute(
      "data-commit",
      process.env.EXPECT_SHA,
    );
  }
  await page.screenshot({ path: `shots/${info.project.name}-home.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("the page keeps its own colours when a browser tries to darken it", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("./");

  await expect(page.locator('meta[name="darkreader-lock"]')).toHaveCount(1);
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light only");
});

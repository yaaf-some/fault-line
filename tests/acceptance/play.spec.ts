// What a visitor does with the simulator, on a phone and a desktop, against the built
// files before a merge and against the live site after a release.

import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";
import { simulate } from "../../src/engine/run";
import { SCENARIO_IDS, SCENARIOS } from "../../src/engine/scenarios";
import { INCIDENTS } from "../../src/incidents";

// Every test also fails on a script error, a console error or a missing file.
const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    });
    await use(page);
    expect(errors).toEqual([]);
  },
});

const status = (page: Page) => page.getByRole("heading", { level: 2 }).first();
const fix = (page: Page, name: string) => page.getByRole("switch", { name });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const fast = (page: Page) => button(page, "4×").click();

test("the first visit stays down after the fault ends, until a fix is in", async ({
  page,
}, info) => {
  await page.goto("./");
  await fast(page);
  await expect(status(page)).toContainText("Requests are failing");
  await page.screenshot({ path: `shots/${info.project.name}-1-fault.png` });
  await expect(status(page)).toHaveText("The fault is over. You're still down.", {
    timeout: 30_000,
  });
  await page.screenshot({ path: `shots/${info.project.name}-2-still-down.png` });

  await fix(page, "Circuit breaker").click();
  await fix(page, "Backoff with jitter").click();
  await expect(status(page)).toHaveText("Recovered.", { timeout: 30_000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `shots/${info.project.name}-3-recovered.png` });
  await page.screenshot({
    path: `shots/${info.project.name}-4-whole-page.png`,
    fullPage: true,
  });
});

test("a timed run ends on the scorecard the same engine computes here", async ({
  page,
}, info) => {
  // The browser and this process must reach the same numbers from the same actions.
  const { result } = simulate("retry-storm", ["backoff", "breaker"]);
  await page.goto("./");
  await button(page, "60-second challenge").click();
  await fix(page, "Backoff with jitter").click();
  await fix(page, "Circuit breaker").click();
  await page.screenshot({ path: `shots/${info.project.name}-5-challenge.png` });
  await button(page, "Start the clock").click();
  await fast(page);

  const card = page.getByRole("dialog", { name: "Scorecard" });
  await expect(card).toBeVisible({ timeout: 40_000 });
  await expect(card).toContainText(`Grade ${result.grade}`);
  await expect(card).toContainText(`${result.failed.toLocaleString("en-US")} failed`);
  await page.screenshot({ path: `shots/${info.project.name}-6-scorecard.png` });

  await card.getByRole("button", { name: "Decision record" }).click();
  const record = page.getByRole("dialog", { name: "Decision record" });
  const heading = (name: string) => record.getByRole("heading", { name });
  await expect(heading("ADR: retry storm mitigation")).toBeVisible();
  await expect(heading("Trade-offs and risks")).toBeVisible();
  await expect(record.getByRole("strong").first()).toHaveText("Backoff with jitter");
  await page.screenshot({ path: `shots/${info.project.name}-7-record.png` });
  await page.keyboard.press("Escape");
  await expect(record).toBeHidden();
});

test("a healthy start raises no alarm", async ({ page }) => {
  await page.goto("./");
  for (const tab of [/Cache stampede/, /Zone blackout/]) {
    await button(page, tab).click();
    await expect(status(page)).toHaveText("All healthy.");
  }
  await page.waitForTimeout(1500);
  await expect(status(page)).toHaveText("All healthy.");
});

test("the other two scenarios break when their fault is thrown", async ({
  page,
}, info) => {
  await page.goto("./");
  for (const [tab, fault, shot] of [
    [/Cache stampede/, "Go viral", "8-stampede"],
    [/Zone blackout/, "Kill zone 1", "9-blackout"],
  ] as const) {
    await button(page, tab).click();
    await expect(status(page)).toHaveText("All healthy.");
    await button(page, fault).click();
    await fast(page);
    await expect(status(page)).toContainText(/failing|slow/i, { timeout: 30_000 });
    await page.screenshot({ path: `shots/${info.project.name}-${shot}.png` });
  }
});

test("every scenario says on screen what is simulated and unproven", async ({ page }) => {
  await page.goto("./");
  for (const id of SCENARIO_IDS) {
    await button(page, new RegExp(SCENARIOS[id].name)).click();
    const caveat = page.getByText("Simulation, invented prices.").locator("..");
    await expect(caveat).toBeVisible();
    await expect(caveat).toContainText(SCENARIOS[id].unproven);
  }
});

test("a copied link brings back the same run", async ({ page, context }) => {
  await page.goto("./");
  await fast(page);
  await expect(status(page)).toContainText("Requests are failing");
  await button(page, "Pause").click();
  await fix(page, "Load shedding").click();
  await button(page, "Copy link to this run").click();
  await expect(page).toHaveURL(/#v=1&/);

  const other = await context.newPage();
  await other.goto(page.url());
  await expect(fix(other, "Load shedding")).toHaveAttribute("aria-checked", "true");
  await expect(other.getByRole("region", { name: "Live readings" })).toHaveText(
    await page.getByRole("region", { name: "Live readings" }).innerText(),
    { useInnerText: true },
  );
});

test("a broken link says so and starts a fresh run", async ({ page }) => {
  await page.goto("./#v=1&s=nothing");
  await expect(page.getByRole("alert")).toContainText("could not be read");
  await expect(status(page)).toBeVisible();
});

test("a fix can be switched from the keyboard", async ({ page }) => {
  await page.goto("./");
  const budget = fix(page, "Retry budget");
  await budget.focus();
  await page.keyboard.press("Space");
  await expect(budget).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Enter");
  await expect(budget).toHaveAttribute("aria-checked", "false");
});

test("nothing scrolls sideways", async ({ page }) => {
  await page.goto("./");
  for (const tab of [/Retry storm/, /Cache stampede/, /Zone blackout/]) {
    await button(page, tab).click();
    for (const mode of ["Sandbox", "60-second challenge"]) {
      await button(page, mode).click();
      const spare = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(spare, `${tab} ${mode}`).toBeLessThanOrEqual(0);
    }
  }
});

test("no accessibility violations axe can find", async ({ page }) => {
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
  const scan = async () =>
    (await new AxeBuilder({ page }).withTags(tags).analyze()).violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
    );
  await page.goto("./");
  await fast(page);
  await expect(status(page)).toContainText("Requests are failing");
  await button(page, "Pause").click();
  await fix(page, "Circuit breaker").click();
  await page.getByText(/This happened for real/).click();
  expect(await scan()).toEqual([]);
  await button(page, "How it works").click();
  expect(await scan()).toEqual([]);
});

test("a real outage is told beside its scenario, with its source and what differs", async ({
  page,
}) => {
  await page.goto("./");
  for (const [tab, id] of [
    [/Retry storm/, "retry-storm"],
    [/Cache stampede/, "stampede"],
  ] as const) {
    await button(page, tab).click();
    const incident = INCIDENTS[id];
    await page.getByText(`This happened for real: ${incident?.title}`).click();
    await expect(page.getByText("Not the same:")).toBeVisible();
    await expect(page.getByRole("link", { name: incident?.source.name })).toHaveAttribute(
      "href",
      incident?.source.url ?? "",
    );
  }
  await button(page, /Zone blackout/).click();
  await expect(
    page.getByText("No real outage is on file for this scenario yet."),
  ).toBeVisible();
});

test("the look-back slider stays where it is while it is dragged", async ({ page }) => {
  await page.goto("./");
  await fast(page);
  await expect(status(page)).toHaveText("The fault is over. You're still down.", {
    timeout: 30_000,
  });
  await button(page, "Pause").click();
  const slider = page.getByRole("slider", { name: "Look back in time" });
  // Measured against the page, so that scrolling to reach it doesn't count.
  const box = () =>
    slider.evaluate((element) => {
      const { x, y, width } = element.getBoundingClientRect();
      return [x, y + window.scrollY, width].map(Math.round);
    });
  const end = Number(await slider.getAttribute("max"));
  const live = await box();
  const positions = [end - 1, 0, end];
  for (let at = end - 4; at > 0; at -= 4) positions.push(at);
  for (const at of positions) {
    await slider.fill(String(at));
    expect(await box(), `at sample ${at} of ${end}`).toEqual(live);
  }
});

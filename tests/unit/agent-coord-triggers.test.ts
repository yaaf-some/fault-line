import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(`.github/workflows/${file}`, "utf8");

describe("how the referee hears about pull requests", () => {
  const referee = read("agent-coord.yml");

  it("does not use a trigger GitHub blocks on public repositories", () => {
    expect(
      referee,
      "pull_request_target runs end in startup_failure here; follow ci with workflow_run",
    ).not.toMatch(/^ {2}pull_request_target:/m);
  });

  it("follows the ci workflow by its current name", () => {
    const name = read("ci.yml").match(/^name: (.+)$/m)?.[1];
    expect(referee).toContain(`  workflow_run:\n    workflows: [${name}]\n`);
  });
});

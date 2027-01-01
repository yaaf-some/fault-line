// Writes an Architecture Decision Record for the design on screen, with numbers measured
// against the same traffic and fault with no fixes.

import { Run, type Sample, served, TICKS_PER_SECOND } from "../engine/run";

const SPAN = 10;

export type Measured = {
  success: number;
  p99: number | null;
  queue: number;
  budget: number;
};

/** The last ten seconds of a run. */
export function measure(run: Run): Measured {
  const recent: Sample[] = run.samples.slice(-SPAN * 2);
  const total = (of: (s: Sample) => number) => recent.reduce((n, s) => n + of(s), 0);
  const sum = {
    ok: total((s) => s.ok),
    failed: total((s) => s.failed),
    offered: total((s) => s.offered),
  };
  const slowest = recent.flatMap((s) => (s.p99 === null ? [] : [s.p99]));
  return {
    success: served(sum),
    p99: slowest.length ? Math.max(...slowest) : null,
    queue: recent.reduce((n, s) => Math.max(n, s.queue), 0),
    budget: run.budgetLeft,
  };
}

/** The same seed, traffic and fault with nothing snapped in. */
export function baseline(run: Run): Run {
  const same = new Run(
    run.id,
    run.mode,
    run.seed,
    [...run.actions, ...run.pending].filter(
      (a) => a.type === "load" || (run.mode === "sandbox" && a.type === "fault"),
    ),
  );
  same.step(run.tick);
  return same;
}

const percent = (share: number) => `${Math.round(share * 100)}%`;
const millis = (value: number | null) =>
  value === null ? "no successful requests" : `${Math.round(value)} ms`;

export function record(run: Run): string {
  const { scenario, world } = run;
  const now = measure(run);
  const before = measure(baseline(run));
  const chosen = scenario.fixes.filter((fix) => world.fixes.has(fix.id));
  const faulted = run.samples.some((s) => s.fault);
  const seconds = Math.round(run.tick / TICKS_PER_SECOND);

  const decisions = chosen.map((fix) => {
    const value = fix.dial
      ? ` (${fix.dial.label.toLowerCase()}: ${world.dial(fix.id)}${/^(%|$)/.test(fix.dial.unit) ? "" : " "}${fix.dial.unit})`
      : "";
    return `- **${fix.name}**${value}. ${fix.does}`;
  });
  const tradeoffs = chosen.map((fix) => `- ${fix.name}: ${fix.costs}`);

  return [
    `# ADR: ${scenario.name.toLowerCase()} mitigation`,
    "",
    "## Status",
    "",
    "Proposed, from a Faultline simulation. The prices are invented.",
    scenario.unproven,
    "",
    "## Context",
    "",
    `Scenario ${scenario.number}, ${scenario.name}, at ${world.load} requests a second.`,
    faulted
      ? `Fault: ${scenario.fault.detail}`
      : "The fault has not been triggered in this run, so nothing below shows how the design takes it.",
    "",
    "## Decision",
    "",
    ...(decisions.length ? decisions : ["- No mitigation. Keep the design as it is."]),
    "",
    "## Consequences",
    "",
    `Measured over the last ${Math.min(SPAN, seconds)} s of a ${seconds} s run, beside the same traffic and fault with no fixes:`,
    "",
    "| Measure | This design | No fixes |",
    "| --- | --- | --- |",
    `| Requests served | ${percent(now.success)} | ${percent(before.success)} |`,
    `| p99 latency (successful) | ${millis(now.p99)} | ${millis(before.p99)} |`,
    `| Longest queue | ${now.queue} | ${before.queue} |`,
    `| Error budget left | ${percent(now.budget)} | ${percent(before.budget)} |`,
    `| Cost | $${run.cost}/hr | $${scenario.basePrice}/hr |`,
    "",
    "## Trade-offs and risks",
    "",
    ...(tradeoffs.length
      ? tradeoffs
      : ["- The failure mode shown by this scenario stays open."]),
    "",
  ].join("\n");
}

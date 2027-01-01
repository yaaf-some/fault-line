// A whole run in the address bar: scenario, mode, seed, how far it got, and every action.
// There is no server, so the link is the only copy. Anything that doesn't parse is refused.

import { type Action, ENGINE_VERSION, type Mode, TICKS_PER_SECOND } from "../engine/run";
import { SCENARIOS, type ScenarioId } from "../engine/scenarios";

export type Shared = {
  id: ScenarioId;
  mode: Mode;
  seed: number;
  tick: number;
  actions: Action[];
};

export type Decoded = { run: Shared } | { problem: "unreadable" | "old-engine" };

export const LONGEST = 600 * TICKS_PER_SECOND;
const MOST_ACTIONS = 300;

function encodeAction(action: Action): string {
  switch (action.type) {
    case "fault":
      return `${action.tick}.F.${action.on ? 1 : 0}`;
    case "fix":
      return `${action.tick}.X.${action.id}.${action.on ? 1 : 0}`;
    case "dial":
      return `${action.tick}.D.${action.id}.${action.value}`;
    case "load":
      return `${action.tick}.L.${action.value}`;
  }
}

export function encode(run: Shared): string {
  const params = new URLSearchParams({
    v: String(ENGINE_VERSION),
    s: run.id,
    m: run.mode,
    seed: String(run.seed),
    t: String(run.tick),
    a: run.actions.map(encodeAction).join("~"),
  });
  return params.toString();
}

const whole = (text: string | undefined, most: number): number | null => {
  if (!text || !/^\d{1,10}$/.test(text)) return null;
  const value = Number(text);
  return value <= most ? value : null;
};

function decodeAction(text: string, id: ScenarioId): Action | null {
  const [when, type, a, b] = text.split(".");
  const tick = whole(when, LONGEST);
  if (tick === null) return null;
  const scenario = SCENARIOS[id];
  const flag = (value: string | undefined) =>
    value === "1" ? true : value === "0" ? false : null;
  if (type === "F") {
    const on = flag(a);
    return on === null ? null : { tick, type: "fault", on };
  }
  if (type === "L") {
    const value = whole(a, scenario.load.max);
    return value === null || value < scenario.load.min
      ? null
      : { tick, type: "load", value };
  }
  const fix = scenario.fixes.find((candidate) => candidate.id === a);
  if (!fix) return null;
  if (type === "X") {
    const on = flag(b);
    return on === null ? null : { tick, type: "fix", id: fix.id, on };
  }
  if (type === "D" && fix.dial) {
    const value = whole(b, fix.dial.max);
    return value === null || value < fix.dial.min
      ? null
      : { tick, type: "dial", id: fix.id, value };
  }
  return null;
}

export function decode(hash: string): Decoded {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const version = whole(params.get("v") ?? undefined, 1000);
  if (version !== null && version !== ENGINE_VERSION) return { problem: "old-engine" };
  const id = params.get("s") as ScenarioId;
  const mode = params.get("m");
  const seed = whole(params.get("seed") ?? undefined, 4294967295);
  const tick = whole(params.get("t") ?? undefined, LONGEST);
  if (
    version === null ||
    !Object.hasOwn(SCENARIOS, id) ||
    (mode !== "sandbox" && mode !== "timed") ||
    seed === null ||
    tick === null
  ) {
    return { problem: "unreadable" };
  }
  const parts = (params.get("a") ?? "").split("~").filter(Boolean);
  if (parts.length > MOST_ACTIONS) return { problem: "unreadable" };
  const actions: Action[] = [];
  for (const part of parts) {
    const action = decodeAction(part, id);
    if (!action || action.tick < (actions.at(-1)?.tick ?? 0)) {
      return { problem: "unreadable" };
    }
    actions.push(action);
  }
  return { run: { id, mode, seed, tick, actions } };
}

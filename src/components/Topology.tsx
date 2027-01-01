// The blueprint: boxes and bus lines drawn in SVG from the engine's view of each node, and
// a canvas over it where particles show the traffic the engine counted since last frame.
// Served calls are dots, retries are squares and failures are crosses, so colour is never
// the only difference.

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Run } from "../engine/run";
import type { Health } from "../engine/world";

type Box = { x: number; y: number; w: number; h: number };
type Layout = { width: number; height: number; boxes: Map<string, Box>; tall: boolean };

const STATE: Record<Health, string> = {
  ok: "OK",
  warn: "STRAINED",
  bad: "FAILING",
  off: "DOWN",
};

function layout(run: Run, tall: boolean): Layout {
  const { nodes } = run.scenario;
  const cols = Math.max(...nodes.map((n) => n.col)) + 1;
  const boxes = new Map<string, Box>();
  if (tall) {
    // On a narrow screen the chain runs downwards; nodes side by side share a line.
    const [width, h, gap] = [360, 40, 12];
    for (const node of nodes) {
      const peers = nodes.filter((other) => other.col === node.col);
      const w = peers.length > 1 ? 168 : 280;
      const x = peers.length > 1 ? 4 + peers.indexOf(node) * 184 : 40;
      boxes.set(node.id, { x, y: 3 + node.col * (h + gap), w, h });
    }
    return { width, height: 6 + cols * h + (cols - 1) * gap, boxes, tall };
  }
  const [width, w, h] = [760, 116, 72];
  const gap = (width - 8 - cols * w) / (cols - 1);
  const split = nodes.some((n) => n.row !== 1);
  for (const node of nodes) {
    const y = split ? 4 + node.row * 66 : 10;
    boxes.set(node.id, { x: 4 + node.col * (w + gap), y, w, h });
  }
  return { width, height: split ? 212 : 92, boxes, tall };
}

const narrow = "(max-width: 899px)";
const still = "(prefers-reduced-motion: reduce)";

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
  );
}

function ends(plan: Layout, from: string, to: string) {
  const a = plan.boxes.get(from) as Box;
  const b = plan.boxes.get(to) as Box;
  if (plan.tall) {
    const shared = Math.max(a.x, b.x) + Math.min(a.x + a.w, b.x + b.w);
    const x = shared / 2;
    return { x1: x, y1: a.y + a.h, x2: x, y2: b.y };
  }
  return { x1: a.x + a.w, y1: a.y + a.h / 2, x2: b.x, y2: b.y + b.h / 2 };
}

type TopologyProps = { run: Run; playing: boolean; past: boolean };

export function Topology({ run, playing, past }: TopologyProps) {
  const tall = useMedia(narrow);
  const calm = useMedia(still);
  const plan = layout(run, tall);
  const views = run.world.nodes();
  const names = new Map(run.scenario.nodes.map((n) => [n.id, n.name]));

  return (
    <section aria-label="System diagram" className={past ? "topology past" : "topology"}>
      {past && <p className="now">The diagram shows the system as it is now.</p>}
      <div className="stage">
        <svg viewBox={`0 0 ${plan.width} ${plan.height}`} aria-hidden="true">
          {run.scenario.edges.map(([from, to]) => (
            <line key={`${from}>${to}`} {...ends(plan, from, to)} className="bus" />
          ))}
          {views.map((view) => {
            const box = plan.boxes.get(view.id) as Box;
            const queued = Math.min(1, view.queue / 200);
            return (
              <g key={view.id} className={`node node-${view.health}`}>
                <rect {...{ x: box.x, y: box.y, width: box.w, height: box.h }} rx={5} />
                <circle cx={box.x + 13} cy={box.y + 11} r={6} className="bezel" />
                <circle cx={box.x + 13} cy={box.y + 11} r={3.5} className="led" />
                <text x={box.x + 25} y={box.y + 15} className="name">
                  {names.get(view.id)}
                </text>
                <text x={box.x + 7} y={box.y + 28} className="note">
                  {view.note}
                </text>
                {view.health !== "ok" && (
                  <text
                    x={plan.tall ? box.x + box.w - 7 : box.x + 7}
                    y={box.y + (plan.tall ? 15 : 56)}
                    textAnchor={plan.tall ? "end" : "start"}
                    className="state"
                  >
                    {STATE[view.health]}
                  </text>
                )}
                {view.queue > 0 && (
                  <text
                    x={plan.tall ? box.x + box.w - 7 : box.x + 7}
                    y={box.y + (plan.tall ? 28 : 42)}
                    textAnchor={plan.tall ? "end" : "start"}
                    className="note"
                  >
                    {view.queue} waiting
                  </text>
                )}
                <rect
                  x={box.x + 7}
                  y={box.y + box.h - 5}
                  width={box.w - 14}
                  height={3}
                  className="track"
                />
                <rect
                  x={box.x + 7}
                  y={box.y + box.h - 5}
                  width={(box.w - 14) * Math.min(1, Math.max(view.load, queued))}
                  height={3}
                  className="meter"
                />
              </g>
            );
          })}
        </svg>
        {!calm && <Particles run={run} plan={plan} playing={playing} />}
      </div>
      {!calm && (
        <p className="flows" aria-hidden="true">
          <span className="flow-ok">● call</span>
          <span className="flow-retry">■ retry</span>
          <span className="flow-fail">✕ failed</span>
        </p>
      )}
      <ul className="sr-only">
        {views.map((view) => (
          <li key={view.id}>
            {names.get(view.id)}: {STATE[view.health]}, {view.note}, {view.queue} waiting
          </li>
        ))}
      </ul>
    </section>
  );
}

type Kind = "ok" | "retry" | "fail";
type Dot = { from: string; to: string; kind: Kind; age: number; lane: number };

const REQUESTS_PER_DOT = 5;
const TRAVEL = 700;
// Past this many on one line, more dots only turn into a block of colour.
const MOST: Record<Kind, number> = { ok: 9, retry: 9, fail: 7 };
const COLOR: Record<Kind, string> = { ok: "#0f8a43", retry: "#b26a00", fail: "#c81e1e" };

function Particles({ run, plan, playing }: { run: Run; plan: Layout; playing: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ run, plan, playing });
  live.current = { run, plan, playing };

  useEffect(() => {
    const element = canvas.current as HTMLCanvasElement;
    const pen = element.getContext("2d") as CanvasRenderingContext2D;
    let dots: Dot[] = [];
    let owner = live.current.run;
    const owed = new Map<string, number>();
    let frame = 0;
    let last = performance.now();
    let lane = 0;

    const draw = (now: number) => {
      const { run, plan, playing } = live.current;
      const passed = playing ? Math.min(50, now - last) : 0;
      last = now;
      if (run !== owner) {
        owner = run;
        dots = [];
        run.world.takeFlows();
      }
      const views = run.world.nodes();
      const zones = views.filter((v) => v.id.startsWith("az"));
      // Only failed requests may touch a zone that is down.
      const up = zones.filter((v) => v.health !== "off");

      for (const [key, flow] of run.world.takeFlows()) {
        const [a = "", b = ""] = key.split(">");
        for (const kind of ["ok", "retry", "fail"] as const) {
          const name = `${key}:${kind}`;
          let due = (owed.get(name) ?? 0) + flow[kind] / REQUESTS_PER_DOT;
          while (due >= 1) {
            due -= 1;
            lane += 1;
            const dead =
              kind === "fail" ? zones.find((v) => v.health === "off") : undefined;
            const zone = dead?.id ?? up[lane % Math.max(1, up.length)]?.id ?? "az2";
            const from = a === "workers" ? zone : a;
            const to = b === "workers" ? zone : b;
            const alike = dots.filter(
              (d) => d.from === from && d.to === to && d.kind === kind,
            ).length;
            // A negative age is a dot that has not left yet, so they don't move in rows.
            const age = -Math.random() * TRAVEL * 0.6;
            if (alike < MOST[kind]) dots.push({ from, to, kind, age, lane: lane % 7 });
          }
          owed.set(name, due);
        }
      }

      const box = element.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const [wide, high] = [box.width, box.height].map((v) => Math.round(v * ratio));
      if (element.width !== wide || element.height !== high) {
        element.width = wide as number;
        element.height = high as number;
      }
      const scale = element.width / plan.width;
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      pen.clearRect(0, 0, plan.width, plan.height);

      // Dots already on their way when a zone died go with it.
      const dead = new Set(zones.filter((v) => v.health === "off").map((v) => v.id));
      dots = dots.filter((dot) => {
        if (dot.kind !== "fail" && (dead.has(dot.from) || dead.has(dot.to))) return false;
        dot.age += passed;
        const done = dot.age / TRAVEL;
        if (done >= 1 || !plan.boxes.has(dot.from) || !plan.boxes.has(dot.to))
          return false;
        const line = ends(plan, dot.from, dot.to);
        if (done < 0) return true;
        // Failures turn back part of the way along and drift off the line.
        const along = dot.kind === "fail" ? Math.min(done, 0.6) : done;
        const drift =
          (dot.lane - 3) * 2.4 + (dot.kind === "fail" ? (done - along) * 45 : 0);
        const x = line.x1 + (line.x2 - line.x1) * along + (plan.tall ? drift * 5 : 0);
        const y = line.y1 + (line.y2 - line.y1) * along + (plan.tall ? 0 : drift);
        pen.fillStyle = pen.strokeStyle = COLOR[dot.kind];
        pen.globalAlpha = dot.kind === "fail" ? 1 - done * 0.6 : 1;
        if (dot.kind === "ok") {
          pen.beginPath();
          pen.arc(x, y, 2.6, 0, 7);
          pen.fill();
        } else if (dot.kind === "retry") {
          pen.fillRect(x - 2.6, y - 2.6, 5.2, 5.2);
        } else {
          pen.lineWidth = 1.6;
          pen.beginPath();
          pen.moveTo(x - 3, y - 3);
          pen.lineTo(x + 3, y + 3);
          pen.moveTo(x + 3, y - 3);
          pen.lineTo(x - 3, y + 3);
          pen.stroke();
        }
        return true;
      });
      pen.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={canvas} />;
}

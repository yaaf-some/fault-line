// The recessed display: four readouts and a strip chart of requests served and latency.

import type { Run, Sample } from "../engine/run";

const W = 600;
const H = 150;
const WINDOW = 120; // samples, one minute

type Props = { run: Run; ghost: Run | null; cursor: number | null };

const share = (s: Sample) => (s.offered ? Math.min(1, s.ok / s.offered) : 1);

export function Screen({ run, ghost, cursor }: Props) {
  const last = run.samples.length - 1;
  const at = cursor === null ? last : Math.min(cursor, last);
  const sample = run.samples[at];
  const first = Math.max(0, Math.min(at, last - WINDOW + 1));
  const shown = run.samples.slice(first, first + WINDOW);
  const { targets } = run.scenario;
  const served = sample ? share(sample) : 1;
  const budget = sample ? Math.max(0, 1 - sample.failedTotal / targets.budget) : 1;
  const p99 = sample?.p99 ?? null;

  return (
    <section aria-label="Live readings" className="screen">
      <dl className="readouts">
        <Readout
          name="p99 latency"
          value={p99 === null ? "n/a" : Math.round(p99).toString()}
          unit={p99 === null ? "" : "ms"}
          tone={p99 === null ? (sample ? "bad" : "ok") : p99 < targets.p99 ? "ok" : "bad"}
          target={sample && p99 === null ? "none served" : `under ${targets.p99}`}
        />
        <Readout
          name="Served"
          value={Math.round(served * 100).toString()}
          unit="%"
          tone={served >= 0.95 ? "ok" : served >= 0.6 ? "warn" : "bad"}
          target={sample ? `${Math.round(sample.ok)} req/s` : "waiting"}
        />
        <Readout
          name="Error budget"
          value={Math.round(budget * 100).toString()}
          unit="%"
          tone={budget > 0.4 ? "ok" : budget > 0 ? "warn" : "bad"}
          target="left"
        />
        <Readout
          name="Cost"
          value={`$${run.cost}`}
          unit="/hr"
          tone={run.cost <= targets.cost ? "ok" : "bad"}
          target={`cap $${targets.cost}`}
        />
      </dl>
      <Chart
        shown={shown}
        ghost={ghost?.samples.slice(first, first + WINDOW)}
        cursor={cursor === null ? null : at - first}
      />
      <p className="legend" aria-hidden="true">
        <span className="key key-served">served</span>
        <span className="key key-latency">p99</span>
        <span className="key key-fault">fault</span>
        {ghost && <span className="key key-ghost">served with no fixes</span>}
      </p>
    </section>
  );
}

function Readout(props: {
  name: string;
  value: string;
  unit: string;
  target: string;
  tone: "ok" | "warn" | "bad";
}) {
  const word = { ok: "within target", warn: "degraded", bad: "failing" }[props.tone];
  return (
    <div className={`readout tone-${props.tone}`}>
      <dt>{props.name}</dt>
      <dd>
        <span className="value">{props.value}</span>
        <span className="unit">{props.unit}</span>
        <span className="sr-only">, {word}</span>
      </dd>
      <dd className="target">{props.target}</dd>
    </div>
  );
}

function path(values: (number | null)[]): string {
  let d = "";
  let pen = false;
  values.forEach((v, i) => {
    if (v === null) {
      pen = false;
      return;
    }
    const x = (i / (WINDOW - 1)) * W;
    const y = H - 4 - v * (H - 8);
    d += `${pen ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
    pen = true;
  });
  return d;
}

// Latency on a square-root scale, so that both 100 ms and 2 s can be read.
const latency = (s: Sample) =>
  s.p99 === null ? null : Math.min(1, Math.sqrt(s.p99 / 2000));

function Chart(props: { shown: Sample[]; ghost?: Sample[]; cursor: number | null }) {
  const { shown, ghost, cursor } = props;
  const step = W / (WINDOW - 1);
  const latest = shown.at(-1);
  const summary = latest
    ? `Chart of the last ${Math.round(shown.length / 2)} seconds. Now ${Math.round(share(latest) * 100)}% of requests are served.`
    : "Chart, no data yet.";
  return (
    <svg
      className="chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={summary}
      preserveAspectRatio="none"
    >
      {shown.map((s, i) =>
        s.fault ? (
          <rect
            key={s.second}
            x={(i - 0.5) * step}
            y={0}
            width={step + 0.5}
            height={H}
            className="band"
          />
        ) : null,
      )}
      {[0.25, 0.5, 0.75].map((g) => (
        <line key={g} x1={0} x2={W} y1={H * g} y2={H * g} className="grid-line" />
      ))}
      {ghost && <path d={path(ghost.map(share))} className="line-ghost" />}
      <path d={path(shown.map(latency))} className="line-latency" />
      <path d={path(shown.map(share))} className="line-served" />
      {cursor !== null && (
        <line x1={cursor * step} x2={cursor * step} y1={0} y2={H} className="cursor" />
      )}
    </svg>
  );
}

// Drives a Run from the browser's frame clock and tells React when there is something new.
// The engine never sees real time: this only decides how many 100 ms ticks to take.

import { useCallback, useEffect, useRef, useState } from "react";
import { baseline } from "../adr/generate";
import { type Change, Run } from "../engine/run";
import { LONGEST, type Shared } from "../utils/share";

export type Speed = 1 | 2 | 4;

export function useRun(first: () => { run: Run; playing: boolean }) {
  const [initial] = useState(first);
  const run = useRef(initial.run);
  const ghost = useRef<Run | null>(null);
  const [playing, setPlaying] = useState(initial.playing);
  const [speed, setSpeed] = useState<Speed>(1);
  const [compare, setCompare] = useState(false);
  const [, setVersion] = useState(0);
  const redraw = useCallback(() => setVersion((n) => n + 1), []);

  const finished = run.current.over || run.current.tick >= LONGEST;

  useEffect(() => {
    if (!playing || finished) return;
    let frame = 0;
    let last = performance.now();
    let owed = 0;
    const loop = (now: number) => {
      // A hidden tab must not come back to minutes of simulation to catch up on.
      owed += Math.min(250, now - last) * speed;
      last = now;
      const ticks = Math.min(Math.floor(owed / 100), LONGEST - run.current.tick);
      if (ticks > 0) {
        owed -= ticks * 100;
        const before = run.current.samples.length;
        run.current.step(ticks);
        if (run.current.samples.length !== before || run.current.over) redraw();
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, finished, redraw]);

  const act = useCallback(
    (change: Change) => {
      run.current.act(change);
      // The comparison run repeats the traffic and the fault, never the fixes.
      if (change.type === "fault" || change.type === "load") ghost.current = null;
      redraw();
    },
    [redraw],
  );

  const replace = useCallback(
    (next: Run, play: boolean) => {
      run.current = next;
      ghost.current = null;
      setPlaying(play);
      redraw();
    },
    [redraw],
  );

  if (compare) {
    if (!ghost.current || ghost.current.id !== run.current.id) {
      ghost.current = baseline(run.current);
    } else {
      ghost.current.step(Math.max(0, run.current.tick - ghost.current.tick));
    }
  } else ghost.current = null;

  return {
    run: run.current,
    ghost: ghost.current,
    finished,
    playing: playing && !finished,
    setPlaying,
    speed,
    setSpeed,
    compare,
    setCompare,
    act,
    replace,
  };
}

/** Builds a run from a shared link and plays it forward to where the sharer was. */
export function restore(shared: Shared): Run {
  const run = new Run(shared.id, shared.mode, shared.seed, shared.actions);
  run.step(shared.tick);
  run.due();
  return run;
}

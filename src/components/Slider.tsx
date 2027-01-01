// A slider with a number box beside it. The value is sent when the visitor lets go, so a
// drag is one action in the run and in its shared link, not one per pixel.

import { useEffect, useId, useState } from "react";
import type { Dial } from "../engine/scenarios";

type Props = {
  dial: Dial;
  value: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
};

export function Slider({ dial, value, disabled, onCommit }: Props) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    const typed = Math.round(Number(draft));
    if (draft.trim() === "" || !Number.isFinite(typed)) return setDraft(String(value));
    const next = Math.min(dial.max, Math.max(dial.min, typed));
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <div className="slider">
      <label htmlFor={id}>
        {dial.label}
        {dial.unit && <span className="muted"> ({dial.unit})</span>}
      </label>
      <input
        type="range"
        aria-label={`${dial.label} slider`}
        min={dial.min}
        max={dial.max}
        step={dial.step}
        value={Number(draft) || dial.min}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={dial.min}
        max={dial.max}
        value={draft}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && commit()}
        onBlur={commit}
      />
    </div>
  );
}

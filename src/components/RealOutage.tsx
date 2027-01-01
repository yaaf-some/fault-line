import type { Incident } from "../incidents";

export function RealOutage({ incident }: { incident: Incident | undefined }) {
  if (!incident) {
    return <p className="outage">No real outage is on file for this scenario yet.</p>;
  }
  return (
    <details className="outage">
      <summary>This happened for real: {incident.title}</summary>
      <p>{incident.happened}</p>
      <p>
        <strong>Same here:</strong> {incident.same}
      </p>
      <p>
        <strong>Not the same:</strong> {incident.differs}
      </p>
      <p>
        <a href={incident.source.url}>{incident.source.name}</a>
      </p>
    </details>
  );
}

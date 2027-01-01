// Real outages shaped like a scenario, retold from the companies' own reports, each with
// what the model shares with it and where it differs.

import type { ScenarioId } from "./engine/scenarios";

export type Incident = {
  title: string;
  happened: string;
  same: string;
  differs: string;
  source: { name: string; url: string };
};

/** A scenario with no entry has no report on file, and the page says so. */
export const INCIDENTS: Partial<Record<ScenarioId, Incident>> = {
  "retry-storm": {
    title: "AWS, October 2025",
    happened:
      "In AWS's US East region, a DNS fault took the DynamoDB database offline. After it was fixed, the system that looks after EC2's servers tried to renew its hold on all of them. Renewals timed out and queued again, and it made no progress until engineers slowed new work and restarted hosts.",
    same:
      "Work that times out and queues again can keep a system stuck after the first fault is fixed.",
    differs:
      "The model is one service calling another, with invented numbers. It has none of AWS's DNS or server renewals.",
    source: {
      name: "AWS's summary of the event",
      url: "https://aws.amazon.com/message/101925",
    },
  },
  stampede: {
    title: "Slack, February 2022",
    happened:
      "An upgrade replaced some of Slack's cache servers with empty ones at a busy time. Each miss sent a heavy query to every database shard, the queries timed out, and the cache could not refill. Engineers limited how fast apps could start, fixed the query, and raised the limit again in small steps.",
    same:
      "A database too busy to answer cannot refill the cache that would have spared it.",
    differs:
      "Here a traffic spike empties the caches, not an upgrade. How the database slows is a formula, not Slack's measurements.",
    source: {
      name: "Slack's engineering write-up",
      url: "https://slack.engineering/slacks-incident-on-2-22-22/",
    },
  },
};

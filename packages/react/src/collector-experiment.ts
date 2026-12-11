import type { UbiEvent } from "./collector-internals.js";
import type { EventQueue } from "./collector-queue.js";

/**
 * The A/B test of the page, such as `{ name: "algolia-ab", arm: "relevan" }`.
 * Each is 1 to 64 characters. In a test against another search engine, the
 * page of the other arm tags its events too, and they go with no `queryId`.
 */
export interface RelevanExperiment {
  name: string;
  arm: string;
}

/** The collector option that tags every event with an experiment. */
export interface ExperimentOption {
  /** Tags every event as `event_attributes.relevan.experiment`. */
  experiment?: RelevanExperiment;
}

/** The queue, tagging each event with the experiment when there is one. */
export function withExperiment(queue: EventQueue, experiment?: RelevanExperiment): EventQueue {
  if (experiment === undefined) {
    return queue;
  }
  const { name, arm } = experiment;
  const tag = (event: UbiEvent): UbiEvent => ({
    ...event,
    event_attributes: {
      ...event.event_attributes,
      relevan: { ...event.event_attributes.relevan, experiment: { name, arm } },
    },
  });
  return {
    ...queue,
    enqueue: (event) => {
      queue.enqueue(tag(event));
    },
  };
}

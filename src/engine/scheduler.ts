// Event queue. Time is a whole number of microseconds; events due at the same time run
// in the order they were scheduled, so a run never depends on anything but its inputs.

type Event = { at: number; order: number; run: () => void };

export const MS = 1000;
export const SECOND = 1_000_000;

export class Scheduler {
  now = 0;
  private order = 0;
  private heap: Event[] = [];

  after(delay: number, run: () => void): void {
    const event = { at: this.now + Math.max(0, Math.round(delay)), order: 0, run };
    event.order = this.order++;
    const heap = this.heap;
    let i = heap.push(event) - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const above = heap[parent] as Event;
      if (before(above, event)) break;
      heap[i] = above;
      i = parent;
    }
    heap[i] = event;
  }

  /** Runs everything due up to and including `until`. */
  advance(until: number): void {
    for (;;) {
      const next = this.heap[0];
      if (!next || next.at > until) break;
      this.pop();
      this.now = next.at;
      next.run();
    }
    this.now = until;
  }

  private pop(): void {
    const heap = this.heap;
    const last = heap.pop() as Event;
    if (heap.length === 0) return;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= heap.length) break;
      const right = child + 1;
      if (right < heap.length && before(heap[right] as Event, heap[child] as Event)) {
        child = right;
      }
      const smallest = heap[child] as Event;
      if (before(last, smallest)) break;
      heap[i] = smallest;
      i = child;
    }
    heap[i] = last;
  }
}

function before(a: Event, b: Event): boolean {
  return a.at < b.at || (a.at === b.at && a.order < b.order);
}

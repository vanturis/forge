import type { SessionEvent } from "@forge/protocol";

/**
 * A result over the events of a session that is kept between calls: new events at the end cost only their own
 * work instead of a pass over the whole history. An older page in front or a reloaded history starts over.
 */
export class EventFold<S> {
  private state: S;
  private count = 0;
  private firstSeq: number | null = null;
  private lastSeq: number | null = null;

  constructor(
    private readonly init: () => S,
    private readonly add: (state: S, ev: SessionEvent) => void,
  ) {
    this.state = init();
  }

  /** The state is the same object every time; callers that hand it on copy what they need. */
  over(events: readonly SessionEvent[]): S {
    const goesOn = this.count > 0 && events.length >= this.count && events[0]?.seq === this.firstSeq && events[this.count - 1]?.seq === this.lastSeq;
    if (!goesOn) {
      this.state = this.init();
      this.count = 0;
    }
    for (let i = this.count; i < events.length; i++) this.add(this.state, events[i]!);
    this.count = events.length;
    this.firstSeq = events[0]?.seq ?? null;
    this.lastSeq = events.at(-1)?.seq ?? null;
    return this.state;
  }
}

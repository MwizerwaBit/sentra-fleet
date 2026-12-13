/** Rate limit inside one process (Node server, tests). Sliding one-minute window per name. */
import type { RateGate } from "../../ports";

export class MemoryRateGate implements RateGate {
  private hits = new Map<string, number[]>();
  constructor(private now: () => number = Date.now) {}
  async take(name: string, perMinute: number) {
    const t = this.now();
    const list = (this.hits.get(name) ?? []).filter((x) => t - x < 60_000);
    if (list.length >= perMinute || (list.length && t - list[list.length - 1] < 1000)) { this.hits.set(name, list); return false; }
    list.push(t);
    this.hits.set(name, list);
    return true;
  }
}

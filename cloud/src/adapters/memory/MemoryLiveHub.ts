/**
 * LiveHub for a single Node.js process (VPS without Durable Objects) and for tests.
 * Same behaviour as the Durable Objects: token check, duplicates, commands, buffered DB writes.
 */
import { Command, DEFAULT_CONFIG, DeviceConfig, IngestBatch } from "@sentra/protocol";
import type { IngestOutcome, LiveHub, LiveSummary, TelemetryStore, EventRow, TelemetryRow } from "../../ports";
import { batchKey, batchToRows, clockOffset, summarize, type IngestMeta } from "../../domain/ingest";
import { safeEqual } from "../../domain/crypto";

interface Dev { tokenHash?: string; config: DeviceConfig; cmds: Command[]; recent: string[]; summary: LiveSummary | null; clocks: Record<number, number> }

export class MemoryLiveHub implements LiveHub {
  private devs = new Map<string, Dev>();
  private recs: TelemetryRow[] = [];
  private evs: EventRow[] = [];
  listeners = new Set<(s: LiveSummary) => void>();

  constructor(private store?: TelemetryStore) {}

  private d(dev: string): Dev {
    let x = this.devs.get(dev);
    if (!x) { x = { config: DEFAULT_CONFIG, cmds: [], recent: [], summary: null, clocks: {} }; this.devs.set(dev, x); }
    return x;
  }

  async ingest(batch: IngestBatch, tokenHash: string, meta: IngestMeta = {}): Promise<IngestOutcome> {
    const d = this.d(batch.dev);
    if (!d.tokenHash || !safeEqual(d.tokenHash, tokenHash)) return { status: "unauthorized" };
    const key = batchKey(batch);
    if (d.recent.includes(key)) return { status: "duplicate", cfgv: d.config.cfgv, cmd: [] };
    d.recent = [...d.recent.slice(-63), key];
    const now = Date.now();
    const found = clockOffset(batch, Math.floor(now / 1000), meta);
    if (found !== null) d.clocks[batch.boot] = found;
    if (meta.boot !== undefined && meta.uptime !== undefined && d.clocks[meta.boot] === undefined) d.clocks[meta.boot] = Math.floor(now / 1000) - meta.uptime;
    const { records, events } = batchToRows(batch, new Date(now), d.clocks[batch.boot] ?? null);
    this.recs.push(...records);
    this.evs.push(...events);
    d.summary = summarize(batch, records, d.summary, now);
    for (const l of this.listeners) l(d.summary);
    const cmd = d.cmds; d.cmds = [];
    return { status: "ok", cfgv: d.config.cfgv, cmd };
  }

  async deviceConfig(dev: string, tokenHash: string) {
    const d = this.d(dev);
    return d.tokenHash && safeEqual(d.tokenHash, tokenHash) ? d.config : null;
  }

  async provision(dev: string, p: { tokenHash?: string | null; config?: DeviceConfig }) {
    const d = this.d(dev);
    if (p.tokenHash !== undefined) d.tokenHash = p.tokenHash ?? undefined;
    if (p.config) d.config = p.config;
  }

  async queueCommand(dev: string, cmd: Command) { this.d(dev).cmds.push(cmd); }

  async fleetSnapshot() {
    return [...this.devs.values()].map((d) => d.summary).filter((s): s is LiveSummary => !!s);
  }

  /** Write buffered rows (call on a timer). */
  async unsaved(dev: string): Promise<{ records: TelemetryRow[]; events: EventRow[] }> {
    return { records: this.recs.filter((r) => r.dev === dev), events: this.evs.filter((e) => e.dev === dev) };
  }

  async flush() {
    if (!this.store || (!this.recs.length && !this.evs.length)) return;
    const r = this.recs.splice(0), e = this.evs.splice(0);
    try {
      await this.store.insertRecords(r);
      await this.store.insertEvents(e);
      for (const d of this.devs.values()) if (d.summary) await this.store.saveLastState(d.summary.dev, d.summary);
    } catch (err) {
      this.recs.unshift(...r); this.evs.unshift(...e);
      throw err;
    }
  }
}

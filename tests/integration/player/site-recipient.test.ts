import { afterEach, expect, it, vi } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { allocatePlayerDraft, type PlayerControls } from "@scenurgy/player-sdk";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite, stockSite } from "../../../apps/client/composition/site-installation";
import * as compute from "../../../apps/client/compute/compute-browser";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { openSiteView } from "../../../apps/client/rendering/site";
import { transport } from "../assets/site-transport";

// Stop exactly at the draw boundary. The UI still has to admit the original
// wire, publish, read back and transfer real geometry before reaching here.
vi.mock("../../../apps/client/rendering/site", () => ({ openSiteView: vi.fn() }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const address = "11837199-8213-45c4-bf04-58e17b7f69ca";
const seed = parseWorldSeed(58241);
const sketch = {
  size: 12,
  cellSize: 3,
  style: { period: 0.4, richness: 0.6, hue: 80 },
  relief: 0,
  vegetation: 0,
  lakes: 0,
  rivers: 0,
  links: [],
  items: [{ id: "residence", form: "shelter", floors: 2, pin: [6, 6] }],
};

/** @param stock - Exercise the actual shipped historical recipient, not a kit override.
 * @param blocked - Forbid the requested centre through an ordinary map constraint.
 * @returns Issued bytes and the real host ports, with only Worker scheduling kept local. */
async function launch(stock: boolean, blocked = false) {
  const catalog = (await (stock ? stockSite() : bundledSite())).metadata.lock;
  const { capability, genesis } = await resolvePlayerCatalog(
    catalog,
    allocatePlayerDraft(seed, address),
  );
  const samples = blocked ? [{ at: [6, 6], layer: "exclude", value: 1 }] : [];
  const fields = new Map([["sketch", JSON.stringify({ ...sketch, samples })]]);
  const draft = await capability.author(seed, address, fields);
  // Whitespace is semantically irrelevant, but must reach admission unmodified.
  const request = await capability.review(draft, "\n" + draft.command + " ");
  const log = new Telemetry("test.site.recipient", false);
  const worker = transport(log);
  const admissions = vi.spyOn(worker.pool, "submitDeferred");
  const dedicated = vi.spyOn(compute, "createBrowserComputePool");
  const shared = vi.spyOn(compute, "acquireBrowserCompute");
  /** @param receiver - Local Worker transport for either entry path. Real shared
   * ownership under pressure is tested independently by the mixed Site/terrain probe. */
  const bind = (receiver: ReturnType<typeof transport>) => {
    if (stock) dedicated.mockReturnValueOnce(receiver.pool);
    else
      shared.mockReturnValueOnce({
        port: receiver.pool,
        release: () => {
          receiver.pool.dispose();
        },
      });
  };
  bind(worker);
  const handle = vi.spyOn(InstalledLayoutRegistry.prototype, "handle");
  const spans = vi.spyOn(log, "observe");
  const trace = vi.fn<NonNullable<PlayerControls["trace"]>>();
  const inspect = vi.fn<NonNullable<PlayerControls["inspect"]>>();
  // No DOM methods are granted before the renderer claims the lease.
  const controls: PlayerControls = {
    trace,
    inspect,
    status: vi.fn<() => HTMLElement>()(),
    canvas: vi.fn<() => HTMLCanvasElement>()(),
    step: vi.fn<() => HTMLButtonElement>()(),
  };
  const stop = new AbortController();
  const fresh = () => capability.open({ kind: "fresh", request }, controls, log, stop.signal);
  const journal = () => {
    const call = handle.mock.calls[0];
    if (!call || !request.ir) throw Error("No reviewed delivery");
    expect(call[1]).toBe(request.command);
    expect(call[2]).toBe(stop.signal);
    expect(call[0].head().catalog).toBe(catalog);
    return { world: call[0], id: request.ir.commandId };
  };
  return {
    fresh,
    journal,
    stop,
    worker,
    admissions,
    bind,
    log,
    handle,
    spans,
    trace,
    inspect,
    controls,
    capability,
    genesis,
    request,
  };
}

it.each([false, true])(
  "issues once and never reopens a writer during recovery (stock: %s)",
  async (stock) => {
    const host = await launch(stock);
    const boundary = Error("Reached draw boundary");
    const view = vi.mocked(openSiteView).mockRejectedValue(boundary);
    try {
      await expect(host.fresh()).rejects.toBe(boundary);
      const { world, id } = host.journal();
      expect(world.head().revision).toBe(1);
      expect(world.outcome(id)?.hash).toBe(host.request.hash);
      expect(host.spans.mock.calls.map(([name]) => name)).toContain("generation.layout.dispatch");
      expect(host.trace.mock.calls.map(([e]) => e)).toContainEqual(
        expect.objectContaining({ phase: "verification", outcome: "verified" }),
      );
      expect(host.inspect).toHaveBeenCalledTimes(1);
      expect(host.inspect.mock.calls[0]?.[0].expanded).toBeDefined();
      expect(host.worker.detached()).toBe(true);
      expect(host.worker.packets.some((bytes) => bytes > 0)).toBe(true);
      const credits = host.admissions.mock.calls.map(([job]) => [job.key, job.reserveBytes]);
      if (stock) expect(credits).toEqual([]);
      else {
        expect(credits).toContainEqual(["site.plan", 4 * 1024 * 1024]);
        expect(credits).toContainEqual(["site.geometry", 8 * 1024 * 1024]);
      }
      const first = view.mock.calls[0];
      expect(first?.[1].owners.map(({ id }) => id)).toEqual(["residence"]);
      expect(first?.[2]?.frontier?.catalog).toBe(host.genesis.catalog);

      host.trace.mockClear();
      const cold = WorldJournal.recover(
        host.genesis,
        structuredClone(world.captureRootCheckpoint()),
      );
      const before = cold.read();
      const restored = transport(host.log);
      host.bind(restored);
      await expect(
        host.capability.open(
          { kind: "restored", journal: cold },
          host.controls,
          host.log,
          host.stop.signal,
        ),
      ).rejects.toBe(boundary);
      expect(host.handle).toHaveBeenCalledTimes(1);
      expect(host.trace).not.toHaveBeenCalled();
      expect(host.inspect.mock.calls[1]?.[0].partial).toBe(true);
      expect(cold.read()).toBe(before);
      expect(cold.head()).toEqual(world.head());
      expect(view.mock.calls[1]?.[2]?.plan).toEqual(first?.[2]?.plan);
      expect(restored.detached()).toBe(true);
      expect(restored.packets.some((bytes) => bytes > 0)).toBe(true);
    } finally {
      await host.log.shutdown();
    }
  },
);

it("keeps the worker's placement diagnostic without publishing an excluded centre", async () => {
  const host = await launch(true, true);
  try {
    await expect(host.fresh()).rejects.toThrow(
      /Last placement check: Contradictory spatial bounds/u,
    );
    const { world, id } = host.journal();
    expect(world.head().revision).toBe(0);
    expect(world.outcome(id)).toBeUndefined();
    expect(host.inspect).not.toHaveBeenCalled();
    expect(openSiteView).not.toHaveBeenCalled();
  } finally {
    await host.log.shutdown();
  }
});

it("retires a transferred placement that arrives after session cancellation", async () => {
  const host = await launch(false);
  try {
    const delayed = host.worker.holdNext();
    const pending = host.fresh();
    const release = await delayed;
    const { world, id } = host.journal();
    host.stop.abort();
    release();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(world.head().revision).toBe(0);
    expect(world.outcome(id)).toBeUndefined();
    expect(host.inspect).not.toHaveBeenCalled();
    expect(openSiteView).not.toHaveBeenCalled();
  } finally {
    await host.log.shutdown();
  }
});

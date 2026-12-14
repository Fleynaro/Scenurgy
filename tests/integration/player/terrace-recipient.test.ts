import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { PlayerControls } from "@scenurgy/player-sdk";
import settlement from "@scenurgy/settlement-pack/manifest";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { afterEach, expect, it, vi } from "vitest";
import * as contacts from "../../../apps/client/player/capabilities/terrace-contacts";
import * as display from "../../../apps/client/player/capabilities/terrace-projection";
import { terrace } from "../../../apps/client/player/capabilities/terrace.player";

vi.mock("../../../apps/client/composition/installed", () => {
  throw Error("A single recipient must not request the aggregate host");
});
vi.mock("../../../apps/client/rendering/static-surfaces", () => ({
  openStaticSurfaceView: vi.fn(),
}));
afterEach(() => {
  vi.restoreAllMocks();
});

async function session() {
  const fields = new Map(terrace.parameters.map((p) => [p.id, p.initial]));
  fields.set("terrace-access", "Upper floor (+1.75 m)").set("terrace-length", "4");
  const draft = await terrace.author("42769", "eebc8b18-dee0-4321-9861-57d199fd5c1d", fields);
  const request = await terrace.review(draft, "\n" + draft.command + " ");
  if (!request.ir) throw Error("Missing terrace request");
  const id = request.ir.commandId;
  const genesis = await terrace.genesis(request);
  const log = new Telemetry("test.terraces.recipient", false);
  const phases = vi.spyOn(log, "observe");
  const handle = vi.spyOn(InstalledLayoutRegistry.prototype, "handle");
  const layouts = vi.spyOn(settlement, "layouts");
  const read = vi.spyOn(contacts, "readTerraceScene");
  const trace = vi.fn<NonNullable<PlayerControls["trace"]>>();
  const controls: PlayerControls = {
    trace,
    status: vi.fn<() => HTMLElement>()(),
    canvas: vi.fn<() => HTMLCanvasElement>()(),
    step: vi.fn<() => HTMLButtonElement>()(),
  };
  const stop = new AbortController();
  const fresh = () => terrace.open({ kind: "fresh", request }, controls, log, stop.signal);
  const writer = () => {
    const call = handle.mock.calls[0];
    if (!call) throw Error("No terrace delivery");
    expect(call[0].head().catalog).toBe(genesis.catalog);
    expect(call[1]).toBe(request.command);
    expect(call[2]).toBe(stop.signal);
    return call[0];
  };
  return {
    fresh,
    stop,
    controls,
    writer,
    id,
    genesis,
    log,
    read,
    trace,
    layouts,
    handle,
    phases,
    request,
  };
}

it("keeps one exact circulation dispatch and rebuilds matching contacts and surfaces on recovery", async () => {
  const host = await session();
  // Stop only after both real CPU consumers have measured the same committed frame.
  const boundary = Error("Reached the DOM boundary");
  const project = display.terraceProjection;
  const scenes: ReturnType<typeof project>[] = [];
  vi.spyOn(display, "terraceProjection").mockImplementation((...args) => {
    scenes.push(project(...args));
    throw boundary;
  });
  try {
    await expect(host.fresh()).rejects.toBe(boundary);
    const writer = host.writer();
    expect(writer.head().revision).toBe(1);
    expect(writer.outcome(host.id)?.hash).toBe(host.request.hash);
    expect(host.trace).toHaveBeenCalledWith(
      expect.objectContaining({
        specialist: "settlement:circulation",
        phase: "verification",
        outcome: "verified",
      }),
    );
    const warm = host.read.mock.settledResults[0];
    if (warm?.type !== "fulfilled" || !warm.value?.access) throw Error("No active contact set");
    expect(warm.value.access.grant.pins).toHaveLength(5);
    expect(warm.value.district.transfers).toHaveLength(1);
    expect(scenes[0]?.scene.surfaces.some((s) => s.id === "construction:passage/rock")).toBe(true);

    host.trace.mockClear();
    const cold = WorldJournal.recover(
      host.genesis,
      structuredClone(writer.captureRootCheckpoint()),
    );
    const before = cold.read();
    await expect(
      terrace.open({ kind: "restored", journal: cold }, host.controls, host.log, host.stop.signal),
    ).rejects.toBe(boundary);
    const replay = host.read.mock.settledResults[1];
    if (replay?.type !== "fulfilled" || !replay.value?.access) throw Error("No cold contacts");
    expect(replay.value.access.witness).toBe(warm.value.access.witness);
    expect(replay.value.access.grant.pins).toEqual(warm.value.access.grant.pins);
    expect(scenes[1]?.evidence).toEqual(scenes[0]?.evidence);
    expect(cold.read()).toBe(before);
    expect(host.trace).not.toHaveBeenCalled();
    expect(host.layouts).not.toHaveBeenCalled();
    expect(host.handle).toHaveBeenCalledTimes(1);
    expect(
      host.phases.mock.calls.filter(([phase]) => phase === "generation.layout.dispatch"),
    ).toHaveLength(1);
  } finally {
    await host.log.shutdown();
  }
});

it("retires a cancelled terrace attempt before publication or contact preparation", async () => {
  const host = await session();
  try {
    host.trace.mockImplementation(({ phase }) => {
      if (phase === "specialist") host.stop.abort();
    });
    await expect(host.fresh()).rejects.toMatchObject({ name: "AbortError" });
    const writer = host.writer();
    expect(writer.head().revision).toBe(0);
    expect(writer.outcome(host.id)).toBeUndefined();
    expect(host.read).not.toHaveBeenCalled();
    expect(host.layouts).not.toHaveBeenCalled();
  } finally {
    await host.log.shutdown();
  }
});

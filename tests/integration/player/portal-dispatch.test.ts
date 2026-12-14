import { InstalledLayoutRegistry } from "@scenurgy/generation";
import nature, { portalsModule } from "@scenurgy/nature-pack/manifest";
import { PlayerRefusal, type PlayerControls } from "@scenurgy/player-sdk";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it, vi } from "vitest";
import { installation } from "../../../apps/client/composition/installed-packs";
import { subtractiveGround } from "../../../apps/client/player/capabilities/subtractive-ground.player";

const suffix = "d113240d-c20c-46dd-ac08-a5e3794130d3";
const fields = () => new Map(subtractiveGround.parameters.map((p) => [p.id, p.initial]));

it("binds passage dispatch to the installed recipient, not the command or an archive lock", async () => {
  const signal = new AbortController().signal;
  const request = await subtractiveGround.author("740219", suffix, fields());
  const head = await subtractiveGround.genesis(request);
  const host = await installation.resolve(portalsModule);
  const link = await host.terrainPortalCapability();
  expect(link.catalog).toBe(head.catalog);
  const service = new InstalledLayoutRegistry([link]);
  const foreign = new WorldJournal({ ...head, catalog: "f".repeat(64) });
  const before = foreign.snapshot();
  expect(await service.handle(foreign, request.command, signal)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(foreign.snapshot()).toEqual(before);

  const journal = new WorldJournal(head);
  const forged = request.command.replace(head.catalog, foreign.head().catalog);
  await expect(service.handle(journal, forged, signal)).rejects.toMatchObject({
    code: "InvalidRequirement",
    path: "/catalog",
  });
  expect(journal.head()).toMatchObject({ revision: 0, commandCursor: 0 });
  expect(await service.handle(journal, request.command, signal)).toMatchObject({
    kind: "Committed",
    outcome: { hash: request.hash },
  });
  const cold = WorldJournal.recover(head, journal.captureRootCheckpoint());
  const retained = await host.restoreTerrainPortal(cold, signal);
  expect(retained?.placement).toMatchObject({ from: [2, 9.5], to: [10, 9.5] });
  expect(cold.head().commandCursor).toBe(1);
});

it("routes fresh player refusals through one lazy link and never generates over lost cold evidence", async () => {
  const telemetry = new Telemetry("test.portal.player", false);
  const phases = vi.spyOn(telemetry, "observe");
  const layouts = vi.spyOn(nature, "layouts");
  const trace = vi.fn<NonNullable<PlayerControls["trace"]>>();
  // These are genuine pre-display paths: no DOM is present and even
  // acquiring a canvas or status port before rejection would be a defect.
  const controls: PlayerControls = {
    trace,
    get canvas(): never {
      throw Error("Unexpected canvas acquisition");
    },
    get status(): never {
      throw Error("Unexpected status acquisition");
    },
    get step(): never {
      throw Error("Unexpected movement acquisition");
    },
  };
  const signal = new AbortController().signal;
  try {
    // The path traverses a protected rock pillar. A narrower or shifted
    // path is not an acceptable repair to this physically valid request.
    const blocked = fields();
    blocked.set("portal-from-z", "6");
    blocked.set("portal-to-z", "6");
    blocked.set("portal-width", "2");
    const request = await subtractiveGround.author("740219", suffix, blocked);
    await expect(
      subtractiveGround.open({ kind: "fresh", request }, controls, telemetry, signal),
    ).rejects.toEqual(new PlayerRefusal("Terrain passage was not committed (RejectedAssignment)."));
    expect(trace).toHaveBeenCalledWith(
      expect.objectContaining({ specialist: "nature:portals", reason: "RejectedAssignment" }),
    );
    const dispatches = () =>
      phases.mock.calls.filter(([phase]) => phase === "generation.layout.dispatch").length;
    expect(dispatches()).toBe(1);
    // A cold root without an asset needs a refusal, never another dispatch.
    const journal = new WorldJournal(await subtractiveGround.genesis(request));
    await expect(
      subtractiveGround.open({ kind: "restored", journal }, controls, telemetry, signal),
    ).rejects.toThrow("Committed ground surface is not available");
    expect(journal.head()).toMatchObject({ revision: 0, commandCursor: 0 });
    expect(dispatches()).toBe(1);
    expect(layouts).not.toHaveBeenCalled();
  } finally {
    layouts.mockRestore();
    phases.mockRestore();
    await telemetry.shutdown();
  }
});

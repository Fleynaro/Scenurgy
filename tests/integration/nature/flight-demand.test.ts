import { expect, it } from "vitest";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import {
  flightCellBytes,
  flightCellCount,
} from "../../../apps/client/terrain/generation/flight-window";
import { range, settle } from "./flight-fixture";

/** @param corrupt - Send a real reply with a forged forest owner after releasing the barrier.
 * @returns Ordinary terrain flight with the first east-only worker transfer in our control. */
async function stagedEast(corrupt = false) {
  let release = () => {};
  const delivery = new Promise<void>((resolve) => {
    release = resolve;
  });
  let signal: AbortSignal | undefined;
  const view = await range(undefined, undefined, undefined, false, async (cell, lease) => {
    // This cell is already computed and transferred. A late real receipt is
    // allowed to ignore abort so the display fence is tested independently.
    if (cell.x !== 6 || signal) return;
    signal = lease;
    await delivery;
    return corrupt ? "owner" : undefined;
  });
  return { view, release, signal: () => signal };
}

it.each([
  { corrupt: false, title: "valid" },
  { corrupt: true, title: "foreign-owner" },
])(
  "keeps an installed flight on exact reversal, even with a late $title receipt",
  async ({ corrupt }) => {
    const { view, release, signal } = await stagedEast(corrupt);
    const ground = () =>
      view.scene.meshes.filter(
        (mesh): mesh is Mesh =>
          mesh instanceof Mesh &&
          mesh.isEnabled() &&
          mesh.name.startsWith("flight:Terrain surface:"),
      );
    try {
      expect(await settle(view.flight)).toBe("streaming");
      expect(view.host.visibleOrigin).toEqual({ x: 3, z: 0 });
      const installed = ground();
      expect(installed).toHaveLength(flightCellCount);
      const positions = new Map(installed.map((m) => [m, m.position.x]));

      // Look one signed cell east. While its first transfer is delayed, turn back
      // into centre (3,0) before stepping far enough west to need another owner.
      view.flight.project([224, 30, 32], [1, 0]);
      await expect.poll(() => signal() !== undefined).toBe(true);
      expect(view.flight.status()).toBe("loading");
      view.flight.project([260, 30, 32], [-1, 0]);
      const reversed = {
        status: view.flight.status(),
        guard: view.flight.guard([96, 32]),
        retired: signal()?.aborted,
      };
      expect(ground()).toEqual(installed);
      // Real west demand may queue under the same one-worker bound, but it
      // cannot obtain that credit before the uncancellable receipt returns.
      view.flight.project([223, 30, 32], [-1, 0]);
      expect(view.flight.status()).toBe("loading");
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(view.terrainJobs).toHaveLength(26);
      release();
      expect(await settle(view.flight)).toBe("streaming");
      expect(view.host.visibleOrigin).toEqual({ x: 2, z: 0 });
      expect(view.dataset["flightWindows"]).toBe("2");
      expect(reversed).toEqual({ status: "streaming", guard: [96, 32], retired: true });
      const shown = ground();
      expect(shown).toHaveLength(flightCellCount);
      const overlap = shown.filter((mesh) => positions.has(mesh));
      expect(overlap).toHaveLength(20);
      for (const mesh of overlap) expect(mesh.position.x - 64).toBe(positions.get(mesh));
      expect(view.terrainJobs).toHaveLength(31);
      expect(view.terrainJobs.slice(26).every((cell) => cell.x === 0)).toBe(true);
      expect(view.terrainPeak()).toBe(1);
      expect(Number(view.dataset["flightUnits"])).toBe(flightCellCount);
      expect(Number(view.dataset["flightBytes"])).toBeLessThan(flightCellCount * flightCellBytes);
    } finally {
      release();
      await view.close();
    }
  },
  30000,
);

it("keeps necessary work non-preemptive as the newest uncovered centre advances", async () => {
  const { view, release, signal } = await stagedEast();
  try {
    expect(await settle(view.flight)).toBe("streaming");
    view.flight.project([224, 30, 32], [1, 0]);
    await expect.poll(() => signal() !== undefined).toBe(true);
    view.flight.project([288, 30, 32], [1, 0]);
    view.flight.project([336, 30, 32], [1, 0]);
    expect(signal()?.aborted).toBe(false);
    release();
    expect(await settle(view.flight)).toBe("streaming");
    expect(view.host.visibleOrigin).toEqual({ x: 6, z: 0 });
    // Initial, first useful centre and newest uncovered centre, never all input steps.
    expect(view.dataset["flightWindows"]).toBe("3");
    expect(view.terrainJobs).toHaveLength(40);
    expect(view.terrainPeak()).toBe(1);
  } finally {
    release();
    await view.close();
  }
});

import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { WorldGenesis } from "@scenurgy/world";
import { describe, expect, it } from "vitest";
import {
  hallDraft,
  hallGeneration,
  installedHall,
  restoreHall,
} from "../../../apps/client/hall/generation";
import { publishedPrefix } from "../generation/publication-fence-fixture";
import { NativeHallGap, NativeHallObstruction, traverseNativeHall } from "./hall-native-route";
import { capOwner, inNativeHall } from "./hall-native-world";
import type { NativeHallScene } from "./hall-native-world";

const signal = new AbortController().signal;

/** Build through the actual common command gateway, discard the writer, and read back from a new
 * journal constructed only from the durable prefix. Never let a precommit planner's mesh or
 * expected navigation path become the input of this independent native acceptance check. */
async function recoveredHall(seed: number) {
  const genesis: WorldGenesis = {
    world: parseDurableId("review:hall-world", ""),
    timeline: parseDurableId("review:hall-timeline", ""),
    seed: parseWorldSeed(seed),
    catalog: (await installedHall()).catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const writer = new WorldJournal(genesis),
    run = await hallGeneration(writer);
  const result = await run.handle(hallDraft(writer.head()), signal);
  if (result.kind !== "Committed")
    throw Error(`Hall not accepted by World.Generate: ${JSON.stringify(result)}`);
  const { hall, stair, apron } = result.outcome.bindings;
  if (!hall || !stair || !apron) throw Error("Atomic hall receipt is missing a body owner");
  const prefix = publishedPrefix(writer),
    cold = WorldJournal.recover(genesis, prefix);
  const restored = await restoreHall(cold, signal);
  if (!restored) throw Error("Committed hall did not restore from its durable prefix");
  expect(restored.revision).toBe(1);
  expect(publishedPrefix(cold)).toEqual(prefix);
  return {
    ids: { hall, stair, apron },
    anchor: restored.anchor,
    shell: restored.shell.collision,
    stair: restored.stair.collision,
    apron: restored.exterior.collision,
  } satisfies NativeHallScene;
}

describe("cold hall access through actual Havok contacts", () => {
  it("sweeps up sixteen measured risers, across the upper seam, and back through the hall doorway", async () => {
    const cold = await recoveredHall(41017);
    const measured = await inNativeHall(cold, false, (q) => traverseNativeHall(q, cold.ids));
    // These numbers are native read-back, never values taken from the hall verification report.
    // The whole upper room is three metres above the outside door in the same physical frame.
    expect(measured.rises).toHaveLength(16);
    for (const rise of measured.rises) expect(rise).toBeCloseTo(0.1875, 4);
    expect(measured.rises.reduce((sum, rise) => sum + rise, 0)).toBeCloseTo(3, 4);
    expect(measured.ascentCasts).toBeGreaterThan(32);
    expect(measured.returnCasts).toBe(measured.ascentCasts);
    expect(measured.supportRays).toBeGreaterThan(150);
  });

  it("does not bridge a missing physical tread just because the upper landing and visual stair remain", async () => {
    const cold = await recoveredHall(41017);
    const { positions, indices } = cold.stair;
    const retained: number[] = [];
    const expectedLevel = 7 * 0.1875;
    const targetY = cold.anchor.floorMm / 1000 + expectedLevel;
    // Remove only the contact triangles lying on this one horizontal step. Its riser, the
    // production render buffers, both storeys, all other treads and the apron are unchanged.
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        c = indices[i + 2];
      if (a === undefined || b === undefined || c === undefined)
        throw Error("Incomplete original stair triangle");
      if ([a, b, c].some((index) => positions[3 * index + 1] !== targetY)) retained.push(a, b, c);
    }
    expect(retained.length).toBeLessThan(indices.length);
    // Preserve the original index width so this single missing surface is the only fault.
    const reduced =
      indices instanceof Uint32Array ? Uint32Array.from(retained) : Uint16Array.from(retained);
    const damaged = { ...cold, stair: { positions, indices: reduced } };
    await inNativeHall(damaged, false, (q) => {
      try {
        traverseNativeHall(q, cold.ids);
      } catch (e) {
        if (!(e instanceof NativeHallGap)) throw e;
        expect(e.expectedOwner).toBe(cold.ids.stair);
        expect(e.at[1]).toBe(expectedLevel);
        return;
      }
      throw Error("Missing contact tread was silently traversed");
    });
  });

  it("blocks that same full-width traveller on a capped stairwell, with exact body attribution", async () => {
    const cold = await recoveredHall(41017);
    await inNativeHall(cold, true, (q) => {
      try {
        traverseNativeHall(q, cold.ids);
      } catch (e) {
        // A failure to create Havok, a missing tread, or an unidentified body MUST fail the test.
        // The additional aperture cap should stop the climb before the top landing is reached.
        if (!(e instanceof NativeHallObstruction)) throw e;
        expect(e.stage).toMatch(/^(rise|tread) \d+$/u);
        expect(e.contact.owner).toBe(capOwner);
        expect(e.contact.initial).toBe(false);
        return;
      }
      throw Error("Capped upper slab incorrectly admitted the standing capsule");
    });
  });
});

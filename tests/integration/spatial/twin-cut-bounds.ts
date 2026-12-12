import { expect } from "vitest";
import { frontierSide, type FrontageZone } from "@scenurgy/settlement-pack/frontier";
import { twinSketch, type TwinTrial } from "./twin-cut";

/** @param trial - The actual hard negatives, not one chosen feeder.
 * @returns A conservative **upper** bound per side for all old outlets
 * simultaneously. No terrain sample, graph expansion or solve is needed.
 * At 6f6b827 frontier.ts:67–85,182–190,212–230 permits lateral excursion
 * of at most two, including bend fill. A corner has no public lane. In
 * regions/plots.ts:65–104 each pad must face a port in its zone; odd depth
 * at most six puts its centre at most three stations away. Lines 227–229
 * admit one owner per 8x8 page **globally**, not one per port. */
export function oldPages(trial: TwinTrial) {
  const { size, samples, frontages } = twinSketch(trial);
  expect(frontierSide).toBe(8);
  if (size !== 32 || !frontages || frontages.length !== 2)
    throw Error("Unrecognized pressure envelope");
  const wide = trial === "B" || trial === "B0";
  const closed = new Set(
    samples.filter((s) => s.layer === "road" && s.value === 0).map((s) => s.at.join(":")),
  );
  expect(closed.size).toBe(wide ? 116 : 122);
  expect(samples.filter((s) => s.layer === "water" && s.value === 0)).toHaveLength(832);
  expect(samples).toHaveLength(closed.size + 832);
  for (let x = 0; x < size; x++) {
    expect(closed.has([x, 0].join(":"))).toBe(true);
    expect(closed.has([x, size - 1].join(":"))).toBe(true);
  }
  const capacity = (zone: FrontageZone) => {
    const west = zone.id === "kilns";
    expect(zone.min).toEqual(west ? [-24, -42] : [34, 16]);
    expect(zone.end).toEqual(west ? [-2, 16] : [56, 74]);
    expect(zone.count).toEqual([7, 8]);
    const columns = new Set<number>();
    const rows = new Set<number>();
    const holes: number[] = [];
    for (let x = zone.min[0]; x < zone.end[0]; x++) columns.add(Math.floor(x / 8));
    for (let z = 0; z < size; z++) {
      if (closed.has([west ? 0 : 31, z].join(":"))) continue;
      holes.push(z);
      // Deliberately do not eliminate illegal pads, competing mouths, steep
      // ground, or positions across the survey edge. This can only overcount.
      for (let q = z - 5; q <= z + 5; q++) rows.add(Math.floor(q / 8));
    }
    const small = west ? [7] : [24];
    expect(holes).toEqual(wide ? (west ? [6, 7, 8, 9] : [22, 23, 24, 25]) : small);
    expect([...columns]).toEqual(west ? [-3, -2, -1] : [4, 5, 6]);
    expect([...rows]).toEqual(west ? [0, 1] : [2, 3]);
    const pages = new Set<string>();
    for (const x of columns) for (const z of rows) pages.add([x, z].join(":"));
    expect(pages.size).toBe(6);
    expect(zone.count[0]).toBeGreaterThan(pages.size);
    return { zone, holes, pages };
  };
  return frontages.map(capacity);
}

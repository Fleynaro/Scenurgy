import { describe, expect, it } from "vitest";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { facade } from "@scenurgy/buildings-pack/houses/facade";
import { decodeHouse } from "@scenurgy/buildings-pack/houses/parameters";
import {
  boundedEntryChart,
  entryChart,
  frontGlazing,
  threshold,
} from "@scenurgy/buildings-pack/houses/facade/entry-chart";

/** @param draft - Native fabrication at an actual geometry tier. @param floor - Zero-based row.
 * @returns Physical left/right frame extents per window ID in native +X metres. */
function frames(draft: Draft, floor: number) {
  const ranges = new Map<string, [number, number]>();
  const prefix = "front.f" + String(floor) + ".window";
  for (const s of draft.shapes) {
    if (!s.id.startsWith(prefix) || s.type !== "WindowFrame") continue;
    const interval = ranges.get(s.id) ?? [Infinity, -Infinity];
    interval[0] = Math.min(interval[0], s.center[0] - s.size[0] / 2);
    interval[1] = Math.max(interval[1], s.center[0] + s.size[0] / 2);
    ranges.set(s.id, interval);
  }
  return [...ranges.values()].sort(([a], [b]) => a - b);
}

describe("Native threshold courses without a mesh build", () => {
  it("uses the same independently positioned cuts as the fabricated windows", () => {
    const configs = [
      { width: 9, depth: 18, floors: 1, interior: false, balcony: 0, rhythm: 1, doorWidth: 1 },
      { width: 14, depth: 12, floors: 3, interior: false, balcony: 0.6, rhythm: 0.44 },
      {
        width: 20,
        depth: 18,
        floors: 8,
        interior: true,
        balcony: 0.7,
        doorWidth: 1.6,
        hallWidth: 2,
        partitionThickness: 0.18,
        roomsPerFloor: 6,
        stairSide: "left",
      },
      {
        width: 9,
        depth: 17,
        floors: 2,
        interior: true,
        doorWidth: 1.6,
        balcony: 0.8,
        hallWidth: 2,
        roomsPerFloor: 6,
        annex: "carport",
        annexSide: "right",
        annexDepth: 0.8,
      },
    ];
    for (const values of configs) {
      const p = decodeHouse(values);
      for (const lod of [0, 1, 2]) {
        const draft = new Draft(lod, 11);
        facade(draft, p);
        for (const floor of [0, 1]) {
          const chart = entryChart(p, floor);
          if (floor === 1 && (p.floors < 2 || p.balcony === 0)) {
            expect(chart.kind).toBe("missing");
            continue;
          }
          if (chart.kind !== "chart") throw Error("Unexpected loss of a legal entrance chart");
          expect(chart.runs).toHaveLength(2);
          const native = frames(draft, floor);
          expect(native).toHaveLength(chart.runs.reduce((n, run) => n + run.count, 0));
          const doorRadius = p.doorWidth / 2;
          expect(frontGlazing(chart, -doorRadius)).toBe(false);
          expect(frontGlazing(chart, 0)).toBe(false);
          expect(frontGlazing(chart, doorRadius)).toBe(false);
          // Probe both edges of every independently emitted frame, not
          // just its centre: a wider misregistered pane must fail.
          for (const [lo, hi] of native) {
            expect(frontGlazing(chart, lo - 0.0002)).toBe(false);
            expect(frontGlazing(chart, lo + 0.0002)).toBe(true);
            expect(frontGlazing(chart, hi - 0.0002)).toBe(true);
            expect(frontGlazing(chart, hi + 0.0002)).toBe(false);
          }
        }
      }
    }
  });

  it("keeps the whole row on fallback, with an independently known doorway guard", () => {
    const p = decodeHouse({ width: 14, depth: 15, floors: 2, interior: true, balcony: 0.65 });
    const door = threshold(p, "front", 0);
    if (!door) throw Error("Missing native entrance");
    // Extra authored partitions are hypothetical future stock: the legal
    // current native front cannot have three window-bearing clear runs.
    const runs = [
      { lo: -6, hi: -4, count: 1, width: 1 },
      { lo: -3, hi: -1, count: 1, width: 1 },
      { lo: 3, hi: 6, count: 1, width: 1.5 },
    ];
    const overflow = boundedEntryChart(door.clear, runs);
    expect(overflow).toEqual({ kind: "overflow", count: 3 });
    expect(frontGlazing(overflow, 0, door.clear)).toBe(false);
    expect(frontGlazing(overflow, -5, door.clear)).toBeUndefined(); // no partial chart
    expect(frontGlazing(undefined, door.clear[1] - 0.001, door.clear)).toBe(false);
    expect(frontGlazing(undefined, 0)).toBeUndefined(); // nothing guarantees the legacy cell
    expect(frontGlazing(overflow, 0)).toBeUndefined(); // known gap was not supplied
  });

  it("distinguishes completely opaque exact rows and genuinely missing rows", () => {
    const empty = boundedEntryChart([-0.72, 0.72], []);
    expect(empty.kind).toBe("chart");
    expect(frontGlazing(empty, 3)).toBe(false);
    expect(frontGlazing(boundedEntryChart(undefined, []), 3)).toBeUndefined();
    const p = decodeHouse({ width: 9, depth: 9, floors: 1, interior: false });
    expect(entryChart(p, 1).kind).toBe("missing");
    expect(entryChart(p, NaN).kind).toBe("missing");
    expect(entryChart({ ...p, unfinished: 0.53 }, 0).kind).toBe("missing");
  });
});

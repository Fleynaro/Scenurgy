import { strict as check } from "node:assert";
import { it } from "vitest";
import {
  openVectorGeneration,
  owner,
  type Line,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- Survey the author's world-space last segment, independent of the planner.
import {
  distance,
  heading,
  interpolate,
  offset,
} from "../../../asset-packs/generation/urban/metric";

const cases = [
  {
    title: "River town",
    seed: 23042,
    streets: ["Central-street", "Upper-yard-access"],
    min: { x: 112, z: 176 },
  },
  {
    title: "American and Russian districts",
    seed: 30697,
    streets: ["Russian-market-street", "Western-courts"],
    min: { x: -288, z: 176 },
  },
] as const;

/** @param title - Existing scenario selected in the editor. @param seed - Deterministic district.
 * @returns The original populated plan. In the mixed district, move the final
 * local vertex closer to the collector as a Director can, without changing its width. */
function drawing(title: string, seed: number): VectorMap {
  const entry = russiaWorldExamples.find((x) => x.name.endsWith(title));
  check(entry);
  return {
    ...entry.map,
    seed,
    features: entry.map.features.map((f) =>
      f.id === "Western-courts" && f.kind === "line"
        ? { ...f, points: [...f.points.slice(0, -1), { x: -211, z: 265 }] }
        : f,
    ),
  };
}

it.each(cases)(
  "keeps both drawn streets traversable near competing district terminals in $title",
  async (w) => {
    const map = drawing(w.title, w.seed);
    const runs = map.features.filter(
      (f): f is Line => f.kind === "line" && w.streets.some((s) => s === f.id),
    );
    check.equal(runs.length, 2);
    const points: XZ[] = [];
    for (const line of runs) {
      const from = line.points.at(-2),
        to = line.points.at(-1);
      check(from && to);
      const length = distance(from, to),
        yaw = heading(from, to);
      // Tires on both sides of the centre line across bends, the previously lost
      // tail and the real authored end. Do not count fallback terrain as asphalt.
      for (let d = 0.8; d < Math.min(length * 0.8, 42); d += 0.45) {
        const p = interpolate(to, from, d / length);
        for (const wheel of [-0.68, 0.68])
          points.push(offset(p, yaw, wheel, 0));
      }
    }
    const grid = new SurfaceGrid({
      min: w.min,
      max: { x: w.min.x + 192, z: w.min.z + 192 },
    });
    const pages = new Map<string, XZ>();
    for (const p of points)
      for (const shift of [
        { x: 0, z: 0 },
        { x: -36, z: 0 },
        { x: 36, z: 0 },
        { x: 0, z: -54 },
        { x: 0, z: 54 },
      ]) {
        const page = owner({ x: p.x + shift.x, z: p.z + shift.z });
        pages.set(JSON.stringify(page), page);
      }
    const session = openVectorGeneration(map);
    for (const page of pages.values()) {
      const out = await session.page({ page, lod: 1 });
      check.deepEqual(
        out.issues,
        [],
        JSON.stringify({ seed: w.seed, page, issues: out.issues }),
      );
      for (const i of out.instances)
        if (i.classId === "road" || i.classId === "junction")
          for (const mesh of i.meshes) Array.from(grid.add(i, mesh));
    }
    for (const p of points) {
      const v = grid.sample(p.x, p.z);
      check(
        v?.kind === "road" && Math.abs(v.y - 5.08) < 0.01,
        JSON.stringify({ seed: w.seed, p, v }),
      );
    }
  },
  60000,
);

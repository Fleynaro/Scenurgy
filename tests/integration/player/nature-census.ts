import type { SiteGeometry, SitePlan } from "@scenurgy/settlement-pack";
import { expect } from "vitest";
export const forms = ["birch", "fir", "oak", "spruce", "shrub", "tuft", "rock"];

/** @param mesh - Received LOD. @param plan - Cold survey, not render bounds.
 * @returns Exact station identities and rendered face counts. Count the boulder
 * and its broken chips once. Check every indexed corner against the owning cell
 * rather than trusting part names or a declared planting radius. */
export function census(mesh: SiteGeometry, plan: SitePlan) {
  const stations = new Map<number, string>(),
    faces = new Map<string, number>();
  for (const b of mesh.batches)
    for (const p of b.parts) {
      const [prefix, u, v, form] = p.part.split(":");
      if (prefix !== "plant" && prefix !== "outcrop") continue;
      const x = Number(u),
        z = Number(v),
        ix = x + z * plan.size,
        t = plan.tiles[ix];
      const name = prefix === "plant" ? String(form) : "rock";
      if (
        !t ||
        t.water ||
        t.road ||
        t.bridge ||
        t.excluded ||
        !(name === "rock" ? t.rock : t.vegetation)
      )
        throw Error("Protected station " + p.part);
      if (stations.has(ix) && stations.get(ix) !== name)
        throw Error("Competing owners at " + p.part);
      const cx = (x + 0.5 - plan.size / 2) * plan.cellSize,
        cz = (z + 0.5 - plan.size / 2) * plan.cellSize;
      for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i++) {
        const offset = Number(b.indices[i]) * 3;
        if (
          !(
            Math.abs(Number(b.positions[offset]) - cx) <= plan.cellSize * 0.5 &&
            Math.abs(Number(b.positions[offset + 2]) - cz) <= plan.cellSize * 0.5
          )
        )
          throw Error("Escaped station " + p.part);
      }
      stations.set(ix, name);
      faces.set(name, (faces.get(name) ?? 0) + p.faceCount);
    }
  expect(new Set(stations.values())).toEqual(new Set(forms));
  return { stations, faces };
}

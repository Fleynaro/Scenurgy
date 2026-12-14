import { assert, expect } from "vitest";
import type { Cell, SiteGeometry, SitePlan } from "@scenurgy/settlement-pack";
import type { SiteContactSource } from "../../../apps/client/rendering/site/physical-surfaces";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";
import { bearing, chord, compare, minerals } from "./mineral-read";
import type { survey } from "./forest-work";

type Page = { mesh: SiteGeometry; offset: Cell };
type Trial = Awaited<ReturnType<typeof survey>>;
type Probe = {
  id: string;
  x: number;
  z: number;
  top: number;
  base: number;
  prior: number;
  foot: number;
  drift: number;
};

/** @param pages - Submitted terrain including the actual support neighbours.
 * @param pitch - Station pitch, not mineral radius.
 * @returns An independent chord, affine shear and separation check. No
 * lookup of provider stencils, terrain samples, clipping routine or noise. */
export function bankProbes(pages: Page[], pitch: number) {
  const check = bearing(pages, pitch, 0.28, true);
  // A water triangle crossing the middle of a shell could escape all
  // vertex queries. Require disjoint XZ bounds for the full measured shell.
  const wet: [number, number, number, number][] = [];
  for (const {
    mesh,
    offset: [x, z],
  } of pages)
    for (const b of mesh.batches) {
      if (b.material !== "water") continue;
      const v = (i: number, j: number) => Number(b.positions[Number(b.indices[i]) * 3 + j]);
      for (let k = 0; k < b.indices.length; k += 3) {
        const a = [v(k, 0), v(k + 1, 0), v(k + 2, 0)],
          c = [v(k, 2), v(k + 1, 2), v(k + 2, 2)];
        wet.push([x + Math.min(...a), x + Math.max(...a), z + Math.min(...c), z + Math.max(...c)]);
      }
    }
  return (
    page: Page,
    far: SiteGeometry,
    old: SiteGeometry,
    low: SiteGeometry,
    contact: SiteContactSource,
  ) => {
    const changes = compare(old, page.mesh);
    const local = minerals(page.mesh, contact),
      distant = minerals(far),
      prior = minerals(old),
      before = minerals(low);
    const ids = [...changes].filter((id) => id.endsWith(":boulder"));
    expect(compare(low, far)).toEqual(new Set(ids));
    const rows: Probe[] = [];
    for (const id of changes) {
      const main = id.endsWith(":boulder"),
        body = local.get(id),
        prev = prior.get(id);
      assert(body && prev);
      const paired = id.slice(0, id.lastIndexOf(":") + 1) + (main ? "spall-1" : "boulder");
      expect(changes.has(paired)).toBe(true);
      const original = chord(prev),
        v = check(body, page.offset, original);
      const { x, y, z, high, vertices } = v;
      const xs = vertices.map((p) => p.x + page.offset[0]),
        zs = vertices.map((p) => p.z + page.offset[1]);
      const a = Math.min(...xs),
        b = Math.max(...xs),
        c = Math.min(...zs),
        d = Math.max(...zs);
      if (wet.some(([l, r, u, w]) => l <= b && r >= a && u <= d && w >= c))
        throw Error("Mineral crosses wet bounds " + id);
      let drift = 0;
      if (main) {
        // Only near authorizes the physical input. Exact equality here
        // makes the real far geometry a witness to that SAME native body.
        const oldFar = before.get(id);
        assert(oldFar);
        expect(distant.get(id)).toEqual(body);
        const farVertices = chord(oldFar).vertices;
        for (const [i, p] of original.vertices.entries()) {
          const q = farVertices[i];
          assert(q);
          drift = Math.max(drift, p.subtract(q).length());
        }
      } else expect(distant.has(id)).toBe(false);
      rows.push({ id, x, z, base: y, top: high, prior: original.high, foot: original.low, drift });
    }
    return rows;
  };
}

/** @param plan - Cold retained measurements. @param id - Signed part address.
 * @returns Neighbour evidence for the affected cluster. Reject an
 * appearance change over a reserved dry pad or bridge without a grant. */
export function neighbourhood(plan: SitePlan, id: string) {
  const [, x, z] = id.split(":").map(Number);
  assert(x !== undefined && z !== undefined);
  const near = plan.tiles.filter(
    (_, k) => Math.abs((k % plan.size) - x) <= 1 && Math.abs(Math.floor(k / plan.size) - z) <= 1,
  );
  return {
    wet: near.some((t) => t.water),
    road: near.some((t) => t.road || t.bridge),
    absent:
      near.length !== 9 || near.some((t) => t.excluded || (!t.water && !t.vegetation && !t.rock)),
  };
}

/** @param old - Prior survey. @param next - Survey with measured bearings.
 * @param rows - All affected, dereferenced shell measurements. Check
 * actually visible chips plus the primary which used to expand at far.
 * @returns Number of unobstructed probes and worst native hit residual. */
export async function nativeBanks(old: Trial, next: Trial, rows: Probe[]) {
  const visible = rows.filter(({ id, x, z }) =>
    [old, next].every((t) => t.surfaces.inspect([x, 65, z], [0, -1, 0], 80)?.part === id),
  );
  const chips = visible.filter((r) => r.id.endsWith(":spall-1") && r.foot - r.base > 0.085);
  const bodies = visible.filter((r) => r.drift > 0.015);
  expect(chips.length).toBeGreaterThan(0);
  expect(bodies.length).toBeGreaterThan(0);
  let peak = 0,
    removed = 0;
  for (const trial of [old, next]) {
    await withGalleryGround(trial.plan, trial.near.mesh, (land, _s, scene) => {
      const ray = createSolidRayQuery(scene, () => land.current(), 10, siteWalker.endpointError);
      for (const r of [...chips, ...bodies]) {
        const cast = (a: number, b: number) =>
          ray({ ...land.current(), from: [r.x, a, r.z], to: [r.x, b, r.z] });
        const y = trial === old ? r.prior : r.top;
        const hit = cast(y + 0.04, y - 0.04);
        if (hit.kind !== "Hit" || hit.owner !== "survey:land") throw Error("No rigid mineral hit");
        peak = Math.max(peak, Math.abs(hit.position[1] - y));
        if (!chips.includes(r)) continue;
        if (trial === old) expect(cast(r.foot - 0.03, r.base + 0.03).kind).toBe("Miss");
        else if (r.foot > r.top + 0.07) {
          removed++;
          expect(cast(r.prior + 0.03, r.foot - 0.03).kind).toBe("Miss");
          expect(cast(r.top + 0.03, r.base + 0.005).kind).toBe("Hit");
        }
      }
      return rows.length;
    });
  }
  expect(peak).toBeLessThan(0.004);
  expect(removed).toBeGreaterThan(0);
  return { chips: chips.length, primaries: bodies.length, peak, removed };
}

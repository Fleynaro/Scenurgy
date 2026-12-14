import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect } from "vitest";
import { sitePartAtFace, type SiteGeometry, type SitePlan } from "@scenurgy/settlement-pack";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";
import { fingerprint } from "./wet-rim";

/** @param g - Delivered water, with the collision and colour materials intact.
 * @returns An oriented edge boundary, cancelling interiors in three dimensions.
 * A crack, one-sided midpoint or even an infinitesimal difference in head
 * across an edge leaves unmatched Float32 endpoints in this independent read. */
export function wetMesh(g: SiteGeometry) {
  const residual = new Map<string, number>();
  let area = 0,
    count = 0,
    bytes = 0;
  const triangles: { a: Vector3; b: Vector3; c: Vector3; part: string }[] = [];
  const edge = (a: string, b: string) => {
    const key = a < b ? a + "|" + b : b + "|" + a;
    const next = (residual.get(key) ?? 0) + (a < b ? 1 : -1);
    if (next === 0) residual.delete(key);
    else residual.set(key, next);
  };
  for (const batch of g.batches) {
    if (batch.material !== "water") continue;
    bytes +=
      batch.positions.byteLength +
      batch.normals.byteLength +
      batch.indices.byteLength +
      batch.colors.byteLength;
    const point = (i: number) => Vector3.FromArray(batch.positions, Number(batch.indices[i]) * 3);
    for (let i = 0; i < batch.indices.length; i += 3) {
      const a = point(i),
        b = point(i + 1),
        c = point(i + 2);
      const projected = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      if (!(projected > 0)) throw Error("Folded wet facet at " + String(i));
      const part = sitePartAtFace(batch, i / 3);
      if (!part || part.owner !== null) throw Error("Missing wet attribution");
      const av = a.asArray().join(","),
        bv = b.asArray().join(","),
        cv = c.asArray().join(",");
      edge(av, bv);
      edge(bv, cv);
      edge(cv, av);
      area += 0.5 * projected;
      count++;
      triangles.push({ a, b, c, part: part.part });
    }
  }
  const height = (x: number, z: number) => {
    const ray = new Ray(new Vector3(x, 64, z), new Vector3(0, -1, 0));
    let y = -Infinity,
      label = "";
    for (const { a, b, c, part } of triangles) {
      const hit = ray.intersectsTriangle(a, b, c);
      if (hit && 64 - hit.distance > y) {
        y = 64 - hit.distance;
        label = part;
      }
    }
    return { y, label };
  };
  return {
    height,
    area,
    count,
    bytes,
    residual,
    dry: fingerprint({ ...g, batches: g.batches.filter((b) => b.material !== "water") }),
  };
}

/** @param plan - Recovered record. @param g - Near realization of that record.
 * @param old - The former grant applied to the same survey.
 * @returns Hydraulic measurements from the strongest drop; locate it from
 * the committed heights only, independently of the builder's reach mask. */
export async function measureSpill(plan: SitePlan, g: SiteGeometry, old: SiteGeometry) {
  const after = wetMesh(g),
    before = wetMesh(old);
  expect(after.dry).toBe(before.dry);
  expect(after.residual).toEqual(before.residual);
  expect(after.area).toBeCloseTo(before.area, 6);
  expect(after.count).toBeGreaterThan(before.count);
  expect(after.bytes - before.bytes).toBeLessThan(135 * 1024);
  const line = plan.rivers[0];
  if (!line) throw Error("Missing river");
  const pitch = plan.cellSize;
  const heads = line.map(([x, z]) => Number(plan.tiles[x + plan.size * z]?.y));
  const drops = heads.slice(1).map((y, k) => Number(heads[k]) - y);
  const drop = Math.max(...drops),
    k = drops.indexOf(drop),
    a = line[k],
    b = line[k + 1];
  if (!a || !b || drop <= pitch * 0.2) throw Error("Missing graded drop");
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    high = Number(heads[k]),
    low = Number(heads[k + 1]);
  const at = (u: number, v: number): [number, number] => [
    (a[0] + 0.5 - plan.size / 2 + u * dx - v * dz) * pitch,
    (a[1] + 0.5 - plan.size / 2 + u * dz + v * dx) * pitch,
  ];
  const oldHead = before.height(...at(0.31, 0.018));
  const newHead = after.height(...at(0.31, 0.018));
  // It is not a new tint on the same cliff. The interior starts spending
  // head upstream of the old lip, but cannot consume either surveyed sill.
  expect(oldHead.y - newHead.y).toBeGreaterThan(0.01 * drop);
  const profile = Array.from({ length: 41 }, (_, i) => after.height(...at(i / 40, 0)).y);
  expect(profile[0]).toBeCloseTo(high, 4);
  expect(profile[40]).toBeCloseTo(low, 4);
  for (let i = 1; i < profile.length; i++)
    expect(Number(profile[i])).toBeLessThanOrEqual(Number(profile[i - 1]) + 1e-5);
  expect(
    profile.filter((y) => y > low + 0.05 * drop && y < high - 0.05 * drop).length,
  ).toBeGreaterThan(8);
  await withGalleryGround(plan, g, (ground, surfaces, scene) => {
    const ray = createSolidRayQuery(scene, () => ground.current(), 12, siteWalker.endpointError);
    const levels = [];
    for (const v of [-0.18, -0.061, 0.033, 0.172]) {
      const [x, z] = at(0.492, v);
      const draw = after.height(x, z);
      const from = [x, high + 1, z] as const,
        to = [x, low - 1, z] as const;
      expect(draw.label).toBe("cascade");
      expect(surfaces.inspect(from, [0, -1, 0], drop + 2)).toMatchObject({
        part: draw.label,
        owner: null,
      });
      expect(ray({ ...ground.current(), from, to }).kind).toBe("Miss");
      levels.push(draw.y);
    }
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(drop * 0.1);
    return levels.length;
  });
  return { drop, count: after.count - before.count, bytes: after.bytes - before.bytes };
}

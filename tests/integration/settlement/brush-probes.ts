import { assert, expect } from "vitest";
import type { brushRead } from "./brush-read";
import type { survey } from "./forest-work";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { pickSkirt } from "./shoulder-pick";
import { withGalleryGround } from "./gallery-walk";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
const report = process.env.SCENURGY_REPORT_SETTLEMENT === "1";
type RecordList = ReturnType<typeof brushRead>;
/** @param near - Actual optical and contact-bearing rows.
 * @param far - Coarse optical rows. No collision grant changes with viewing distance. */
export function compare(near: RecordList, far: RecordList) {
  expect(near.length).toBeGreaterThan(0);
  expect(near.length).toBe(far.length);
  for (const row of near) {
    const other = far.find((r) => r.key === row.key);
    assert(other);
    expect(row.changed).toBe(other.changed);
    expect(Vector3.Distance(row.root, other.root)).toBeLessThan(0.00002);
  }
  for (const rows of [near, far]) {
    const low = Math.min(...rows.map((r) => r.low)),
      oldLow = Math.min(...rows.map((r) => r.oldLow));
    const resolved = rows.filter((r) => r.hidden),
      chosen = resolved[0];
    const hit = rows.filter((r) => r.oldLow < -0.02).length;
    if (report)
      console.info(
        "BRUSH",
        rows[0]?.mesh.detail,
        JSON.stringify({
          oldLow,
          low,
          hit,
          hidden: resolved.length,
          first: chosen?.hidden,
          links: rows.reduce((n, r) => n + r.links, 0),
          count: rows.length,
          changed: rows.filter((r) => r.changed).length,
          across: rows.filter((r) => r.across && r.changed).length,
          leaves: rows.reduce((n, r) => n + r.leaves, 0),
        }),
      );
    assert(chosen && chosen.changed);
    expect(oldLow).toBeLessThan(-1);
    expect(hit).toBeGreaterThan(5);
    pickSkirt(chosen.mesh, chosen.hidden);
    expect(low).toBeGreaterThan(0.011);
  }
}
/** @param now - The restored retained World and its submitted packet.
 * @param near - Visible shrubs read from that same packet. */
export async function inspectShrub(now: Awaited<ReturnType<typeof survey>>, near: RecordList) {
  const specimen = near.find((r) => r.hidden);
  assert(specimen);
  await withGalleryGround(now.plan, now.near.mesh, (land, surfaces, scene) => {
    const ray = createSolidRayQuery(scene, () => land.current(), 1, siteWalker.endpointError);
    const vertex = (p: Vector3): [number, number, number] => [p.x, p.y, p.z];
    const leaf = specimen.hidden,
      branch = leaf.slice(0, leaf.indexOf("-leaf-"));
    // An old hidden leaf can be optically picked but must not acquire a
    // solid body. Its supporting cane, by contrast, must remain in Havok.
    for (const key of [leaf, branch]) {
      const pts = specimen.shoots.get(key)?.current;
      assert(pts);
      let accepted = 0;
      for (let i = 0; i < pts.length; i += 3) {
        const a = pts[i],
          b = pts[i + 1],
          c = pts[i + 2];
        assert(a && b && c);
        const centre = a
          .add(b)
          .add(c)
          .scale(1 / 3);
        const n = Vector3.Cross(b.subtract(a), c.subtract(a)).normalize();
        const from = vertex(centre.add(n.scale(0.006))),
          to = vertex(centre.subtract(n.scale(0.006)));
        // Site sight ignores the first 25 mm; the physical segment
        // deliberately isolates the exact face within a narrower band.
        const eye = vertex(centre.add(n.scale(0.035)));
        if (surfaces.inspect(eye, vertex(n.negate()), 0.05)?.part !== key) continue;
        const hit = ray({ ...land.current(), from, to });
        assert(hit.kind !== "Incomplete");
        if (key === leaf) expect(hit.kind).toBe("Miss");
        else {
          assert(hit.kind === "Hit");
          expect(hit.owner).toBe("survey:land");
          expect(Math.abs(hit.distance - 0.006)).toBeLessThan(0.001);
        }
        accepted++;
      }
      expect(accepted).toBeGreaterThan(0);
      if (report) console.info("NATIVE", key, accepted);
    }
  });
}

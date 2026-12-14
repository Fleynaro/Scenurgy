import { it, expect } from "vitest";
import { openVectorGeneration, pageBounds } from "@scenurgy/generation-pack";
import { intersects } from "../../../apps/client/generation/window";
import { examples } from "../../../apps/client/generation/examples";

// Do not merely compare instance counts. Geometry built by an external
// owner must be the same geometry, at the same datum, as a foreground visit.
it("rejects disjoint owner work before construction while retaining overhangs", async () => {
  for (const { map, page, center } of [
    { map: examples[0]?.map, page: { x: -2, z: 0 }, center: { x: -1, z: 0 } },
    {
      map: { version: 1, mode: "exterior", seed: 3388, features: [] },
      page: { x: 14, z: -511 },
      center: { x: 14, z: -510 },
    },
  ]) {
    const gen = openVectorGeneration(map);
    const crop = pageBounds(center);
    const full = await gen.page({ page, lod: 2 });
    const filtered = await gen.page({ page, lod: 2, crop });
    expect(full.issues).toEqual([]);
    expect(filtered.issues).toEqual([]);
    const seen = full.instances.filter((i) => intersects(i, crop));
    expect(seen.length).toBeGreaterThan(0);
    expect(filtered.instances.length).toBeLessThan(full.instances.length);
    const clipped = filtered.instances.filter((i) => intersects(i, crop));
    expect(clipped.map((i) => i.id)).toEqual(seen.map((i) => i.id));
    for (const [index, i] of clipped.entries()) {
      expect(i.at).toEqual(seen[index]?.at);
      for (const [k, m] of i.meshes.entries()) {
        const native = seen[index]?.meshes[k];
        expect(
          native && Buffer.from(m.positions.buffer).equals(Buffer.from(native.positions.buffer)),
        ).toBe(true);
        expect(
          native && Buffer.from(m.indices.buffer).equals(Buffer.from(native.indices.buffer)),
        ).toBe(true);
      }
    }
    const invalid = await gen.page({ page, lod: 2, crop: { min: crop.max, max: crop.min } });
    expect(invalid.issues[0]?.code).toBe("invalid");
  }
}, 45000);

import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryGeometryQuality, GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/buildings-pack/gallery";
import { measure } from "../../../apps/client/gallery/catalog";

/** @param m - One true Models projection.
 * @returns Hash all typed bytes including actual owner intervals. Mixed
 * stock can legitimately split fracture names; resolve its source part.
 * Damage inspections drop faux-room appearance metadata, not geometry. */
function signature(m: GalleryModel) {
  const hash = createHash("sha256");
  for (const b of m.meshes) {
    hash.update(b.material).update(b.positions).update(b.indices);
    if (!b.normals) throw Error("Missing stock normals");
    hash.update(b.normals);
    hash.update(
      JSON.stringify(
        b.surfaces?.map((r) => [r.sourcePart ?? r.part, r.slot, r.firstIndex, r.indexCount]),
      ),
    );
  }
  return hash.digest("hex");
}

it.each(gallery)(
  "profiles intact $id stock before live controls and fracture",
  async (card) => {
    const values = card.presets[0]?.values;
    const build = card.buildGeometry?.bind(card);
    if (!build || !values) throw Error("No tier-aware architectural survey");
    const at = (geometryQuality: GalleryGeometryQuality, lod = "near", destructible = false) =>
      build({ ...values, lod, destructible }, { geometryQuality });
    const base = await card.build({ ...values, lod: "near" });
    for (const q of ["eco", "standard"] as const)
      expect(signature(await at(q))).toBe(signature(base));
    const high = await at("high");
    const ultra = await at("ultra");
    expect(measure(high).triangles).toBeGreaterThan(measure(base).triangles);
    expect(measure(ultra).triangles).toBeGreaterThan(measure(high).triangles);
    expect(ultra.mechanisms).toEqual(base.mechanisms);
    expect(ultra.meshes.map((m) => m.surfaces?.map((r) => r.slot))).toEqual(
      base.meshes.map((m) => m.surfaces?.map((r) => r.slot)),
    );
    expect(signature(await at("ultra"))).toBe(signature(ultra));
    const damaged = await at("ultra", "near", true);
    expect(damaged.fracture?.body).toBe("anchored");
    expect(signature(damaged)).toBe(signature(ultra));
    expect(damaged.mechanisms).toEqual(ultra.mechanisms);
    for (const lod of ["mid", "far"]) {
      const native = await card.build({ ...values, lod });
      expect(signature(await at("ultra", lod))).toBe(signature(native));
    }
  },
  20000,
);

it("keeps the rolled grip smooth but the end seams hard and each return closed", async () => {
  const card = gallery.find((c) => c.id === "houses");
  const values = card?.presets[0]?.values;
  if (!card?.buildGeometry || !values) throw Error("Missing Alpine lodge");
  for (const q of ["high", "ultra"] as const) {
    const model = await card.buildGeometry({ ...values, lod: "near" }, { geometryQuality: q });
    for (const owner of [
      "balcony.bay1.rail",
      "front.f0.window0.mullion1",
      "front.f0.window0.sill",
    ]) {
      const b = model.meshes.find((m) => m.surfaces?.some((s) => s.part === owner));
      const r = b?.surfaces?.find((s) => s.part === owner);
      if (!b?.normals || !r) throw Error("Missing profile source");
      const p = b.positions,
        n = b.normals;
      const indices = b.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount);
      const edges = new Map<string, number>();
      // Validate each solid by directed coordinates, not vertex index: creases
      // and cap seams duplicate vertices but must share the same endpoints.
      for (let j = 0; j < indices.length; j += 3) {
        const points = Array.from(indices.subarray(j, j + 3), (i) =>
          Array.from(p.subarray(3 * i, 3 * i + 3)),
        );
        for (let i = 0; i < 3; i++) {
          const a = points[i]?.join(","),
            z = points[(i + 1) % 3]?.join(",");
          const key = String(a) + ":" + String(z);
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
        const [a, b1, c] = points;
        if (!a || !b1 || !c) throw Error("Missing index");
        const x = b1.map((p, k) => p - Number(a[k])),
          y = c.map((p, k) => p - Number(a[k]));
        const normal = [0, 1, 2].map(
          (i) =>
            Number(x[(i + 1) % 3]) * Number(y[(i + 2) % 3]) -
            Number(y[(i + 1) % 3]) * Number(x[(i + 2) % 3]),
        );
        for (const index of indices.subarray(j, j + 3)) {
          const dot = normal.reduce((v, t, i) => v + t * Number(n[index * 3 + i]), 0);
          if (!(dot > 0)) throw Error("Collapsed or inward profile");
        }
      }
      for (const [key, count] of edges) {
        if (count !== 1 || edges.get(key.split(":").reverse().join(":")) !== 1)
          throw Error("Open or doubled edge");
      }
      if (owner === "balcony.bay1.rail") {
        // +X return, tangent arcs occupy the side strips; end normals are axial.
        expect(
          indices.some((i) => {
            const y = Number(n[i * 3 + 1]);
            return y > 0.2 && y < 0.9;
          }),
        ).toBe(q === "ultra");
        expect(n[3 * Number(indices.at(-1))]).toBe(1);
      }
    }
  }
});

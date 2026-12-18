import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import catalog from "../../asset-packs/real-cities/gallery";
import { promotedGroups } from "../../asset-packs/real-cities/perm/kondratovo/area/district";
import { addressLoads } from "../../asset-packs/real-cities/perm/kondratovo/stream/owners.generated";
import { validSpatialPlan } from "../../apps/client/gallery/spatial-plan";
const card = catalog.find((c) => c.id === "perm-kondratovo-karl-marx")!,
  v = card.presets[0]!.values!;
it("offers streaming only to the composite; opens 10 framing triangles without assembling a district", async () => {
  expect(catalog.filter((c) => c.spatial)).toHaveLength(1);
  const { model, plan } = await card.spatial!.open(v);
  expect(model.meshes.map((m) => m.indices.length / 3)).toEqual([10]);
  expect(validSpatialPlan(plan)).toBe(true);
  expect(plan.cells).toHaveLength(71);
  expect([plan.near, plan.mid, plan.far]).toEqual([66, 144, 236]);
  const xs = Array.from(model.meshes[0]!.positions).filter((_, i) => i % 3 === 0);
  expect(Math.min(...xs)).toBeCloseTo(-293.01, 2);
  expect(Math.max(...xs)).toBeCloseTo(472.44, 2);
  expect(new Set(Object.keys(addressLoads))).toEqual(promotedGroups);
});
it("its overview is much smaller than the full scene and is not made from detailed address builders", async () => {
  const far = await card.spatial!.cell(v, "overview", "far"),
    tris = far.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
  expect(tris).toBeGreaterThan(2000);
  expect(tris).toBeLessThan(13000);
  expect(far.meshes.some((m) => m.part.startsWith("overview-reviewed/"))).toBe(true);
  // Persistent public catalog is data-only; branch's generated geo data never passes through this import.
  const descriptor = readFileSync(resolve("asset-packs/real-cities/gallery.ts"), "utf8");
  expect(descriptor).not.toContain("area/catalog.generated");
  expect(descriptor).not.toMatch(/import [^()]+ from ["']\.\/gallery-full/);
});

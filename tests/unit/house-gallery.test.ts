import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/buildings-pack/gallery";
import { defaults, houseFields } from "@scenurgy/buildings-pack/houses/parameters";
import { acceptsKey, checkedValues, discover, measure } from "../../apps/client/gallery/catalog";
import { modelPayload } from "../../apps/world-host/director-translation/model";

const house = gallery.find((builder) => builder.id === "houses");
if (!house) throw Error("No houses builder");
/** @param m - Installed model. @returns Part hits including the owners of merged draws. */
const parts = (m: GalleryModel) =>
  new Set(m.meshes.flatMap((mesh) => mesh.surfaces?.map((range) => range.part) ?? [mesh.part]));
/** @param m - Preview. @returns Digest of actual positions and topology, independent of paint. */
function shape(m: GalleryModel) {
  const hash = createHash("sha256");
  for (const batch of m.meshes) hash.update(batch.positions).update(batch.indices);
  return hash.digest("hex");
}
it("discovers a single independent house and transmits every field to the model prompt", async () => {
  const { catalog, builders } = await discover({
    "/asset-packs/buildings/gallery.ts": () => import("@scenurgy/buildings-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  const card = catalog.items.find((item) => item.key === "buildings/houses");
  if (!card) throw Error("Missing house card");
  expect(acceptsKey(card, "houses/residential")).toBe(true);
  expect(builders.has("houses/residential")).toBe(false);
  expect(houseFields.length).toBe(Object.keys(defaults).length);
  expect(houseFields.length).toBeGreaterThanOrEqual(50);
  const request = modelPayload(
    card,
    checkedValues(card, card.presets[0]?.values),
    "Mix Gothic and modern styles",
  );
  expect(JSON.parse(request)).toMatchObject({ builder: card.key });
  for (const field of houseFields) expect(request).toContain('"' + field.key + '"');
});
it.each(house.presets)(
  "materializes $name at all three selectable levels",
  async (preset) => {
    const draws: number[] = [];
    for (const lod of ["near", "mid", "far"]) {
      const values = checkedValues(house, { ...preset.values, lod });
      const model = await house.build(values);
      const report = measure(model);
      draws.push(report.triangles);
      expect(model.meshes.length).toBeLessThanOrEqual(20);
      expect(report.triangles).toBeLessThanOrEqual(50000);
      expect(report.bytes).toBeLessThan(8 * 1024 * 1024);
      expect(model.facts?.Rooms).toBe(
        lod === "near" ? Number(values.floors) * Number(values.roomsPerFloor) : 0,
      );
      expect([...parts(model)].some((id) => id.startsWith("inside."))).toBe(lod === "near");
      for (const m of model.meshes) {
        let end = 0;
        for (const r of m.surfaces ?? []) {
          if (r.firstIndex !== end || !r.part || r.indexCount <= 0)
            throw Error("Unbound house triangle range");
          end += r.indexCount;
        }
        expect(end).toBe(m.indices.length);
      }
    }
    expect(draws[0]).toBeGreaterThan(draws[1] ?? 0);
    expect(draws[1]).toBeGreaterThan(draws[2] ?? 0);
  },
  15000,
);
it("isolates inspection cuts and the interior switch from other house builds", async () => {
  const v = {
    ...defaults,
    floors: 4,
    roomsPerFloor: 5,
    annex: "studio",
    gothic: 0.72,
    scifi: 0.58,
    cutaway: 0,
    seed: 702,
    lod: "near",
  };
  const base = await house.build(v);
  const cut = await house.build({ ...v, cutaway: 2 });
  expect(cut.facts?.Rooms).toBe(10);
  expect(
    [...parts(cut)].some(
      (p) =>
        p.startsWith("roof.") ||
        p.startsWith("inside.f2.") ||
        (p.startsWith("inside.f1.") && p.endsWith(".over")),
    ),
  ).toBe(false);
  const closed = await house.build({ ...v, interior: false, cutaway: 1 });
  expect(closed.facts?.Rooms).toBe(0);
  expect([...parts(closed)].some((p) => p.startsWith("inside."))).toBe(false);
  expect(parts(closed).has("wing.door")).toBe(true);
  expect(shape(await house.build(v))).toBe(shape(base));
  expect(shape(await house.build({ ...v, customColours: true, wallColour: 0xafa063 }))).toBe(
    shape(base),
  );
}, 15000);
it("retains the access structure as seeded window and roof losses accumulate", async () => {
  const values = { ...defaults, industrial: 1, gothic: 0.41, lod: "near", seed: 115, cutaway: 0 };
  const clean = await house.build(values);
  const ruined = await house.build({ ...values, abandonment: 1 });
  const panes = (m: GalleryModel) =>
    [...parts(m)].filter((s) => s.includes(".pane") && !s.includes(".panel"));
  expect(panes(ruined).length).toBeLessThan(panes(clean).length);
  expect([...parts(ruined)].some((id) => id.endsWith(".boardA"))).toBe(true);
  expect(ruined.facts?.["Stair treads"]).toBe(clean.facts?.["Stair treads"]);
  expect(shape(ruined)).not.toBe(shape(clean));
});

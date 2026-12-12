import { it, expect } from "vitest";
import gallery from "@scenurgy/buildings-pack/gallery";
import { checkedValues, discover, measure } from "../../apps/client/gallery/catalog";
import { modelPayload } from "../../apps/world-host/director-translation/model";

const card = gallery.find((b) => b.id === "apartments");
if (!card) throw Error("Apartment gallery missing");
it("advertises the whole apartment domain through installed model prompt metadata", async () => {
  const { catalog } = await discover({
    "/asset-packs/buildings/gallery.ts": () => import("@scenurgy/buildings-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  const item = catalog.items.find((c) => c.key === "buildings/apartments");
  if (!item) throw Error("Apartment catalog entry missing");
  const draft = checkedValues(item, item.presets[0]?.values);
  const request = modelPayload(item, draft, "Сделай панельную пятиэтажку с готическими арками");
  expect(item.presets.length).toBeGreaterThanOrEqual(30);
  expect(item.presetSheet?.columns).toBe(6);
  for (const f of item.fields) expect(request).toContain('"' + f.key + '"');
});
it.each(card.presets)(
  "materializes $name with bounded draws and stable slot coverage",
  async (preset) => {
    let previous = Infinity;
    const near = new Map<string, string>();
    for (const lod of ["near", "mid", "far"]) {
      const values = checkedValues(card, { ...preset.values, lod });
      const model = await card.build(values);
      const costs = measure(model);
      expect(costs.triangles).toBeLessThan(previous);
      expect(costs.triangles).toBeLessThan(150000);
      expect(costs.bytes).toBeLessThan(12 * 1024 * 1024);
      expect(model.meshes.length).toBeLessThanOrEqual(19);
      previous = costs.triangles;
      expect(Number(model.facts?.Rooms) > 0).toBe(values.interior === true && lod === "near");
      for (const m of model.meshes) {
        let end = 0;
        for (const s of m.surfaces ?? []) {
          if (end !== s.firstIndex || !s.indexCount || !s.part)
            throw Error("Broken apartment coverage");
          if (lod === "near") near.set(s.slot, s.part);
          else if (near.get(s.slot) !== s.part) throw Error("Unprepared surface " + s.slot);
          end += s.indexCount;
        }
        expect(end).toBe(m.indices.length);
      }
    }
  },
  30000,
);

it("can inspect all hundred occupied floors eagerly and drops their room geometry at distance", async () => {
  const values = {
    ...card.presets[0]?.values,
    sections: 1,
    floors: 100,
    interior: true,
    roomsPerApartment: 2,
    apartmentsPerFloor: 4,
  };
  for (const lod of ["near", "mid", "far"]) {
    const model = await card.build(checkedValues(card, { ...values, lod }));
    const costs = measure(model);
    expect(model.facts?.Rooms).toBe(lod === "near" ? 800 : 0);
    expect(model.facts?.Apartments).toBe(lod === "near" ? 400 : 0);
    expect(costs.bytes).toBeLessThan(32 * 1024 * 1024);
  }
}, 30000);

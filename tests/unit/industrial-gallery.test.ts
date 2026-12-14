import { expect, it } from "vitest";
import gallery from "@scenurgy/buildings-pack/gallery";
import { checkedValues, discover, measure } from "../../apps/client/gallery/catalog";
import { modelPayload, readModelReply } from "../../apps/world-host/director-translation/model";
import { defaults } from "@scenurgy/buildings-pack/industrial/parameters";

const card = gallery.find((item) => item.id === "industrial");
if (!card) throw Error("Industrial builder not installed");

it("advertises the complete industrial design to the model translator and accepts sparse joint edits", async () => {
  const { catalog } = await discover({
    "/asset-packs/buildings/gallery.ts": () => import("@scenurgy/buildings-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  const model = catalog.items.find((item) => item.key === "buildings/industrial");
  if (!model) throw Error("Missing industrial prompt target");
  expect(model.fields.length).toBe(Object.keys(defaults).length + 4);
  expect(model.fields.at(-1)).toMatchObject({ key: "destructible", kind: "toggle" });
  expect(model.presets.length).toBeGreaterThanOrEqual(30);
  expect(model.presetSheet?.columns).toBe(6);
  const initial = checkedValues(model, model.presets[0]?.values);
  const request = modelPayload(
    model,
    initial,
    "Овальное депо с викторианскими фермами и футуристической облицовкой",
  );
  for (const f of model.fields) expect(request).toContain('"' + f.key + '"');
  const apply = (values: unknown) =>
    readModelReply(JSON.stringify({ kind: "patch", values }), initial, (merged) =>
      checkedValues(model, merged),
    );
  const pins = {
    purpose: "depot",
    profile: "oval",
    roof: "barrel",
    victorian: 0.72,
    scifi: 0.68,
    cladding: "metal",
    floors: 3,
    interior: true,
    cutaway: 2,
  };
  const reply = apply(pins);
  if (reply.kind !== "patch") throw Error("Industrial patch missing");
  expect(reply.values).toEqual({ ...initial, ...pins });
  const view = await card.build(reply.values);
  expect(view.facts).toMatchObject({
    Section: 2,
    Rooms: 4,
    Storeys: 3,
    Use: "depot",
    "Lift landings": 2,
  });
  expect(() => apply({ interior: "true" })).toThrow();
  expect(() => apply({ plantEquipment: true })).toThrow();
  expect(initial.cutaway).toBe(0);
});
it.each(card.presets)(
  "builds $name with progressively smaller owned batches",
  async (preset) => {
    let previous = Infinity;
    const near = new Map<string, string>();
    for (const lod of ["near", "mid", "far"]) {
      const values = checkedValues(card, { ...preset.values, lod });
      const model = await card.build(values),
        cost = measure(model);
      expect(cost.triangles).toBeLessThan(previous);
      expect(cost.triangles).toBeLessThan(60000);
      expect(cost.bytes).toBeLessThan(3 * 1024 * 1024);
      expect(model.meshes.length).toBeLessThanOrEqual(19);
      previous = cost.triangles;
      if (lod !== "near" || !values.interior)
        expect(model.facts).toMatchObject({ Rooms: 0, "Lift landings": 0, Mezzanines: 0 });
      for (const m of model.meshes) {
        let end = 0;
        for (const s of m.surfaces ?? []) {
          if (!s.part || s.firstIndex !== end || !s.indexCount)
            throw Error("Non-contiguous industrial surface");
          if (lod === "near") near.set(s.slot, s.part);
          if (near.get(s.slot) !== s.part) throw Error("Unexpected ownership change " + s.slot);
          end += s.indexCount;
        }
        expect(end).toBe(m.indices.length);
      }
    }
  },
  30000,
);

it("keeps service spaces and inspection sections out of the two coarse schedules", async () => {
  const values = checkedValues(card, card.presets[0]?.values);
  const show = async (lod: string, interior: boolean) =>
    card.build(checkedValues(card, { ...values, interior, lod, cutaway: 1 }));
  for (const [lod, interior] of [
    ["near", false],
    ["mid", true],
    ["far", true],
  ] as const) {
    const model = await show(lod, interior);
    expect(model.facts).toMatchObject({ Rooms: 0, "Lift landings": 0, Section: "Whole building" });
    expect(model.meshes.some((m) => m.surfaces?.some((s) => s.part.includes(".inside")))).toBe(
      false,
    );
  }
});

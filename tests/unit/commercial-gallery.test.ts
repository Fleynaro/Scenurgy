import { expect, it } from "vitest";
import gallery from "@scenurgy/buildings-pack/gallery";
import { checkedValues, discover, measure } from "../../apps/client/gallery/catalog";
import {
  modelPayload,
  readModelReply,
  validateModelRequest,
} from "../../apps/world-host/director-translation/model";

const card = gallery.find((c) => c.id === "commercial");
if (!card) throw Error("Missing commercial builder");
it("edits a mixed-use study through the installed model relay without calling an external LLM", async () => {
  const { catalog } = await discover({
    "/asset-packs/buildings/gallery.ts": () => import("@scenurgy/buildings-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  const item = catalog.items.find((i) => i.key === "buildings/commercial");
  if (!item) throw Error("Missing workbench card");
  const draft = checkedValues(item, item.presets[0]?.values);
  const payload = modelPayload(item, draft, "Гостиница с атриумом и готическими арками");
  validateModelRequest(JSON.parse(payload));
  for (const field of item.fields) expect(payload).toContain('"' + field.key + '"');
  const patch = (values: unknown) =>
    readModelReply(JSON.stringify({ kind: "patch", values }), draft, (merged) =>
      checkedValues(item, merged),
    );
  const result = patch({
    purpose: "hotel",
    atrium: true,
    interior: true,
    floors: 4,
    gothic: 0.7,
    cutaway: 2,
    roomsPerWing: 2,
  });
  if (result.kind !== "patch") throw Error("Expected patch");
  expect(result.values.seed).toBe(draft.seed);
  expect((await card.build(result.values)).facts).toMatchObject({
    Use: "hotel",
    Section: 2,
    Rooms: 8,
    "Atrium levels": 2,
    "Lift landings": 2,
  });
  expect(() => patch({ floors: 0 })).toThrow();
  expect(() => patch({ interior: 1 })).toThrow();
  expect(() => patch({ arbitrary: "code" })).toThrow();
  expect(draft.interior).toBe(false);
});

it.each(card.presets)(
  "preserves surface ownership and bounds across $name",
  async ({ values }) => {
    let previous = Infinity;
    const near = new Map<string, string>();
    for (const [i, lod] of ["near", "mid", "far"].entries()) {
      const model = await card.build(checkedValues(card, { ...values, lod }));
      const { triangles, bytes } = measure(model);
      expect(model.facts).toMatchObject({ Provider: "buildings:commercial", LOD: i });
      if (i || !values.interior) expect(model.facts?.Rooms).toBe(0);
      expect(model.meshes.length).toBeLessThanOrEqual(19);
      expect(triangles).toBeLessThan(previous);
      previous = triangles;
      expect(bytes).toBeLessThan(12 * 1024 * 1024);
      expect(triangles).toBeLessThan(150000);
      for (const mesh of model.meshes) {
        let end = 0;
        for (const range of mesh.surfaces ?? []) {
          if (!range.part || range.firstIndex !== end || !range.indexCount)
            throw Error("Unbound index range");
          if (!i) near.set(range.slot, range.part);
          else if (near.get(range.slot) !== range.part) throw Error("Identity drift " + range.slot);
          end += range.indexCount;
        }
        expect(end).toBe(mesh.indices.length);
      }
    }
  },
  30000,
);

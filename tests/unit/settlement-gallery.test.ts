import { describe, expect, it } from "vitest";
import { buildCottageShell } from "@scenurgy/settlement-pack";
import gallery from "@scenurgy/settlement-pack/gallery";
import { parseDurableId } from "@scenurgy/contracts";
import { checkedValues, measure } from "../../apps/client/gallery/catalog";

function entry(id: string) {
  const card = gallery.find((b) => b.id === id);
  if (!card) throw Error("Missing gallery entry " + id);
  return card;
}
async function example(id: string, index = 0) {
  const card = entry(id),
    preset = card.presets[index];
  if (!preset) throw Error("Missing example " + id);
  return card.build(checkedValues(card, preset.values));
}

describe("settlement gallery", () => {
  it("covers all standalone construction editions with distinct, bounded examples", async () => {
    const expected = [
      "gable-cottage",
      "hall-shell",
      "hall-stair",
      "crossing-deck",
      "level-pavement",
    ];
    expect(gallery.map((b) => b.id).sort()).toEqual(expected.sort());
    for (const card of gallery) {
      expect(card.presets.length).toBeGreaterThanOrEqual(2);
      const signatures = [];
      for (const preset of card.presets) {
        const m = await card.build(checkedValues(card, preset.values));
        const s = measure(m);
        signatures.push([s.size, s.triangles, s.vertices, m.meshes.map((mesh) => mesh.material)]);
      }
      expect(signatures[0], card.id).not.toEqual(signatures[1]);
    }
  });
  it("preserves the edition triangle counts and its actual welded contact topology", async () => {
    const native = buildCottageShell({
      frame: parseDurableId("gallery:test", ""),
      westMm: 0,
      floorMm: 0,
      centerZmm: 0,
    });
    const view = await example("gable-cottage"),
      contact = await example("gable-cottage", 2);
    expect(view.meshes.map((m) => m.part)).toEqual(native.parts.map((p) => p.id));
    expect(measure(view).triangles).toBe(native.geometry.indices.length / 3);
    expect(measure(contact).vertices).toBe(native.collision.positions.length / 3);
    expect(measure(contact).size).toEqual(measure(view).size);
    expect(() =>
      checkedValues(entry("level-pavement"), { length: 2, width: 2, thickness: 126 }),
    ).toThrow();
  });
  it("accepts exact half-metre paving spans without hiding bad thickness", async () => {
    const paving = entry("level-pavement");
    const at = { width: 2.5, length: 4.5, thickness: 375 };
    expect(measure(await paving.build(checkedValues(paving, at))).size).toEqual([4.5, 0.375, 2.5]);
    await expect(paving.build({ ...at, thickness: 127 })).rejects.toThrow(
      "exact construction domain",
    );
  });
});

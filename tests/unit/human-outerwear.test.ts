import gallery from "@scenurgy/characters-pack/gallery";
import { checkedValues } from "../../apps/client/gallery/catalog";
import { expect, it } from "vitest";

/** @param top - A real selection on the default Human card.
 * @param patch - Proportions and settings in the same units as Models.
 * @returns Indexed surface ranges from the production rigged geometry. */
async function garment(top: string, patch: Record<string, number | string> = {}) {
  const card = gallery.find((c) => c.id === "human");
  const slate = card?.presets.find((p) => p.name === "Slate");
  if (!card || !slate) throw Error("Missing Studio Human in Models");
  const model = await card.build(checkedValues(card, { ...slate.values, top, ...patch }));
  const points = (part: string) => {
    const result: { x: number; y: number; z: number; signature: string }[] = [];
    for (const m of model.meshes) {
      const range = m.surfaces?.find((s) => s.part === part);
      if (!range) continue;
      if (!m.skin) throw Error("Unbound " + part);
      for (const i of new Set(
        m.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount),
      )) {
        const x = m.positions[3 * i],
          y = m.positions[3 * i + 1],
          z = m.positions[3 * i + 2];
        if (x === undefined || y === undefined || z === undefined)
          throw Error("Missing garment position");
        const joints = m.skin.indices.subarray(4 * i, 4 * i + 4),
          weights = m.skin.weights.subarray(4 * i, 4 * i + 4);
        result.push({ x, y, z, signature: [x, y, z, joints, weights].join("/") });
      }
    }
    return result;
  };
  return { joints: model.rig?.joints, points };
}

it("hangs separate hip-length fronts over the shirt with room at the chest; fit never changes anatomy", async () => {
  const snug = await garment("suit", { fit: 0 });
  const loose = await garment("suit", { fit: 1 });
  const tee = await garment("tee");
  expect(tee.points("top.coat")).toHaveLength(0);
  expect(tee.joints).toEqual(snug.joints);
  expect(snug.joints).toEqual(loose.joints);
  const depth = (m: typeof snug, name: string) =>
    Math.max(
      ...m
        .points(name)
        .filter(({ y }) => y > 1.16 && y < 1.34)
        .map(({ z }) => z),
    );
  expect(depth(snug, "top.coat")).toBeGreaterThan(depth(snug, "chest") + 0.006);
  expect(depth(loose, "top.coat")).toBeGreaterThan(depth(snug, "top.coat") + 0.01);
  expect(Math.min(...snug.points("top.hem").map(({ y }) => y))).toBeLessThan(0.86);
  expect(snug.points("top.leftSleeve.linen").length).toBeGreaterThan(0);
  expect(snug.points("top.rightSleeve.button3").length).toBeGreaterThan(0);
}, 15000);

it.each(["near", "mid", "far"])(
  "keeps exact sewn edges under skinning on %s",
  async (lod) => {
    for (const [top, body] of [
      ["suit", { femininity: 0.02, muscle: 0.84, fat: 0.76, armSize: 0.88, legLength: 0.22 }],
      ["jacket", { femininity: 0.99, muscle: 0.13, fat: 0.09, armSize: 0.16, armLength: 0.09 }],
      ["bomber", { femininity: 0.51, armLength: 0.95, shoulderWidth: 0.78, fit: 0.99 }],
    ] as const) {
      const { points } = await garment(top, { lod, ...body });
      for (const [panel, edge] of [
        ["top.coat", "top.hem"],
        ["top.coat", "top.stand"],
        ["top.rightSleeve", "top.rightSleeve.cuff"],
        ["top.leftSleeve", "top.leftSleeve.cuff"],
      ] as const) {
        // Equal joint and weight tuples imply equal motion for the
        // whole stitch, even with a twist or a non-neutral walk clip.
        const a = new Set(points(panel).map(({ signature }) => signature));
        const b = points(edge);
        expect(b.length).toBeGreaterThan(20);
        expect(b.filter(({ signature }) => a.has(signature)).length, top + " " + edge).toBe(
          b.length / 3,
        );
      }
    }
  },
  20000,
);

import { expect, it } from "vitest";
import { decodeBlock } from "../../../asset-packs/russia/khrushchyovka/parameters";
import { survey } from "../../../asset-packs/russia/khrushchyovka/survey";
import { walkUpSectionWidth } from "../../../asset-packs/russia/khrushchyovka/site";
import cards from "../../../asset-packs/russia/khrushchyovka/gallery";

it("selects stair cores, not arbitrary roof positions; clears all services, even with a shallow narrow plan", () => {
  for (const width of [2.5, 3.8])
    for (const sections of [1, 4, 8]) {
      const p = decodeBlock({
        sections,
        bays: 1,
        bayWidth: 2.8,
        depth: 9,
        coreWidth: width,
        vents: 4,
        aerials: 1,
        roofAccess: "headhouse",
      });
      const step = walkUpSectionWidth(p);
      for (const seed of [31, 246]) {
        const d = survey(p, seed, 0).d;
        const caps = d.shapes.filter((s) => s.type === "RoofAccessCover");
        const stacks = d.shapes.filter((s) => ["ChimneyCap", "AntennaRod"].includes(s.type));
        expect(caps.length).toBe(Math.ceil(sections / Math.max(1, Math.floor(52 / step))));
        for (const cap of caps) {
          const [x, y, z] = cap.center,
            section = x / step + (sections - 1) / 2;
          expect(section).toBeCloseTo(Math.round(section));
          expect(cap.size[0]).toBeLessThan(width);
          expect(z + cap.size[2] / 2).toBeLessThan(p.depth / 2 - 0.6);
          const walls = d.shapes.filter((s) => s.id === cap.options.parent + ".body");
          expect(walls).toHaveLength(4);
          const deck = p.plinth + p.floors * p.storeyHeight + 0.2;
          for (const s of walls)
            for (const point of s.points ?? []) {
              if (Math.abs(point[1] - deck) < 1e-8) continue;
              const angle = cap.options.rotateX ?? 0;
              const capBottom =
                y - Math.tan(angle) * (point[2] - z) - cap.size[1] / (2 * Math.cos(angle));
              expect(point[1] - capBottom).toBeCloseTo(0.005, 8);
            }
          for (const s of stacks)
            expect(
              Math.abs(s.center[0] - x) > (s.size[0] + cap.size[0]) / 2 ||
                Math.abs(s.center[2] - z) > (s.size[2] + cap.size[2]) / 2,
            ).toBe(true);
        }
      }
    }
});

it("keeps caps identical across distance tiers, suppresses pitched stock, and leaves original entrances/bearing geometry alone", () => {
  for (const form of ["hatch", "headhouse"]) {
    const p = decodeBlock({ sections: 1, roofAccess: form });
    const old = decodeBlock({ ...p, roofAccess: "none" });
    const caps = [];
    for (const lod of [0, 1, 2]) {
      const a = survey(p, 90, lod),
        b = survey(old, 90, lod);
      const added = a.d.shapes.filter((s) => s.id.startsWith("roof.access"));
      expect(a.d.shapes.filter((s) => !s.id.startsWith("roof.access"))).toEqual(b.d.shapes);
      expect(a.bearings).toEqual(b.bearings);
      expect(added).not.toHaveLength(0);
      expect(added.some((s) => s.type === "RoofHinge")).toBe(form === "hatch" && lod < 2);
      expect(added.some((s) => s.type === "DoorPanel")).toBe(form === "headhouse");
      caps.push(added.filter((s) => s.type === "RoofAccessCover"));
    }
    expect(caps[0]).toEqual(caps[1]);
    expect(caps[1]).toEqual(caps[2]);
    expect(
      survey(decodeBlock({ ...p, roof: "gable" }), 90, 2).d.shapes.some((s) =>
        s.id.startsWith("roof.access"),
      ),
    ).toBe(false);
  }
});

it("presents reproducible contextual construction and bounded extra triangles through the real Models builder", async () => {
  const p = decodeBlock({ sections: 1, floors: 5, bays: 1, finish: "brick", roofAccess: "auto" });
  const kinds = new Set(
    Array.from({ length: 16 }, (_, i) =>
      survey(p, i + 1, 2).d.shapes.some(
        (s) => s.id.includes("roof.access") && s.type === "DoorPanel",
      ),
    ),
  );
  expect(kinds.size).toBe(2);
  for (const seed of [3, 11, 21])
    expect(
      survey(decodeBlock({ ...p, floors: 3 }), seed, 2).d.shapes.some(
        (s) => s.id.includes("roof.access") && s.type === "DoorPanel",
      ),
    ).toBe(false);
  const card = cards[0];
  if (!card) throw new Error("Missing installed walk-up builder");
  for (const form of ["hatch", "headhouse"])
    for (const lod of ["near", "mid", "far"]) {
      const a = await card.build({ ...p, seed: 201, roofAccess: form, lod }),
        b = await card.build({ ...p, seed: 201, roofAccess: "none", lod });
      const added = a.meshes
        .flatMap((m) => m.surfaces ?? [])
        .filter((s) => s.part.includes("roof.access"));
      const n = (v: typeof a) => v.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
      expect(added.length).toBeGreaterThan(0);
      expect(a.meshes.length).toBe(b.meshes.length);
      expect(n(a) - n(b)).toBe(lod === "far" ? (form === "hatch" ? 20 : 32) : 44);
    }
});

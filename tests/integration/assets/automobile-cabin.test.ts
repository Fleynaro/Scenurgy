import type { GalleryMesh } from "@scenurgy/asset-sdk";
import cars from "@scenurgy/vehicles-pack/gallery";
import { layout } from "@scenurgy/vehicles-pack/automobiles/layout";
import { defaults } from "@scenurgy/vehicles-pack/automobiles/parameters";
import type { CarParameters } from "@scenurgy/vehicles-pack/automobiles/parameters";
import { expect, it } from "vitest";

/** @param meshes - Validated presentation batches with any shared draw ownership.
 * @param belt - Horizontal joint with the body, in metres.
 * @returns All open, multiply covered or wrongly wound canopy edges above
 * the joint. Crossing a material boundary must leave a matching edge in the
 * opposite direction. Float32 positions are compared across all draw calls,
 * independently of a provider's private station or vertex numbering scheme. */
function auditCabin(meshes: readonly GalleryMesh[], belt: number) {
  const edges = new Map<string, { count: number; winding: number }>(),
    panes = new Set<string>(),
    beltEdges = new Map<string, { count: number; length: number }>();
  let triangles = 0,
    perimeter = 0,
    highest = -Infinity;
  const threshold = Math.fround(belt);
  for (const mesh of meshes) {
    const { positions: p, indices: is } = mesh;
    const key = (i: number) => [p[i], p[i + 1], p[i + 2]].join(",");
    const spans = mesh.surfaces ?? [{ part: mesh.part, firstIndex: 0, indexCount: is.length }];
    for (const { part, firstIndex, indexCount } of spans) {
      if (part !== "cabin" && !part.startsWith("cabin.")) continue;
      triangles += indexCount / 3;
      if (mesh.opacity !== undefined && mesh.opacity < 1) panes.add(part);
      // Only the glasshouse boundary. Ignore equipment, wipers and all trim
      // carried on the external stalks instead of the opening itself.
      if (
        !/^cabin(?:\.(?:sunroof|windshield|backlight)(?:\.(?:seal|frame))?|\.(?:left|right)(?:\.(?:pillar[A-D]|front|rear|quarter)(?:\.(?:seal|moulding))?)?)?$/u.test(
          part,
        )
      )
        continue;
      for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
        for (let k = 0; k < 3; k++) {
          const a = 3 * (is[i + k] ?? NaN),
            b = 3 * (is[i + ((k + 1) % 3)] ?? NaN);
          highest = Math.max(highest, p[a + 1] ?? NaN);
          if (p[a + 1] === threshold && p[b + 1] === threshold) {
            const id = [key(a), key(b)].sort().join("/");
            const length = Math.hypot(
              (p[a] ?? NaN) - (p[b] ?? NaN),
              (p[a + 2] ?? NaN) - (p[b + 2] ?? NaN),
            );
            const edge = beltEdges.get(id);
            beltEdges.set(id, { count: (edge?.count ?? 0) + 1, length });
            continue;
          }
          const x = key(a),
            y = key(b);
          const id = x < y ? x + "/" + y : y + "/" + x;
          const edge = edges.get(id) ?? { count: 0, winding: 0 };
          edge.count++;
          edge.winding += x < y ? 1 : -1;
          edges.set(id, edge);
        }
      }
    }
  }
  for (const { count, length } of beltEdges.values()) if (count === 1) perimeter += length;
  return {
    triangles,
    panes,
    highest,
    perimeter,
    broken: [...edges].filter(([, e]) => e.count !== 2 || e.winding !== 0),
  };
}

it("joins the roof, pillars and actual panes without gaps at every resolution", async () => {
  const generator = cars[0];
  if (!generator) throw Error("Missing road-car registration");
  // Reserve a narrow, swept cabin with a rack and a long, upright estate
  // with panoramic glazing. No names or preset values enter preparation.
  const designs: CarParameters[] = [
    {
      ...defaults,
      body: "coupe",
      doors: "two",
      roofGear: "rack",
      roof: "sunroof",
      length: 3.5,
      height: 1.17,
      width: 1.58,
      roofNarrowing: 100,
      windscreen: 100,
      rearSlope: 100,
      boxiness: 0,
      tint: 10,
    },
    {
      ...defaults,
      body: "wagon",
      length: 5.8,
      height: 2.24,
      width: 2.18,
      roof: "panorama",
      roofGear: "box",
      mirrors: "camera",
      windscreen: 0,
      rearSlope: 0,
      roofNarrowing: 0,
      boxiness: 100,
      tint: 90,
    },
    defaults,
  ];
  for (const p of designs) {
    const d = layout(p);
    let previous = Infinity;
    for (const [lod, budget] of [
      ["near", 9500],
      ["mid", 4000],
      ["far", 1600],
    ] as const) {
      const model = await generator.build({ ...p, lod, seed: 87 });
      const { highest, perimeter, panes, triangles, broken } = auditCabin(model.meshes, d.belt);
      expect(broken).toEqual([]);
      expect(highest).toBeCloseTo(p.height, 6);
      expect(perimeter).toBeCloseTo(2 * (d.frontBase - d.rearBase + 2 * d.glassWidth), 5);
      expect(panes.has("cabin.sunroof")).toBe(p.roof !== "solid");
      for (const id of [
        "windshield",
        "backlight",
        "left.front",
        "right.front",
        "left.rear",
        "right.rear",
      ]) {
        expect(panes.has("cabin." + id)).toBe(true);
      }
      expect(triangles).toBeLessThan(previous);
      expect(triangles).toBeLessThanOrEqual(budget);
      previous = triangles;
    }
  }
});

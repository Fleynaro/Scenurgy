import { expect, it } from "vitest";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/russia-pack/automobiles/gallery";
import { axisHit } from "./starship-probes";

const card = gallery.find((c) => c.id === "vaz-2105");
if (!card?.buildGeometry) throw Error("Missing classic family");
const build = card.buildGeometry.bind(card);
const stock = checkedGalleryValues(card, card.presets[0]?.values);

/** @param model - Live provider output, not an evaluation of the layout function.
 * @returns Real part surfaces. Distinguish the fixed sheet, detachable
 * bumper, exhaust and separate running-light groups even in one batch. */
function surfaces(model: GalleryModel) {
  return model.meshes.flatMap((mesh) =>
    (mesh.surfaces ?? [{ part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length }]).map(
      (range) => ({ mesh, range, part: range.part, appearance: mesh.material }),
    ),
  );
}

/** @param draws - Actual index ranges for one part.
 * @returns Exact Float32 edge keys below the bumper. Welding is not
 * desirable here: damage owns the fender and nose independently. */
function corners(draws: ReturnType<typeof surfaces>) {
  const points = new Map<string, number>();
  for (const { mesh, range } of draws) {
    const stop = range.firstIndex + range.indexCount;
    for (let j = range.firstIndex; j < stop; j++) {
      const i = 3 * Number(mesh.indices[j]);
      const x = Number(mesh.positions[i]),
        y = Number(mesh.positions[i + 1]);
      if (Math.abs(x) > 0.69 && y < 0.49 && Math.abs(Number(mesh.positions[i + 2])) > 1.78)
        points.set(mesh.positions.subarray(i, i + 3).join(","), y);
    }
  }
  return points;
}

it.each(["near", "mid", "far"])(
  "turns in both aprons across the full width, including the wheel returns at %s",
  async (lod) => {
    const draws = surfaces(await build({ ...stock, lod }, { geometryQuality: "ultra" }));
    const base = draws.filter((d) => d.part === "body");
    for (const [name, dir, low, high, clearance, returnZ, tipZ] of [
      ["tailPanel", -1, 0.317, 0.429, 0.315, -1.67, -1.795],
      ["nosePanel", 1, 0.276, 0.385, 0.274, 1.832, 1.88],
    ] as const) {
      const skin = draws.filter((d) => d.part === name);
      const end = corners(skin),
        floor = corners(base);
      for (const side of ["left", "right"]) {
        const wing = corners(
          draws.filter((d) => d.part === side + (dir < 0 ? "Quarter" : "Fender")),
        );
        const common = [...end.keys()].filter((point) => wing.has(point));
        expect(common.length).toBeGreaterThanOrEqual(4);
        const foot = common.filter((point) => floor.has(point));
        expect(foot).toHaveLength(1);
        expect(end.get(foot[0] ?? "")).toBeCloseTo(clearance, 6);
      }
      for (const x of [-0.694, 0, 0.694]) {
        // Probe inside the painted sheet, not the bumper hiding it.
        const hit = (y: number) => axisHit(skin, x, y, 2, dir)?.height;
        expect(hit(clearance - 0.001)).toBeUndefined();
        expect(((hit(high) ?? NaN) - (hit(low) ?? NaN)) * dir).toBeGreaterThan(
          dir < 0 ? 0.1 : 0.042,
        );
        expect(axisHit(base, x, returnZ, 1, -1)?.height).toBeGreaterThan(dir < 0 ? 0.26 : 0.238);
        expect(axisHit(base, x, tipZ, 1, -1)?.height).toBeCloseTo(clearance, 4);
      }
    }
    // Check the whole lower edge from the wheel to the bumper, not
    // just the transverse seam. A sloping quarter with matching corners
    // used to pass the end probes while leaving a red wedge at the flap.
    for (const side of ["left", "right"]) {
      const sign = side === "left" ? 1 : -1;
      const quarter = draws.filter((d) => d.part === side + "Quarter");
      for (const z of [-1.405, -1.51, -1.64, -1.78]) {
        expect(axisHit(quarter, 0.314, z, 0, sign)).toBeUndefined();
        expect(axisHit(quarter, 0.316, z, 0, sign)?.part).toBe(side + "Quarter");
        for (const x of [0, 0.71])
          expect(axisHit(base, sign * x, z, 1, -1)?.height).toBeCloseTo(0.315, 6);
      }
      // The old mounting tab ended ten millimetres below the new shelf.
      if (lod !== "far")
        expect(
          axisHit(
            draws.filter((d) => d.part === side + "Flap"),
            sign * 0.66,
            -1.391,
            1,
            1,
          )?.height,
        ).toBeGreaterThan(0.315);
    }
    for (const s of [-1, 1]) {
      const name = s > 0 ? "rear.left" : "rear.right";
      const hit = (x: number, y: number) => axisHit(draws, s * x, y, 2, -1);
      expect(hit(0.51, 0.728)?.part).toBe(name);
      expect(hit(0.495, 0.65)?.part).toBe(name + ".reverse");
      expect(hit(0.628, 0.65)?.part).toBe(name + ".indicator");
      // Looking just beside the plate must find recessed steel, not a
      // painted flat panel or the interior of a missing part of the boot.
      const lip = hit(0.267, 0.85),
        well = hit(0.267, 0.644);
      expect(well?.part).toBe("tailPanel");
      expect((well?.height ?? NaN) - (lip?.height ?? NaN)).toBeGreaterThan(0.019);
    }
    expect(axisHit(draws, 0.097, 0.63, 2, -1)?.part).toBe("rear.plate");
    expect(axisHit(draws, 0.097, 0.331, 2, 1)?.part).toBe("front.plate");
  },
);

it.each([
  { ride: 40, diameter: 615, tyreWidth: 215, rimInches: 17, track: 45 },
  { ride: -55, diameter: 565, tyreWidth: 155, rimInches: 13, track: 100 },
])("keeps the short front return unfolded at the limits of stance: $ride mm", async (options) => {
  for (const lod of ["near", "mid", "far"]) {
    // The SDK validates every triangle winding. The 5 mm return at the
    // wheel opening must stay ahead of the widest swept tyre envelope.
    const draws = surfaces(await build({ ...stock, ...options, lod }, { geometryQuality: "high" }));
    const y = options.ride / 1000;
    expect(
      axisHit(
        draws.filter((d) => d.part === "nosePanel"),
        0,
        y + 0.276,
        2,
        1,
      )?.height,
    ).toBeGreaterThan(1.91);
    expect(
      axisHit(
        draws.filter((d) => d.part === "tailPanel"),
        0,
        y + 0.317,
        2,
        -1,
      )?.height,
    ).toBeLessThan(-1.82);
  }
});

it("keeps the fitted air dam and disables its competing returned chin", async () => {
  const draws = surfaces(await build({ ...stock, splitter: true }, { geometryQuality: "high" }));
  expect(axisHit(draws, 0.45, 0.192, 2, 1)?.part).toBe("front.splitter");
  expect(
    axisHit(
      draws.filter((d) => d.part === "nosePanel"),
      0.45,
      0.238,
      2,
      1,
    )?.height,
  ).toBeGreaterThan(1.95);
});

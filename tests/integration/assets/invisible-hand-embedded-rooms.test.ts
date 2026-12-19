import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { axisHit } from "./starship-probes";
import { describe, it, expect } from "vitest";
import { flightDrawing } from "@scenurgy/star-wars-pack/spacecraft/flight-catalog";
async function mountedCard() {
  const drawing = flightDrawing("invisible-hand");
  if (!drawing) throw Error("Missing registered flagship");
  const hand = await drawing.load(),
    base = hand.presets[0]?.values;
  if (!base) throw Error("Missing normal preset");
  return { hand, base };
}
/** Shear an actual sloped view ray onto +Z and return the first opaque
 * surface. Transparent glass remains physically solid but must not block sight. */
function firstStock(
  meshes: readonly GalleryMesh[],
  eye: readonly number[],
  dx: number,
  dy: number,
) {
  const [x, y, z] = eye as readonly [number, number, number];
  const draws = meshes
    .filter((m) => (m.opacity ?? 1) >= 0.99 && !m.background)
    .map((m) => {
      const pos = m.positions.slice();
      for (let i = 0; i < pos.length; i += 3) {
        const dz = (pos[i + 2] ?? NaN) - z;
        pos[i] = (pos[i] ?? NaN) - dx * dz;
        pos[i + 1] = (pos[i + 1] ?? NaN) - dy * dz;
      }
      return {
        part: m.part,
        appearance: m.material,
        range: { firstIndex: 0, indexCount: m.indices.length },
        mesh: { positions: pos, indices: m.indices },
      };
    });
  return axisHit(draws, x, y, 2, -1, z);
}
describe("Invisible Hand embedded Levels", () => {
  it("keeps the original preset closed and rejects a string posing as its room toggle", async () => {
    const { hand, base } = await mountedCard();
    expect(base.embeddedLevels).toBe(false);
    await expect(hand.build({ ...base, embeddedLevels: "false" })).rejects.toThrow();
  });
  it.each(["near", "mid", "far"])(
    "places real room owners below the fitted blister and tower, at %s",
    async (lod) => {
      const { hand, base } = await mountedCard();
      const p = {
        length: 1000,
        beam: 99,
        bridgeHeight: 87,
        embeddedLevels: true,
      };
      const result = await hand.build({
        ...base,
        ...p,
        lod,
        interiorView: "dooku",
      });
      for (const [id, ymin, ymax, zmin, zmax] of [
        ["grievous", 38, 47, 345, 375],
        ["dooku", 193, 210, -378, -331],
        ["escape", 30, 39, 280, 334],
      ] as const) {
        const room = result.meshes.filter((m) => m.part.startsWith("interior." + id + "."));
        expect(room.length).toBeGreaterThan(4);
        let minY = Infinity,
          maxY = -Infinity,
          minZ = Infinity,
          maxZ = -Infinity,
          n = 0;
        for (const mesh of room)
          for (const vi of mesh.indices) {
            const y = mesh.positions[vi * 3 + 1] ?? NaN,
              z = mesh.positions[vi * 3 + 2] ?? NaN;
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
            minZ = Math.min(minZ, z);
            maxZ = Math.max(maxZ, z);
            n++;
          }
        expect(n / 3).toBeGreaterThan(100);
        const scaleY = (y: number) => (id === "dooku" ? 68 + (y - 68) * 0.87 : y);
        expect([minY, maxY, minZ, maxZ].every(Number.isFinite)).toBe(true);
        expect(minY).toBeGreaterThan(scaleY(ymin));
        expect(maxY).toBeLessThan(scaleY(ymax));
        expect(minZ).toBeGreaterThan(zmin);
        expect(maxZ).toBeLessThan(zmax);
      }
      const indices = result.meshes.reduce((sum, m) => sum + m.indices.length, 0);
      const exteriorTriangles = result.meshes
        .filter((m) => !m.part.startsWith("interior."))
        .reduce((sum, m) => sum + m.indices.length / 3, 0);
      expect(exteriorTriangles).toBeGreaterThan(10000);
      if (lod === "far") expect(indices / 3).toBeLessThan(65536);
      if (lod === "far")
        for (const room of ["grievous", "dooku"] as const) {
          const view = await hand.build({ ...base, ...p, lod, interiorView: room + "-bow" });
          const eye = view.stage?.camera?.slice(0, 3);
          if (!eye) throw Error("Missing inspection camera");
          const rays =
            room === "dooku"
              ? [
                  [0.002, -0.19],
                  [0.002, -0.205],
                  [0.006, -0.22],
                  [0.01, -0.245],
                ]
              : [
                  [-0.005, -0.29],
                  [-0.008, -0.32],
                  [-0.004, -0.36],
                  [0.002, -0.386],
                ];
          const hits = rays.map(([dx, dy]) => firstStock(result.meshes, eye, dx ?? NaN, dy ?? NaN));

          expect(
            hits.some(
              (h) =>
                h && h.height > (room === "dooku" ? 10 : 390) && !h.part.startsWith("interior."),
            ),
          ).toBe(true);
        }
      expect(result.stage?.camera?.slice(0, 3)).toEqual([
        0,
        68 + 0.87 * (196.1 + 0.82 * 2.4 - 68),
        -355.4 + 1.06 * 8,
      ]);
    },
    120000,
  );
});

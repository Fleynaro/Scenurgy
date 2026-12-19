import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { axisHit } from "./starship-probes";
import { describe, it, expect } from "vitest";
import hand from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/gallery";
import { decodeHandParameters } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/parameters";
import {
  handRoomPoint,
  handRoomStage,
} from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/embedded-rooms";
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
        const dz = pos[i + 2]! - z;
        pos[i] = pos[i]! - dx * dz;
        pos[i + 1] = pos[i + 1]! - dy * dz;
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
  it("leaves legacy seals intact unless requested", () => {
    expect(Object.keys(decodeHandParameters({}))).not.toContain("embeddedLevels");
    expect(() => decodeHandParameters({ embeddedLevels: "false" })).toThrow();
  });
  it.each(["near", "mid", "far"])(
    "places real room owners below the fitted blister and tower, at %s",
    async (lod) => {
      const p = decodeHandParameters({
        length: 1000,
        beam: 99,
        bridgeHeight: 87,
        embeddedLevels: true,
      });
      const result = await hand.build({
        ...hand.presets[0]!.values,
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
            const y = mesh.positions[vi * 3 + 1]!,
              z = mesh.positions[vi * 3 + 2]!;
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
          const eye = handRoomStage(room, p, true).camera!.slice(0, 3);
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
          const hits = rays.map(([dx, dy]) => firstStock(result.meshes, eye, dx!, dy!));

          expect(
            hits.some(
              (h) =>
                h && h.height > (room === "dooku" ? 10 : 390) && !h.part.startsWith("interior."),
            ),
          ).toBe(true);
        }
      expect(result.stage?.camera?.slice(0, 3)).toEqual(handRoomPoint("dooku", [0, 2.4, 8], p));
    },
    120000,
  );
});

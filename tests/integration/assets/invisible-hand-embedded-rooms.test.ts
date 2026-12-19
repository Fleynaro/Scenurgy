import { describe, it, expect } from "vitest";
import hand from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/gallery";
import { decodeHandParameters } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/parameters";
import { handRoomPoint } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/embedded-rooms";
describe("Invisible Hand embedded Levels", () => {
  it("leaves legacy seals intact unless requested", () => {
    expect(Object.keys(decodeHandParameters({}))).not.toContain("embeddedLevels");
    expect(() => decodeHandParameters({ embeddedLevels: "false" })).toThrow();
  });
  it.each(["near", "far"])(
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
        ["grievous", 38, 47, 341, 370],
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
        console.info(id, { minY, maxY, minZ, maxZ, n });
        const scaleY = (y: number) => (id === "dooku" ? 68 + (y - 68) * 0.87 : y);
        expect([minY, maxY, minZ, maxZ].every(Number.isFinite)).toBe(true);
        expect(minY).toBeGreaterThan(scaleY(ymin));
        expect(maxY).toBeLessThan(scaleY(ymax));
        expect(minZ).toBeGreaterThan(zmin);
        expect(maxZ).toBeLessThan(zmax);
      }
      expect(result.stage?.camera?.slice(0, 3)).toEqual(handRoomPoint("dooku", [0, 2.4, 8], p));
    },
    120000,
  );
});

import { expect, it } from "vitest";
import { GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import { availableCameraLocations, galleryPlanarReflection } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { buildFlight } from "../../../asset-packs/star-wars/spacecraft/flight";
import { construction } from "../../../asset-packs/star-wars/spacecraft/ships/star-destroyer/construction";
import { decodeImperialParameters } from "../../../asset-packs/star-wars/spacecraft/ships/star-destroyer/parameters";

it.each(["near", "mid", "far"] as const)(
  "enters both MB2 rooms through real ship geometry at %s",
  async (lod) => {
    const scale = lod === "near" ? 0.5 : lod === "far" ? 1.5 : 1;
    const { model } = await buildFlight("star-destroyer", {
      lod,
      damage: true,
      values: { length: 1600 * scale, hangarOpen: 100 },
    });
    expect(model.facts?.["MB2 hangars"]).toBe(2);
    const nav = availableCameraLocations(model).filter((x) => x.id.startsWith("mb2-hangar"));
    expect(nav.map((c) => c.id)).toEqual([
      "mb2-hangar-pair",
      "mb2-hangar-port",
      "mb2-hangar-starboard",
    ]);
    expect(new Set(nav[0]?.owners).size).toBe(2);
    expect(availableCameraLocations(model).some((c) => c.id === "mb2-port-wall")).toBe(
      lod === "near",
    );
    const index = new GallerySurfaceIndex();
    for (const m of model.meshes) if (!m.nonSolid && !m.background) index.add(m);
    const metre = (x: number, y: number, z: number): Vec3 => [x * scale, y * scale, z * scale];
    const along = (x: number, y: number, z: number, dir: Vec3, reach = 120) =>
      index.pick(metre(x, y, z), dir, reach * scale);
    // Detailed Near wall cassettes, shoulders and lens sockets: measured 14,446
    // triangles per room. Mid and Far keep the former 8,000 and 3,500 ceilings.
    // Near contains both machined gallery-side recesses; retain the previously admitted Mid/Far budgets.
    const count = lod === "near" ? 17300 : lod === "mid" ? 8000 : 3500;
    for (const [side, label] of [
      [-1, "port"],
      [1, "starboard"],
    ] as const) {
      const c = 26 * side,
        owner = "mb2Hangar." + label;
      const draws = model.meshes.filter((m) => m.part === owner);
      expect(draws.length).toBeGreaterThan(0);
    // Both independent occurrences have both optical cheeks. Neither
    // colour path is allowed to be a double-sided emissive material.
    const rib = draws.find(m => m.material.endsWith("-refit-cheek-white"));
    expect(rib?.frontFacesOnly).toBe(true);
    expect(rib!.surfaces!.filter(s => s.part.endsWith(".opposite")).length).toBe(
      rib!.surfaces!.length / 2,
    );
      // A room-local receiver left at zero is valid on the donor but wrong on
      // the ship. Check the actual mounted indexed faces, not a copied hint.
      const receivers = draws.filter((m) => m.planarReflection);
      expect(receivers.length).toBeGreaterThan(0);
      for (const draw of receivers) {
        const mirror = galleryPlanarReflection(draw);
        expect(mirror?.y).toBeCloseTo(-28 * scale);
        expect(mirror?.strength).toBeGreaterThan(0);
      }
      expect(draws.reduce((sum, m) => sum + m.indices.length / 3, 0)).toBeLessThanOrEqual(count);
      expect(draws.every((m) => m.surfaces?.every((s) => s.part.startsWith(owner + ".")))).toBe(
        true,
      );
      // Outer collars, original end-wall lining and all the room's polygons are in
      // this same index. Sample off-centre as well: a single ray down a seam is insufficient.
      for (const dx of [-13, -7, 0, 7, 13])
        for (const dy of [1, 6, 11])
          expect(along(c + dx, -28 + dy, -40, [0, 0, -1], 10)).toBeUndefined();
      // Trace a continuous two-leg approach, not just sight across the jamb.
      // Rise from well below the outer skin through the original keel shutters;
      // then turn in the open well and reach the labelled deck within each room.
      // The sampled +/-4 m by +/-2.5 m cross-section also catches stray rails
      // or lining projecting into a viable flight path off the centre ray.
      for (const dx of [-4, 0, 4]) {
        for (const dz of [-2.5, 0, 2.5])
          expect(along(c + dx, -95, 10 + dz, [0, 1, 0], 76)).toBeUndefined();
        for (const dy of [-2.5, 0, 2.5])
          expect(along(c + dx, -22 + dy, 12.5, [0, 0, -1], 88)).toBeUndefined();
      }
      const back = along(c, -21, -40, [0, 0, -1]);
      expect(back?.part).toMatch(new RegExp("^mb2Hangar\\." + label + "\\."));
      expect(back!.distance / scale).toBeGreaterThan(51.5);
      expect(back!.distance / scale).toBeLessThan(54.5);
      // The sill, two cheeks and lintel survive; no hole extends through to outer space.
      expect(along(c, -29, -38, [0, 0, -1], 14)).toBeDefined();
      for (const dx of [-18, 18]) expect(along(c + dx, -22, -38, [0, 0, -1], 14)).toBeDefined();
      expect(along(c, -13.7, -38, [0, 0, -1], 14)).toBeDefined();
      expect(along(c + 1, -22, -52, [0, -1, 0], 9)?.part).toMatch(/mb2Hangar\./);
      expect(along(c + 1, -22, -51, [0, 1, 0], 26)?.part).toMatch(/mb2Hangar\./);
      expect(along(c, -58, 30, [0, 1, 0], 7)).toBeUndefined();
      const clearance = model.fracture?.section?.clearances?.find(
        (q) => q.min[0] < c * scale && q.max[0] > c * scale && q.max[2] === -48 * scale,
      );
      expect(clearance?.min[2]).toBeCloseTo(-93.1 * scale);
    }
    expect(along(0, -22, -39, [0, 0, -1], 14)?.part).toBe("bay");
  },
  45000,
);

it("keeps both rooms behind the real outer shutters when the ventral well is sealed", async () => {
  const { model } = await buildFlight("star-destroyer", {
    lod: "mid",
    values: { length: 1600, hangarOpen: 0 },
  });
  const surfaces = new GallerySurfaceIndex();
  for (const mesh of model.meshes) if (!mesh.nonSolid && !mesh.background) surfaces.add(mesh);
  for (const [x, leaf, room] of [
    [-26, "portDoor", "port"],
    [26, "starboardDoor", "starboard"],
  ] as const) {
    const fromSpace = surfaces.pick([x, -95, 10], [0, 1, 0], 76);
    expect(fromSpace?.part).toBe(leaf);
    // Closing the outer doors must not switch to a solid decal or unload the
    // MB2 rooms behind them. From inside the well the back wall remains visible.
    const fromWell = surfaces.pick([x, -21, -40], [0, 0, -1], 70);
    expect(fromWell?.part?.startsWith("mb2Hangar." + room + ".")).toBe(true);
  }
}, 45000);

it.each([800, 1600, 2400])(
  "keeps hull contacts out of both occupied rooms without removing neighbouring solid stock at %i m",
  (length) => {
    const p = decodeImperialParameters({ length }),
      original = construction(p),
      edited = construction(p, true),
      k = length / 1600;
    function blocked(stock: typeof original, x: number, y: number, z: number) {
      const at = [x * k, y * k, z * k];
      return stock.colliders.some((c) => {
        if (c.response !== "solid" || c.shape.kind !== "box") return false;
        const shape = c.shape;
        return at.every((n, i) => Math.abs(n - c.pose.position[i]!) < shape.size[i]! / 2 - 1e-5);
      });
    }
    for (const x of [-26, 26]) {
      for (const z of [-49, -54, -74, -90])
        for (const h of [-27, -22, -11])
          for (const dx of [-12.1, 0.4, 14]) {
            expect(blocked(original, x + dx, h, z)).toBe(true);
            expect(blocked(edited, x + dx, h, z)).toBe(false);
          }
      for (const at of [
        [x + 0.4, -30, -70],
        [x + 0.4, -8, -70],
        [x + 0.4, -20, -96],
      ] as const)
        expect(blocked(edited, at[0], at[1], at[2])).toBe(true);
      expect(blocked(edited, x + 17, -23, -48.055)).toBe(true);
      expect(blocked(edited, x + 1, -18, -48.055)).toBe(false);
      expect(blocked(edited, x + 0.66, -15.5, -48.055)).toBe(true);
    }
  },
);

import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { handRoomPoint } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/embedded-rooms";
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
  side: -1 | 1 = -1,
  glass = false,
) {
  const [x, y, z] = eye as readonly [number, number, number];
  const draws = meshes
    .filter((m) => (m.opacity ?? 1) < 0.99 === glass && !m.background)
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
  return axisHit(draws, x, y, 2, side, z);
}
describe("Invisible Hand embedded Levels", () => {
  it("keeps the original preset closed and rejects a string posing as its room toggle", async () => {
    const { hand, base } = await mountedCard();
    expect(base.embeddedLevels).toBe(false);
    await expect(hand.build({ ...base, embeddedLevels: "false" })).rejects.toThrow();
  });
  it.each(["near", "mid", "far"])(
    "installs both rooms under their shared fitted shell, at %s",
    async (lod) => {
      const { hand, base } = await mountedCard();
      const p = {
        length: 1000,
        beam: 99,
        bridgeHeight: 87,
        embeddedLevels: true,
      };
      const grievous = await hand.build({ ...base, ...p, lod, interiorView: "grievous-bow" });
      const dooku = await hand.build({ ...base, ...p, lod, interiorView: "dooku-bow" });
      const result = [grievous, dooku];
      // The real embedded camera looks through a physical translucent pane.
      // An empty aperture or leftover opaque cover is not a valid preview.
      const camera = grievous.stage?.camera;
      if (!camera) throw Error("Missing Grievous bow camera");
      const [x, y, z, tx, ty, tz] = camera;
      const dx = (tx - x) / (tz - z),
        dy = (ty - y) / (tz - z);
      // Follow each actual pane range. A glass material name on an unrelated
      // batch is not evidence that the official camera looks through the visor.
      const paneRanges = grievous.meshes.flatMap((m): GalleryMesh[] => {
        if (m.background || (m.opacity ?? 1) >= 0.99) return [];
        return m.surfaces?.map(({ part, firstIndex, indexCount }) => ({
          ...m,
          part,
          indices: m.indices.subarray(firstIndex, firstIndex + indexCount),
        })) ?? [m];
      });
      const glass = firstStock(paneRanges, [x, y, z], dx, dy, -1, true);
      expect(glass?.part).toMatch(
        /^bridgeShell\.grievous\.grievous\.structure\.glass\.(?:center|port|starboard)\.(?:lower|upper)$/,
      );
      expect(glass?.height).toBeGreaterThan(z + 0.6);
      const opaqueAhead = firstStock(grievous.meshes, [x, y, z], dx, dy);
      expect(opaqueAhead?.part).toMatch(/^(?:hull|portWing|starboardWing)(?:$|[.#])/);
      expect(opaqueAhead?.height).toBeGreaterThan(390);
      expect(opaqueAhead?.height).toBeGreaterThan(glass?.height ?? Infinity);
      for (const [id, ymin, ymax, zmin, zmax] of [
        ["grievous", 41.3, 45.55, 360.5, 383],
        ["dooku", 193, 210, -378, -331],
        ["escape", 30, 39, 280, 334],
      ] as const) {
        const model = id === "dooku" ? dooku : grievous;
        const room = model.meshes.filter((m) => m.part.startsWith("interior." + id + "."));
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
      // Probe the same fitted hull from the exterior. The first roof at
      // either station must be the room; a second old roof above it
      // would make this fail even when the preview points around it.
      for (const [station, room, model] of [
        // The tall crown is over the operator deck. The former stock nose
        // witness at z=364 is forward of this roof, over the sloped visor.
        [handRoomPoint("grievous", [0, 0, -1.7], p)[2], "grievous", grievous],
        [-352, "dooku", dooku],
      ] as const) {
        const opaque = model.meshes
          .filter((m) => !m.background && (m.opacity ?? 1) >= 0.99)
          .flatMap((mesh) =>
            // A whole bridge draw can mix the new seam with original stock.
            // Raycast the same triangles with their real range owners rather
            // than treating that draw label as a semantic roof owner.
            mesh.surfaces?.length
              ? mesh.surfaces.map((range) => ({
                  mesh,
                  part: range.part,
                  appearance: range.slot,
                  range,
                }))
              : [{
                  mesh,
                  part: mesh.part,
                  appearance: mesh.material,
                  range: { firstIndex: 0, indexCount: mesh.indices.length },
                }],
          );
        const crown = axisHit(opaque, 0.8, station, 1, 1)?.part;
        expect(crown).toMatch(
          room === "grievous"
            ? /^bridgeShell\.grievous\./
            : /^(?:bridgeShell\.dooku\.|bridge\.salon\.visor(?:$|[.#]))/,
        );
        expect(
          model.meshes.some((m) =>
            m.part.startsWith("interior." + (room === "dooku" ? "grievous" : "dooku") + "."),
          ),
        ).toBe(true);
        if (lod === "far") {
          const eye = model.stage?.camera?.slice(0, 3);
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
                  [-0.005, -0.465],
                  [-0.008, -0.49],
                  [-0.004, -0.51],
                  [0.002, -0.54],
                ];
          const hits = rays.map(([dx, dy]) => firstStock(model.meshes, eye, dx ?? NaN, dy ?? NaN));
          expect(
            hits.some(
              (h) =>
                h && h.height > (room === "dooku" ? 10 : 390) && !h.part.startsWith("interior."),
            ),
          ).toBe(true);
        }
      }
      if (lod === "far") {
        for (const m of result)
          expect(m.meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0)).toBeLessThan(
            65536,
          );
        const outer = await hand.build({ ...base, ...p, lod, interiorView: "exterior" });
        expect(outer.stage).toBeUndefined();
        const stock = await hand.build({ ...base, ...p, lod, embeddedLevels: false });
        const geom = (meshes: readonly GalleryMesh[]) =>
          meshes
            .filter((m) => !m.part.startsWith("interior."))
            .map((m) => [m.part, m.positions, m.indices]);
        expect(geom(outer.meshes)).toEqual(geom(dooku.meshes));
        expect(geom(outer.meshes)).toEqual(geom(grievous.meshes));
        expect(geom(stock.meshes)).toEqual(geom(outer.meshes));
        expect(stock.meshes.some((m) => m.part.startsWith("interior."))).toBe(false);
        for (const id of ["grievous", "dooku", "escape"])
          expect(outer.meshes.some((m) => m.part.startsWith("interior." + id + "."))).toBe(true);
      }
    },
    120000,
  );
});

it("sees actual fitted salon furniture through the exterior pressure glass at Near", async () => {
  const { hand, base } = await mountedCard();
  const p = { length: 1088, beam: 100, bridgeHeight: 100 };
  const gallery = await hand.build({
    ...base,
    ...p,
    embeddedLevels: true,
    interiorView: "exterior",
  });
  // Material batches can contain many windows. Preserve genuine nearest
  // translucent depth, but read its precise bay owner rather than its draw ID.
  const translucent = gallery.meshes.flatMap((m): GalleryMesh[] => {
    if (m.background || (m.opacity ?? 1) >= 0.99) return [];
    return (
      m.surfaces?.map(({ part, firstIndex, indexCount }) => ({
        ...m,
        part,
        indices: m.indices.subarray(firstIndex, firstIndex + indexCount),
      })) ?? [m]
    );
  });
  const eye = handRoomPoint("dooku", [38, 12, 57], p);
  const hits = [];
  for (const [x, y, z] of [
    [0, 0, 11],
    [3, 0, 12],
    [0, 0.45, 13],
    [-5, 0.6, 12],
    [2, 1, 10],
    [4, 1, 7],
    [0, 1, 6],
  ] as const) {
    const target = handRoomPoint("dooku", [x, y, z], p);
    const dx = (target[0] - eye[0]) / (target[2] - eye[2]);
    const dy = (target[1] - eye[1]) / (target[2] - eye[2]);
    const pane = firstStock(translucent, eye, dx, dy, 1, true);
    const stock = firstStock(gallery.meshes, eye, dx, dy, 1);
    if (
      pane &&
      stock &&
      pane.height > stock.height &&
      /^bridgeShell\.dooku\.bay\.\d+\.pane$/.test(pane.part)
    )
      hits.push(stock.part);
  }
  expect(hits.filter((part) => /^interior\.dooku\./.test(part)).length).toBeGreaterThanOrEqual(2);
  expect(hits.some((part) => /chair|deck|floor|table|console/i.test(part))).toBe(true);
}, 30000);

it.each(["near", "mid", "far"])(
  "does not cap or enter the aft salon threshold at %s",
  async (lod) => {
    const { hand, base } = await mountedCard();
    const p = { length: 1088, beam: 100, bridgeHeight: 100 };
    const full = await hand.build({
      ...base,
      ...p,
      lod,
      embeddedLevels: true,
      interiorView: "exterior",
    });
    // Restrict the witness to original ship stock and the real Levels bulkhead.
    // Furnishings inside the salon can obstruct farther away, not at its throat.
    const meshes = full.meshes.filter(
      (m) => !m.part.startsWith("interior.") || m.part.startsWith("interior.dooku."),
    );
    const tests = [-0.85, 0, 0.85].flatMap((x) =>
      [3.0, 3.8, 4.65, 5.3].map((y) => [x, y] as const),
    );
    const stop = handRoomPoint("dooku", [0, 0, -12.5], p)[2];
    const traversable = (candidate: readonly GalleryMesh[]) =>
      tests.every(([x, y]) => {
        const eye = handRoomPoint("dooku", [x, y, -15.1], p);
        const obstruction = firstStock(candidate, eye, 0.007, -0.003);
        return obstruction === undefined || obstruction.height > stop;
      });
    expect(traversable(meshes)).toBe(true);
    // A cap just on the inside fails immediately, even when a raised camera
    // could angle around it. Negative witness mimics the earlier stock end plate.
    const points = [
      [-1.6, 2.7, -13.6],
      [1.6, 2.7, -13.6],
      [1.6, 6.1, -13.6],
      [-1.6, 6.1, -13.6],
    ] as const;
    const blocker: GalleryMesh = {
      part: "stock",
      material: "steel",
      color: [0.3, 0.3, 0.3],
      roughness: 0.6,
      positions: new Float32Array(points.flatMap((q) => handRoomPoint("dooku", q, p))),
      indices: Uint16Array.of(0, 1, 2, 0, 2, 3),
    };
    expect(traversable([...meshes, blocker])).toBe(false);
  },
  30000,
);

/** One true plinth protrusion used to surface inside the lower pilot deck
 * under the centre chair. Reject the old drawing on every ship LOD. */
it.each(["near", "mid", "far"])(
  "keeps the forecastle below the fitted pilot deck at %s",
  async (lod) => {
    const { hand, base } = await mountedCard();
    const p = { length: 1088, beam: 100, bridgeHeight: 100 };
    const output = await hand.build({ ...base, ...p, lod, embeddedLevels: true });
    const [x, floor, z] = handRoomPoint("grievous", [0, -1.5, 5.4375], p);
    const exterior = output.meshes.filter((m) => !m.background && !m.part.startsWith("interior."));
    const down = (meshes: readonly GalleryMesh[]) =>
      axisHit(
        meshes.map((m) => ({
          part: m.part,
          appearance: m.material,
          mesh: m,
          range: { firstIndex: 0, indexCount: m.indices.length },
        })),
        x,
        z,
        1,
        1,
        floor + 1,
      );
    // The fitted opaque underside is the nearest exterior part now. Check
    // it and the original ship stock independently, so the new skin cannot
    // hide a plinth or hull that incorrectly rises through the actual deck.
    const clad = down(exterior);
    expect(clad?.part).toMatch(/^bridgeShell\.grievous\.grievous\.exterior\./);
    expect(clad?.height).toBeLessThan(floor - 0.05);
    const stock = down(exterior.filter((m) => !m.part.startsWith("bridgeShell.")));
    expect(stock?.part).toMatch(/^(?:hull|bridge\.grievous-seat)(?:$|[.#])/);
    expect(stock?.height).toBeLessThan(floor - 0.05);
  },
);

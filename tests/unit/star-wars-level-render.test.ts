import { describe, expect, it } from "vitest";
import {
  checkedGalleryValues,
  GallerySurfaceMapBudget,
  type GalleryBuilder,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { point } from "@scenurgy/levels-pack";
import { buildHangarPiece } from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-deck";
import { mainHangarCards } from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar";
import {
  planTransferCorridor,
  transferCorridorCards,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import { resolveInterior } from "@scenurgy/star-wars-pack/levels/theed-palace-interiors";
import { makeStoneFinish } from "@scenurgy/star-wars-pack/levels/theed-palace-interiors/materials";

/** @param cards - Real gallery exports. @param id - Published builder key.
 * @param preset - Selected recipe. @param edit - Numeric or toggle edits.
 * @returns Production card output, not a replacement scene. */
async function build(
  cards: readonly GalleryBuilder[],
  id: string,
  preset: number,
  edit: GalleryValues = {},
) {
  const card = cards.find((g) => g.id === id);
  const values = card?.presets[preset]?.values;
  if (!card || !values) throw Error("Missing test card: " + id);
  return card.build(checkedGalleryValues(card, { ...values, ...edit }));
}

describe("Reusable room inspection data", () => {
  it("follows the solved bend and grade, instead of aiming through a wall", async () => {
    const id = "invisible-hand-transfer-corridor";
    const c = { length: 12, turn: -54, rise: 1, cutaway: false };
    const { stage } = await build(transferCorridorCards, id, 0, c);
    const run = planTransferCorridor(c);
    const at = (t: number) => point(run.a.at, run.a.yaw, run.turn, run.length, c.rise, t);
    const camera = stage?.camera;
    if (!camera) throw Error("Missing room eye");
    expect(stage.profile).toBe("interior");
    expect(stage.lights).toHaveLength(2);
    expect(camera[0]).toBeCloseTo(at(0.055)[0]);
    expect(camera[2]).toBeCloseTo(at(0.055)[2]);
    expect(camera[4]).toBeGreaterThan(camera[1]);
    expect(camera[3]).toBeLessThan(-1);
    expect(
      (await build(transferCorridorCards, id, 0, { ...c, cutaway: true })).stage?.camera,
    ).toBeUndefined();
  });
  it("omits the finite flight-direction card outside its enclosing room", async () => {
    const gate = await build(mainHangarCards, "invisible-hand-main-hangar-gate", 0);
    expect(gate.meshes.some((m) => m.background)).toBe(false);
    expect(gate.stage?.sky).toBe("stars");
    const closed = await build(mainHangarCards, "invisible-hand-main-hangar-gate", 1);
    expect(closed.stage?.sky).not.toBe("stars");
  });
  it("keeps a 38 m palace wall in phase through negative coordinates and across a seam", () => {
    const finish = makeStoneFinish(resolveInterior(), 1);
    const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
    const face = (a: number, b: number) =>
      finish("base", new Float32Array([a, 0, 0, b, 0, 0, b, 8, 0, a, 8, 0]), normals).surfaceMap;
    const wide = face(-19, 19),
      left = face(-19, 2),
      right = face(2, 19);
    if (!wide || !left || !right) throw Error("Missing quarry stock");
    expect(wide.repeatV).toBe(true);
    expect(wide.uv[0]).toBeCloseTo(-19 / 5.12);
    expect(wide.uv[2]).toBeCloseTo(19 / 5.12);
    expect(left.uv[2]).toBe(right.uv[0]);
    expect(left.rgba === right.rgba).toBe(true);
  });
  it("keeps density under footprint edits and charges the shared pixels just once", async () => {
    for (const size of [12, 24]) {
      const { meshes } = await buildHangarPiece("lane", 0, {}, size, 26);
      const budget = new GallerySurfaceMapBudget();
      let bytes = 0,
        uvBytes = 0,
        maxError = 0;
      for (const m of meshes) {
        const map = m.surfaceMap;
        if (!map) throw Error("Missing deck grain");
        expect(map.repeatV).toBe(true);
        bytes += budget.bytes(map, m.positions.length / 3);
        uvBytes += map.uv.byteLength;
        for (let i = 0, j = 0; i < m.positions.length; i += 3, j += 2) {
          const du = ((m.positions[i] ?? NaN) - (m.positions[0] ?? NaN)) / 6.4;
          const dv = ((m.positions[i + 2] ?? NaN) - (m.positions[2] ?? NaN)) / 6.4;
          maxError = Math.max(
            maxError,
            Math.abs((map.uv[j] ?? NaN) - (map.uv[0] ?? NaN) - du),
            Math.abs((map.uv[j + 1] ?? NaN) - (map.uv[1] ?? NaN) - dv),
          );
        }
      }
      expect(maxError).toBeLessThan(1e-5);
      expect(bytes - uvBytes).toBe(512 * 512 * 4);
    }
    const far = await buildHangarPiece("lane", 2);
    expect(far.meshes.some((m) => m.surfaceMap)).toBe(false);
  });
});

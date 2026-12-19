import { expect, it } from "vitest";
import { handHangarFrame } from "@scenurgy/star-wars-pack/spacecraft/invisible-hand/hangar-frame";
import { buildEmbeddedHandHangar } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/embedded-hangar";
import { buildMainHangar } from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar";
const p = { length: 1088, beam: 100, bayOpening: 100 };
it.each([0, 1, 2] as const)(
  "retains both field membranes, the clear hull envelope and one continuous deck at LOD %s",
  async (lod) => {
    const meshes = await buildEmbeddedHandHangar(lod, p);
    const frame = handHangarFrame(p, 1);
    const shield = meshes.find((draw) => draw.material.endsWith(".field"));
    expect(shield?.opacity).toBeGreaterThan(0);
    expect(shield?.opacity).toBeLessThan(0.35);
    const faces = shield?.surfaces?.map((s) => s.part) ?? [];
    expect(faces.some((s) => s.includes("main.forward.screen"))).toBe(true);
    expect(faces.some((s) => s.includes("main.aft.screen"))).toBe(true);
    expect(meshes.every((draw) => !draw.background && draw.part === "hangar")).toBe(true);
    const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (const draw of meshes)
      for (let i = 0; i < draw.positions.length; ++i) {
        const axis = (i % 3) * 2,
          v = draw.positions[i]!;
        b[axis] = Math.min(b[axis]!, v);
        b[axis + 1] = Math.max(b[axis + 1]!, v);
      }
    const s = p.length / 1000;
    expect(b[0]).toBeGreaterThan(-97 * s);
    expect(b[1]).toBeLessThan(97 * s);
    expect(b[2]).toBeCloseTo(frame.walkMin[1], 2);
    expect(b[3]).toBeLessThan(12 * s);
    expect(b[4]).toBeGreaterThan(-252 * s);
    expect(b[5]).toBeLessThan(-92 * s);
    expect(frame.touchdown[1]).toBe(frame.walkMin[1]);
    expect(meshes.flatMap((m) => m.surfaces ?? []).some((g) => g.part.includes("deck."))).toBe(
      true,
    );
  },
  30000,
);
it("uses the same physical aperture and respects moving shutters at both sides", () => {
  const opposite = handHangarFrame(p, -1),
    a = handHangarFrame(p, 1);
  expect(a.threshold[0]).toBe(-opposite.threshold[0]);
  expect(opposite.outward).toEqual([-1, 0, 0]);
  expect(a.open).toBe(true);
  expect(handHangarFrame({ ...p, bayOpening: 0 }, 1).open).toBe(false);
  const half = handHangarFrame({ ...p, bayOpening: 50 }, 1);
  expect(half.halfWidth).toBeCloseTo(37.359375 * 1.088);
  expect(half.threshold[2]).toBeCloseTo(-134.640625 * 1.088);
  expect(half.threshold[2] - half.halfWidth).toBeCloseTo(-172 * 1.088);
  expect(half.threshold[2] + half.halfWidth).toBeCloseTo(a.threshold[2] + a.halfWidth);
  expect(half.touchdown).toEqual(a.touchdown);
  expect(handHangarFrame({ ...p, bayOpening: 2 }, 1).open).toBe(false);
  expect(handHangarFrame({ ...p, beam: 125 }, 1).threshold[0]).toBeCloseTo(a.threshold[0] * 1.25);
});
it("publishes both Levels gates only for the through-deck variant", async () => {
  const room = await buildMainHangar(2, { throughFlight: true });
  expect(room.ports.filter((q) => q.contract.endsWith("flight-mouth"))).toHaveLength(2);
  const original = await buildMainHangar(2);
  expect(original.ports.filter((q) => q.contract.endsWith("flight-mouth"))).toHaveLength(1);
}, 30000);

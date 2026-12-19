import { expect, it } from "vitest";
import { openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";
import { decodeThermal, thermalPlan } from "@scenurgy/buildings-pack/thermal/parameters";
import { receivingPad } from "../../../asset-packs/buildings/thermal/receiving";

const ring = (a: number, b: number, c: number, d: number) => [
  { x: a, z: b },
  { x: c, z: b },
  { x: c, z: d },
  { x: a, z: d },
];
const map = (seed: number): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  context: { era: "modern", region: "russia", density: 0.65 },
  features: [
    { id: "industry-city", kind: "area", role: "city", points: ring(-680, -680, 680, 680) },
    {
      id: "industry-east-bank",
      kind: "area",
      role: "district",
      points: ring(828, -187, 1128, 193),
      context: { industry: 0.92, landUse: "industrial" },
    },
    {
      id: "industry-service-road",
      kind: "line",
      role: "road",
      width: 12,
      points: [
        { x: 836, z: -220 },
        { x: 836, z: 220 },
      ],
    },
  ],
});

it("leaves a compact, entirely occupied hall frontage or an explicitly disabled store alone", () => {
  const small = decodeThermal({
    hallSpan: 26,
    hallDepth: 20,
    wings: 0,
    towers: 0,
    stacks: 1,
    receiving: 1,
  });
  expect(receivingPad(thermalPlan(small), small)).toBeUndefined();
  const wide = decodeThermal({ towers: 6, doubleRow: false, receiving: 0.9 });
  expect(receivingPad(thermalPlan(wide), wide)).toBeDefined();
  expect(receivingPad(thermalPlan(wide), { ...wide, receiving: 0 })).toBeUndefined();
  expect(thermalPlan(wide)).toEqual(thermalPlan({ ...wide, receiving: 0 }));
});

it.each([
  [1, -1],
  [6, 1],
] as const)(
  "fits the actual covered store and stock behind the loading lane in district seed %s",
  async (seed, side) => {
    const drawing = openVectorGeneration(map(seed));
    const expected = [".apron", ".roof", ".post.outer", ".stack", ".reel"];
    for (const lod of [1, 2] as const) {
      const page = await drawing.page({ page: { x: 7, z: 0 }, lod });
      expect(page.issues).toEqual([]);
      const built = page.instances.find(
        (i) => i.classId === "thermal" && i.source === "industry-east-bank",
      );
      if (!built) throw Error("Generated compound missing");
      const pins = decodeThermal(built.params),
        plan = thermalPlan(pins),
        pad = receivingPad(plan, pins);
      if (!pad) throw Error("Missing fitted pad");
      expect(pad.side).toBe(side);
      const ids = new Set<string>();
      let edge = -Infinity,
        inn = Infinity,
        avgBase = Infinity,
        roadEdge = Infinity;
      for (const mesh of built.meshes)
        for (const surface of mesh.surfaces ?? []) {
          const id = surface.sourcePart ?? surface.part,
            own = id.startsWith("yard.receiving.");
          const road = id === (side > 0 ? "yard.lane.east" : "yard.lane.west");
          if (!own && !road) continue;
          if (own) ids.add(id);
          for (let j = surface.firstIndex; j < surface.firstIndex + surface.indexCount; j++) {
            const k = 3 * Number(mesh.indices[j]),
              x = Number(mesh.positions[k]) * side,
              y = Number(mesh.positions[k + 1]),
              z = Number(mesh.positions[k + 2]);
            if (road) {
              roadEdge = Math.min(roadEdge, x);
              continue;
            }
            expect(x).toBeGreaterThanOrEqual(pad.mouth - pad.width - 0.02);
            expect(x).toBeLessThanOrEqual(pad.mouth + 0.02);
            expect(Math.abs(z - pad.z)).toBeLessThanOrEqual(pad.length / 2 + 0.03);
            if (id.endsWith(".apron")) {
              edge = Math.max(edge, x);
              if (y > 0) avgBase = Math.min(avgBase, y);
              continue;
            }
            inn = Math.min(inn, pad.mouth - x);
            for (const c of plan.children) {
              if (["powerhouse", "office", "workshop"].includes(c.role)) {
                const dx = Math.abs(x * side - c.x) - c.width / 2,
                  dz = Math.abs(z - c.z) - c.depth / 2;
                if (Math.max(dx, dz) < 1.4)
                  throw Error("Loading canopy or contents intersect " + c.id);
              }
            }
          }
        }
      for (const suffix of expected)
        expect([...ids].some((id) => id.startsWith("yard.receiving" + suffix))).toBe(true);
      expect(edge).toBeCloseTo(roadEdge, 3);
      expect(avgBase).toBeCloseTo(0.026, 3);
      expect(inn).toBeGreaterThan(2.85);
      expect([...ids].some((id) => id.includes(".winding"))).toBe(lod < 2);
    }
  },
  119000,
);

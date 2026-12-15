import { describe, expect, it } from "vitest";
import { openVectorGeneration, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { createResolver } from "@scenurgy/generation-pack/providers";
import { pageBounds } from "@scenurgy/generation-pack/authoring";
import { clearWalk, frontages, openUse, relative, streets } from "@scenurgy/generation-pack/urban";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

const plots = [
  { name: "Mixed-use metro", seed: 60343, density: 1, x: 0, use: "pocket", gap: 6.288766 },
  {
    name: "Snowbound neighbourhood",
    seed: 71863,
    density: 0.65,
    x: -1,
    use: "play",
    gap: 4.771864,
  },
] as const;
function sample(p: (typeof plots)[number]): VectorMap {
  const map = urbanExamples.find((i) => i.name === p.name)?.map;
  if (!map) throw Error("Missing " + p.name);
  return {
    ...map,
    seed: p.seed,
    context: {
      ...map.context,
      density: p.density,
      urbanDetail: 1,
      snow: 0,
      ...(p.x < 0 && { warmth: 0.63 }),
    },
  };
}
function bank(map: VectorMap, x: number) {
  const page = { x, z: 0 },
    land = surfaceFor(map);
  const input = {
    map,
    page,
    bounds: pageBounds(page),
    lod: 0 as const,
    resolve: createResolver(),
    reservations: [],
    contextAt: () => map.context ?? {},
  };
  return frontages(streets(input, land), input, land);
}
describe("Public court returns", () => {
  it.each(plots)(
    "joins a $use across its own $gap m setback without a step",
    async (p) => {
      const map = sample(p),
        row = bank(map, p.x);
      const plot = row.find((item) => item.courtLink);
      expect(plot).toBeDefined();
      if (!plot?.courtLink) throw Error("Missing constrained walk");
      const link = plot.courtLink;
      expect(openUse(plot, map.seed)).toBe(p.use);
      expect(link.width).toBeCloseTo(p.gap, 5);
      expect(link.depth).toBe(clearWalk);
      const here = relative(plot.at, plot.yaw, link.at);
      const sign = Math.sign(here.x);
      const next = row.find(
        (item) =>
          item.station === plot.station - sign &&
          item.corridor === plot.corridor &&
          item.block === plot.block &&
          item.yaw === plot.yaw,
      );
      if (!next) throw Error("Missing neighbouring public pavement");
      expect(next.returns.some((r) => r.options[0]?.params?.side === sign)).toBe(true);
      for (const [pad, side] of [
        [plot, sign],
        [next, -sign],
      ] as const) {
        const local = relative(pad.at, pad.yaw, link.at);
        expect(local.x * side).toBeCloseTo((pad.pavingWidth + link.width) / 2, 6);
        expect(local.z).toBeCloseTo((pad.depth + clearWalk) / 2, 6);
      }
      if (p.x < 0)
        expect(bank(map, 0).find((item) => item.id === plot.id)?.courtLink).toEqual(link);
      for (const lod of [0, 2] as const) {
        const context = { ...map.context, snow: lod ? 1 : 0, urbanDetail: lod ? 0 : 1 };
        const page = await openVectorGeneration({ ...map, context }).page({
          page: { x: p.x, z: 0 },
          lod,
        });
        expect(page.issues).toEqual([]);
        const paving = page.instances.find((item) => item.id === plot.id + ":paving");
        const walk = page.instances.find((item) => item.id === link.id);
        expect(walk?.classId).toBe("public-paving");
        expect(walk?.at.y).toBe(paving?.at.y);
        expect(walk?.at).toMatchObject(link.at);
      }
    },
    30000,
  );
  it("does not pave even a small authored no-build island inside a gap", () => {
    const map = sample(plots[0]),
      garden = bank(map, 0).find((item) => item.courtLink);
    if (!garden?.courtLink) throw Error("Missing control garden");
    const { x, z } = garden.courtLink.at;
    const points: XZ[] = [
      { x: x - 0.2, z: z - 0.2 },
      { x: x + 0.2, z: z - 0.2 },
      { x: x + 0.2, z: z + 0.2 },
      { x: x - 0.2, z: z + 0.2 },
    ];
    const veto: VectorMap = {
      ...map,
      features: [
        ...map.features,
        { id: "Gate-veto", kind: "area", role: "context", points, context: { density: 0 } },
      ],
    };
    const revised = bank(veto, 0).find((item) => item.id === garden.id);
    expect(revised?.at).toEqual(garden.at);
    expect(revised?.courtLink).toBeUndefined();
  });
});

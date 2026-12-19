import {
  planUtilities,
  wireGeometry,
  type RoadPiece,
} from "@scenurgy/generation-pack/urban";
import { createResolver, type Context } from "@scenurgy/generation-pack";
import {
  poleArm,
  studSocket,
} from "@scenurgy/utilities-pack/service-pole/sockets";
import { describe, expect, it } from "vitest";

const road: RoadPiece = {
  id: "utility-test",
  source: "road",
  classId: "road",
  at: { x: 70, y: 5.08, z: 28 },
  yaw: Math.PI / 7,
  route: {
    links: [{ from: 0, to: 1, width: 12 }],
    nodes: [
      { x: 0, y: 0, z: -52 },
      { x: 0, y: 0, z: 52 },
    ],
  },
};
const full = (region: NonNullable<Context["region"]>) => (): Context => ({
  era: "modern",
  region,
  overheadUtilities: 1,
});

describe("Local overhead utility lines", () => {
  it("uses one authored strength for both styles, preserving absence and decisive exclusions", () => {
    expect(planUtilities(road, 14, () => ({}))).toBeUndefined();
    expect(
      planUtilities(road, 14, () => ({
        region: "russia",
        overheadUtilities: 0,
      })),
    ).toBeUndefined();
    expect(
      planUtilities(road, 14, () => ({
        era: "medieval",
        overheadUtilities: 1,
      })),
    ).toBeUndefined();
    expect(
      planUtilities({ ...road, classId: "bridge" }, 14, full("russia")),
    ).toBeUndefined();
    const link = { from: 0, to: 1, width: 6 };
    expect(
      planUtilities(
        { ...road, route: { ...road.route, links: [link] } },
        14,
        full("russia"),
      ),
    ).toBeUndefined();
    const ru = planUtilities(road, 14, full("russia"));
    const us = planUtilities(road, 14, full("american"));
    expect(ru?.poles.stock).toBe("stone");
    expect(us?.poles.stock).toBe("wood");
    expect(ru?.posts).toEqual(us?.posts);
    const gap = ({ z }: { z: number }): Context => ({
      region: "russia",
      overheadUtilities: z > 35 && z < 45 ? 0 : 1,
    });
    expect(planUtilities(road, 14, gap)).toBeUndefined();
  });

  it("hits native pole sockets with continuous bounded sag at every representation", async () => {
    const plan = planUtilities(road, 14, full("russia"));
    const a = plan?.posts[0];
    const b = plan?.posts[1];
    if (!plan || !a || !b) throw Error("Expected several connected poles");
    const native = createResolver([], { domain: "exterior" });
    const arm = poleArm(plan.poles, 0);
    const cap = studSocket(arm, -1, 0);
    for (const [lod, steps, sides] of [
      [0, 12, 6],
      [1, 8, 4],
      [2, 5, 4],
    ] as const) {
      const result = await native({
        id: "pole-test",
        seed: 0,
        classId: "service-pole",
        providerId: "utilities.service-pole",
        context: { region: "russia", era: "modern" },
        params: plan.poles,
        lod,
      });
      expect(result.issue).toBeUndefined();
      expect(result.asset?.params).toMatchObject(plan.poles);
      const mesh = wireGeometry(plan, lod);
      const ring = (t: number, c: number) =>
        Array.from(
          { length: sides },
          (_, j) => mesh.positions[(t * sides + j) * 3 + c] ?? 0,
        ).reduce((sum, v) => sum + v, 0) / sides;
      expect(ring(0, 0)).toBeCloseTo(a.x + cap.x, 5);
      expect(ring(0, 1)).toBeCloseTo(a.y + cap.y, 5);
      expect(ring(steps, 1)).toBeCloseTo(b.y + cap.y, 5);
      expect(ring(steps, 2)).toBeCloseTo(b.z, 5);
      expect(ring(Math.floor(steps / 2), 1)).toBeLessThan(a.y + cap.y - 0.5);
      expect(ring(Math.floor(steps / 2), 1)).toBeGreaterThan(6.0);
      expect(mesh.surfaces?.length).toBe((plan.posts.length - 1) * 4);
    }
  }, 20_000);
});

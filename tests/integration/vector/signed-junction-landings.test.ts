import { expect, it } from "vitest";
import { openVectorGeneration, owner } from "@scenurgy/generation-pack";
import { directTraffic, relative, type RoadPiece, type StreetLink } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

// Rotate a through collector and a pair of quieter streets. Signed widths
// refer to each outward approach, not to the world axes or the through pair.
function junction(walks: StreetLink["walks"]): RoadPiece {
  return {
    id: "local", source: "district", classId: "junction", at: { x: -126, y: 5.08, z: 7 }, yaw: 0.57,
    route: {
      nodes: [[0, 0], [0, 11], [11, 0], [0, -11], [-11, 0]]
        .map(([x = 0, z = 0]) => ({ x, z, y: 0 })),
      links: [10.6, 8.8, 10.6, 8.8].map((width, i) => ({
        from: 0, to: i + 1, width, ...(i === 1 && walks && { walks }),
      })),
    },
  };
}

for (const region of ["russia", "american"] as const) {
  it("keeps a supported crossing and the same incoming signal across signed banks in " + region, () => {
    const plan = (walks: StreetLink["walks"]) => {
      const flow = directTraffic(junction(walks), { region, density: 0.92 });
      if (!flow) throw Error("Missing collector signals");
      return flow;
    };
    const stock = plan(undefined);
    for (const widths of [[1.25, 1.65], [1.65, 1.25]] as const) {
      const paired = plan(widths);
      expect(paired.posts).toEqual(stock.posts);
      expect(paired.route.links.every((l) => l.crossing)).toBe(true);
    }
    for (const widths of [[0, 1.75], [1.75, 0], [1.2, 1.75]] as const) {
      const flow = plan(widths);
      expect(flow.route.links.map((l) => !!l.crossing)).toEqual([true, false, true, true]);
      expect(flow.posts).toHaveLength(4);
      const post = flow.posts[1]!;
      expect(post).toMatchObject({ id: stock.posts[1]!.id, yaw: stock.posts[1]!.yaw,
        classId: "traffic-signal", params: { phase: "red" } });
      const p = relative(junction(widths).at, post.yaw, post.at);
      expect(p.z).toBeCloseTo(10.66);
      expect(p.x).toBeCloseTo(widths[0] ? -4.22 : 4.22);
    }
    expect(plan([0, 0]).posts).toEqual(stock.posts.filter((_, i) => i !== 1));
  });
}

it("retains paired approaches and physically supports every remaining indication in River town", async () => {
  const town = russiaWorldExamples.find(({ map }) => map.seed === 23041 && !map.context?.winter);
  if (!town) throw Error("Missing River town");
  const session = openVectorGeneration(town.map);
  for (const [x, cx, cz, controls, painted] of [
    [0, 19.59, -231.15, ["yield"], []],
    [1, 210.64, -216.07, ["priority", "priority", "yield", "yield"], ["e0", "e2"]],
  ] as const) {
    const page = { x, z: -2 };
    const result = await session.page({ page, lod: 1 });
    expect(result.issues).toEqual([]);
    const hub = result.instances.find((p) => p.classId === "junction" &&
      Math.hypot(p.at.x - cx, p.at.z - cz) < 0.05);
    if (!hub) throw Error("Missing one-sided junction");
    const parts = new Set(hub.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []));
    for (const edge of ["e0", "e1", "e2", "e3"]) {
      const served = painted.some((p) => p === edge);
      const prefix = "network.link." + edge + ".";
      expect(parts.has(prefix + "crossing.1.stripe.0")).toBe(served);
      for (const side of ["left", "right"])
        expect(parts.has(prefix + side + ".zebra-ramp")).toBe(served);
    }
    // Sample the projected support the vehicle sees, not a nominal link
    // height. The old yield stood 15 cm above bare asphalt at both hubs.
    const grid = new SurfaceGrid({ min: { x: x * 128, z: -256 }, max: { x: (x + 1) * 128, z: -128 } });
    for (const mesh of hub.meshes) Array.from(grid.add(hub, mesh));
    const posts = result.instances.filter((p) => p.classId === "traffic-sign" &&
      Math.hypot(p.at.x - cx, p.at.z - cz) < 15);
    expect(posts.map((p) => p.params?.symbol).sort()).toEqual(controls);
    for (const post of posts) {
      expect(owner(post.at)).toEqual(page);
      for (const dx of [-0.06, 0.06])
        for (const dz of [-0.06, 0.06]) {
          const support = grid.sample(post.at.x + dx, post.at.z + dz);
          expect(support?.kind).toBe("walk");
          expect(support?.y).toBeCloseTo(post.at.y, 3);
        }
    }
  }
}, 30000);

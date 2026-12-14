import { expect, it } from "vitest";
import { buildVenatorInspection as inspect } from "@scenurgy/star-wars-pack/levels/venator/installation";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";

it("drops the free starboard lining but keeps the port rim intact across successive stern cuts", async () => {
  const model = await inspect({ destructible: true, lod: "mid" });
  const state = createGalleryDamageSession(model);
  const cut = (x: number, z: number) => {
    const hit = state.pick([x * 1.137, 250, z * 1.137], [0, -1, 0]);
    if (!hit) throw Error("Missing stern stock");
    return state.impact(hit, 0.92, 1.45);
  };
  // Short two-sided segments through old, measured triangle interiors.
  // These are not long rays which can also hit the opposite engine wall.
  const front = cut(0, -367);
  const first = state.pick([59.41175, -45.60622, -447.53818], [0, -1, 0], 0.12);
  const second = state.pick([63.07894, -41.56291, -442.63245], [0, 0, -1], 0.12);
  const rim = model.meshes.length;
  expect(state.meshes[rim]?.indices.length).toBeGreaterThan(0);
  expect(
    front.detached?.some((g) => g.sources.includes(rim) && g.sources.some((i) => i < rim)),
  ).toBe(true);
  cut(11, -352);
  // At port the second edit used to tear the neighbouring facet away
  // from a long, thin triangle, leaving it isolated. Probe both sides
  // of their shared edge: this lip still has a real path to the rim.
  const sliver = state.pick([-66.83472, -37.01416, -416.42249], [0, 0, -1], 0.12);
  const neighbour = state.pick([-71.99351, -31.87185, -417.98964], [0, 0, -1], 0.12);
  expect(state.meshes[rim]?.indices.length).toBeGreaterThan(0);
  expect([first, second]).toEqual([undefined, undefined]);
  expect(sliver).toMatchObject({ mesh: rim, part: "portMainDrive" });
  expect(neighbour).toMatchObject({ mesh: rim, part: "portMainDrive" });
}, 30000);

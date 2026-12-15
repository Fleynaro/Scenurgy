import { expect, it } from "vitest";
import { createResolver, openVectorGeneration, pageBounds } from "@scenurgy/generation-pack";
import { frontages, streets, relative } from "@scenurgy/generation-pack/urban";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { packetBytes, readPacket, type Stamp } from "../../../apps/client/generation/packet";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

it("serves a corner home only from the surviving section of a re-routed local street", async () => {
  const map = urbanExamples.find((x) => x.name === "Hillside homes")?.map;
  if (!map) throw Error("Missing hillside drawing");
  const surface = surfaceFor(map);
  const page = { x: 1, z: -1 };
  const stamp: Stamp = { page, lod: 0, epoch: 1, revision: 1 };
  const input = {
    map,
    page,
    bounds: pageBounds(page),
    contextAt: () => map.context ?? {},
    lod: stamp.lod,
    resolve: createResolver(),
    reservations: [],
  };
  const plan = streets(input, surface);
  const plots = frontages(plan, input, surface);
  const home = plots.find((p) => Array.from(plan.fronts.keys()).some((r) => r.id === p.corridor));
  const road = Array.from(plan.fronts.keys()).find((p) => p.id === home?.corridor);
  if (!home || !road) throw Error("Missing eligible corner");
  const span = road.route.links[0],
    origin = road.route.nodes[0],
    finish = road.route.nodes[1];
  if (!span || !origin || !finish) throw Error("Missing physical road span");
  expect(span.deck).toBeUndefined();
  expect(home.kerbReach).toBeGreaterThan(0);
  const p = relative(road.at, road.yaw, home.at);
  expect(Math.abs(p.x) - home.depth / 2 - home.verge - home.kerbReach).toBeCloseTo(
    span.width / 2,
    6,
  );
  expect(p.z - home.width / 2).toBeGreaterThan(origin.z);
  expect(p.z + home.width / 2).toBeLessThan(finish.z);
  expect(Math.sign(Math.sin(home.yaw - road.yaw))).toBe(-Math.sign(p.x));
  expect(home.bench?.deck).toBeGreaterThan(surface.groundAt(home.at));

  const adjacent = { x: 0, z: -1 };
  const alt = { ...input, page: adjacent, bounds: pageBounds(adjacent) };
  const lease = frontages(streets(alt, surface), alt, surface).find((p) => p.id === home.id);
  expect(lease).toEqual(home);
  // A private garden corner never displaces a pre-existing plot.
  const untapped = frontages({ ...plan, fronts: new Map() }, input, surface);
  expect(plots.filter((p) => untapped.some((q) => q.id === p.id))).toEqual(untapped);
  expect(untapped.some((p) => p.id === home.id)).toBe(false);
  const restricted = { ...input, contextAt: () => ({ density: 0 }) };
  expect(frontages(plan, restricted, surface).some((p) => p.id === home.id)).toBe(false);
  const held = {
    ...input,
    reservations: [{ id: "reserved", bounds: { min: home.at, max: home.at } }],
  };
  expect(frontages(plan, held, surface).some((p) => p.id === home.id)).toBe(false);
  const world = openVectorGeneration(map);
  const near = await world.page({ page, lod: 0 });
  expect(near.issues).toEqual([]);
  expect(packetBytes(readPacket({ stamp, result: near, elapsedMs: 0 }, stamp))).toBeLessThan(
    LIMITS.pageBytes,
  );
  const primary = near.instances.filter((p) => p.id === home.id);
  expect(primary.map((p) => p.classId)).toEqual(["house"]);
  const walk = near.instances.find((i) => i.id === home.id + ":paving");
  if (!walk) throw Error("Missing approach");
  const edge = relative(road.at, road.yaw, walk.at);
  expect(Math.abs(edge.x) - Number(walk.params?.depth) / 2).toBeCloseTo(span.width / 2, 5);
  const far = await world.page({ page, lod: 2 });
  const feature = far.instances.find((p) => p.id === home.id);
  expect(feature?.at).toEqual(primary[0]?.at);
  expect(feature?.yaw).toBe(primary[0]?.yaw);
}, 60000);

import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  createResolver,
  openVectorGeneration,
  validateMap,
  pageBounds,
  LIMITS,
  owner,
  type Instance,
  type Page,
  type VectorMap,
  type XYZ,
} from "@scenurgy/generation-pack";
import { streets, relative, stairRise, routeProviders, buildUrban } from "@scenurgy/generation-pack/urban";
import { masonryAccess } from "@scenurgy/generation-pack/providers";
import { skyFor } from "@scenurgy/generation-pack/sky";
import { examples } from "../../../apps/client/generation/examples";
import { frameFor } from "../../../apps/client/generation/vectors";
import { prepareChannels } from "../../../apps/client/generation/channels";
import { buffers, packetBytes, readPacket } from "../../../apps/client/generation/packet";

function town(): VectorMap {
  const map = examples.find((e) => e.name === "Warm Masonry Hilltown")?.map;
  if (!map) throw Error("Missing hilltown");
  return map;
}

const stock = (items: readonly Instance[]) => items.filter((i) => i.classId.startsWith("masonry-"));
const outdoor = new Set([
  "terrain",
  "grass",
  "rock",
  "shrub",
  "flower",
  "tree",
  "road",
  "junction",
  "public-paving",
]);

function lightHost(i: Instance): boolean {
  return i.classId === "masonry-house" || i.classId === "masonry-loggia";
}

/** Automatic lamps are children of a marked native house or loggia.
 * Allow no unrelated light, and keep the entrance and arcade clear. */
function mountedMasonryLight(lamp: Instance, host: Instance | undefined): boolean {
  if (
    !host ||
    host.providerId !== "buildings.masonry-town" ||
    host.context?.era !== "medieval" ||
    lamp.classId !== "wall-oil-lantern" ||
    lamp.providerId !== "indoor-props.period-light" ||
    lamp.context?.era !== "medieval" ||
    lamp.params?.lightMode !== "auto" ||
    lamp.source !== host.source ||
    Math.abs(lamp.yaw - host.yaw) >= 0.0001 ||
    Math.abs(lamp.at.y - host.at.y) >= 0.0001
  )
    return false;
  const access = masonryAccess(host.params ?? {});
  if (!access?.entrance) return false;
  const { entrance } = access;
  const local = relative(host.at, host.yaw, lamp.at);
  if (Math.abs(local.z - entrance.z) > 0.0751) return false;
  const lateral = Math.abs(local.x - entrance.x);
  return host.classId === "masonry-loggia"
    ? lateral >= access.routeWidth * 0.5 + 0.1299 &&
        lateral <= access.routeWidth * 0.5 + 0.4701 &&
        access.blocks.some(
          (bearing) =>
            Math.abs(bearing.x - local.x) < 0.0001 &&
            Math.abs(bearing.z + bearing.depth * 0.5 - entrance.z) < 0.001,
        )
    : lateral >= 1.4399 && lateral <= 2.1701;
}

/** @param site - Native base frame, positive Z downhill.
 * @param items - Two signed owners. Include every visible obstruction, not
 * just the provider's nominal rectangles. Prepare a small ray bucket for
 * one traversal in court-local coordinates: every 52 mm, across three tracks.
 * @returns True foot support and head clearance, in global metres. */
function floorAt(site: Instance, items: readonly Instance[]) {
  const tris: { a: XYZ; b: XYZ; c: XYZ; det: number; ground: boolean }[] = [];
  for (const i of items) {
    if (
      i.classId !== "terrain" &&
      !i.meshes.some((m) => m.part === "horizon") &&
      Math.hypot(i.at.x - site.at.x, i.at.z - site.at.z) > 52 &&
      i.classId !== "road"
    )
      continue;
    const cos = Math.cos(i.yaw),
      sin = Math.sin(i.yaw);
    for (const m of i.meshes) {
      const vertex = (idx: number) => {
        const j = Number(m.indices[idx]) * 3,
          x = Number(m.positions[j]),
          z = Number(m.positions[j + 2]);
        const p = relative(site.at, site.yaw, {
          x: i.at.x + x * cos + z * sin,
          z: i.at.z - x * sin + z * cos,
        });
        return { ...p, y: i.at.y + Number(m.positions[j + 1]) };
      };
      for (let k = 0; k < m.indices.length; k += 3) {
        const a = vertex(k),
          b = vertex(k + 1),
          c = vertex(k + 2);
        if (
          Math.min(a.x, b.x, c.x) > 0.55 ||
          Math.max(a.x, b.x, c.x) < -0.55 ||
          Math.min(a.z, b.z, c.z) > 12 ||
          Math.max(a.z, b.z, c.z) < -22
        )
          continue;
        const det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
        if (Math.abs(det) > 1e-8) tris.push({ a, b, c, det, ground: i.classId === "terrain" });
      }
    }
  }
  return (x: number, z: number, baseline: number) => {
    let support = -Infinity,
      overhead = Infinity,
      soil = -Infinity;
    for (const { a, b, c, det, ground } of tris) {
      const s = ((x - a.x) * (c.z - a.z) - (z - a.z) * (c.x - a.x)) / det;
      const t = ((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x)) / det;
      if (s < -0.000002 || t < -0.000002 || s + t > 1.000002) continue;
      const y = a.y + s * (b.y - a.y) + t * (c.y - a.y);
      if (ground) soil = Math.max(soil, y);
      else if (y <= baseline + 0.208) support = Math.max(support, y);
      else overhead = Math.min(overhead, y);
    }
    if (
      !Number.isFinite(support) ||
      Math.abs(support - baseline) > 0.198 ||
      overhead - support < 1.92 ||
      soil > support + 0.007
    )
      throw Error(
        "Discontinuous climb: " + JSON.stringify({ x, z, baseline, support, overhead, soil }),
      );
    return support;
  };
}
/** @param cluster - Surveyed positions, not a precomputed tape of camera points.
 * @param representation - Native or massed triangles across both pages.
 * @returns Measured tread heights including the supporting roadway on both sides. */
function traverse(cluster: readonly Instance[], representation: readonly Instance[]) {
  const stair = cluster.find((i) => i.classId === "masonry-court"),
    hall = cluster.find((i) => i.classId === "masonry-loggia");
  if (!stair || !hall) throw Error("Missing either end");
  expect(owner(stair.at)).toEqual({ x: 0, z: 1 });
  expect(owner(hall.at)).toEqual({ x: -1, z: 1 });
  const a = masonryAccess(stair.params ?? {}),
    b = masonryAccess(hall.params ?? {});
  if (!a?.high || !a.low || !b?.entrance || !b.exit) throw Error("Missing passage");
  expect(a.high.y - a.low.y).toBeGreaterThan(0.26);
  expect(Math.min(a.routeWidth, b.routeWidth)).toBeGreaterThan(1.6);
  const portal = relative(stair.at, stair.yaw, hall.at);
  expect(Math.cos(stair.yaw - hall.yaw)).toBeCloseTo(1, 6);
  expect(portal.x + b.entrance.x).toBeCloseTo(0, 5);
  const top = portal.z + Number(hall.params?.depth) / 2;
  expect(a.high.z - top).toBeCloseTo(4, 5);
  const floor = floorAt(stair, representation);
  let change = 0;
  for (const offset of [-0.46, 0, 0.46]) {
    const low = floor(offset, a.low.z + 0.16, stair.at.y - 0.09);
    const high = floor(offset, a.high.z - 0.16, stair.at.y + a.high.y - 0.09);
    expect(high - low).toBeCloseTo(a.high.y, 1);
    let last = low;
    for (let z = a.low.z + 1.55; z > portal.z + b.exit.z - 0.16; z -= 0.052) {
      const y = floor(offset, z, last);
      change = Math.max(change, Math.abs(y - last));
      last = y;
    }
    expect(last).toBeCloseTo(hall.at.y, 1);
    // The centreline mortar key rises exactly 3 mm at Near. Sample
    // contact on the bearing slab next to it in all three tiers.
    const bearingX = offset === 0 ? 0.048 : offset;
    expect(floor(bearingX, a.low.z - 0.19, stair.at.y)).toBeCloseTo(stair.at.y + 0.022, 3);
    expect(floor(bearingX, a.high.z + 0.19, stair.at.y + a.high.y)).toBeCloseTo(
      stair.at.y + a.high.y,
      3,
    );
  }
  return { rise: a.high.y, change };
}

it("declines impossible rises without a detached receiving arcade", async () => {
  expect(stairRise(5, 5.05, 14)).toBeUndefined();
  expect(stairRise(5, 7.1, 14)).toBeUndefined();
  expect(stairRise(5, 6.3, 7.2)).toBeUndefined();
  const map = town();
  expect(owner(frameFor(map.features, map.mode))).toEqual({ x: 0, z: 1 });
  expect(validateMap(JSON.parse(JSON.stringify(map))).map?.context).toEqual(map.context);
  for (const modify of [
    { context: { ...map.context, urbanRelief: 0 } },
    { seed: 8004 },
    { context: { ...map.context, density: 0 } },
  ]) {
    const run = openVectorGeneration({ ...map, ...modify });
    for (const x of [0, -1]) {
      const r = await run.page({ page: { x, z: 1 }, lod: 2 });
      expect(r.issues).toEqual([]);
      const items = stock(r.instances);
      expect(items.some((i) => i.classId !== "masonry-house")).toBe(false);
      if (modify.context?.density === 0) expect(items).toHaveLength(0);
    }
  }
}, 45000);

for (const seed of [342, 425])
  it(
    "crosses the signed hill on native and distant geometry, seed " + String(seed),
    async () => {
      const map = { ...town(), seed },
        start = owner(frameFor(map.features, map.mode));
      const west = { x: start.x - 1, z: start.z };
      const direct = [start, west];
      const sky = await skyFor(seed, 15, 0);
      async function sample(order: Page[]) {
        const run = openVectorGeneration(map),
          native: Instance[] = [],
          distant: Instance[] = [],
          far: Instance[] = [];
        const output = [];
        for (const page of order) {
          const result = await run.page({ page, lod: 0 });
          expect(result.issues).toEqual([]);
          native.push(...result.instances);
          const leases = stock(result.instances);
          expect(leases.length).toBeGreaterThan(12);
          const mounts = new Map(
            leases.filter(lightHost).map((host) => [JSON.stringify(["period-light", host.id]), host]),
          );
          const unexpected = [];
          for (const item of result.instances) {
            if (outdoor.has(item.classId) || leases.includes(item)) continue;
            if (mountedMasonryLight(item, mounts.get(item.id))) mounts.delete(item.id);
            else unexpected.push([item.classId, item.providerId, item.id]);
          }
          expect(unexpected).toEqual([]);
          const rough = await run.page({ page, lod: 2 });
          expect(rough.issues).toEqual([]);
          far.push(...rough.instances);
          expect(stock(rough.instances).map((i) => [i.id, i.at, i.yaw])).toEqual(
            leases.map((i) => [i.id, i.at, i.yaw]),
          );
          for (const i of leases) {
            expect(owner(i.at)).toEqual(page);
            expect(i.context?.era).toBe("medieval");
            expect(masonryAccess(i.params ?? {})).toBeDefined();
          }
          const seam = pageBounds(start);
          const crop = {
            min: { x: seam.min.x - 34, z: seam.min.z },
            max: { x: seam.min.x + 34, z: seam.max.z },
          };
          const clipped = await run.page({ page, lod: 0, crop });
          expect(clipped.issues).toEqual([]);
          const cropped = stock(clipped.instances);
          for (const i of leases)
            if (Math.abs(i.at.x) < 34) {
              const c = cropped.find((j) => i.id === j.id);
              expect(c?.at).toEqual(i.at);
              expect(c?.params).toEqual(i.params);
            }
          const sector = { x: Math.floor(page.x / 2) * 2 || 0, z: Math.floor(page.z / 2) * 2 || 0 };
          const survey = await run.page({ page: sector, lod: 2, horizon: true });
          expect(survey.issues).toEqual([]);
          const tile = survey.instances.find(
            (i) => owner(i.at).x === page.x && owner(i.at).z === page.z,
          );
          const mass = tile?.meshes.find((m) => m.part === "horizon");
          if (!tile || !mass) throw Error("Missing survey owner");
          distant.push({ ...tile, meshes: [mass] });
          for (const i of leases) {
            const range = mass.surfaces?.find((r) => r.part === i.id);
            if (!range) throw Error("Missing mass " + i.id);
            if (i.classId === "masonry-court") continue;
            let highest = -Infinity;
            for (const idx of mass.indices.subarray(
              range.firstIndex,
              range.firstIndex + range.indexCount,
            ))
              highest = Math.max(highest, Number(mass.positions[idx * 3 + 1]) + tile.at.y);
            const p = i.params ?? {};
            expect(highest).toBeCloseTo(i.at.y + Number(p.eaveHeight) + Number(p.ridge), 3);
          }
          const stamp = { page, lod: 0 as const, epoch: 1, revision: 1 };
          const distance = { ...stamp, page: sector, lod: 2 as const, horizon: true as const };
          const packets = [
            readPacket({ stamp, result, sky, elapsedMs: 0 }, stamp),
            readPacket({ stamp: distance, result: survey, elapsedMs: 0 }, distance),
          ];
          const record = packets.map((raw) => {
            const packet = structuredClone(raw);
            prepareChannels(packet);
            const bytes = packetBytes(packet);
            expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
            const hash = createHash("sha256");
            for (const buffer of buffers(packet)) hash.update(new Uint8Array(buffer));
            hash.update(
              JSON.stringify(packet.result.instances.map((i) => [i.id, i.at, i.yaw, i.params])),
            );
            return { bytes, sha256: hash.digest("hex") };
          });
          output.push({ page, leases: leases.length, record });
        }
        const readings = [
          traverse(native, native),
          traverse(native, far),
          traverse(native, distant),
        ];
        return { output, readings };
      }
      const first = await sample(direct);
      const reverse = await sample([...direct].reverse());
      expect(reverse.output.reverse()).toEqual(first.output);
      expect(reverse.readings).toEqual(first.readings);
      if (process.env.SCENURGY_URBAN_QA === "1")
        console.log("MASON_PACKET " + JSON.stringify({ seed, first }));
    },
    120000,
  );
/** The terraced test surface is deliberately NOT the editor's natural hill.
 * Run the real graph, resolver, socket trimming and native geometry against
 * measured bench heights, varying the survey rather than forcing a class. */
it("accepts a raised shelf only with two receiving levels and adequate clearance", async () => {
  const map = town();
  const row = (name: string) => {
    const road = map.features.find((f) => f.id === name);
    if (road?.kind !== "line" || !road.points[0] || !road.width) throw Error(name);
    return { z: road.points[0].z, width: road.width };
  };
  const upper = row("High-row"),
    lower = row("Vintners-row");
  const lip = upper.z - upper.width * 0.5,
    mid = (lip + lower.z + lower.width * 0.5) * 0.5;
  for (const height of [0.07, 1.2, 2.12]) {
    const lift = ({ z }: { z: number }) =>
      height * Math.max(0, Math.min(1, (z - mid) / (lip - mid)));
    const surface = {
      groundAt: (p: { z: number }) => 5 + lift(p),
      urbanReliefAt: () => 1,
      urbanLiftAt: lift,
      wetDistance: () => Infinity,
      waterAt: () => undefined,
    };
    const group: Instance[] = [];
    for (const x of [0, -1]) {
      const page = { x, z: 1 };
      const input = {
        map,
        page,
        lod: 2 as const,
        bounds: pageBounds(page),
        reservations: [],
        contextAt: () => map.context ?? {},
        protectedLand: () => "world",
        resolve: createResolver(routeProviders, { domain: "exterior" }),
      };
      const output = await buildUrban(input, surface);
      expect(output.issues).toEqual([]);
      group.push(...output.instances);
    }
    if (height === 1.2) {
      const passage = traverse(group, group);
      expect(passage.rise).toBeCloseTo(height, 5);
      expect(passage.change).toBeLessThan(0.17);
    } else
      expect(
        group.filter((i) => i.classId === "masonry-court" || i.classId === "masonry-loggia").length,
      ).toBe(0);
  }
}, 30000);

it("retains no isolated inferred street among the two compact witness networks", () => {
  for (const seed of [342, 425]) {
    const map = { ...town(), seed };
    const graph = streets(
      {
        map,
        reservations: [],
        bounds: { min: { x: -160, z: 0 }, max: { x: 214, z: 320 } },
        protectedLand: () => "world",
      },
      surfaceFor(map),
    );
    expect(graph.issues).toEqual([]);
    // A compact, completely drawn network has no detached request.
    // The older approach produced 6 and 4 unconnected generated stubs.
    expect(graph.kept.map((r) => r.id)).toEqual([]);
    for (const id of ["Weavers-row", "Tanners-link", "High-row", "Vintners-row"])
      expect(graph.pieces.some((p) => p.classId === "road" && p.source === id)).toBe(true);
  }
});

import {
  createResolver, LIMITS, macroFeatures, openVectorGeneration, owner, pageBounds,
  type Context, type Instance, type Page, type ResolveRequest, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { panelDoors, regionalSkyline } from "@scenurgy/generation-pack/providers";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { frontages, publicWay, relative, routeProviders, streets } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

const context = { region: "russia", era: "modern", cost: 0.42, density: 0.71,
  warmth: 0.46, urbanDetail: 0.85 } as const satisfies Context;
const world = (seed: number): VectorMap =>
  ({ version: 1, mode: "exterior", context, seed, features: [] });
const resolve = createResolver([], { domain: "exterior" });
const block: Page[] = [{ x: 0, z: 0 }, { x: -1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: -1 }];

/** @param drawing - One common regional town graph. @param page - Signed owner.
 * @returns A fixed street plan with a variable frontage policy. Comparing
 * restored addresses on different street plans would confound the result. */
function survey(drawing: VectorMap, page: Page) {
  const tile = (p: Page) => {
    const bounds = pageBounds(p);
    const map = { ...drawing, features: macroFeatures(drawing, bounds, []) };
    const surface = surfaceFor(map);
    return { bounds, map, surface, reservations: caveReservations(map, surface) };
  };
  const { surface, ...data } = tile(page);
  const input = {
    ...data, page, lod: 1 as const, resolve, contextAt: () => context,
    surveyAt: (point: XZ) => tile(owner(point)),
  };
  const plan = streets(input, surface);
  const layout = publicWay(plan, input, surface).layout;
  return (axes: Context) => frontages(plan, { ...layout, contextAt: () => axes }, surface)
    .filter((p) => p.id.includes('"parcel"') && p.kerbReach > 0 && !p.court && !p.green);
}

it("keeps continuous street leases at signed boundaries without touching the low-rise or zero policy", () => {
  let gained = 0, shared = 0;
  for (const seed of [101, 138, 280, 344]) {
    const sites = new Map<string, { at: XZ; width: number; depth: number }>();
    for (const page of block) {
      const read = survey(world(seed), page);
      const ordinary = read({ ...context, region: "american" });
      const before = new Map(ordinary.map((p) => [p.id, p]));
      for (const p of read(context)) {
        const previous = before.get(p.id);
        if (!previous || p.width > previous.width) {
          expect(p.width).toBeGreaterThanOrEqual(16);
          expect(p.depth).toBeGreaterThanOrEqual(17);
          expect(p.kerbReach).toBeCloseTo(0.4);
          if (!sites.has(p.id)) gained += p.width - (previous?.width ?? 0);
        }
        const footprint = { at: p.at, width: p.width, depth: p.depth };
        if (sites.has(p.id)) {
          expect(sites.get(p.id)).toEqual(footprint);
          shared++;
        }
        sites.set(p.id, footprint);
      }
      const dimensions = (c: Context) => read(c).map((p) => [p.id, p.at, p.width, p.depth]);
      const sparse = { ...context, density: 0.45 };
      expect(dimensions(sparse)).toEqual(dimensions({ ...sparse, region: "american" }));
      expect(dimensions({ ...context, density: 0 })).toEqual([]);
      expect(dimensions({ ...context, urbanDetail: 0 }))
        .toEqual(dimensions({ ...context, region: "american", urbanDetail: 0 }));
    }
  }
  expect(gained).toBeGreaterThan(80);
  expect(shared).toBeGreaterThan(10);
}, 30_000);

it("uses the measured width without sacrificing stair alignment or seasonal fit", async () => {
  for (const providerId of ["russia.brezhnevka", "russia.khrushchyovka"]) {
    for (const maxWidth of [22, 27, 30, 34, 38]) {
      const r: ResolveRequest = {
        id: "panel", classId: "apartment", providerId, context, lod: 1,
        seed: 2401, frontage: "private", maxWidth, maxDepth: 28,
      };
      const projection = regionalSkyline(r);
      const width = Number(projection?.width);
      expect(width).toBeGreaterThan(maxWidth * 0.81);
      expect(width).toBeLessThanOrEqual(maxWidth - 1.5999);
      expect(regionalSkyline({ ...r, context: { ...context, snow: 1, winter: 1 } })?.width).toBe(width);
      const built = await resolve(r);
      if (built.issue) throw Error(built.issue.message);
      const { min, max } = built.asset;
      expect(max.x - min.x).toBeGreaterThanOrEqual(width - 0.001);
      expect(Math.max(max.x, -min.x)).toBeLessThanOrEqual(maxWidth / 2 + 0.0001);
      const entries = panelDoors(r);
      if (!entries?.length) throw Error("Missing measured stairs");
      for (const entry of entries)
        expect(Math.abs(entry.approach[0])).toBeCloseTo(entries.length === 1 ? 0 : width / 4, 5);
    }
  }
}, 25_000);

it("builds returned wings from native geometry, with one owner and a bounded packet", async () => {
  const turns = new Set<string>();
  for (const seed of [101, 138, 280, 344]) {
    const session = openVectorGeneration(world(seed));
    const seen = new Set<string>();
    const rows: Instance[] = [];
    for (const page of block) {
      const lod = 1;
      const result = await session.page({ page, lod });
      expect(result.issues).toEqual([]);
      const stamp = { page, lod, revision: 1, epoch: 1 } satisfies Parameters<typeof readPacket>[1];
      expect(packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp))).toBeLessThanOrEqual(LIMITS.pageBytes);
      if (seed === 138) rows.push(...result.instances);
      for (const i of result.instances) {
        if (i.providerId !== "russia.stalinka" || i.params?.depth !== 10.5) continue;
        expect(seen.has(i.id)).toBe(false);
        seen.add(i.id);
        const side = i.params.corner;
        // The projector rotates the bar around the centre of the complete
        // returned plan. A raw mesh pivot may lie in the neighbouring tile.
        const x = (side === "left" ? -1 : 1) * Number(i.params.pavilionBays) * Number(i.params.bayWidth) / 2;
        const z = -Number(i.params.wingBays) * Number(i.params.bayWidth) / 2;
        expect(owner(worldPoint(i, x, z))).toEqual(page);
        expect(["left", "right"]).toContain(side);
        expect(Number(i.params.wingBays)).toBeGreaterThanOrEqual(2);
        const min = -0.5 * Number(i.params.depth) - Number(i.params.wingBays) * Number(i.params.bayWidth);
        expect(i.meshes.some((m) => m.positions.some((z, k) => k % 3 === 2 && z <= min + 0.001))).toBe(true);
        turns.add(String(side));
      }
    }
    if (seed === 138) {
      expect(rows.filter((i) => i.id.includes("link-house") &&
        (i.classId === "apartment" || i.classId === "commercial")).length).toBeGreaterThan(1);
      verifyService(rows);
    }
  }
  expect(turns).toEqual(new Set(["left", "right"]));
}, 45_000);


/** @returns World XZ at a local mesh position. Using the anchor, not
 * the origin of an asymmetric bar, is essential on a signed page seam. */
function worldPoint(i: Instance, x: number, z: number): XZ {
  const c = Math.cos(i.yaw), s = Math.sin(i.yaw);
  return { x: i.at.x + c * x + s * z, z: i.at.z - s * x + c * z };
}

/** @param rows - Four real pages read without a crop.
 * @returns Both ramps and usable rear stopping areas, not just declarations. */
function verifyService(rows: Instance[]) {
  const gates = rows.filter((i) => i.params?.layout === "service-drive");
  expect(gates.length).toBeGreaterThan(0);
  const roads = rows.filter((i) => i.classId === "road");
  const grid = new SurfaceGrid({ min: { x: -192, z: -192 }, max: { x: 192, z: 192 } });
  const add = (i: Instance) => {
    for (const mesh of i.meshes) Array.from(grid.add(i, mesh));
  };
  gates.forEach(add);
  // Driveway asphalt gets road grip, never a new random spawn lane.
  expect(grid.lanes).toEqual([]);
  roads.forEach(add);
  for (const lane of gates) {
    const body = rows.find((i) => i.id + ":service-drive" === lane.id);
    expect(body?.providerId).toBe("russia.stalinka");
    expect(["left", "right"]).toContain(body?.params?.corner);
    const nose = Number(lane.params?.depth) / 2;
    const front = worldPoint(lane, 0, nose);
    const contact = (z: number) => {
      const p = worldPoint(lane, 0, z);
      return grid.sample(p.x, p.z);
    };
    const table = nose - Number(lane.params?.apron);
    expect(contact(nose - 0.36)?.kind).toBe("road");
    expect(contact(table + 0.95)?.kind).toBe("walk");
    expect(contact(0)?.kind).toBe("road");
    expect(contact(-nose + 3.2)?.kind).toBe("road");
    // Every 25 cm from the actual street across the dropped kerb,
    // along the whole service strip to the rear pedestrian connection.
    for (let z = nose + 1.65; z >= -nose + 0.1; z -= 0.25) {
      const grade = Math.min(1, Math.max(0, (z - nose) / 1.4));
      expect(contact(z)?.y).toBeCloseTo(5.23 - grade * 0.15, 4);
    }
    const approach: { x: number; z: number; y: number }[] = [];
    for (const road of roads)
      for (const mesh of road.meshes)
        for (const patch of mesh.surfaces ?? []) {
          if (!patch.part.includes("drive-ramp")) continue;
          for (let k = patch.firstIndex; k < patch.firstIndex + patch.indexCount; k++) {
            const j = Number(mesh.indices[k]) * 3, v = mesh.positions;
            const point = worldPoint(road, Number(v[j]), Number(v[j + 2]));
            approach.push({ ...relative(front, lane.yaw, point), y: road.at.y + Number(v[j + 1]) });
          }
        }
    for (const side of [-1, 1]) {
      const edge = approach.filter((v) => Math.abs(v.x - 1.9 * side) < 0.0001);
      expect(edge.some((v) => v.z > 1.25 && Math.abs(v.y - 5.08) < 0.0001)).toBe(true);
      expect(edge.some((v) => Math.abs(v.z) < 0.0001 && Math.abs(v.y - 5.23) < 0.0001)).toBe(true);
      for (const [x, z] of [[1.9, nose], [2.8, -nose]] as const) {
        const fits = lane.meshes.some((m) =>
          (m.material === "service-lane" || m.material === "service-bay") &&
          m.positions.some((v, j) => j % 3 === 0 && Math.abs(v - side * x) < 0.0001 &&
            Math.abs(Number(m.positions[j + 1]) + lane.at.y - 5.23) < 0.0001 &&
            Math.abs(Number(m.positions[j + 2]) - z) < 0.0001));
        expect(fits).toBe(true);
      }
    }
  }
}

it("buries service edges without changing the warm or snow-covered support plane", async () => {
  const provider = createResolver(routeProviders, { domain: "exterior" });
  for (const lod of [0, 1, 2] as const) for (const side of [-1, 1] as const) {
    const params = { layout: "service-drive", width: 5.6, depth: 32, rise: 0.23, apron: 4.5, side };
    const request = { id: "service", seed: 138, lod, classId: "public-paving", providerId: "base.public-paving", params };
    const warm = await provider({ ...request, context: { ...context, snow: 0 } });
    const snow = await provider({ ...request, context: { ...context, snow: 1 } });
    if (warm.issue || snow.issue) throw Error("Missing surveyed driveway");
    const meshes = warm.asset.meshes;
    expect(meshes).toHaveLength(4);
    for (const [i, m] of meshes.entries()) {
      expect(m.positions).toEqual(snow.asset.meshes[i]?.positions);
      expect(m.indices).toEqual(snow.asset.meshes[i]?.indices);
    }
    const grass = meshes.find((m) => m.material === "service-verge");
    if (!grass?.colors) throw Error("Missing earth-edge pigment");
    expect(grass.colors.length).toBe(grass.positions.length * 4 / 3);
    expect(grass.colors.every((v, i) => i % 4 !== 3 || v === 1)).toBe(true);
    expect(Number(snow.asset.meshes.find((m) => m.material === "service-verge")?.color[0])).toBeGreaterThan(grass.color[0]);
    const gate = { ...request, at: { x: 0, y: 5, z: 0 }, source: "test", yaw: 0.39, meshes } satisfies Instance;
    const grid = new SurfaceGrid({ min: { x: -32, z: -32 }, max: { x: 32, z: 32 } });
    for (const mesh of meshes) Array.from(grid.add(gate, mesh));
    // A new sloping face would enter the contact grid and change the count.
    expect(grid.faces).toBe(6 * (lod === 2 ? 4 : 8) + 10);
    for (const [x, z, kind] of [[0, 15.8, "road"], [0, 12, "walk"], [0, 0, "road"], [-2.75 * side, -12.8, "road"]] as const) {
      const at = worldPoint(gate, x, z);
      const contact = grid.sample(at.x, at.z);
      expect(contact?.kind).toBe(kind);
      expect(contact?.y).toBeCloseTo(5.23, 5);
    }
    expect(grass.positions.some((v, i) => i % 3 === 1 && v < -0.11)).toBe(true);
  }
});

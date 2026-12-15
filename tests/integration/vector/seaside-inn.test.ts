import { expect, it } from "vitest";
import {
  openVectorGeneration,
  LIMITS,
  pageBounds,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { approaches, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { publicWay, relative, frontages, streets } from "@scenurgy/generation-pack/urban";
import { decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { survey } from "@scenurgy/buildings-pack/apartments/survey";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";
import { packetBytes } from "../../../apps/client/generation/packet";

function resort(seed: number): VectorMap {
  const example = urbanExamples.find((e) => e.name === "Beachfront promenade");
  if (!example) throw Error("Missing coast example");
  return { ...example.map, seed };
}

function frontage(map: VectorMap, page: { x: number; z: number }) {
  const field = surfaceFor(map);
  const input: Parameters<typeof approaches>[0] = {
    map,
    page,
    lod: 2,
    bounds: pageBounds(page),
    reservations: [],
    contextAt: () => map.context ?? {},
    resolve: () => Promise.reject(Error("Unexpected stock during planning")),
  };
  const graph = streets(input, field);
  const { layout, pavement } = publicWay(graph, input, field);
  const lots = frontages(graph, layout, field);
  const links = approaches(
    { ...input, reservations: [...pavement, ...lots.map(({ id, bounds }) => ({ id, bounds }))] },
    field,
  ).runs;
  return { lots, links, graph, input, field };
}
it.each([
  [588, -2, "flat"],
  [1779, -3, "mansard"],
] as const)(
  "keeps the two entrances connected to the same public beach on %i",
  async (seed, z, roof) => {
    const map = resort(seed),
      gen = openVectorGeneration(map),
      page = { x: 1, z };
    const { lots, links, graph, input, field } = frontage(map, page);
    const markers = [];
    for (const lod of [0, 2] as const) {
      const result = await gen.page({ page, lod });
      expect(result.issues).toEqual([]);
      expect(
        packetBytes({ stamp: { page, lod, revision: 1, epoch: 1 }, result, elapsedMs: 0 }),
      ).toBeLessThanOrEqual(LIMITS.pageBytes);
      const chosen = result.instances.filter((h) => Number(h.params?.guestFloors) > 0);
      expect(chosen).toHaveLength(1);
      const host = chosen[0];
      if (!host?.params) throw Error("Missing host");
      const p = decodeApartment(host.params);
      expect(p.roof).toBe(roof);
      expect(p.floors).toBe(p.guestFloors + 1);
      expect(p.groundUse).toBe("hospitality");
      const lot = lots.find((l) => l.id === host.id);
      if (!lot?.guestAccess) throw Error("No connected street frontage");
      // Extend the approved final axis to the outside pavement using two
      // physical points, independently of the planner's mitre correction.
      const at = links
        .flatMap(({ frame, a, kerb: k }) => {
          if (!k || k.source !== lot.corridor) return [];
          const base = { x: frame.x + frame.u * a.side, z: frame.z + frame.v * a.side };
          const signed = (base.x - k.point.x) * k.nx + (base.z - k.point.z) * k.nz;
          const v = -signed / (frame.nx * k.nx + frame.nz * k.nz);
          return [
            relative(host.at, host.yaw, { x: base.x + frame.nx * v, z: base.z + frame.nz * v }),
          ];
        })
        .sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
      if (!at) throw Error("No surviving public link after reservation");
      expect(Math.abs(at.x)).toBeLessThanOrEqual(2 * lot.width);
      expect(at.z).toBeCloseTo(lot.depth / 2 + lot.kerbReach + lot.verge);
      // Erase the link, not the original street address. Conversely a hard
      // claim has precedence over the guest lease, even on this exact site.
      const bare = frontages(graph, input, field).find((l) => l.id === lot.id);
      expect(bare?.at).toEqual(lot.at);
      expect(bare?.guestAccess).toBeFalsy();
      const pinned = { ...input, reservations: [{ id: "reserved", bounds: lot.bounds }] };
      const restricted = publicWay(graph, pinned, field);
      expect(frontages(graph, restricted.layout, field).some((l) => l.id === lot.id)).toBe(false);
      markers.push([host.id, host.at, host.params, host.yaw]);
      const doors = Array.from(survey(p, 1, lod).d.groups.values()).filter(
        (w) => w.type === "ExteriorDoor",
      );
      expect(doors).toHaveLength(2);
      const items = [
        ...result.instances,
        ...(await gen.page({ page: { x: 2, z }, lod })).instances,
        ...(await gen.page({ page: { x: 1, z: z + 1 }, lod })).instances,
      ];
      const ground = new ResidentGround({ center: page, radius: 1, instances: items });
      const c = Math.cos(host.yaw),
        s = Math.sin(host.yaw),
        origin = host.at;
      const blocks = Array.from(obstacles(host, new WeakMap())).filter((b) => !!b);
      expect(blocks).toHaveLength(2);
      const [base, canopy] = blocks;
      if (!base || !canopy) throw Error("No overhang split");
      expect(base.yMax).toBe(canopy.yMin);
      expect(canopy.halfLength).toBeGreaterThan(base.halfLength);
      const standard = { ...host, params: { ...host.params, guestFloors: 0 } };
      const old = Array.from(obstacles(standard, new WeakMap())).filter((b) => !!b);
      expect(old).toHaveLength(1);
      expect(old[0]?.halfLength).toBe(canopy.halfLength);
      function clear(u: number, v: number) {
        const x = origin.x + u * c + v * s,
          z = origin.z - u * s + v * c;
        const floor = ground.sample(x, z, 5.23);
        if (!floor || floor.kind !== "walk" || Math.abs(floor.y - 5.23) > 0.025)
          throw Error("Missed sidewalk " + JSON.stringify({ u, v, floor }));
        let blocked = false;
        ground.nearby(x, z, 0.31, (b) => {
          if (b.yMin >= 5.23 + 2.1 || b.yMax <= 5.24) return;
          const d = relative(b, b.yaw, { x, z });
          if (Math.abs(d.x) < b.halfWidth + 0.31 && Math.abs(d.z) < b.halfLength + 0.31)
            blocked = true;
        });
        return !blocked;
      }
      function walk(u0: number, v0: number, u1: number, v1: number) {
        const count = Math.ceil(4 * Math.hypot(u1 - u0, v1 - v0));
        for (let i = 0; i <= count; i++)
          if (!clear(u0 + ((u1 - u0) * i) / count, v0 + ((v1 - v0) * i) / count))
            throw Error("Obstruction at " + [u0, v0, u1, v1, i, count].join(","));
      }
      for (const {
        position: [u, , v],
      } of doors) {
        expect(clear(u, v - 0.1)).toBe(false);
        walk(u, v + 0.68, u, at.z + 0.72);
      }
      walk(0, at.z + 0.72, at.x, at.z + 0.72);
      walk(at.x, at.z + 0.72, at.x, at.z - 0.24);
      ground.dispose();
    }
    expect(markers[0]).toEqual(markers[1]);
  },
  60000,
);
it("does not trade on an empty, historical, detail-zero, or inland street", () => {
  const map = resort(588);
  for (const drawing of [
    ...([{ urbanDetail: 0 }, { density: 0 }, { era: "medieval" }] as const).map((c) => ({
      ...map,
      context: { ...map.context, ...c },
    })),
    { ...map, features: map.features.filter((f) => f.role !== "sea") },
  ]) {
    const { lots } = frontage(drawing, { x: 1, z: -2 });
    expect(lots.some((l) => l.guestAccess)).toBe(false);
  }
});

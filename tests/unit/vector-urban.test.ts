import { describe, expect, it } from "vitest";
import { projectStreet, raisedCrossing, type RouteSpec } from "@scenurgy/generation-pack/urban";
import type { GalleryMesh } from "@scenurgy/asset-sdk";

/**
 * @param meshes - Actual indexed optical batches, not contact metadata.
 * @param x - Local cross-section station. @param z - Local depth.
 * @returns Every triangle height at that XZ. A ray through a nominal
 * clearance volume must not hit a shaft, paint, girder or hidden roadway.
 */
function sample(meshes: readonly GalleryMesh[], x: number, z: number) {
  const hits: number[] = [];
  for (const { positions: p, indices: t } of meshes) {
    const at = (index: number, k: number) => p[(t[index] ?? -1) * 3 + k] ?? NaN;
    for (let i = 0; i < t.length; i += 3) {
      const ax = at(i, 0),
        az = at(i, 2);
      const bx = at(i + 1, 0) - ax,
        bz = at(i + 1, 2) - az;
      const cx = at(i + 2, 0) - ax,
        cz = at(i + 2, 2) - az;
      const d = bx * cz - bz * cx;
      if (Math.abs(d) < 1e-10) continue;
      const u = ((x - ax) * cz - (z - az) * cx) / d;
      const v = ((z - az) * bx - (x - ax) * bz) / d;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001)
        hits.push(at(i, 1) * (1 - u - v) + at(i + 1, 1) * u + at(i + 2, 1) * v);
    }
  }
  return hits;
}

/** @param route - Actual directed junction graph. @returns Reachable terminal
 * count when ramps are omitted or restored. @param start - Origin station. */
function through(route: RouteSpec, ramps: boolean, start = 0) {
  const seen = new Set<number>([start]);
  for (const i of seen)
    for (const link of route.links) {
      if (!ramps && link.use === "ramp") continue;
      if (link.from === i) seen.add(link.to);
      if (link.to === i && link.use !== "ramp") seen.add(link.from);
    }
  return seen.size;
}

/**
 * @param route - The planner's local metre graph. @param meshes - Actual
 * native display buffers. Test every station of the strip, not just its
 * advertised width. An arrow can also be present but face the wrong way.
 */
function checkSlipGeometry(route: RouteSpec, meshes: readonly GalleryMesh[]) {
  const ranges = meshes.flatMap((mesh) =>
    (mesh.surfaces ?? []).map(({ part, firstIndex, indexCount }) => ({
      part,
      indexCount,
      point(i: number) {
        const off = 3 * (mesh.indices[firstIndex + i] ?? -1);
        return { x: mesh.positions[off] ?? NaN, z: mesh.positions[off + 2] ?? NaN };
      },
    })),
  );
  for (const [i, link] of route.links.entries()) {
    if (link.use !== "ramp") continue;
    const from = route.nodes[link.from],
      to = route.nodes[link.to];
    if (!from || !to) throw Error("Missing ramp terminal");
    const prefix = "network.link.e" + String(i) + ".";
    const strips = ranges.filter((s) => s.part.startsWith(prefix));
    expect(strips.some((s) => s.part.includes("sidewalk"))).toBe(false);
    for (const tag of ["lane.0", "left.shoulder", "right.shoulder"]) {
      const strip = strips.find((s) => s.part === prefix + tag);
      if (!strip) throw Error("Missing driving strip " + tag);
      // Each native slab uses A-B-C, A-C-D. A and D form one transverse edge.
      let min = Infinity;
      for (let k = 0; k < strip.indexCount; k += 6) {
        const a = strip.point(k),
          d = strip.point(k + 5);
        min = Math.min(min, Math.hypot(d.x - a.x, d.z - a.z));
      }
      expect(min).toBeGreaterThan(tag === "lane.0" ? 3.95 : 0.75);
    }
    const left = strips.find((s) => s.part === prefix + "left.edge");
    const right = strips.find((s) => s.part === prefix + "right.edge");
    if (!left || !right) throw Error("Expected both striping boundaries");
    expect(left.indexCount).toBe(right.indexCount);
    // Read the inner edges (D/A and C/B) off the float32 paint itself.
    // The clear space *between* the lines is smaller than the asphalt.
    let clear = Infinity;
    for (let k = 0; k < left.indexCount; k += 6) {
      for (const [a, b] of [
        [left.point(k + 5), right.point(k)],
        [left.point(k + 2), right.point(k + 1)],
      ] as const)
        clear = Math.min(clear, Math.hypot(b.x - a.x, b.z - a.z));
    }
    expect(clear).toBeCloseTo(3.701, 3);
    const arrows = strips.filter((s) => s.part.startsWith(prefix + "forward."));
    expect(arrows.length).toBeGreaterThanOrEqual(2);
    for (const mark of arrows) {
      const tail = mark.point(0),
        tip = mark.point(mark.indexCount - 2);
      const dx = to.x - from.x,
        dz = to.z - from.z;
      expect(((tip.x - tail.x) * dx + (tip.z - tail.z) * dz) / Math.hypot(dx, dz)).toBeGreaterThan(
        4,
      );
    }
  }
}

describe("native street graph", () => {
  it.each([0, 1, 2] as const)(
    "joins all arms but separates the crossing vertically at LOD %i",
    (lod) => {
      const rise = 6.41 + lod * 0.03;
      const layout = raisedCrossing({
        across: 79.2 + lod,
        along: 111 + lod,
        turn: 9 + lod * 2,
        rise,
      });
      for (const start of layout.nodes.keys())
        expect(through(layout, true, start)).toBe(layout.nodes.length);
      const transfers = layout.links.filter((link) => link.use === "ramp");
      const gates = new Set(transfers.flatMap(({ from, to }) => [from, to]));
      expect(gates.size).toBe(4);
      for (const gate of gates) {
        expect(transfers.filter((link) => link.from === gate)).toHaveLength(1);
        expect(transfers.filter((link) => link.to === gate)).toHaveLength(1);
        expect(
          layout.links.filter(
            (link) => link.use !== "ramp" && (link.from === gate || link.to === gate),
          ).length,
        ).toBeGreaterThanOrEqual(2);
      }
      expect(through(layout, false)).toBeLessThan(layout.nodes.length);
      const m = projectStreet(layout, { cost: 0.9, scifi: 0.3 }, lod);
      checkSlipGeometry(layout, m.meshes);
      expect(m.grade).toBeLessThanOrEqual(0.1);
      expect(m.ports.filter((p) => p.surface === "road")).toHaveLength(8);
      expect(m.gaps).toHaveLength(1);
      expect(m.gaps[0]?.metres).toBeGreaterThanOrEqual(4.5);
      for (const x of [-2.81, -0.84, 0.75, 2.63]) {
        const hits = sample(m.meshes, x, 1.65);
        expect(hits.some((y) => Math.abs(y) < 1e-4)).toBe(true);
        expect(hits.some((y) => Math.abs(y - rise) < 1e-4)).toBe(true);
        expect(hits.some((y) => y > 0.2 && y < 4.7)).toBe(false);
      }
      // Probe both sides of each trimmed junction, including the two slopes.
      for (let x = -188; x < 188; x += 7.83)
        expect(sample(m.meshes, x, 1.1).some((y) => y >= -0.001 && y <= rise + 0.001)).toBe(true);
    },
  );
  it("allocates narrow, arterial and broad sections without widening any authored envelope", () => {
    for (let i = 0; i <= 100; i++) {
      const width = 2 + (28 * i) / 100;
      const model = projectStreet(
        {
          nodes: [
            { x: 0, y: 0, z: 0 },
            { x: 0, y: 0, z: 12 },
          ],
          links: [{ from: 0, to: 1, width }],
        },
        {},
        2,
      );
      const total = model.ports.reduce((sum, p) => sum + p.width, 0);
      expect(total / 2).toBeCloseTo(width, 6);
    }
  });
  it("rejects a skinny transfer, an orphan mouth and a network of uphill-only slips", () => {
    const route = raisedCrossing({ across: 83, along: 112, rise: 6.45, turn: 14 });
    const slip = route.links.find((link) => link.use === "ramp");
    if (!slip) throw Error("Expected a motorway transfer");
    const thin = route.links.map((link) => (link === slip ? { ...link, width: 3.6 } : link));
    expect(() => projectStreet({ ...route, links: thin }, {}, 2)).toThrow(/lane/u);
    // Perfectly buildable span geometrically, but it would end in midair.
    const orphan = {
      nodes: [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 6, z: 128 },
      ],
      links: [{ ...slip, from: 0, to: 1 }],
    };
    expect(() => projectStreet(orphan, {}, 2)).toThrow(/receiving street/u);
    const uphill = route.links.map((link) =>
      link.use === "ramp" && route.nodes[link.from]?.y
        ? { ...link, from: link.to, to: link.from, bend: -(link.bend ?? 0) }
        : link,
    );
    expect(() => projectStreet({ ...route, links: uphill }, {}, 2)).toThrow(/return route/u);
  });
  it("refuses an implausible grade before display", () => {
    const route = raisedCrossing({ across: 82, along: 111, turn: 12, rise: 18 });
    expect(() => projectStreet(route, {}, 2)).toThrow(/grade/u);
  });
});

import { streets } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import type { VectorMap, XZ } from "@scenurgy/generation-pack/authoring";

/** @param map - Active source. @param page - Signed request.
 * @returns Same bounded graph used by the actual page owner. */
function survey(map: VectorMap, page: XZ) {
  const min = { x: page.x * 128, z: page.z * 128 };
  const bounds = { min, max: { x: min.x + 128, z: min.z + 128 } };
  return streets({ map, bounds, reservations: [] }, surfaceFor(map));
}

describe("signed road demand", () => {
  it("inserts a native physical deck only where the continuous centreline crosses water", () => {
    const map: VectorMap = {
      version: 1,
      seed: 597,
      mode: "exterior",
      features: [
        {
          kind: "line",
          id: "arm",
          role: "road",
          width: 8,
          points: [
            { x: -118, z: -30 },
            { x: 119, z: 36 },
          ],
        },
        {
          kind: "line",
          id: "wet",
          role: "river",
          width: 16,
          points: [
            { x: -40, z: -240 },
            { x: 5, z: 5 },
            { x: 10, z: 175 },
          ],
        },
      ],
    };
    const road = survey(map, { x: 0, z: 0 });
    expect(road.issues).toEqual([]);
    const deck = road.pieces.find((p) => p.classId === "bridge");
    if (!deck) throw new Error("Missing deck");
    const model = projectStreet(deck.route, {}, 2);
    expect(model.meshes.some((m) => m.surfaces?.some((f) => f.part.includes("girder")))).toBe(true);
    expect(sample(model.meshes, 0.5, 0.3).some((y) => Math.abs(y) < 0.0001)).toBe(true);
    const approach = road.pieces.find((p) => p.classId === "road");
    expect(approach?.yaw).toBeCloseTo(deck.yaw, 8);
    const bank = survey(
      {
        ...map,
        features: [
          ...map.features.slice(1),
          {
            kind: "line",
            id: "along",
            role: "road",
            points: [
              { x: 48, z: -240 },
              { x: 48, z: 175 },
            ],
          },
        ],
      },
      { x: 0, z: 0 },
    );
    expect(bank.pieces.some((p) => p.classId === "bridge")).toBe(false);
  });
  it("uses a bounded set of true arclength stations, even at distant signed coordinates", () => {
    const map: VectorMap = {
      version: 1,
      seed: 389,
      mode: "exterior",
      features: [
        {
          kind: "line",
          id: "rail",
          role: "road",
          points: [
            { x: -1000000, z: 8 },
            { x: 1000000, z: 8 },
          ],
        },
      ],
    };
    const a = survey(map, { x: -1300, z: 0 }),
      b = survey(map, { x: -1301, z: 0 });
    expect(a.pieces.length).toBeLessThanOrEqual(5);
    const overlap = a.pieces.filter((p) => b.pieces.some((q) => q.id === p.id));
    expect(overlap.length).toBeGreaterThan(0);
    for (const part of overlap) expect(b.pieces.find((q) => q.id === part.id)).toEqual(part);
  });
});

describe("source-relative structural cuts", () => {
  it("does not re-phase stations when a distant road junction drops out of a neighbour's halo", () => {
    const map: VectorMap = {
      version: 1,
      mode: "exterior",
      seed: 11,
      features: [
        {
          kind: "line",
          id: "spine",
          role: "road",
          points: [
            { x: -2400, z: 46 },
            { x: 3011, z: 46 },
          ],
        },
        {
          kind: "line",
          id: "north",
          role: "road",
          points: [
            { x: -322, z: -150 },
            { x: -322, z: 292 },
          ],
        },
      ],
    };
    const a = survey(map, { x: 0, z: 0 }),
      b = survey(map, { x: 1, z: 0 });
    const shared = a.pieces.filter((p) => p.source === "spine" && p.at.x >= 40 && p.at.x <= 200);
    expect(shared.length).toBeGreaterThan(0);
    for (const piece of shared) expect(b.pieces.find((p) => p.id === piece.id)).toEqual(piece);
  });
  it("clips deck stock to both real banks, even at a wet coarse station", () => {
    for (const x of [-14, -3, 0, 5, 19]) {
      const map: VectorMap = {
        version: 1,
        mode: "exterior",
        seed: 42,
        features: [
          {
            kind: "line",
            id: "street",
            role: "road",
            points: [
              { x: -108, z: 0 },
              { x: 108, z: 0 },
            ],
          },
          {
            kind: "line",
            id: "stream",
            role: "river",
            width: 16,
            points: [
              { x, z: -205 },
              { x, z: 146 },
            ],
          },
        ],
      };
      const all = new Map(
        [...survey(map, { x: -1, z: 0 }).pieces, ...survey(map, { x: 0, z: 0 }).pieces].map((p) => [
          p.id,
          p,
        ]),
      );
      const list = [...all.values()].sort((a, b) => a.at.x - b.at.x);
      const left = (p: (typeof list)[number]) => p.at.x + (p.route.nodes[0]?.z ?? NaN);
      const right = (p: (typeof list)[number]) => p.at.x + (p.route.nodes[1]?.z ?? NaN);
      expect(list[0]?.classId).toBe("road");
      expect(list.at(-1)?.classId).toBe("road");
      let span = 0;
      for (const [i, p] of list.entries()) {
        if (p.classId === "bridge") span += right(p) - left(p);
        const q = list[i - 1];
        if (q) expect(left(p)).toBeCloseTo(right(q), 7);
      }
      expect(span).toBeGreaterThanOrEqual(43);
      expect(span).toBeLessThan(52);
    }
  });
});

import { openVectorGeneration, type Provider, type Instance } from "@scenurgy/generation-pack";
import { routeProviders } from "@scenurgy/generation-pack/urban";

describe("full native entrances across signed page owners", () => {
  it("connects a skew short stroke to both settlements with coincident, opposed, width-matched mouths", async () => {
    const zone = (id: string, x: number, z: number, w: number, h: number, era: string) => ({
      kind: "area" as const,
      id,
      role: "city" as const,
      context: { era },
      points: [
        { x: x - w, z: z - h },
        { x: x - w, z: z + h },
        { x: x + w, z: z + h },
        { x: x + w, z: z - h },
      ],
    });
    const map: VectorMap = {
      version: 1,
      mode: "exterior",
      seed: 321,
      features: [
        zone("a", -274, 0, 178, 238, "medieval"),
        zone("b", 304, 0, 197, 228, "modern"),
        {
          kind: "line",
          id: "pass",
          role: "road",
          width: 7,
          points: [
            { x: -26, z: -8 },
            { x: 34, z: 9 },
          ],
        },
        {
          kind: "line",
          id: "water",
          role: "river",
          width: 18,
          points: [
            { x: -36, z: -382 },
            { x: 8, z: 13 },
            { x: -14, z: 322 },
          ],
        },
      ],
    };
    // Observe the exact provider request reaching the public page path. Forward
    // it to the native projector, not to a mock with invented station positions.
    const native = routeProviders.find((p) => p.classes.includes("road"));
    if (!native) throw Error("No roadway provider");
    const ports = new Map<string, ReturnType<typeof projectStreet>["ports"]>();
    const witness: Provider = {
      ...native,
      build(r) {
        if (!r.route) throw Error("Lost station graph");
        ports.set(r.id, projectStreet(r.route, r.context ?? {}, r.lod).ports);
        return native.build(r);
      },
    };
    const world = openVectorGeneration(map, { providers: [witness], includeDefaults: false });
    const items: Instance[] = [];
    for (const z of [0, -1])
      for (const x of [0, -1, 1, -2]) {
        const page = await world.page({ page: { x, z }, lod: 2 });
        expect(page.issues).toEqual([]);
        items.push(...page.instances.filter((i) => ports.has(i.id)));
      }
    type Mouth = { item: Instance; width: number; dx: number; dz: number };
    const grouped = new Map<string, Mouth[]>();
    for (const item of items) {
      const c = Math.cos(item.yaw),
        s = Math.sin(item.yaw);
      for (const port of ports.get(item.id) ?? []) {
        if (port.surface !== "road") continue;
        const [x, y, z] = port.center,
          [u, , v] = port.forward;
        const key = [item.at.x + x * c + z * s, item.at.y + y, item.at.z + z * c - x * s]
          .map((p) => Math.round(p * 1e4))
          .join(":");
        const group = grouped.get(key) ?? [];
        group.push({ item, width: port.width, dx: u * c + v * s, dz: v * c - u * s });
        grouped.set(key, group);
      }
    }
    const deck = items.find((i) => i.classId === "bridge");
    if (!deck) throw Error("Road did not meet water");
    const adjacent = new Map<Instance, Instance[]>();
    const join = (a: Instance, b: Instance) => adjacent.set(a, [...(adjacent.get(a) ?? []), b]);
    for (const group of grouped.values()) {
      const [a, b] = group;
      if (!a || !b) {
        // An unconnected end is allowed only outside the authored connection.
        expect(a?.item.source).not.toBe("pass");
        continue;
      }
      expect(group).toHaveLength(2);
      expect(a.width).toBeCloseTo(b.width, 6);
      expect(Math.hypot(a.dx + b.dx, a.dz + b.dz)).toBeLessThan(1e-6);
      join(a.item, b.item);
      join(b.item, a.item);
    }
    const seen = new Set([deck]);
    for (const item of seen) for (const other of adjacent.get(item) ?? []) seen.add(other);
    expect([...seen].some((i) => i.source === "a" && i.context?.era === "medieval")).toBe(true);
    expect([...seen].some((i) => i.source === "b" && i.context?.era === "modern")).toBe(true);
  }, 15000);
});

/**
 * @param map - District drawing. @param exchange - Native layout, in its own
 * frame. At each external road mouth, request the signed neighbour's survey
 * and match its actual local port in the same world frame.
 */
function checkExchangeMates(map: VectorMap, exchange: ReturnType<typeof survey>["pieces"][number]) {
  const mouths = (piece: typeof exchange) => {
    const c = Math.cos(piece.yaw),
      s = Math.sin(piece.yaw);
    return projectStreet(piece.route, {}, 2)
      .ports.filter((port) => port.surface === "road")
      .map(({ center: [x, y, z], forward: [u, , v], width }) => ({
        x: piece.at.x + x * c + z * s,
        y: piece.at.y + y,
        z: piece.at.z + z * c - x * s,
        dx: u * c + v * s,
        dz: v * c - u * s,
        width,
      }));
  };
  const portals = mouths(exchange);
  expect(portals).toHaveLength(8);
  for (const p of portals) {
    const page = { x: Math.floor(p.x / 128), z: Math.floor(p.z / 128) };
    const peers = survey(map, page)
      .pieces.filter((q) => q.classId === "road" && Math.hypot(q.at.x - p.x, q.at.z - p.z) < 80)
      .flatMap(mouths)
      .filter((q) => Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 1e-5);
    expect(peers).toHaveLength(1);
    const mate = peers[0];
    if (!mate) throw Error("Missing approach");
    expect(mate.width).toBeCloseTo(p.width, 6);
    expect(Math.hypot(mate.dx + p.dx, mate.dz + p.dz)).toBeLessThan(1e-6);
  }
}

describe("native urban frontage", () => {
  it("continues the ground collector's actual sidewalk into the adjacent buildings", async () => {
    const doc: VectorMap = {
      version: 1,
      mode: "exterior",
      seed: 321,
      context: { era: "modern", density: 0.93 },
      features: [
        {
          kind: "area",
          id: "Orchard",
          role: "city",
          points: [
            { x: -491, z: -477 },
            { x: 610, z: -477 },
            { x: 610, z: 583 },
            { x: -491, z: 583 },
          ],
        },
      ],
    };
    const world = openVectorGeneration(doc);
    const { issues, instances } = await world.page({ page: { x: 0, z: 0 }, lod: 2 });
    expect(issues).toEqual([]);
    const road = instances.find((i) => i.classId === "interchange");
    if (!road) throw Error("Missing interchange");
    const exchange = survey(doc, { x: 0, z: 0 }).pieces.find((p) => p.classId === "interchange");
    if (!exchange) throw Error("Missing exchange plan");
    checkSlipGeometry(exchange.route, road.meshes);
    checkExchangeMates(doc, exchange);
    const sides = new Set<number>();
    for (const pad of instances.filter((i) => i.classId === "public-paving")) {
      const reach = Number(pad.params?.depth) / 2;
      if (reach < 6) continue;
      // Cast vertical rays 2 cm to each side of the geometric joint, in
      // their respective local frames. Avoid testing an arbitrary road
      // height where the upper carriageway passes directly over the walk.
      const dx = pad.at.x + Math.sin(pad.yaw) * (reach + 0.02) - road.at.x;
      const dz = pad.at.z + Math.cos(pad.yaw) * (reach + 0.02) - road.at.z;
      const x = dx * Math.cos(road.yaw) - dz * Math.sin(road.yaw);
      const z = dx * Math.sin(road.yaw) + dz * Math.cos(road.yaw);
      if (Math.abs(Math.abs(x) - 5.28) > 0.001) continue;
      const top = Math.max(...sample(pad.meshes, 0, reach - 0.02)) + pad.at.y;
      const heights = sample(road.meshes, x, z).map((y) => y + road.at.y);
      expect(heights.some((h) => Math.abs(h - top) < 0.0001)).toBe(true);
      sides.add(Math.sign(x));
    }
    expect(sides.size).toBe(2);
  }, 15000);

  it("uses viable whole-depth homes on blocks too shallow for two rows", async () => {
    const world = openVectorGeneration({
      version: 1,
      seed: 321,
      mode: "exterior",
      context: { density: 0.93, era: "modern" },
      features: [
        {
          id: "Small",
          kind: "area",
          role: "settlement",
          points: [
            { x: 20, z: 23 },
            { x: 20, z: 103 },
            { x: 100, z: 103 },
            { x: 100, z: 23 },
          ],
        },
      ],
    });
    const { instances, issues } = await world.page({ page: { x: 0, z: 0 }, lod: 2 });
    expect(issues).toEqual([]);
    expect(
      instances.filter((i) => i.classId === "house" || i.classId === "tavern").length,
    ).toBeGreaterThanOrEqual(2);
    expect(instances.some((i) => i.classId === "road")).toBe(true);
  }, 15000);
});

describe("consistent long assemblies at feature halos", () => {
  it("does not resurrect a blocked exchange at the opposite approach", async () => {
    // The observer at x=256 receives source vectors back to x=-128. Both
    // obstructions are in the central reserve, but only the second fits its
    // halo. The far eastern service street is outside the reserve.
    const line = (id: string, x: number) => ({
      kind: "line" as const,
      id,
      role: "road" as const,
      width: 7,
      points: [
        { x, z: 23 },
        { x, z: 103 },
      ],
    });
    async function observe(block?: number) {
      const doc: VectorMap = {
        version: 1,
        seed: 321,
        mode: "exterior",
        context: { era: "modern", density: 0.93 },
        features: [
          {
            kind: "area",
            id: "A",
            role: "city",
            points: [
              { x: -1388, z: -1136 },
              { x: -1388, z: 1264 },
              { x: 1612, z: 1264 },
              { x: 1612, z: -1136 },
            ],
          },
          ...(block === undefined ? [] : [line("hold", block)]),
          line("distal", 530),
        ],
      };
      const open = openVectorGeneration(doc, { providers: routeProviders, includeDefaults: false });
      const page = await open.page({ page: { x: 2, z: 0 }, lod: 2 });
      expect(page.issues).toEqual([]);
      return {
        owners: page.dependencies,
        streets: page.instances
          .filter((i) => i.classId === "road" || i.classId === "junction")
          .map((i) => ({ id: i.id, at: i.at, yaw: i.yaw, params: i.params })),
      };
    }
    const far = await observe(-145),
      near = await observe(-125),
      free = await observe();
    expect(far.streets.length).toBeGreaterThan(0);
    expect(far).toEqual(near);
    expect(far.owners).not.toContainEqual({ x: 0, z: 0 });
    expect(free.owners).toContainEqual({ x: 0, z: 0 });
  }, 15000);
  it("keeps the distal lattice invariant with a truncated central survey", () => {
    const field: VectorMap = {
      version: 1,
      seed: 321,
      mode: "exterior",
      features: [
        {
          kind: "area",
          id: "A",
          role: "city",
          points: [
            { x: -1388, z: -1136 },
            { x: -1388, z: 1264 },
            { x: 1612, z: 1264 },
            { x: 1612, z: -1136 },
          ],
        },
      ],
    };
    const masked: VectorMap = {
      ...field,
      features: [
        ...field.features,
        {
          kind: "line",
          id: "hold",
          role: "road",
          points: [
            { x: -145, z: 23 },
            { x: -145, z: 103 },
          ],
        },
      ],
    };
    const local = survey(masked, { x: 0, z: 0 }).towns[0],
      remote = survey(field, { x: 7, z: 3 }).towns[0];
    expect(local?.crossing).toBeUndefined();
    if (!local || !remote) throw Error("Missing district frame");
    expect(local.at(10, 6)).toEqual(remote.at(10, 6));
  });
});

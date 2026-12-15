import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { expect, it } from "vitest";
import {
  openVectorGeneration,
  owner,
  pageBounds,
  type XZ,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { streets, projectStreet, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { riverCases } from "./river-scenarios";

type Course = NonNullable<RoadPiece["route"]["tram"]>[number];
function sample(edge: RoadPiece, k: Course, end: boolean) {
  const p = end ? k.b : k.a;
  const f = k.bend ? (end ? 1 : -1) : 0;
  const yaw =
    edge.yaw + (f ? Math.atan2(f * p.x, f * p.z) : Math.atan2(k.b.x - k.a.x, k.b.z - k.a.z));
  const x = edge.at.x + p.x * Math.cos(edge.yaw) + p.z * Math.sin(edge.yaw);
  const z = edge.at.z + p.z * Math.cos(edge.yaw) - p.x * Math.sin(edge.yaw);
  return { x, z, yaw };
}
function testWater(map: VectorMap, reverse = false, steep = false) {
  const surface = surfaceFor(map);
  if (steep) Object.assign(surface, { urbanLiftAt: (p: XZ) => 2 * Math.sin(p.x / 15) });
  const seen = new Map<string, RoadPiece>(),
    deck: RoadPiece[] = [];
  const grid = [];
  for (let z = -5; z <= 4; z++) for (let x = -5; x <= 4; x++) grid.push({ x, z });
  for (const page of reverse ? grid.reverse() : grid) {
    const plan = streets({ map, bounds: pageBounds(page), reservations: [] }, surface);
    expect(plan.issues).toEqual([]);
    for (const p of plan.pieces) {
      if (!p.route.tram?.length && p.classId !== "bridge") continue;
      const previous = seen.get(p.id);
      if (previous) expect(previous).toEqual(p);
      else if (p.classId === "bridge") deck.push(p);
      seen.set(p.id, p);
    }
  }
  return { seen, deck, surface };
}

function checkChain(seen: Map<string, RoadPiece>, span: RoadPiece) {
  const track = span.route.tram?.[0];
  if (!track) throw Error("No surveyed through service");
  const chain = [...seen.values()]
    .flatMap((edge) =>
      (edge.route.tram ?? []).filter((c) => c.id === track.id).map((k) => ({ edge, k })),
    )
    .sort((a, b) => a.k.start - b.k.start);
  expect(chain.filter((m) => m.k.terminalA || m.k.terminalB)).toHaveLength(2);
  expect(chain.filter((m) => m.edge.classId === "bridge")).toHaveLength(1);
  expect(chain.at(0)?.k.terminalA).toBe(true);
  expect(chain.at(-1)?.k.terminalB).toBe(true);
  expect(track.start).toBeGreaterThan(155);
  expect(track.length - track.end).toBeGreaterThan(155);
  for (const [i, { edge, k }] of chain.entries()) {
    expect(k.height).toBe(0);
    if (k.bend) {
      const a = sample(edge, k, false),
        b = sample(edge, k, true);
      const half = Math.abs(Math.sin((a.yaw - b.yaw) / 2));
      if (half > 1e-5)
        expect(
          (Math.hypot(k.a.x, k.a.z) * (1 - half * half)) / half - 2.2575,
        ).toBeGreaterThanOrEqual(14.9999);
    }
    const prev = chain[i - 1];
    if (!prev) continue;
    const u = sample(prev.edge, prev.k, true),
      v = sample(edge, k, false);
    expect(k.start).toBeCloseTo(prev.k.end, 5);
    expect(Math.cos(u.yaw - v.yaw)).toBeCloseTo(1, 7);
    for (const dx of [-2.2575, -0.8225, 0.8225, 2.2575]) {
      expect(u.x + Math.cos(u.yaw) * dx).toBeCloseTo(v.x + Math.cos(v.yaw) * dx, 5);
      expect(u.z - Math.sin(u.yaw) * dx).toBeCloseTo(v.z - Math.sin(v.yaw) * dx, 5);
    }
  }
  return chain;
}
// An active town consumes the same freehand outline as the quieter
// test village. No helper edits road or river sockets to force a result.
function busy(map: VectorMap): VectorMap {
  return { ...map, context: { ...map.context, density: 0.84 } };
}
function one(deck: RoadPiece[]) {
  const spans = deck.filter((e) => e.route.tram?.length);
  expect(spans).toHaveLength(1);
  const s = spans[0];
  if (!s) throw Error("Missing cross-bank connection");
  return s;
}

it("carries four rail heads from a dry collector across a channel and on to the other network", async () => {
  const map = busy(riverCases().river);
  const { seen, deck, surface } = testWater(map);
  const bridge = one(deck);
  expect(surface.wetDistance(bridge.at)).toBeLessThan(-18);
  expect(testWater({ ...map }, true).seen).toEqual(seen);
  const route = checkChain(seen, bridge);
  const id = bridge.route.tram?.[0]?.id;
  expect(id).toBeTruthy();
  const world = openVectorGeneration(map);
  for (const lod of [2, 0] as const) {
    for (const { edge } of route) {
      const road = projectStreet(edge.route, {}, lod);
      expect(road.grade).toBeLessThanOrEqual(0.045);
    }
    const page = await world.page({ page: owner(bridge.at), lod });
    expect(page.issues).toEqual([]);
    const record = page.instances.find((e) => e.id === bridge.id);
    expect(record?.params?.tramCorridor).toBe(id);
    expect(record?.params?.tramPiers).toBe(0);
    expect(record?.classId).toBe("bridge");
    const axes: number[] = [];
    const piers = new Set<string>();
    for (const m of record?.meshes ?? [])
      for (const part of m.surfaces ?? []) {
        if (part.part.endsWith(".column")) piers.add(part.part);
        if (!part.part.startsWith("tram.") || !part.part.endsWith(".head")) continue;
        let min = Infinity,
          max = -Infinity,
          top = -Infinity;
        for (let j = part.firstIndex; j < part.firstIndex + part.indexCount; j++) {
          const i = 3 * (m.indices[j] ?? -1);
          min = Math.min(min, m.positions[i] ?? NaN);
          max = Math.max(max, m.positions[i] ?? NaN);
          top = Math.max(top, m.positions[i + 1] ?? NaN);
        }
        expect(top).toBeCloseTo(0.033, 5);
        axes.push((min + max) / 2);
      }
    expect(piers.size).toBe(4);
    expect(axes).toHaveLength(4);
    axes.sort((a, b) => a - b);
    for (const [i, x] of [-2.2575, -0.8225, 0.8225, 2.2575].entries())
      expect(axes[i]).toBeCloseTo(x, 5);
  }
}, 60000);

it("refuses a width over the district envelope, lakes, and a protected strip; preserves authored road and tram crossings", () => {
  const data = riverCases();
  for (const map of [data.unsupported, data.lake, data.reserve])
    expect(testWater(busy(map)).deck).toEqual([]);
  const hill = testWater(busy(data.river), false, true);
  expect(hill.deck.some((e) => e.route.tram?.length)).toBe(false);
  // A drawn crossing straddles the 108 m interval boundary on each
  // line. Count the two real spans per alignment, not just source IDs.
  const drawing = busy(data.deck);
  const hard = testWater(drawing).deck.filter(
    (d) => d.source === "lightRail" || d.source === "boulevard",
  );
  expect(hard.map((d) => d.source).sort()).toEqual([
    "boulevard",
    "boulevard",
    "lightRail",
    "lightRail",
  ]);
  const fixed = testWater({
    ...drawing,
    features: drawing.features.map((f) =>
      f.role === "river" ? { ...f, context: { density: 0 } } : f,
    ),
  }).deck;
  expect(hard).toEqual(fixed);
  const track = hard.flatMap((d) => d.route.tram ?? []).sort((a, b) => a.start - b.start);
  expect(track.map((t) => t.id)).toEqual(["lightRail", "lightRail"]);
  expect(track.at(0)?.end).toBeCloseTo(track.at(1)?.start ?? NaN, 5);
}, 60000);
it("finds its own smooth alignment on a non-uniform river without paralleling the separate road decks", () => {
  const data = busy(riverCases(1443).river);
  const bends = [
    [-265, -917],
    [-177, -598],
    [-60, -344],
    [-34, -140],
    [-16, -55],
    [11, 15],
    [51, 79],
    [151, 236],
    [197, 337],
    [225, 473],
    [321, 702],
    [452, 937],
  ] as const;
  const points = bends.map(([x, z]) => ({ x, z }));
  const map: VectorMap = {
    ...data,
    features: data.features.map((f) =>
      f.kind === "line" && f.role === "river" ? { ...f, width: 36, points } : f,
    ),
  };
  const { seen, deck } = testWater(map);
  const bridge = one(deck);
  const rest = deck.filter((e) => !e.route.tram?.length);
  expect(rest.length).toBeGreaterThan(0);
  for (const other of rest)
    expect(Math.hypot(bridge.at.x - other.at.x, bridge.at.z - other.at.z)).toBeGreaterThan(260);
  checkChain(seen, bridge);
  // Keep a negative service: poor turning room cannot earn a bridge.
  const refused = testWater(busy(riverCases(1446).river));
  expect(refused.deck.some((e) => e.route.tram?.length)).toBe(false);
}, 60000);

function parallel(seed = 1441, z = 356): VectorMap {
  const m = busy(riverCases(seed).river);
  return {
    ...m,
    features: [
      ...m.features,
      {
        id: "Quays",
        kind: "line",
        role: "road",
        width: 12,
        points: [
          { x: -603, z },
          { x: 563, z: z + 17 },
        ],
      },
    ],
  };
}
it("gives both banks a joined streetcar reserve only behind an independently usable motor crossing", async () => {
  const map = parallel();
  const { deck, seen } = testWater(map);
  expect(testWater({ ...map }, true).seen).toEqual(seen);
  const bridge = one(deck);
  const chain = checkChain(seen, bridge);
  const alternate = deck.filter((d) => d.source === "Quays");
  expect(alternate).toHaveLength(2);
  for (const road of alternate) {
    expect(Math.hypot(road.at.x - bridge.at.x, road.at.z - bridge.at.z)).toBeGreaterThan(300);
    expect(projectStreet(road.route, {}, 2).ports.filter((p) => p.surface === "road")).toHaveLength(
      2,
    );
  }
  const affected = chain.map((k) => k.edge).filter((e) => e.route.links.some((l) => l.transitOnly));
  expect(affected.map((e) => e.classId)).toEqual([
    "junction",
    "road",
    "bridge",
    "road",
    "junction",
  ]);
  const world = openVectorGeneration(map);
  for (const lod of [0, 1, 2] as const) {
    const sockets: { x: number; y: number; z: number; dx: number; dz: number }[] = [];
    for (const piece of affected) {
      const result = projectStreet(piece.route, {}, lod);
      const tracks = result.ports.filter((p) => p.surface === "tram");
      const road = result.ports.filter((p) => p.surface === "road");
      const hub = piece.classId === "junction";
      expect(road.length).toBe(hub ? piece.route.links.length - 1 : 0);
      expect(tracks).toHaveLength(hub ? 2 : 4);
      const c = Math.cos(piece.yaw),
        s = Math.sin(piece.yaw);
      for (const {
        center: [x, y, z],
        forward: [u, , v],
        profile,
      } of tracks) {
        expect(profile?.headPitch).toBe(1.435);
        sockets.push({
          x: piece.at.x + x * c + z * s,
          y: piece.at.y + y,
          z: piece.at.z - x * s + z * c,
          dx: u * c + v * s,
          dz: -u * s + v * c,
        });
      }
      if (!hub) {
        const materials = result.meshes.map((m) => m.material);
        expect(materials).toContain("routes:walk");
        for (const key of ["routes:road", "routes:verge", "routes:paint"])
          expect(materials).not.toContain(key);
      }
    }
    for (const p of sockets) {
      const mates = sockets.filter(
        (q) =>
          q !== p &&
          Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 1e-4 &&
          Math.hypot(p.dx + q.dx, p.dz + q.dz) < 1e-4,
      );
      expect(mates).toHaveLength(1);
    }
    const cell = owner(bridge.at);
    const page = await world.page({ page: cell, lod });
    expect(page.issues).toEqual([]);
    const record = page.instances.find((i) => i.id === bridge.id);
    if (!record) throw Error("Unowned tram span");
    expect(record.params).toMatchObject({
      tram: true,
      tramOnly: true,
      tramPorts: 4,
      exits: 0,
      tramStops: 0,
    });
    const parts = record.meshes.flatMap((m) => m.surfaces?.map((v) => v.part) ?? []);
    expect(parts.filter((t) => t.endsWith(".column"))).toHaveLength(8);
    expect(parts.filter((t) => t.endsWith(".head"))).toHaveLength(4);
    const grid = new SurfaceGrid(pageBounds(cell));
    for (const mesh of record.meshes) Array.from(grid.add(record, mesh));
    expect(grid.lanes).toEqual([]);
    expect(grid.sample(bridge.at.x, bridge.at.z)).toBeUndefined();
    expect(
      grid.sample(bridge.at.x + 5 * Math.cos(bridge.yaw), bridge.at.z - 5 * Math.sin(bridge.yaw))
        ?.kind,
    ).toBe("walk");
  }
}, 60000);
it("retains street running on the only crossing or when a second crossing cannot connect both approaches", () => {
  for (const map of [busy(riverCases().river), parallel(1443, -373)]) {
    const data = testWater(map);
    const bridge = one(data.deck);
    expect(bridge.route.links[0]?.transitOnly).toBeUndefined();
    const section = projectStreet(bridge.route, {}, 0);
    expect(section.ports.filter((p) => p.surface === "road")).toHaveLength(2);
    expect(section.meshes.some((m) => m.material === "routes:road")).toBe(true);
  }
}, 60000);

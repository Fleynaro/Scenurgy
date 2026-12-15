import { it, expect } from "vitest";
import { roadSettings } from "@scenurgy/routes-pack/roadway";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import {
  openVectorGeneration,
  owner,
  pageBounds,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, projectStreet, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { riverCases } from "./river-scenarios";

// Index actual exported route sockets. Matching by edge identity alone would
// hide both height errors and an isolated span with no driveable approach.
function points(p: RoadPiece) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  return p.route.nodes.map((n) => ({
    x: p.at.x + c * n.x + s * n.z,
    z: p.at.z - s * n.x + c * n.z,
    y: p.at.y + n.y,
  }));
}
const key = ({ x, y, z }: XZ & { y: number }) =>
  [x, y, z].map((n) => Math.round(n * 1e6)).join(":");
function network(map: VectorMap, reverse = false, steep = false) {
  const grid = [];
  for (let z = -6; z <= 5; z++)
    for (let x = Math.floor(0.4 * z) - 2; x <= Math.floor(0.4 * z) + 2; x++) grid.push({ x, z });
  const surface = surfaceFor(map);
  if (steep) Object.assign(surface, { groundAt: (p: XZ) => 5 + 0.14 * Math.abs(p.x - 0.41 * p.z) });
  const pieces = new Map<string, RoadPiece>();
  const bridges = new Map<string, RoadPiece>();
  let hits = 0;
  for (const page of reverse ? grid.reverse() : grid) {
    const survey = streets({ map, reservations: [], bounds: pageBounds(page) }, surface);
    expect(survey.issues).toEqual([]);
    for (const p of survey.pieces) {
      pieces.set(p.id, p);
      if (p.classId !== "bridge") continue;
      const previous = bridges.get(p.id);
      if (previous) expect(p).toEqual(previous);
      bridges.set(p.id, p);
      hits++;
    }
  }
  return {
    all: [...pieces.values()],
    decks: [...bridges.values()].sort((a, b) => a.at.z - b.at.z),
    hits,
    surface,
  };
}

/** Each shore must independently reach actual streets. Do not count a
 * spanning road detouring through another deck as a network on this bank. */
function verifyDryBanks(pieces: readonly RoadPiece[], spans: readonly RoadPiece[]) {
  const roads = new Map<string, Set<string>>();
  const connect = (a: string, b: string) => {
    let links = roads.get(a);
    if (!links) {
      links = new Set();
      roads.set(a, links);
    }
    links.add(b);
  };
  for (const piece of pieces) {
    if (piece.classId === "bridge") continue;
    const ports = points(piece).map(key);
    for (const link of piece.route.links) {
      const a = ports[link.from],
        b = ports[link.to];
      if (!a || !b) throw Error("Missing street connection");
      connect(a, b);
      connect(b, a);
    }
  }
  for (const span of spans) {
    for (const end of points(span)) {
      const walk = new Set([key(end)]);
      for (const station of walk) for (const to of roads.get(station) ?? []) walk.add(to);
      expect(walk.size).toBeGreaterThan(20);
    }
  }
}

it("bridges independent signed street networks, with clearance and bearings scaled to the water", () => {
  const maps = riverCases();
  for (const [map, piers, min, max] of [
    [maps.narrow, 2, 54, 64],
    [maps.river, 4, 90, 100],
  ] as const) {
    const batch = network(map);
    expect(batch.decks).toHaveLength(4);
    expect(batch.hits).toBeGreaterThan(8);
    expect(network({ ...map }, true).decks).toEqual(batch.decks);
    verifyDryBanks(batch.all, batch.decks);
    for (const [i, span] of batch.decks.entries()) {
      const prev = batch.decks[i - 1]?.at;
      if (prev) expect(Math.hypot(prev.x - span.at.x, prev.z - span.at.z)).toBeGreaterThan(320);
      const [a, b] = points(span);
      if (!a || !b) throw Error("Empty span");
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      expect(len).toBeGreaterThan(min);
      expect(len).toBeLessThan(max);
      const width = span.route.links[0]?.width ?? 0;
      expect(width).toBeGreaterThanOrEqual(9.6);
      // The native affine field is sampled every 4 m and smooths the
      // cusp at midstream. Certify its sign over the wet interval too.
      const radius = map.features.find((f) => f.role === "river");
      if (radius?.kind !== "line" || !radius.width) throw Error("Missing channel");
      const w = radius.width;
      for (const k of [-0.35, 0, 0.35]) {
        const dist = batch.surface.wetDistance({
          x: span.at.x + k * w * Math.sin(span.yaw),
          z: span.at.z + k * w * Math.cos(span.yaw),
        });
        expect(dist).toBeLessThan(k === 0 ? -w / 2 + 2.85 : 0);
      }
      for (const end of [a, b])
        for (const dx of [-width / 2, 0, width / 2]) {
          const p = { x: end.x + dx * Math.cos(span.yaw), z: end.z - dx * Math.sin(span.yaw) };
          const clearance = end.y - batch.surface.groundAt(p);
          expect(clearance).toBeGreaterThan(0.04);
          expect(clearance).toBeLessThan(0.14);
        }
      for (const lod of [0, 2] as const) {
        const built = projectStreet(span.route, {}, lod);
        expect(built.ports.filter((v) => v.surface === "road")).toHaveLength(2);
        expect(built.grade).toBe(0);
        const stems = new Set<string>();
        for (const m of built.meshes)
          for (const range of m.surfaces ?? []) {
            if (!range.part.endsWith(".column")) continue;
            stems.add(range.part);
            let top = -Infinity,
              bottom = Infinity;
            for (let k = range.firstIndex; k < range.firstIndex + range.indexCount; k++) {
              const y = m.positions[3 * (m.indices[k] ?? -1) + 1] ?? NaN;
              top = Math.max(top, y);
              bottom = Math.min(bottom, y);
            }
            expect(bottom + span.at.y).toBeLessThan(-6);
            expect(top + span.at.y).toBeGreaterThan(3);
          }
        expect(stems.size).toBe(piers);
      }
    }
  }
}, 60000);
it("declines detached, protected, over-wide or lake crossings", () => {
  const maps = riverCases();
  for (const mode of [
    maps.unsupported,
    maps.lake,
    maps.reserve,
    { ...maps.river, context: { density: 0 } },
  ]) {
    expect(network(mode).decks).toEqual([]);
  }
}, 45000);

// Witness both approaches across the full chain, including clipped authored
// structures with two consecutive deck intervals and no intermediate junction.
it("keeps distinct drawn bridges, carries actual rail heads and resolves both LODs", async () => {
  const { deck, river } = riverCases();
  const { all, decks } = network(deck);
  const centre = network(river).decks.find((d) => Math.abs(d.at.z) < 80);
  if (!centre) throw Error("Expected central crossing");
  const hard = decks.filter((d) => d.source === "boulevard" || d.source === "lightRail");
  expect(hard.map((p) => p.source).sort()).toEqual([
    "boulevard",
    "boulevard",
    "lightRail",
    "lightRail",
  ]);
  // The identical drawing with optional crossings disabled must produce the same bridge centres and widths;
  // a separate autonomous corridor at the outer edge need not disappear.
  const manual = network({
    ...deck,
    features: deck.features.map((f) =>
      f.role === "river" ? { ...f, context: { density: 0 } } : f,
    ),
  });
  expect(hard).toEqual(manual.decks);
  for (const id of ["lightRail", "boulevard"]) {
    const parts = hard.filter((p) => p.source === id),
      ends = parts.flatMap((p) => points(p));
    const mouths = ends.filter((p) => ends.filter((q) => key(p) === key(q)).length === 1);
    expect(mouths).toHaveLength(2);
    for (const p of mouths) {
      expect(
        all.some(
          (r) =>
            r.source === id && r.classId === "road" && points(r).some((q) => key(p) === key(q)),
        ),
      ).toBe(true);
    }
  }
  for (const [map, samples] of [
    [deck, hard],
    [river, [centre]],
  ] as const) {
    const world = openVectorGeneration(map);
    for (const lod of [2, 0] as const)
      for (const p of samples) {
        const page = await world.page({ page: owner(p.at), lod });
        expect(page.issues).toEqual([]);
        const occurrence = page.instances.find((i) => i.id === p.id && i.classId === "bridge");
        expect(occurrence?.at).toEqual(p.at);
        expect(occurrence?.params?.exits).toBe(2);
        const parts = occurrence?.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? []) ?? [];
        expect(parts.some((part) => part.startsWith("tram.") && part.endsWith(".head"))).toBe(
          p.source === "lightRail",
        );
        if (p.source === "lightRail") expect(occurrence?.params?.tramCorridor).toBe("lightRail");
      }
  }
}, 90000);

it("uses actual paired bearings and through trusses on a supported wide crossing, not two short decks", async () => {
  const map = riverCases().broad;
  expect(validateMap(map).issues).toEqual([]);
  const check = network(map);
  expect(check.decks).toHaveLength(3);
  expect(network({ ...map }, true).decks).toEqual(check.decks);
  verifyDryBanks(check.all, check.decks);
  for (const [i, bridge] of check.decks.entries()) {
    const prev = check.decks[i - 1];
    if (prev)
      expect(Math.hypot(prev.at.x - bridge.at.x, prev.at.z - bridge.at.z)).toBeGreaterThan(550);
    const [a, b] = points(bridge);
    if (!a || !b) throw Error("Missing deck socket");
    const length = Math.hypot(a.x - b.x, a.z - b.z);
    expect(length).toBeGreaterThan(160);
    expect(length).toBeLessThan(185);
    for (const lip of [a, b])
      for (const dx of [-6.1, 0, 6.1]) {
        const p = { x: lip.x + Math.cos(bridge.yaw) * dx, z: lip.z - Math.sin(bridge.yaw) * dx };
        expect(check.surface.wetDistance(p)).toBeGreaterThan(12);
        expect(Math.abs(lip.y - check.surface.groundAt(p) - 0.08)).toBeLessThan(0.04);
      }
    for (const lod of [0, 2] as const) {
      const built = projectStreet(bridge.route, {}, lod);
      expect(built.ports.filter((p) => p.surface === "road")).toHaveLength(2);
      const shafts = new Map<string, number>();
      const girders = new Set<string>();
      const paving = roadSettings().thickness;
      let diagonals = 0,
        chords = 0;
      for (const mesh of built.meshes)
        for (const s of mesh.surfaces ?? []) {
          if (/\.girder\.\d+$/.test(s.part)) girders.add(s.part);
          const column = s.part.endsWith(".column"),
            diagonal = s.part.endsWith(".diagonal"),
            chord = s.part.endsWith(".chord");
          if (!column && !diagonal && !chord) continue;
          let low = Infinity,
            high = -Infinity;
          for (let k = s.firstIndex; k < s.firstIndex + s.indexCount; k++) {
            const ix = 3 * (mesh.indices[k] ?? -1);
            if (column)
              shafts.set(
                s.part,
                Math.min(shafts.get(s.part) ?? Infinity, Math.abs(mesh.positions[ix + 2] ?? NaN)),
              );
            const y = mesh.positions[ix + 1] ?? NaN;
            low = Math.min(low, y);
            high = Math.max(high, y);
          }
          if (column) {
            expect(low).toBeCloseTo(-16, 4);
            expect(high).toBeGreaterThan(-3);
          }
          // Structure coordinates start at the underside of the paving.
          // Average the actual opposite faces, not the top of a tilted beam.
          if (chord) {
            expect((low + high) / 2 + paving).toBeCloseTo(3.6, 4);
            chords++;
          }
          if (diagonal) {
            expect(low + paving).toBeLessThan(0);
            expect(high + paving).toBeGreaterThan(3.6);
            diagonals++;
          }
        }
      expect(girders.size).toBe(5);
      expect(shafts.size).toBe(12);
      expect(Math.min(...shafts.values())).toBeGreaterThan(10);
      expect(chords).toBeGreaterThan(20);
      expect(diagonals).toBe(chords);
    }
  }
  const central = check.decks[1];
  if (!central) throw Error("Missing channel crossing");
  const world = openVectorGeneration(map);
  for (const lod of [0, 2] as const) {
    const result = await world.page({ page: owner(central.at), lod });
    expect(result.issues).toEqual([]);
    const found = result.instances.find((i) => i.id === central.id);
    expect(found?.at).toEqual(central.at);
    expect(found?.meshes.some((m) => m.surfaces?.some((s) => s.part.endsWith(".diagonal")))).toBe(
      true,
    );
  }
}, 60000);

it("declines wide water without two eligible landings and preserves the admitted feature envelope", () => {
  const { broad, unsupported, reserve } = riverCases();
  expect(validateMap(unsupported).issues).toEqual([]);
  expect(
    validateMap({
      ...broad,
      features: broad.features.map((f) => (f.role === "river" ? { ...f, width: 192 } : f)),
    }).issues.length,
  ).toBeGreaterThan(0);
  const oneBank: VectorMap = {
    ...broad,
    features: broad.features.map((f) =>
      f.role === "city"
        ? {
            ...f,
            points: [
              { x: -742, z: -653 },
              { x: -320, z: -653 },
              { x: 178, z: 705 },
              { x: -640, z: 705 },
            ],
          }
        : f,
    ),
  };
  const protectedBanks = {
    ...broad,
    features: [...broad.features, ...reserve.features.filter((f) => f.role === "district")],
  };
  for (const map of [oneBank, protectedBanks]) {
    expect(validateMap(map).issues).toEqual([]);
    const rejected = network(map);
    expect(rejected.all.some((p) => p.classId === "road")).toBe(true);
    expect(rejected.decks).toEqual([]);
  }
  expect(network({ ...broad }, false, true).decks).toEqual([]);
}, 45000);

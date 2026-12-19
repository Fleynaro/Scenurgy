import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import type { Instance } from "@scenurgy/generation-pack";
import type { RoutePath } from "@scenurgy/routes-pack/core";
import {
  checkRoadJoin,
  projectInterchange,
  projectRoadway,
} from "@scenurgy/routes-pack/roadway";
import type {
  RoadEdits,
  RoadLink,
  RoadNetwork,
  RoadSurfaceLook,
} from "@scenurgy/routes-pack/roadway";
import { describe, expect, it } from "vitest";

const path = { length: 104 },
  plain = { crackDensity: 0, reflectorPitch: 0 },
  frame = { x: -193.4, z: -47.125, yaw: 0.397 };
type Run = ReturnType<typeof projectRoadway>;
const profile = (
  roadWear: number,
  wetness: number,
  seed = 19757,
): RoadSurfaceLook => ({
  roadWear,
  wetness,
  seed,
  world: frame,
});
const look = (
  surface: RoadSurfaceLook,
  edits: RoadEdits = plain,
  lod: 0 | 1 | 2 = 0,
) => projectRoadway(path, edits, lod, undefined, undefined, surface);
const draw = (r: Pick<Run, "meshes">, material: string) =>
  r.meshes.find((m) => m.material === material);
const parts = (r: Pick<Run, "meshes">, pattern: RegExp) => [
  ...new Set(
    r.meshes
      .flatMap((m) => m.surfaces?.map((s) => s.part) ?? [])
      .filter((id) => pattern.test(id)),
  ),
];
/** Integrate the same renderer triangles that drive support actually indexes.
 * Water and aggregate are optical, including when rendered in the same page. */
function driving(run: Run) {
  const lane: Instance = {
    id: "case",
    classId: "road",
    providerId: "roadway",
    at: { x: 0, y: 0, z: 0 },
    yaw: 0,
    meshes: run.meshes,
  };
  const g = new SurfaceGrid({
    min: { x: -64, z: -16 },
    max: { x: 64, z: 112 },
  });
  for (const mesh of run.meshes) Array.from(g.add(lane, mesh));
  return g;
}

describe("orthogonal asphalt conditions", () => {
  it("keeps omitted and explicit-zero finishes identical, with damp but unbroken new asphalt", () => {
    const base = projectRoadway(path, plain);
    expect(look(profile(0, 0))).toEqual(base);
    const newlyRained = look(profile(0, 1));
    expect(newlyRained.contact).toEqual(base.contact);
    expect(newlyRained.ports).toEqual(base.ports);
    expect(newlyRained.meshes.map((m) => m.material)).toEqual(
      base.meshes.map((m) => m.material),
    );
    expect(draw(newlyRained, "routes:road")?.roughness).toBeLessThan(
      draw(base, "routes:road")?.roughness ?? 0,
    );
    expect(draw(newlyRained, "routes:road")?.color[0]).toBeLessThan(
      draw(base, "routes:road")?.color[0] ?? 0,
    );
    expect(parts(newlyRained, /\.(?:rut|repair|crack)\./u)).toEqual([]);
    const dryStone = projectRoadway(path, { ...plain, course: "stone" });
    expect(look(profile(1, 1), { ...plain, course: "stone" })).toEqual(
      dryStone,
    );
    expect(() => look(profile(1.01, 0))).toThrow(/exposure/iu);
    expect(() => look(profile(0, NaN))).toThrow(/exposure/iu);
  });

  it("drains dry ruts and holds horizontal water over the same drivable basin when wet", () => {
    const bare = look(profile(0, 0)),
      dry = look(profile(1, 0)),
      wet = look(profile(1, 1));
    expect(parts(dry, /\.rut\.\d+\.basin$/u).length).toBeGreaterThan(2);
    expect(parts(dry, /\.repair\.\d+$/u).length).toBeGreaterThan(1);
    expect(draw(dry, "routes:puddle")).toBeUndefined();
    expect(dry.contact).not.toEqual(bare.contact);
    expect(wet.contact).toEqual(dry.contact);
    expect(wet.ports).toEqual(bare.ports);
    for (const lod of [1, 2] as const) {
      const resident = look(profile(1, 1), plain, lod);
      expect(resident.contact).toEqual(dry.contact);
      expect(resident.ports).toEqual(dry.ports);
      expect(parts(resident, /\.rut\.\d+\.(?:basin|water)$/u)).toEqual(
        parts(wet, /\.rut\.\d+\.(?:basin|water)$/u),
      );
      if (lod === 2) {
        expect(draw(resident, "routes:repair")).toBeUndefined();
        expect(draw(resident, "routes:fracture")).toBeUndefined();
      }
    }
    const grid = driving(wet),
      pool = draw(wet, "routes:puddle");
    if (!pool || !pool.surfaces)
      throw Error("Test did not exercise a real filled rut");
    for (const { firstIndex, indexCount } of pool.surfaces) {
      expect(indexCount).toBe(36);
      const v = Number(pool.indices[firstIndex]) * 3,
        x = Number(pool.positions[v]),
        y = Number(pool.positions[v + 1]),
        z = Number(pool.positions[v + 2]);
      const ground = grid.sample(x, z);
      expect(ground?.kind).toBe("road");
      expect(ground?.y).toBeGreaterThanOrEqual(-0.0581);
      expect(ground?.y).toBeLessThan(-0.025);
      expect(y).toBeGreaterThan((ground?.y ?? 0) + 0.03);
      expect(y).toBeLessThan(-0.0049);
      for (let i = firstIndex; i < firstIndex + indexCount; i++) {
        const vertex = Number(pool.indices[i]) * 3;
        expect(pool.positions[vertex + 1]).toBe(y);
        expect(Number(pool.normals?.[vertex + 1])).toBeCloseTo(1, 6);
        expect(Math.abs(Number(pool.positions[vertex]))).toBeLessThan(3.05);
        expect(Math.abs(Number(pool.positions[vertex]))).toBeGreaterThan(0.3);
      }
    }
  });

  it("leaves painted crossings, stops, joins, decks and steep runoff clear", () => {
    const crossing = { ...plain, crossing: 3, crossDepth: 4 },
      bare = look(profile(0, 0), crossing),
      wet = look(profile(1, 1), crossing);
    expect(draw(wet, "routes:paint")).toEqual(draw(bare, "routes:paint"));
    expect(draw(wet, "routes:divider")).toEqual(draw(bare, "routes:divider"));
    const mate = projectRoadway(
      { origin: [0, 0, path.length], length: 98 },
      crossing,
    );
    expect(
      checkRoadJoin(
        wet.ports.filter((p) => p.id.startsWith("end")),
        mate.ports.filter((p) => p.id.startsWith("start")),
      ).ok,
    ).toBe(true);
    for (const material of [
      "routes:repair",
      "routes:fracture",
      "routes:puddle",
    ]) {
      const mesh = draw(wet, material);
      if (!mesh) throw Error("Test must witness native surface wear");
      for (let i = 2; i < mesh.positions.length; i += 3) {
        expect(Number(mesh.positions[i])).toBeGreaterThan(5.25);
        expect(Number(mesh.positions[i])).toBeLessThan(path.length - 5.25);
      }
    }
    const profileEdges = {
      ...plain,
      laneWidth: 1.8,
      stripe: 0.35,
      doubleLine: 1,
    };
    const narrow = look(profile(1, 1), profileEdges);
    expect(draw(narrow, "routes:divider")).toEqual(
      draw(look(profile(0, 0), profileEdges), "routes:divider"),
    );
    for (const material of [
      "routes:repair",
      "routes:fracture",
      "routes:puddle",
    ]) {
      const layer = draw(narrow, material);
      if (!layer)
        throw Error("Narrow section did not exercise wear: " + material);
      for (let i = 0; i < layer.positions.length; i += 3) {
        const x = Math.abs(Number(layer.positions[i]));
        expect(x).toBeGreaterThan(0.5699);
        expect(x).toBeLessThan(1.2301);
      }
    }
    for (const shape of [{ rise: 9 }, { bend: 20 }, { bank: 3 }]) {
      const p = { ...path, ...shape };
      const clear = projectRoadway(p, crossing);
      const treated = projectRoadway(
        p,
        crossing,
        0,
        undefined,
        undefined,
        profile(1, 1),
      );
      expect(treated.contact).toEqual(clear.contact);
      expect(treated.ports).toEqual(clear.ports);
      expect(
        parts(treated, /\.(?:rut|repair)\./u),
        JSON.stringify(shape),
      ).toEqual([]);
    }
    const runoff = projectRoadway(
      { ...path, rise: 3.5 },
      crossing,
      0,
      undefined,
      undefined,
      profile(1, 1),
    );
    expect(parts(runoff, /\.rut\.\d+\.basin$/u).length).toBeGreaterThan(0);
    expect(draw(runoff, "routes:puddle")).toBeUndefined();

    const span = (edits: Partial<RoadLink>): RoadNetwork => ({
      nodes: [
        { id: "south", at: [0, 10, -52] },
        { id: "north", at: [0, 10, 52] },
      ],
      edges: [{ id: "lane", from: "south", to: "north", ...edits }],
    });
    for (const graph of [
      span({ bridge: { piers: 2 } }),
      span({ oneWay: true }),
    ]) {
      expect(
        projectInterchange(graph, plain, 0, undefined, profile(1, 1)),
      ).toEqual(projectInterchange(graph, plain));
    }
    const graph = span({});
    const changed = projectInterchange(
      graph,
      plain,
      0,
      undefined,
      profile(1, 1),
    );
    expect(parts(changed, /\.rut\.\d+\.basin$/u).length).toBeGreaterThan(0);
    expect(changed.ports).toEqual(projectInterchange(graph, plain).ports);
  });

  it("addresses an unchanged signed route from two owners and bounds structural growth", () => {
    const surface = profile(1, 1),
      first = look(surface),
      offsetX = 149.25,
      offsetZ = 106.125,
      cos = Math.cos(frame.yaw),
      sin = Math.sin(frame.yaw);
    const movedPath: RoutePath = { ...path, origin: [offsetX, 0, offsetZ] };
    const moved = projectRoadway(movedPath, plain, 0, undefined, undefined, {
      ...surface,
      world: {
        x: frame.x - (cos * offsetX + sin * offsetZ),
        z: frame.z - (cos * offsetZ - sin * offsetX),
        yaw: frame.yaw,
      },
    });
    expect(parts(moved, /\.(?:rut|repair)\./u)).toEqual(
      parts(first, /\.(?:rut|repair)\./u),
    );
    expect(
      parts(look(profile(1, 1, 19758)), /\.rut\.\d+\.basin$/u),
    ).not.toEqual(parts(first, /\.rut\.\d+\.basin$/u));
    expect(first.contact.length).toBe(moved.contact.length);
    for (let j = 0; j < first.contact.length; j += 3) {
      expect(
        Number(moved.contact[j]) - offsetX - Number(first.contact[j]),
      ).toBeCloseTo(0, 4);
      expect(moved.contact[j + 1]).toBe(first.contact[j + 1]);
      expect(
        Number(moved.contact[j + 2]) - offsetZ - Number(first.contact[j + 2]),
      ).toBeCloseTo(0, 4);
    }

    const wide = { ...plain, lanes: 10, walkLeft: 0, walkRight: 0 },
      long = { length: 260 },
      clean = projectRoadway(long, wide),
      near = projectRoadway(long, wide, 0, undefined, undefined, surface),
      far = projectRoadway(long, wide, 2, undefined, undefined, surface);
    expect(parts(near, /\.rut\.\d+\.basin$/u)).toHaveLength(48);
    expect(near.contact).toEqual(far.contact);
    expect(near.contact.length - clean.contact.length).toBe(48 * 38 * 9);
    expect(parts(near, /\.repair\.\d+$/u).length).toBeLessThanOrEqual(78);
    const triangles = (r: Run) =>
      r.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
    expect(triangles(near) - triangles(clean)).toBeLessThanOrEqual(
      // 38 support faces + 24 exposed aggregate + 12 optical water.
      48 * 74 + 78 * 9,
    );
  });
});

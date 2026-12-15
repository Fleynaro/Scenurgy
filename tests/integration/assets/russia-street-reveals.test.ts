import { describe, expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  buildWalkUpStreet,
  decodeBlock,
  khrushchyovkaCards,
  surveyKhrushchyovka,
} from "@scenurgy/russia-pack/urban";
import type { Shape, V } from "@scenurgy/buildings-pack/houses/draft";

const seed = 668;
const controls = {
  sections: 2,
  floors: 5,
  bays: 2,
  frontRate: 0,
  rearRate: 0.43,
  endWindows: 2,
} as const;
const ordinary = decodeBlock(controls);
const card = needed(khrushchyovkaCards[0]);

function needed<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing witness geometry");
  return value;
}

/** Positive area on the facade chart, with a strict test away from edges. */
function covers(points: readonly V[], x: number, y: number): boolean {
  return points.every(([u, v], i) => {
    const [nextX, nextY] = needed(points[(i + 1) % points.length]);
    return (nextX - u) * (y - v) - (nextY - v) * (x - u) > 1e-8;
  });
}

function box(meshes: readonly GalleryMesh[]) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of meshes) {
    for (let i = 0; i < positions.length; i++) {
      const axis = i % 3;
      min[axis] = Math.min(needed(min[axis]), needed(positions[i]));
      max[axis] = Math.max(needed(max[axis]), needed(positions[i]));
    }
  }
  return [min, max];
}

function bytes(meshes: readonly GalleryMesh[]) {
  return meshes.reduce(
    (n, m) => n + m.positions.byteLength + m.indices.byteLength +
      (m.normals?.byteLength ?? 0) + (m.colors?.byteLength ?? 0),
    0,
  );
}

function pane(shapes: readonly Shape[], name: string): Shape {
  const result = shapes.find((s) => s.type === "WindowPane" && s.id === name);
  if (!result) throw Error("Missing native window " + name);
  return result;
}

describe("bounded near-page Russian panel relief", () => {
  it.each([
    ["regular precast", ordinary],
    ["narrow openings with deep brick reveals", decodeBlock({
      ...controls, finish: "brick", bayWidth: 2.8, storeyHeight: 2.65,
      stairWidth: 0.84, openingWidth: 1.12, openingHeight: 1.68,
      sillHeight: 0.92, frame: 0.11, reveal: 0.24, roof: "gable",
    })],
  ] as const)("uses the real native room aperture: %s", (_, p) => {
    const far = surveyKhrushchyovka(p, seed, 2).d.shapes;
    const relief = surveyKhrushchyovka(p, seed, 2, false, undefined, true).d.shapes;
    const label = "front.s0.f1.left1";
    const native = pane(surveyKhrushchyovka(p, seed, 0).d.shapes, label + ".window.pane");
    const glass = pane(relief, native.id);
    const original = pane(far, native.id);
    const [x, y, z] = native.center;
    expect(original.center[2]).toBeCloseTo(p.depth / 2 + 0.014, 10);
    expect(glass.center[0]).toBeCloseTo(x, 10);
    expect(glass.center[1]).toBeCloseTo(y, 10);
    expect(glass.center[2]).toBeCloseTo(z, 10);
    expect(glass.points).toHaveLength(4);
    const points = needed(glass.points);
    const [lo, hi] = [needed(points[0]), needed(points[2])];
    expect(hi[0] - lo[0]).toBeCloseTo(native.size[0] - 2 * p.frame, 10);
    expect(hi[1] - lo[1]).toBeCloseTo(native.size[1] - 2 * p.frame, 10);
    const walls = relief.filter((s) => s.id === label + ".panel");
    expect(walls).toHaveLength(8);
    expect(walls.every((s) => s.finish === "wall" && !s.options.solid)).toBe(true);
    expect(walls.some((s) => covers(needed(s.points), x, y))).toBe(false);
    expect(covers(points, x, y)).toBe(true);
    const revealX = lo[0] - p.frame / 2;
    expect(walls.filter((s) => covers(needed(s.points), revealX, y))).toHaveLength(1);
    expect(covers(points, revealX, y)).toBe(false);
    // The same pane does not become an open room or a new navigation hole.
    expect(relief.filter((s) => s.id === "occupied")).toEqual(far.filter((s) => s.id === "occupied"));
  });

  it("has the same envelope, batches and visible room identities for 48 bays", async () => {
    const [normal, relief] = await Promise.all([
      card.build({ ...ordinary, seed, lod: "far" }),
      buildWalkUpStreet(ordinary, seed),
    ]);
    expect(box(relief.meshes)).toEqual(box(normal.meshes));
    expect(relief.meshes.map((m) => m.material)).toEqual(normal.meshes.map((m) => m.material));
    const parts = (ms: readonly GalleryMesh[]) =>
      ms.flatMap((m) => m.surfaces?.map((s) => [s.part, s.partType, s.windowRoom, s.windowOpening]) ?? []);
    expect(parts(relief.meshes)).toEqual(parts(normal.meshes));
    const indexCount = (ms: readonly GalleryMesh[]) =>
      ms.reduce((count, m) => count + m.indices.length, 0);
    expect((indexCount(relief.meshes) - indexCount(normal.meshes)) / 3).toBe(48 * 14);
    const added = bytes(relief.meshes) - bytes(normal.meshes);
    expect(added).toBeGreaterThan(0);
    expect(added).toBeLessThanOrEqual(64 * 1024);
  });

  it("leaves doors, balcony glazing, yard wall and Models schedules unchanged", () => {
    const p = decodeBlock({ ...controls, frontRate: 1, startFloor: 2, enclosure: 1 });
    const { shapes: base } = surveyKhrushchyovka(p, seed, 2).d;
    const { shapes: enhanced } = surveyKhrushchyovka(p, seed, 2, false, undefined, true).d;
    const same = (s: Shape) => !s.id.startsWith("front.") ||
      s.id.includes(".entrance") || s.id.includes(".balcony");
    expect(enhanced.filter(same)).toEqual(base.filter(same));
    for (const level of [0, 1]) {
      expect(surveyKhrushchyovka(p, seed, level, false, undefined, true).d.shapes)
        .toEqual(surveyKhrushchyovka(p, seed, level).d.shapes);
    }
  });

  it("does not try a partial section when no complete front row fits the cap", async () => {
    const p = decodeBlock({ sections: 8, bays: 4, floors: 6, endWindows: 1 });
    const [base, enhanced] = await Promise.all([
      card.build({ ...p, seed, lod: "far" }),
      buildWalkUpStreet(p, seed),
    ]);
    expect(enhanced.meshes).toEqual(base.meshes);
  });
});

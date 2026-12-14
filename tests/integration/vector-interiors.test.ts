import { describe, expect, it } from "vitest";
import {
  generatePage,
  type Area,
  type Feature,
  type Instance,
  type Issue,
  type Lod,
  type Page,
  type Pin,
  type VectorMap,
  type XYZ,
} from "@scenurgy/generation-pack";

const p = (x: number, z: number) => ({ x, z });
const point = (
  id: string,
  role: Pin["role"],
  x: number,
  z: number,
  props: Partial<Pin> = {},
): Pin => ({
  id,
  kind: "point",
  role,
  at: p(x, z),
  ...props,
});
const hall = (id: string, x: number, z: number, size = 16): Area => ({
  kind: "area",
  role: "room",
  id,
  points: [p(x, z), p(x + size, z), p(x + size, z + size), p(x, z + size)],
});
const map = (...features: Feature[]): VectorMap => ({
  version: 1,
  mode: "interior",
  seed: 7,
  features,
  context: { era: "modern", gothic: 0.4, cost: 0.64, density: 0 },
});
const scene = (drawing: VectorMap, lod: Lod = 2, page: Page = p(0, 0)) =>
  generatePage({ map: drawing, page, lod });
const xyz = (x: number, y: number, z: number) => ({ x, y, z });
const sub = (a: XYZ, b: XYZ) => xyz(a.x - b.x, a.y - b.y, a.z - b.z);
const cross = (a: XYZ, b: XYZ) =>
  xyz(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const dot = (a: XYZ, b: XYZ) => a.x * b.x + a.y * b.y + a.z * b.z;

/** Independent segment/triangle witness in renderer coordinates. It never
 * sees the planner's reservation polygons, ports or claimed connectivity. */
function hits(instances: readonly Instance[], a: XYZ, b: XYZ) {
  const d = sub(b, a);
  for (const { meshes, yaw, at } of instances) {
    const u = Math.cos(yaw),
      v = Math.sin(yaw);
    for (const { positions, indices } of meshes) {
      const vertex = (i: number) => {
        const k = Number(indices[i]) * 3;
        const x = Number(positions[k]),
          z = Number(positions[k + 2]);
        return xyz(at.x + x * u + z * v, at.y + Number(positions[k + 1]), at.z - x * v + z * u);
      };
      for (let i = 0; i < indices.length; i += 3) {
        const o = vertex(i),
          e = sub(vertex(i + 1), o),
          f = sub(vertex(i + 2), o);
        const h = cross(d, f),
          det = dot(e, h);
        if (Math.abs(det) < 1e-9) continue;
        const s = sub(a, o),
          k = dot(s, h) / det;
        if (k < -1e-6 || k > 1.000001) continue;
        const q = cross(s, e),
          l = dot(d, q) / det;
        if (l < -1e-6 || k + l > 1.000001) continue;
        const t = dot(f, q) / det;
        if (t > 1e-7 && t < 0.9999999) return true;
      }
    }
  }
  return false;
}
function elevation(i: Instance) {
  let lo = Infinity,
    hi = -Infinity;
  for (const m of i.meshes)
    for (const index of m.indices) {
      const y = i.at.y + Number(m.positions[3 * index + 1]);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
  return { lo, hi };
}
function member(all: readonly Instance[], classId: string) {
  const found = all.find((i) => i.classId === classId);
  if (!found) throw Error("No " + classId);
  return found;
}
function noIssues(issues: readonly Issue[]) {
  expect(issues).toEqual([]);
}
describe("Vector interiors | independent physical witnesses", () => {
  it("generates a connected furnished level without a preset or strokes", async () => {
    const { issues, instances: all } = await scene({
      ...map(),
      context: { era: "modern", density: 0.35 },
    });
    noIssues(issues);
    const rooms = all.filter((i) => i.classId === "room");
    expect(rooms.length).toBeGreaterThanOrEqual(4);
    const graph = all.filter((i) => i.classId === "corridor");
    const ids = new Set([rooms[0]?.id]);
    for (let j = 0; j < rooms.length; j++)
      for (const { params } of graph) {
        const a = String(params?.from),
          b = String(params?.to);
        if (ids.has(a) || ids.has(b)) {
          ids.add(a);
          ids.add(b);
        }
      }
    expect(rooms.every((r) => ids.has(r.id))).toBe(true);
    // This path consumes native buildModule output, not a decorated Gallery card.
    // Both envelope families must carry the provider's finish through instancing.
    for (const module of [...rooms, ...graph]) {
      const deck = module.meshes.find((m) => m.material === "levels:deck");
      const lining = module.meshes.find(
        (m) => m.material === "levels:wall" || m.material === "levels:basalt",
      );
      expect(deck?.stock).toBeDefined();
      expect(lining?.stock).toBeDefined();
    }
    expect(all.some((i) => i.providerId.startsWith("furniture."))).toBe(true);
    expect(
      all.every((i) =>
        i.meshes.every((m) => m.indices.length > 0 && m.positions.every(Number.isFinite)),
      ),
    ).toBe(true);
  });
  it("keeps the entry threshold and a sparse obstacle; geometry, not the origin, owns the pin", async () => {
    const drawing = map(
      point("start", "entry", 24, 22),
      point("end", "exit", 68, 79),
      point("obstacle", "object", 32, 46, { need: { classId: "sofa", context: { royal: 0.9 } } }),
    );
    const { issues, instances: all } = await scene(drawing);
    noIssues(issues);
    const sofa = member(all, "sofa");
    expect(sofa.context).toMatchObject({ royal: 0.9, gothic: 0.4 });
    // An L-shaped sectional may have empty space at its bounding centre.
    // Verify the independent renderer-space pivot, not a presumed cuboid.
    const extents = (axis: 0 | 2) => {
      let lo = Infinity,
        hi = -Infinity;
      for (const m of sofa.meshes)
        for (const k of m.indices) {
          const v = Number(m.positions[3 * k + axis]);
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
      return (lo + hi) / 2;
    };
    expect(sofa.yaw).toBe(0);
    expect(sofa.at.x + extents(0)).toBeCloseTo(32, 5);
    expect(sofa.at.z + extents(2)).toBeCloseTo(46, 5);
    expect(elevation(sofa).lo).toBeCloseTo(0, 4);
    expect(hits(all, xyz(24, 1.33, 21), xyz(24, 1.33, 24))).toBe(false);
    expect(hits(all, xyz(26, 1.33, 21), xyz(26, 1.33, 24))).toBe(true);
    expect(all.some((i) => i.at.x === 68 && i.at.z === 79 && i.params?.kind === "exit")).toBe(true);
  });
  it("opens all four faces at a true crossing and keeps the floor continuous", async () => {
    const result = await scene(
      map(
        { kind: "line", role: "corridor", id: "ew", width: 3, points: [p(8, 48), p(92, 48)] },
        { kind: "line", role: "corridor", id: "ns", width: 3, points: [p(48, 12), p(48, 88)] },
      ),
    );
    noIssues(result.issues);
    const all = result.instances;
    expect(all.filter((i) => i.classId === "corridor")).toHaveLength(4);
    expect(hits(all, xyz(8, 1.6, 48), xyz(92, 1.6, 48))).toBe(false);
    expect(hits(all, xyz(48, 1.6, 12), xyz(48, 1.6, 88))).toBe(false);
    for (const x of [8, 11, 18, 44.8, 47.9, 51.2, 53, 90]) {
      expect(hits(all, xyz(x, 0.06, 48), xyz(x, -0.06, 48))).toBe(true);
    }
  });
  it("verifies actual stair treads and both landings under a descending or rising run", async () => {
    const { issues, instances: all } = await scene(
      map(hall("a", 8, 8), { ...hall("b", 40, 8), floor: 1 }),
    );
    noIssues(issues);
    const run = member(all, "corridor");
    const heights = new Set<number>();
    for (const m of run.meshes)
      for (const s of m.surfaces ?? []) {
        if (!s.part.endsWith(".tread")) continue;
        for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
          heights.add(
            Math.round(1000 * (run.at.y + Number(m.positions[3 * Number(m.indices[i]) + 1]))),
          );
        }
      }
    const steps = [...heights].sort((a, b) => a - b);
    expect(steps.length).toBe(25);
    expect(steps.every((x, i) => i === 0 || x - Number(steps[i - 1]) === 180)).toBe(true);
    expect(hits(all, xyz(23.98, 0.1, 16), xyz(23.98, -0.1, 16))).toBe(true);
    expect(hits(all, xyz(40.02, 4.6, 16), xyz(40.02, 4.4, 16))).toBe(true);
    expect(hits(all, xyz(23, 1.6, 16), xyz(41, 6.1, 16))).toBe(false);
  });
  it("uses a real worktop, keeps the requested count and inherits mixed style with explicit zero", async () => {
    const room: Area = {
      ...hall("kitchen", 11, 21),
      context: { royal: 0.9, scifi: 0.6 },
      required: [
        { id: "chairs", classId: "chair", count: 2, context: { royal: 0 } },
        { id: "tea", classId: "kettle" },
      ],
    };
    const { instances: all, issues } = await scene(map(room), 1);
    noIssues(issues);
    expect(all.filter((i) => i.classId === "chair")).toHaveLength(2);
    expect(member(all, "chair").context).toMatchObject({ royal: 0, scifi: 0.6, gothic: 0.4 });
    const kettle = member(all, "kettle"),
      host = all.find((i) => i.id === kettle.id + "/base");
    if (!host) throw Error("Missing support");
    expect(elevation(host).lo).toBeCloseTo(0, 3);
    expect(elevation(host).hi).toBeCloseTo(elevation(kettle).lo, 3);
    expect(
      hits(
        [host],
        { ...kettle.at, y: elevation(kettle).lo + 0.06 },
        { ...kettle.at, y: elevation(kettle).lo - 0.06 },
      ),
    ).toBe(true);
  });
  it("owns a crossing once across signed pages and keeps authored bends across LOD and order", async () => {
    const line: Feature = {
      kind: "line",
      role: "corridor",
      id: "turn",
      width: 3,
      points: [p(-24, 30), p(24, 30), p(24, 65)],
    };
    const a = await scene(map(line), 2, p(-1, 0));
    const b = await scene(map(line), 1);
    const low = await scene(map(line));
    for (const z of [a, b, low]) noIssues(z.issues);
    expect(a.dependencies).toContainEqual(p(0, 0));
    const all = [...a.instances, ...b.instances];
    expect(new Set(all.map((i) => i.id)).size).toBe(all.length);
    expect(all.some((i) => i.at.x === 24 && i.at.z === 30 && i.params?.kind === "landing")).toBe(
      true,
    );
    expect(hits(all, xyz(-24, 1.3, 30), xyz(24, 1.3, 30))).toBe(false);
    expect(hits(all, xyz(24, 1.3, 30), xyz(24, 1.3, 65))).toBe(false);
    const pose = (i: Instance) => [i.id, i.at, i.yaw, i.params];
    expect(low.instances.map(pose)).toEqual(b.instances.map(pose));
  });
  it("preserves both conflicting scope IDs, category and disputed point", async () => {
    const bad = await scene(
      map(
        { ...hall("east", 4, 8), role: "context", context: { gothic: 0.1 } },
        { ...hall("west", 8, 4), role: "context", context: { gothic: 0.7 } },
        point("spot", "room", 13, 13),
      ),
    );
    expect(bad.instances).toHaveLength(0);
    expect(bad.issues[0]).toMatchObject({
      code: "conflict",
      source: "east",
      bounds: { min: p(13, 13), max: p(13, 13) },
    });
    expect(bad.issues[0]?.message).toContain("west");
  });
  it("never drops an impossible pin, a missing provider or a malformed control", async () => {
    for (const [name, need] of [
      ["unknown", { classId: "sofa", providerId: "missing" }],
      ["bad-control", { classId: "chair", params: { fictional: true } }],
      ["occupied", { classId: "table" }],
    ] as const) {
      const fail = await scene(
        map(
          hall("study", 15, 11),
          point(name, "object", 23, 19, { need }),
          ...(name === "occupied"
            ? [point("first", "object", 23, 19, { need: { classId: "chair" } })]
            : []),
        ),
      );
      expect(fail.instances).toHaveLength(0);
      expect(fail.issues[0]?.source).toBe(name);
      expect(["unsupported", "conflict"]).toContain(fail.issues[0]?.code);
    }
  });
  it("refuses a sub-metre arm and impossible storey travel instead of filling a bounding box", async () => {
    const concave = await scene(
      map({
        ...hall("elbow", 0, 0),
        points: [p(8, 8), p(27, 8), p(27, 18), p(8.9, 18), p(8.9, 32), p(8, 32)],
      }),
    );
    expect(concave.instances).toHaveLength(0);
    expect(concave.issues[0]).toMatchObject({ source: "elbow", code: "unsupported" });
    const cliff = await scene(map(hall("low", 8, 8), { ...hall("summit", 40, 8), floor: 14 }));
    expect(cliff.instances).toHaveLength(0);
    expect(cliff.issues[0]).toMatchObject({ source: "summit", code: "budget" });
  });
  it("partitions an oblique notch without a fake floor or a wall through its shared aperture", async () => {
    for (const shift of [0, 0.27]) {
      const draw = (x: number, z: number) => p(x + shift * z, z);
      const room: Area = {
        ...hall("library", 0, 0),
        points: [draw(8, 8), draw(27, 8), draw(27, 18), draw(17, 18), draw(17, 32), draw(8, 32)],
      };
      const { instances: all, issues } = await scene(map(room));
      noIssues(issues);
      const cells = all.filter((i) => i.classId === "room");
      expect(cells).toHaveLength(2);
      expect(cells[0]?.params?.adjacent).toBe(cells[1]?.id);
      expect(cells[1]?.params?.adjacent).toBe(cells[0]?.id);
      const lift = (x: number, z: number, y: number) => ({ ...draw(x, z), y });
      expect(hits(all, lift(20, 26, 0.2), lift(20, 26, -0.2))).toBe(false);
      for (const [x, z] of [
        [14, 11],
        [12, 14],
        [12, 28],
        [24, 12],
      ] as const) {
        expect(hits(all, lift(x, z, 0.2), lift(x, z, -0.2))).toBe(true);
      }
      expect(hits(all, lift(14, 11, 1.55), lift(11, 15, 1.55))).toBe(false);
    }
  });
  it("infers a room and an actual threshold for a distant regional quantity alone", async () => {
    const scope: Area = {
      ...hall("reading", 402, 262, 17),
      role: "context",
      floor: -1,
      context: { gothic: 0.9 },
      required: [{ id: "reading-seats", classId: "chair", count: 3 }],
    };
    const { instances: all, issues } = await scene(map(scope), 2, p(3, 2));
    noIssues(issues);
    const seats = all.filter((i) => i.classId === "chair");
    expect(seats).toHaveLength(3);
    for (const s of seats) {
      expect(s.context?.gothic).toBe(0.9);
      expect(elevation(s).lo).toBeCloseTo(-4.5, 4);
      for (const m of s.meshes)
        for (const i of m.indices) {
          const u = Math.cos(s.yaw),
            v = Math.sin(s.yaw);
          const x = Number(m.positions[3 * i]),
            z = Number(m.positions[3 * i + 2]);
          const X = s.at.x + x * u + z * v,
            Z = s.at.z + z * u - x * v;
          if (X < 402 || X > 419 || Z < 262 || Z > 279)
            throw Error("Escaped exact quantity region");
        }
    }
    const entry = all.find((r) => r.params?.entries === 1);
    if (!entry) throw Error("No physical entry");
    const { entryX, entryZ, entryYaw } = entry.params ?? {};
    const side = (d: number) =>
      xyz(
        Number(entryX) + Math.sin(Number(entryYaw)) * d,
        entry.at.y + 1.5,
        Number(entryZ) + Math.cos(Number(entryYaw)) * d,
      );
    expect(hits(all, side(-0.8), side(0.8))).toBe(false);
  });
});

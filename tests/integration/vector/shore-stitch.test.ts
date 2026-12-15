import { expect, it } from "vitest";
import {
  openVectorGeneration,
  pageBounds,
  type Area,
  type VectorMap,
  type XYZ,
  type XZ,
} from "@scenurgy/generation-pack";
import { approaches, promenade, shoreTowns, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, publicWay, sidewalkEdges, frontages } from "@scenurgy/generation-pack/urban";

type PageInput = Parameters<typeof approaches>[0];
type Reservation = PageInput["reservations"][number];
type Run = ReturnType<typeof approaches>["runs"][number];
// Do not probe with the clipping code's own half-plane predicate.
function gapToWalk(p: XZ, k: NonNullable<Run["kerb"]>) {
  return (p.x - k.point.x) * k.nx + (p.z - k.point.z) * k.nz;
}
function offset(f: Run["frame"], u: number, v: number) {
  return { x: f.x + f.u * u + f.nx * v, z: f.z + f.v * u + f.nz * v };
}
const pts = (v: [number, number][]) => v.map(([x, z]) => ({ x, z }));
const coastline: [number, number][] = [
  [-660, -510],
  [-331, -676],
  [392, -704],
  [720, -480],
  [726, 552],
  [327, 709],
  [-260, 658],
  [-620, 519],
  [-623, 337],
  [-434, 287],
  [-388, 211],
  [-294, 177],
  [-212, 194],
  [-105, 172],
  [-39, 94],
  [80, 33],
  [158, -48],
  [144, -133],
  [84, -210],
  [5, -239],
  [-94, -218],
  [-242, -134],
  [-336, -145],
  [-429, -226],
  [-549, -237],
  [-697, -290],
];
const sea: Area = {
  id: "Current",
  kind: "area",
  role: "sea",
  points: pts([
    [-1800, -1700],
    [1600, -1700],
    [1600, 1700],
    [-1800, 1700],
  ]),
};
const town: Area = { id: "Central", kind: "area", role: "city", points: pts(coastline) };
const map: VectorMap = {
  version: 1,
  mode: "exterior",
  seed: 927,
  context: { density: 0.78, warmth: 0.85 },
  features: [sea, town],
};

function frame(x: number, z: number) {
  const page = { x, z };
  const field = surfaceFor(map);
  const input: PageInput = {
    map,
    page,
    bounds: pageBounds(page),
    lod: 2,
    reservations: [],
    contextAt: () => map.context ?? {},
    resolve: () => Promise.reject(new Error("Unexpected asset during planning")),
  };
  const graph = streets(input, field);
  const { pavement, layout } = publicWay(graph, input, field);
  const lots = frontages(graph, layout, field);
  const reservations: Reservation[] = [
    ...pavement,
    ...lots.map(({ id, bounds }) => ({ id, bounds })),
  ];
  const survey = (claims: readonly Reservation[]) =>
    approaches({ ...input, reservations: claims }, field);
  const runs = survey(reservations).runs.filter((v) => v.kerb);
  return { field, input, graph, pavement, layout, lots, runs, survey, reservations };
}
function selected(runs: Run[], i: number, j: number) {
  const strip = runs.find(
    (r) => r.frame.hub === JSON.stringify(["strand", "Central", i, j]) && r.kerb,
  );
  if (!strip?.kerb) throw Error("Missing public link");
  return { ...strip, kerb: strip.kerb };
}
function gap(p: XZ, r: Run) {
  return (p.x - r.frame.x) * r.frame.u + (p.z - r.frame.z) * r.frame.v - r.a.side;
}
// Native Near and Far should expose the same street and path, even on
// sides with different headings or different signed owners.
const cases = [
  [-1, 1, 13, 0],
  [0, 1, 14, 0],
  [1, 0, 15, 1],
  [0, -3, 18, 1],
  [-2, 2, 11, 1],
] as const;
it("clips both mitred ends at the physical outside edge", async () => {
  const world = openVectorGeneration(map);
  for (const [x, z, i, j] of cases) {
    const env = frame(x, z);
    const run = selected(env.runs, i, j);
    const road = env.graph.pieces.find((p) => p.id === run.kerb.source);
    if (!road) throw Error("Missing street");
    let first: XYZ[] | undefined;
    for (const lod of [2, 0] as const) {
      const packet = await world.page({ page: { x, z }, lod });
      expect(packet.issues).toEqual([]);
      const vertices: XYZ[] = [];
      for (const inst of packet.instances) {
        for (const mesh of inst.meshes) {
          if (mesh.part !== "promenade") continue;
          const pos = mesh.positions;
          for (const n of new Set(mesh.indices)) {
            const p = {
              x: inst.at.x + Number(pos[n * 3]),
              y: inst.at.y + Number(pos[n * 3 + 1]),
              z: inst.at.z + Number(pos[n * 3 + 2]),
            };
            if (Math.abs(gap(p, run)) > run.a.width + 0.001 || env.field.seaDistance(p) < 40)
              continue;
            const distance = gapToWalk(p, run.kerb);
            if (Math.abs(distance) < 0.001) vertices.push(p);
            if (env.field.seaDistance(p) < run.b.depth + 0.5)
              expect(distance).toBeGreaterThan(-0.00005);
          }
        }
      }

      expect(vertices.length).toBeGreaterThanOrEqual(4);
      if (first) expect(vertices).toEqual(first);
      first = vertices;
      const lanes = vertices.map((p) => gap(p, run));
      expect(Math.min(...lanes)).toBeCloseTo(-run.a.width, 4);
      expect(Math.max(...lanes)).toBeCloseTo(run.a.width, 4);

      // Measure the actual route triangles too, not a second invocation of
      // the same strip formula. The outer two points must bracket the entire
      // ramp, on the same receiving plane. A centreline hit is insufficient.
      const inst = packet.instances.find((p) => p.id === road.id);
      if (!inst) throw Error("Missing receiving pavement");
      const c = Math.cos(inst.yaw),
        s = Math.sin(inst.yaw);
      let lo = Infinity,
        hi = -Infinity;
      for (const mesh of inst.meshes) {
        const pos = mesh.positions;
        for (const n of mesh.indices) {
          const x = Number(pos[3 * n]),
            z = Number(pos[3 * n + 2]);
          const p = { x: inst.at.x + c * x + s * z, z: inst.at.z - s * x + c * z };
          if (
            Math.abs(gapToWalk(p, run.kerb)) > 0.0001 ||
            Math.abs(inst.at.y + Number(pos[3 * n + 1]) - run.kerb.top) > 0.0001
          )
            continue;
          lo = Math.min(lo, gap(p, run));
          hi = Math.max(hi, gap(p, run));
        }
      }
      expect(lo).toBeLessThan(-run.a.width);
      expect(hi).toBeGreaterThan(run.a.width);
      for (const p of vertices) expect(p.y).toBeCloseTo(run.kerb.top, 5);
    }
  }
}, 90000);

it("joins the same diagonal strip on opposite sides of the signed seam", () => {
  const join = (x: number, z: number, axis: "x" | "z", level: number) => {
    const env = frame(x, z);
    const run = selected(env.runs, 14, 0);
    const { input, field } = env;
    const access = env.survey(env.reservations);
    const mesh = promenade(input, field, shoreTowns(input), () => [], access)?.meshes[0];
    if (!mesh) throw Error("Missing terrain path");
    const sites = new Set<number>();
    for (const i of mesh.indices) {
      const point = {
        x: input.bounds.min.x + Number(mesh.positions[3 * i]),
        z: input.bounds.min.z + Number(mesh.positions[3 * i + 2]),
      };
      if (Math.abs(point[axis] - level) > 1e-5) continue;
      const sea = field.seaDistance(point);
      if (
        !access.runs.some((r) => {
          if (r.frame.hub !== run.frame.hub || sea < r.a.depth - 0.0001 || sea > r.b.depth + 0.0001)
            return false;
          const t = (sea - r.a.depth) / (r.b.depth - r.a.depth);
          const w = (1 - t) * r.a.width + t * r.b.width;
          const v = gap(point, r) - t * (r.b.side - r.a.side);
          return Math.abs(v) <= w + 0.0001;
        })
      )
        continue;
      sites.add(Math.round(point[axis === "x" ? "z" : "x"] * 1000));
    }
    return { kerb: run.kerb, sites: [...sites].sort((a, b) => a - b) };
  };
  const right = join(0, 0, "x", 0);
  expect(right.sites.length).toBeGreaterThanOrEqual(4);
  expect(join(-1, 0, "x", 0)).toEqual(right);
  const north = join(0, 1, "z", 128);
  expect(north.sites.length).toBeGreaterThanOrEqual(4);
  expect(join(0, 0, "z", 128)).toEqual(north);
});
it("does not open a private lease, service ramp, elevated deck or anonymous rectangle", () => {
  const env = frame(-1, 1);
  const run = selected(env.runs, 13, 0);
  const road = env.graph.pieces.find((p) => p.id === run.kerb.source);
  const link = road?.route.links[0];
  if (!road || !link) throw Error("Missing receiving kerb");
  const point = offset(run.frame, run.a.side, run.a.depth + 3);
  const lease = { id: "private", bounds: { min: point, max: point } };
  const joins = (claims: readonly Reservation[]) =>
    env.survey(claims).runs.some((r) => r.frame.hub === run.frame.hub && r.kerb);
  expect(joins([...env.reservations, lease])).toBe(false);
  expect(joins(env.reservations.map(({ id, bounds }) => ({ id, bounds })))).toBe(false);
  expect(
    joins(
      env.reservations.map((r) =>
        r.sidewalk ? { ...r, sidewalk: { ...r.sidewalk, width: -1 } } : r,
      ),
    ),
  ).toBe(false);
  expect(
    publicWay(
      env.graph,
      { ...env.input, reservations: [lease] },
      env.field,
    ).layout.reservations.some(
      (r) => r.id === JSON.stringify(["shore-easement", run.frame.hub, run.a.depth]),
    ),
  ).toBe(false);
  for (const invalid of [
    { ...link, use: "ramp" as const },
    { ...link, width: 2.5 },
    { ...link, bend: 28 },
  ]) {
    expect(
      sidewalkEdges([{ ...road, route: { ...road.route, links: [invalid] } }], env.field).size,
    ).toBe(0);
  }
  expect(sidewalkEdges([{ ...road, at: { ...road.at, y: road.at.y + 5 } }], env.field).size).toBe(
    0,
  );
  const access = env.survey(env.reservations);
  expect(access.used(point, 0.2)).toBe(true);
  expect(
    env.lots.some(
      (lot) =>
        point.x >= lot.bounds.min.x &&
        point.x <= lot.bounds.max.x &&
        point.z >= lot.bounds.min.z &&
        point.z <= lot.bounds.max.z,
    ),
  ).toBe(false);
});

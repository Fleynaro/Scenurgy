import { expect, it } from "vitest";
import {
  pageBounds,
  validateMap,
  type Area,
  type Context,
  type VectorMap,
  type XYZ,
  type XZ,
} from "@scenurgy/generation-pack";
import { streets } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
const pts = (rows: [number, number][]) => rows.map(([x, z]) => ({ x, z }));
function town(seed: number, w: number, h: number, context: Context, extra: Area): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed,
    context,
    features: [
      {
        id: "Central",
        kind: "area",
        role: "city",
        points: pts([
          [-w, -h],
          [w, -h],
          [w, h],
          [-w, h],
        ]),
      },
      extra,
    ],
  };
}
const cases = [
  {
    tag: "forum",
    map: town(
      619,
      700,
      700,
      { density: 0.9, gothic: 0.76 },
      {
        kind: "area",
        role: "district",
        id: "Territory",
        points: pts([
          [110, -690],
          [690, -690],
          [690, 690],
          [110, 690],
        ]),
        context: { gothic: 0, density: 0.42 },
      },
    ),
  },
  {
    tag: "quay",
    map: town(
      927,
      610,
      610,
      { density: 0.9 },
      {
        id: "Bay",
        kind: "area",
        role: "lake",
        points: pts([
          [-635, -130],
          [-259, -108],
          [-25, -26],
          [46, 35],
          [-26, 128],
          [-91, 243],
          [-610, 230],
        ]),
      },
    ),
  },
  {
    tag: "terrace",
    map: town(
      334,
      690,
      650,
      { density: 0.46, urbanRelief: 1 },
      {
        kind: "area",
        role: "district",
        id: "Centre",
        points: pts([
          [-680, 10],
          [30, 0],
          [120, 642],
          [-680, 642],
        ]),
        context: { density: 0.7 },
      },
    ),
  },
  {
    tag: "close",
    map: town(
      992,
      610,
      610,
      { density: 0.9 },
      {
        id: "Reserve",
        kind: "area",
        role: "district",
        points: pts([
          [-156, -178],
          [-180, 110],
          [35, 211],
          [162, 60],
          [84, -179],
        ]),
        context: { density: 0 },
      },
    ),
  },
];
/** No station IDs from the generator: prove connectivity through actual native
 * road sockets. In particular an overpass does not join a street underneath.
 * Observe shared records from both sides in a non-raster page order. */
it.each(cases)(
  "keeps the $tag framework connected across signed pages without junction clusters",
  ({ tag, map }) => {
    expect(validateMap(map).issues).toEqual([]);
    const surface = surfaceFor(map);
    const checks = new Map<string, string>(),
      failures = new Set<string>(),
      roles = new Set<string>(),
      taps = new Map<string, XZ>();
    const graph = new Map<string, Set<string>>();
    const ends = new Map<string, XZ>();
    let three = 0,
      many = 0,
      oblique = 0,
      shared = 0;
    const stamp = (p: XZ, y = 0) => [p.x, p.z, y].map((n) => Math.round(n * 1e4)).join(":");
    for (let k = 0; k < 144; k++) {
      const i = (k * 47) % 144;
      const bounds = pageBounds({ x: (i % 12) - 6, z: Math.floor(i / 12) - 6 });
      const plan = streets({ map, bounds, reservations: [] }, surface);
      for (const issue of plan.issues) failures.add(issue.message);
      const yaw = plan.towns[0]?.yaw ?? 0;
      for (const r of plan.kept) {
        if (r.tap) {
          const p = r.tap;
          if (
            Math.min(Math.hypot(p.x - r.a.x, p.z - r.a.z), Math.hypot(p.x - r.b.x, p.z - r.b.z)) <
            35.999
          )
            failures.add(r.id);
          taps.set(stamp(p), p);
        }
        if (r.id.includes('"passage"')) {
          for (const word of ["forum", "quay", "terrace", "square", "close"])
            if (r.id.includes(JSON.stringify(word))) roles.add(word);
          if (map.seed === 992 && Math.min(Math.abs(r.a.x), Math.abs(r.b.x)) < 85) {
            for (let n = 0; n <= 16; n++) {
              const x = r.a.x + (n / 16) * (r.b.x - r.a.x),
                z = r.a.z + (n / 16) * (r.b.z - r.a.z);
              if (Math.abs(x) < 66 && Math.abs(z) < 76) failures.add(r.id);
            }
          }
        }
      }
      for (const { id, at, yaw: angle, route, classId } of plan.pieces) {
        const signature = JSON.stringify([at, angle, route]);
        const previous = checks.get(id);
        if (previous) {
          if (previous !== signature) failures.add(id);
          shared++;
          continue;
        }
        checks.set(id, signature);
        if (classId === "junction") {
          if (route.links.length === 3) three++;
          if (route.links.length > 4) many++;
        } else if (
          classId === "road" &&
          Math.abs(Math.sin(2 * (angle - yaw))) > Math.sin((50 * Math.PI) / 180)
        )
          oblique++;
        const world = (q: XYZ) => {
          const p = {
            x: at.x + Math.cos(angle) * q.x + Math.sin(angle) * q.z,
            z: at.z + Math.cos(angle) * q.z - Math.sin(angle) * q.x,
          };
          const name = stamp(p, q.y);
          ends.set(name, p);
          return name;
        };
        for (const link of route.links) {
          const a = route.nodes[link.from],
            b = route.nodes[link.to];
          if (!a || !b) throw Error("Missing endpoint");
          const from = world(a),
            to = world(b);
          for (const [u, v] of [
            [from, to],
            [to, from],
          ] as const) {
            const edges = graph.get(u) ?? new Set<string>();
            edges.add(v);
            graph.set(u, edges);
          }
        }
      }
    }
    const root = graph.keys().next().value;
    if (!root) throw Error("No roads in the survey");
    const visited = new Set<string>([root]);
    for (const id of visited) for (const next of graph.get(id) ?? []) visited.add(next);
    const interior = [...graph].filter(([id, links]) => {
      const p = ends.get(id);
      return links.size === 1 && p && Math.max(Math.abs(p.x), Math.abs(p.z)) < 490;
    });
    expect([...failures]).toEqual([]);
    expect(visited.size).toBe(graph.size);
    expect(shared).toBeGreaterThan(100);
    expect(interior.length).toBeLessThanOrEqual(2);
    expect(roles.has(tag)).toBe(true);
    expect(roles.size).toBeGreaterThan(1);
    expect(oblique).toBeGreaterThan(10);
    expect(three).toBeGreaterThan(40);
    expect(many).toBeLessThan(three * 0.08);
    expect(taps.size).toBeGreaterThan(2);
    for (const id of taps.keys()) expect(graph.get(id)?.size).toBe(3);
  },
  30000,
);

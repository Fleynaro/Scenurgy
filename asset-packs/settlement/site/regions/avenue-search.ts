import type { SpatialBudget } from "@scenurgy/spatial-solver";
import type { FrontierPort, FrontierStation } from "../frontier";
import { directions, itemKey, noise } from "../lattice";
import type { Cell } from "../model";
import { avenueLimit, type FrontageZone, type RegionContext, type SignedAvenue } from "./contracts";
import { permitted } from "./avenue-reading";

/** A bounded local chart. The same signed zone a million stations away
 * costs exactly as many grid entries. Row ends never wrap into the next row. */
function chart(context: RegionContext, zone: FrontageZone, budget: SpatialBudget) {
  const { field } = context,
    [x0, z0] = zone.min;
  const w = zone.end[0] - x0,
    h = zone.end[1] - z0,
    count = w * h;
  const station = new Array<FrontierStation | undefined>(count);
  const at = (i: number): Cell => [x0 + (i % w), z0 + Math.floor(i / w)];
  // Distinct source IDs with real old road stations inside this zone.
  // The search may not fetch a connection from outside the authorization.
  const ports = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    budget.spend();
    const p = at(i);
    if (!permitted(context, zone, ...p)) continue;
    const t = field.sample(...p);
    if (t.water || t.bridge || t.excluded || !Number.isFinite(t.y)) continue;
    station[i] = t;
    if (t.road && t.port) ports.set(t.port, (ports.get(t.port) ?? 0) + 1);
  }
  const sources = field.ports
    .filter((p) => p.kind === "road" && ports.has(p.id))
    .sort((a, b) => (ports.get(b.id) ?? 0) - (ports.get(a.id) ?? 0) || (a.id < b.id ? -1 : 1));
  return { at, w, h, count, station, sources };
}

/** @param chart - Verified signed grid. @param port - One old trunk.
 * @param cut - Same metric cut/fill as a building pad.
 * @param seed - Survey and zone key. @param budget - Shared search charge.
 * @returns Addressable dry interior, tangent junctions and candidate deep stations. */
function alternatives(
  { w, h, count, station, at }: ReturnType<typeof chart>,
  port: FrontierPort,
  cut: number,
  seed: number,
  budget: SpatialBudget,
) {
  const pass = new Uint8Array(count),
    contact = new Int32Array(count).fill(-1);
  const along: 0 | 1 = port.out[0] ? 0 : 1;
  const across = along === 0 ? 1 : 0;
  const seeds: { index: number; score: number }[] = [];
  // A one-station inset covers all 8 incident soil samples and keeps
  // neighbour indexing valid without any modulo wraparound.
  for (let y = 1; y < h - 1; y++)
    candidate: for (let x = 1; x < w - 1; x++) {
      budget.spend();
      const i = y * w + x,
        t = station[i];
      if (!t || t.road || t.port) continue;
      let exit = -1;
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const j = i + b * w + a,
            r = station[j];
          if (!r || Math.abs(r.y - port.y) > cut) continue candidate;
          if (!r.road) continue;
          if (r.port !== port.id) continue candidate;
          if (Math.abs(a) + Math.abs(b) === 1) {
            // A transverse branch may not be the extension of a degree-one stub.
            if (exit >= 0 || (along === 0 ? a : b) !== 0) continue candidate;
            exit = j;
          }
        }
      pass[i] = 1;
      if (exit >= 0) {
        contact[i] = exit;
        continue;
      }
      const cell = at(i);
      const lateral = Math.abs(cell[across] - port.at[across]);
      const margin = Math.min(x, y, w - x - 1, h - y - 1);
      // Seek land far from the trunk, leaving up to four stations for
      // facing plots. A small signed-world draw varies equal alignments.
      if (lateral >= 3 && lateral <= avenueLimit / 2)
        seeds.push({ index: i, score: lateral + 2 * Math.min(4, margin) + noise(seed ^ i) * 3 });
    }
  seeds.sort((a, b) => b.score - a.score || a.index - b.index);
  return { pass, contact, along, seeds } as const;
}

/** Search from one candidate bend to the first eligible junction. Traversing
 * only interior nodes avoids following a road-adjacent stripe partway before
 * turning. A shortest path cannot have a non-consecutive neighbouring pair.
 * @returns Interior stations from the bend out, then the old junction. */
function wave(
  { count, w }: ReturnType<typeof chart>,
  { pass, contact }: ReturnType<typeof alternatives>,
  root: number,
  blocked: ReadonlySet<number>,
  legal: (end: number) => boolean,
  turn: number,
  budget: SpatialBudget,
): number[] | undefined {
  const parent = new Int32Array(count).fill(-1);
  const queue = [root];
  parent[root] = root;
  for (let k = 0; k < queue.length; k++) {
    budget.spend();
    const i = queue[k];
    if (i === undefined) break;
    for (let n = 0; n < 4; n++) {
      // Rotate a stable tie break; do not consult a global random stream.
      const axis = directions[(turn + n) % 4];
      if (!axis) continue;
      const j = i + axis[0] + w * axis[1];
      if (!pass[j] || parent[j] !== -1 || blocked.has(j)) continue;
      parent[j] = i;
      const end = contact[j] ?? -1;
      if (end < 0) {
        queue.push(j);
        continue;
      }
      if (!legal(end)) continue;
      const path = [end];
      let q = j;
      while (q !== root) {
        path.push(q);
        if (path.length >= avenueLimit) return;
        q = parent[q] ?? -1;
        if (q < 0) return;
      }
      path.push(root);
      return path.reverse();
    }
  }
  return;
}

/** Generate route witnesses; never certify one from the search itself.
 * @param context - Granted field. @param zone - One deficient admitted zone.
 * @param budget - Aggregate wave and scan cap across all alternatives.
 * @yields Two disjoint arms joined by one bend. Each follows the actual dry
 * graph; neither a rectangular loop nor the distance from the survey is fixed. */
export function* avenueTrials(
  context: RegionContext,
  zone: FrontageZone,
  budget: SpatialBudget,
): Generator<SignedAvenue> {
  const graph = chart(context, zone, budget);
  const { at, w } = graph;
  const seed = itemKey(zone.id, context.field.plan.seed);
  const cut = Math.min(3, context.field.plan.cellSize * 0.8);
  for (const port of graph.sources) {
    const lanes = alternatives(graph, port, cut, seed, budget);
    const tried: Cell[] = [];
    for (const { index } of lanes.seeds) {
      // Spend at most four independent far-side choices on one trunk.
      // Adjacent candidates tend to return the identical pavement.
      if (tried.length === 4) break;
      const focus = at(index);
      if (tried.some((p) => Math.abs(p[0] - focus[0]) + Math.abs(p[1] - focus[1]) < 4)) continue;
      tried.push(focus);
      const turn = (seed ^ index) & 3;
      const a = wave(graph, lanes, index, new Set(), () => true, turn, budget);
      const end = a?.at(-1);
      if (!a || end === undefined) continue;
      // The second arm must not borrow or touch the first. Its root is
      // shared; every subsequent station has a separate face and owner.
      const blocked = new Set<number>();
      for (const j of a.slice(1)) {
        blocked.add(j);
        for (const [dx, dz] of directions) blocked.add(j + dx + w * dz);
      }
      const x = at(end)[lanes.along];
      // Prefer junctions a page apart, then allow a narrower inlet.
      for (const span of [8, 3]) {
        const b = wave(
          graph,
          lanes,
          index,
          blocked,
          (j) => Math.abs(at(j)[lanes.along] - x) >= span,
          turn + 2,
          budget,
        );
        if (!b || a.length + b.length - 1 > avenueLimit) continue;
        const cells = [...a.slice().reverse(), ...b.slice(1)].map(at);
        yield { zone: zone.id, port: port.id, cells };
        break;
      }
    }
  }
}

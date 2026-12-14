import {
  checkRoadJoin,
  planNetwork,
  roadPorts,
  type RoadLink,
  type RoadNode,
} from "@scenurgy/routes-pack/roadway";
import { bankArm } from "./collector-banks";
import { roadSection } from "../road-profile";
import { collectorSection, collectorSettings, type CollectorSection } from "./collector";
import type { BlockStreets } from "./contracts";

/** A junction owns the square omitted by each adjacent clipped road, not
 * four overlapping continuations. Arm bits use world +Z,+X,-Z,-X. */
export interface MotorStation extends CollectorSection {
  /** Exactly one exposed rim on a freshly reserved dry arm. */ readonly dryEnd?: -1 | 1;
  readonly junction?: {
    readonly transverse: CollectorSection;
    readonly arms: number;
  };
  /** Preserve an older north/south or east/west pedestrian connection. */
  readonly crosswalk?: true;
}

const key = (i: number, j: number) => ["v", i, j].join("_");

/** @param route - Admitted, regularly ordered stations in the signed survey.
 * @param axis - Longitudinal world axis. @param pitch - Metres per station.
 * @returns The actual clipped Routes network projected onto station
 * ownership, or a refusal. A single district is one bounded Routes assembly:
 * 96 nodes, 128 spans, +/-1,024 local metres. No silent subdivision of
 * infeasible edits, skipped streets or second route generation per page.
 *
 * Express positions relative to the district midpoint, not the map origin.
 * Transfer the flat surveyed grade only after the physical site reader
 * has established one common datum for the entire dry crossing.
 */
export function junctionNetwork(route: BlockStreets, axis: 0 | 1, pitch: number) {
  const { columns, rows, collectorLane, transverseLane } = route;
  const count = rows.length * columns.length;
  // The extra node and edge spend the same finite Routes graph account.
  const outlets = Number(route.bank !== undefined);
  if (
    collectorLane === undefined ||
    transverseLane === undefined ||
    rows.length < 3 ||
    columns.length < 2 ||
    count + outlets > 96 ||
    count + outlets - columns.length + (rows.length - 2) * (columns.length - 1) > 128
  )
    return;
  const cross = axis === 0 ? 1 : 0;
  const through = collectorSection(pitch, collectorLane, axis, rows);
  const transverse = collectorSection(pitch, transverseLane, cross, columns);
  if (!through || !transverse) return;
  const road = collectorSettings(pitch, collectorLane);
  const branch = collectorSettings(pitch, transverseLane);
  const nodes: RoadNode[] = [],
    edges: RoadLink[] = [];
  const a = (through.first + through.last) / 2,
    c = (transverse.first + transverse.last) / 2;
  const { pathHalf } = roadSection(pitch);
  const point = (i: number, j: number): RoadNode["at"] => (axis === 0 ? [i, 0, j] : [j, 0, i]);
  for (const [i, r] of rows.entries()) {
    const terminal = i === 0 || i === rows.length - 1;
    // The old end rows own their full return exactly as before. The running
    // strips end at the far edge of that pedestrian mouth, not its centre.
    const offset = !terminal ? 0 : i === 0 ? -pathHalf : pathHalf;
    for (const [j, t] of columns.entries()) {
      const id = key(i, j);
      nodes.push({
        id,
        at: point((r - a) * pitch + offset, (t - c) * pitch),
        ...(!terminal && { setback: pitch / 2 }),
      });
      if (i > 0) edges.push({ id: "along_" + id, from: key(i - 1, j), to: id });
      if (!terminal && j > 0)
        edges.push({
          id: "across_" + id,
          from: key(i, j - 1),
          to: id,
          section: {
            laneWidth: transverseLane,
            walkLeft: branch.walkLeft,
            walkRight: branch.walkRight,
          },
        });
    }
  }
  const terminal = bankArm(route, axis);
  if (route.bank && !terminal) return;
  // There is no speculative edge to a second district. Trim the fourth
  // arm exactly at the far rim of the ONE newly reserved full station;
  // Roadway issues its own road and two walk ports at that cut.
  if (terminal) {
    const { index, j, row, sign, tip } = terminal;
    const hub = key(index, j),
      id = "bank";
    nodes.push({ id, at: point((row - a) * pitch, (tip + sign * 0.5 - c) * pitch) });
    edges.push({
      id: "dry",
      from: sign > 0 ? hub : id,
      to: sign > 0 ? id : hub,
      section: {
        laneWidth: transverseLane,
        walkLeft: branch.walkLeft,
        walkRight: branch.walkRight,
      },
    });
  }
  const arms = new Map<string, number>();
  try {
    // Routes, not a lane annotation or the renderer, decides whether the
    // graph can be clipped and assigns the end strips of every span.
    const { spans } = planNetwork({ nodes, edges }, road);
    for (const { from, to, ports } of spans) {
      const isX = from.at[0] !== to.at[0];
      const dx = isX ? 1 : 0,
        dz = isX ? 0 : 1;
      const settings = (isX ? 0 : 1) === axis ? road : branch;
      const heading = isX ? 90 : 0;
      for (const [node, origin] of [
        [from, true],
        [to, false],
      ] as const) {
        const dir = (isX ? 1 : 0) + (origin ? 0 : 2);
        const prev = arms.get(node.id) ?? 0;
        if (prev & (1 << dir)) return;
        arms.set(node.id, prev | (1 << dir));
        // Make a one-station complementary strip on the node side of
        // each trim. Match both outer walk edges and the running socket;
        // a road-only join with a dropped sidewalk must not be admitted.
        const delta = origin ? node.radius - pitch : -node.radius;
        const expected = roadPorts(
          {
            heading,
            origin: [node.at[0] + dx * delta, 0, node.at[2] + dz * delta],
            length: pitch,
          },
          settings,
        ).filter((v) => v.id.startsWith(origin ? "end" : "start"));
        const actual = ports.filter((v) => v.id.startsWith(origin ? "start" : "end"));
        if (expected.length !== 3 || !checkRoadJoin(actual, expected).ok) return;
      }
    }
  } catch (error) {
    if (error instanceof RangeError) return;
    throw error;
  }
  const across = new Map<number, ReadonlyMap<number, MotorStation>>();
  for (const [i, r] of rows.entries()) {
    if (i === 0 || i === rows.length - 1) continue;
    const row = new Map<number, MotorStation>();
    for (const [j, t] of columns.entries()) {
      const mask = arms.get(key(i, j));
      const missing =
        j === 0
          ? 1 << (cross === 0 ? 3 : 2)
          : j === columns.length - 1
            ? 1 << (cross === 0 ? 1 : 0)
            : 0;
      const outlet = terminal && terminal.index === i && terminal.j === j;
      if (mask !== (outlet ? 15 : 15 ^ missing)) return;
      row.set(
        t,
        Object.freeze({ ...through, junction: Object.freeze({ transverse, arms: mask }) }),
      );
    }
    across.set(r, row);
  }
  return {
    transverse,
    across,
    ...(terminal && {
      terminal: {
        at: terminal.at(1),
        profile: Object.freeze({
          ...transverse,
          dryEnd: terminal.sign,
          ...(terminal.sign === 1 ? { last: terminal.tip } : { first: terminal.tip }),
        }),
      },
    }),
  };
}

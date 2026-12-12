import { offset, routePort } from "../../core";
import type { RoutePath, RoutePort } from "../../core";
import { RouteSkin, routeBudget } from "../../core/skin";
import { advance, prism } from "../../core/sweep";
import { buildPedestrian, pedestrianValues } from "../../pedestrian";
import type { PedestrianValues } from "../../pedestrian";
import { buildRoadway, roadPorts, roadSection, roadSettings } from "../../roadway";
import type { RoadEdits } from "../../roadway";
import { buildRailMember } from "../assembly";
import type { RailParameters } from "../parameters";
import { planRail } from "../plan";
import type { RailPlacement } from "../plan";
import { verifyLevelCrossing } from "./survey";

/** The approach is a single intrinsic section. Different surface families
 * remain responsible for their own shells, markings and exact endpoints. */
export interface LevelCrossingInput {
  /** Existing track parameters. Its LOD applies to all four residents. */
  readonly rail?: Partial<RailParameters>;
  /** Position of the through track, yaw in degrees. */
  readonly placement?: RailPlacement;
  /** Distance measured along the track to the perpendicular centre-line. */
  readonly station?: number;
  /** Independent lengths on negative and positive rail X, in metres. */
  readonly lengths?: readonly [number, number];
  /** A road may include any combination of two flush sidewalk strips. */
  readonly approach?:
    | { readonly kind: "road"; readonly section?: RoadEdits }
    | {
        readonly kind: "walk";
        readonly section?: Partial<Omit<PedestrianValues, "length" | "lod">>;
      };
  /** Stock of the separate insert, not an era or an appearance label. */
  readonly panel?: "timber" | "steel" | "rubber";
}
/** @param input - Public placement and construction edits. @returns A
 * bounded arrangement. Rail +Z is the through axis. Approaches travel
 * along +X, so local right points toward -Z even at an arbitrary yaw. */
function arrangement(input: LevelCrossingInput) {
  const rail = planRail(input.rail, input.placement);
  const { p, d, base } = rail;
  if (p.layout !== "line" || p.rise || p.bank || p.bend || p.trestle || p.infill)
    throw new RangeError("Use a straight level rail, without an existing insert or bridge");
  // Keep one extra millimetre clear of the wider foot even in the near profile.
  if (p.flangeway < ((p.footRatio - 1) * p.headWidth) / 2 + 0.001)
    throw new RangeError("Flange opening must also clear the rail foot");
  const choice = input.approach ?? { kind: "road" };
  const station = input.station ?? p.length / 2;
  const lengths = input.lengths ?? [8, 8];
  if (
    !Array.isArray(lengths) ||
    Number(lengths.length) !== 2 ||
    !lengths.every((n) => Number.isFinite(n) && n >= 2 && n <= 60)
  )
    throw new RangeError("Expected two approach lengths between 2 and 60 m");
  const panel = input.panel ?? "timber";
  if (!["timber", "rubber", "steel"].includes(panel)) throw new RangeError("Unknown insert stock");
  const datum = advance(base, station),
    toe = d.width / 2;
  const heading = (input.placement?.heading ?? 0) + 90;
  const path = (x: number, length: number): RoutePath => ({
    origin: offset(datum, x),
    length,
    heading,
  });
  const span = path(-toe, d.width);
  const near = path(-toe - lengths[0], lengths[0]),
    far = path(toe, lengths[1]);
  const lod: 0 | 1 | 2 = p.lod === 0 ? 0 : p.lod === 1 ? 1 : 2;
  const resolve = () => {
    if (choice.kind === "walk") {
      if (choice.section && ("lod" in choice.section || "length" in choice.section))
        throw new RangeError("Length and LOD belong to the crossing assembly");
      const width = choice.section?.width ?? 2.4;
      const v = pedestrianValues({
        width,
        endWidth: width,
        bend: 0,
        leftCurb: 0,
        rightCurb: 0,
        ...choice.section,
        lod,
      });
      if (
        v.bend ||
        v.rise ||
        v.steps ||
        v.leftCurb ||
        v.rightCurb ||
        v.leftShoulder ||
        v.rightShoulder ||
        v.endWidth !== v.width
      )
        throw new RangeError(
          "A walk landing needs a level constant-width clear section without raised edges",
        );
      const ports = (["start", "end"] as const).map((end) => routePort(span, end, v.width, "walk"));
      return {
        left: -v.width / 2,
        right: v.width / 2,
        ports,
        parts: [["walk", -v.width / 2, v.width / 2]] as const,
        arm: (line: RoutePath, signal?: AbortSignal) =>
          buildPedestrian({ ...v, length: line.length }, line, signal),
      };
    }
    if (String(choice.kind) !== "road") throw new RangeError("Unknown approach type");
    const road = roadSettings({ curb: 0, ...choice.section });
    if (road.curb && (road.walkLeft || road.walkRight))
      throw new RangeError("Use flush sidewalk ends or a separate ramp before the crossing");
    const { half, left, right } = roadSection(road);
    const parts: [string, number, number][] = [["road", -half, half]];
    if (road.walkLeft) parts.push(["left", left, -half]);
    if (road.walkRight) parts.push(["right", half, right]);
    // The insert is not a zebra crossing. Painted bands belong to the two
    // approaches outside the cut, never to a blanket road under the rails.
    return {
      left,
      right,
      ports: roadPorts(span, { ...road, crossing: 0 }),
      parts,
      arm: (line: RoutePath, signal?: AbortSignal) => buildRoadway(line, road, lod, signal),
    };
  };
  const section = resolve();
  // Positive transverse offset points toward -Z. Preserve asymmetric
  // sidewalks instead of recentering the roadway between their margins.
  const start = station - section.right,
    end = station - section.left;
  // Leave half a metre of unobstructed track to each external socket.
  if (!Number.isFinite(station) || start < 0.5 || end > p.length - 0.5)
    throw new RangeError("Crossing reaches a rail landing");
  // The isolated plinths must actually sit on bearers. End modules can
  // otherwise fit above a void when the pitch is larger than the opening.
  const count = Math.max(1, Math.round(p.length / p.pitch));
  const bearings = Array.from({ length: count }, (_, i) => (p.length * (i + 0.5)) / count).filter(
    (t) => t >= start + p.sleeperWidth / 2 && t <= end - p.sleeperWidth / 2,
  );
  if (bearings.length < 2) throw new RangeError("Crossing requires two full sleeper seats");
  return { rail, section, near, far, datum, station, start, end, panel, lod };
}
/** @param input - Rail and genuine transverse approach settings.
 * @param signal - Optional fence propagated to each worker-local operation.
 * @returns Four independently sealed models and an actual joint/clearance
 * report. A failure publishes nothing. These are pure CPU calls, never
 * child jobs awaiting another worker or a World write. */
export async function buildLevelCrossing(input: LevelCrossingInput = {}, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const { rail, section, near, far, datum, station, start, end, panel, lod } = arrangement(input);
  const { p, d } = rail;
  // Surface response is selected by panel material, not a style preset.
  const insertFinish = {
    substance: panel,
    weathering: p.weathering,
    metallic: panel === "steel" ? 0.7 : 0,
    roughness: panel === "rubber" ? 0.91 : 0.64,
  };
  const skin = new RouteSkin("insert", lod, {
    plate: { ...insertFinish, color: p.boardColor },
    verge: { ...insertFinish, color: p.tieColor },
    ribs: { color: p.clipColor, substance: "steel", metallic: 0.63, weathering: p.weathering },
  });
  const inner = p.gauge / 2 - p.flangeway,
    outer = p.gauge / 2 + p.headWidth + p.flangeway;
  const columns = [
    ["west", -d.width / 2, -outer],
    ["between", -inner, inner],
    ["east", outer, d.width / 2],
  ] as const;
  // Never run a surface underneath an aperture at tread level. All solids
  // stop at the two sides of each rail; tint or a decal cannot create a void.
  for (const [name, l, r] of section.parts) {
    const a = advance(datum, -r),
      b = advance(datum, -l);
    for (const [col, x0, x1] of columns) {
      const id = col + "." + name;
      prism(
        skin,
        id + ".panel",
        name === "road" || name === "walk" ? "plate" : "verge",
        a,
        b,
        x0,
        x1,
        -p.railHeight,
        0,
        // Adjacent strips share a boundary, not two overlapping walls.
        { solid: true, start: r === section.right, end: l === section.left },
      );
      const rows = Math.ceil((r - l) / p.plank);
      // The optional 12 × 3 mm grip strips sit 15 mm inside the panel edge.
      // They never become tyre ledges in physical contacts.
      if (lod < 2)
        for (let j = 1; j < rows; j += lod === 0 ? 1 : 2) {
          const z = ((r - l) * j) / rows;
          prism(
            skin,
            id + ".grip." + String(j),
            "ribs",
            advance(a, z - 0.006),
            advance(a, z + 0.006),
            x0 + 0.015,
            x1 - 0.015,
            0,
            0.003,
            { start: true, end: true },
          );
        }
    }
  }
  const deck = {
    ...(await skin.build(section.ports, { p, panel, station, parts: section.parts }, signal)),
    ports: section.ports,
  };
  // Four individually valid products can still exhaust a single Gallery
  // transfer. Count each as soon as it arrives; do not start a later arm
  // if a preceding resident has already exceeded a cumulative ceiling.
  const cost = { triangles: 0, bytes: 0, contacts: 0, ranges: 0, draws: 0 };
  const admit = <T extends Pick<typeof deck, "stats" | "meshes" | "contact">>(r: T): T => {
    cost.triangles += r.stats.triangles;
    cost.bytes += r.stats.bytes;
    cost.contacts += r.contact.length / 9;
    cost.ranges += r.meshes.reduce((n, m) => n + (m.surfaces?.length ?? 0), 0);
    cost.draws += r.meshes.length;
    if (
      cost.triangles > routeBudget.triangles ||
      cost.bytes > routeBudget.bytes ||
      cost.contacts > routeBudget.contacts ||
      cost.ranges > routeBudget.ranges
    )
      throw new RangeError("Combined crossing exceeds route budget");
    return r;
  };
  admit(deck);
  const through = admit(await buildRailMember(rail, signal, [start, end]));
  const west = admit(await section.arm(near, signal));
  const east = admit(await section.arm(far, signal));
  const members = { through, deck, west, east };
  const survey = {
    datum,
    toe: d.width / 2,
    lo: start - station,
    hi: end - station,
    gauge: p.gauge,
    head: p.headWidth,
    gap: p.flangeway,
    // The narrowest constant head profile is one quarter of rail height.
    // Survey the upper fifth, leaving the sloping web below the test volume.
    depth: p.railHeight * 0.2,
  };
  const report = verifyLevelCrossing(members, survey);
  const external = (id: string, ports: readonly RoutePort[], end: string) =>
    ports.filter((p) => p.id.split(".")[0] === end).map((p) => ({ ...p, id: id + "." + p.id }));
  const ports = [
    ...through.ports,
    ...external("west", west.ports, "start"),
    ...external("east", east.ports, "end"),
  ];
  signal?.throwIfAborted();
  return { members, survey, report, ports, cost };
}

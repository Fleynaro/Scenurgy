import { roadSection } from "./road-profile";
import type { Cell, SiteLayer, SiteSample } from "./model";
import type { SiteSketch } from "./sketch";

/** A metric cross-section on a named course. This adapter cannot issue a street
 * grant or introduce a role. Existing role/collection IDs keep their ordinary
 * provider, count, terrain, style, materialization and ownership contracts. */
export interface SketchRoadside {
  readonly course: string;
  /** Zero-based start vertex of one straight cardinal segment of the course. */
  readonly segment: number;
  /** Compass side as opposed to travel side: reversing a course need not flip it. */
  readonly side: "north" | "east" | "south" | "west";
  /** Inclusive clearance interval in metres from the constructed dry path's edge. */
  readonly gap: readonly [minM: number, maxM: number];
  /** Any number of ordinary attached roles or bounded population declarations. */
  readonly roles: readonly string[];
}

type Box = NonNullable<SiteSketch["items"][number]["region"]>;
const sides = {
  north: [1, -1],
  east: [0, 1],
  south: [1, 1],
  west: [0, -1],
} as const;
/** Fit projected binary32 vertices throughout the 480 m local survey. */
const rimMarginM = 0.0002;
/** A UI edit, not a second site-sized computation. Charge repeated bands too. */
const stationBudget = 512;
export const roadsideLimit = 8;
export const roadsideRoleLimit = 16;
export const roadsideGapLimit = 64;

/** @param sketch - Original authored shapes and ordinary roles.
 * @returns The same sketch for no bands; otherwise a detached ordinary authoring
 * input. Exact course, cleared dry land and footprint regions survive as hard
 * predicates in the World command. Construction and replay do not trust this
 * helper: they verify normal painted fields, slope, contact and actual stock
 * bounds. No specialised runtime solver, catalogue pins, or generated stock IDs. */
export function projectRoadside(sketch: SiteSketch): SiteSketch {
  if (!sketch.roadside?.length) return sketch;
  const { roadside, ...base } = sketch;
  const { size, cellSize: pitch } = base;
  if (
    roadside.length > roadsideLimit ||
    !Number.isSafeInteger(size) ||
    size < 5 ||
    size > 48 ||
    !Number.isFinite(pitch) ||
    pitch < 1 ||
    pitch > 10
  )
    throw RangeError("Roadside needs a bounded local survey");

  const samples = new Map<string, number>();
  const added: SiteSample[] = [];
  const key = (at: Cell, layer: SiteLayer) => at.join(":") + ":" + layer;
  for (const part of sketch.samples) {
    const id = key(part.at, part.layer);
    if (samples.has(id)) throw RangeError("Duplicate authored paint in roadside survey");
    samples.set(id, part.value);
  }
  const require = (at: Cell, layer: SiteLayer, value: number) => {
    const id = key(at, layer),
      prior = samples.get(id);
    // An authored negative is never overwritten by a constructive demand.
    if (prior !== undefined && prior !== value)
      throw RangeError("Roadside clearance conflicts with authored paint");
    if (prior !== undefined) return;
    samples.set(id, value);
    added.push({ at, layer, value });
  };
  const bounds = new Map(sketch.items.map((item) => [item.id, item.region]));
  const { pathHalf } = roadSection(pitch);
  let work = 0;
  for (const band of roadside) {
    const { course, segment, side, gap, roles } = band;
    const authored = sketch.courses?.find((entry) => entry.id === course && entry.layer === "road");
    const a = authored?.vertices[segment],
      b = authored?.vertices[segment + 1];
    if (!Object.hasOwn(sides, side) || !Number.isInteger(segment) || segment < 0 || !a || !b)
      throw RangeError("Roadside needs a named road segment");
    const [across, sign] = sides[side],
      along = across === 0 ? 1 : 0;
    if (
      a[across] !== b[across] ||
      [...a, ...b].some((n) => !Number.isSafeInteger(n) || n < 0 || n >= size)
    )
      throw RangeError("Choose a strictly axis-aligned segment and its perpendicular side");
    const [min, max] = gap;
    if (
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      min < 0 ||
      max <= min ||
      max > roadsideGapLimit ||
      !roles.length ||
      roles.length > roadsideRoleLimit ||
      new Set(roles).size !== roles.length
    )
      throw RangeError("Roadside requires distinct roles and a positive interval up to 64 m");
    const start = Math.min(a[along], b[along]),
      end = Math.max(a[along], b[along]);
    if (end - start < 2) throw RangeError("Roadside needs at least one station between end hubs");

    // Every admitted cell fits as an entire metric rectangle, including the
    // physically measured overhangs checked by the normal stock verifier. A
    // lateral path arm can reach half a station from the centre; on a dry
    // hub actual paving extends at least pathHalf. Use the outer bound for
    // minimum distance and inner bound for maximum, without guessing arms.
    const first = Math.ceil((min + rimMarginM) / pitch + 1);
    const last = Math.floor((max + pathHalf - rimMarginM) / pitch - 0.5);
    const centre = a[across];
    const edge = centre + sign * last;
    if (first > last || edge < 0 || edge >= size)
      throw RangeError("No complete roadside band fits the chosen metric survey");
    if ((work += end - start + 1 + (end - start - 1) * last) > stationBudget)
      throw RangeError("Roadside station budget exceeded");

    const at = (u: number, v: number): Cell => (across === 0 ? [v, u] : [u, v]);
    for (let u = start; u <= end; ++u) require(at(u, centre), "water", 0);
    for (let u = start + 1; u < end; ++u)
      for (let offset = 1; offset <= last; ++offset) {
        const station = at(u, centre + sign * offset);
        require(station, "water", 0);
        require(station, "road", 0);
        require(station, "clear", 1);
        // Empty setbacks cannot be used by any other stock or be filled by
        // an incidental continuation. This is a reserve, not a physical wall.
        if (offset < first) require(station, "exclude", 1);
      }

    const [x, z] = at(start + 1, centre + sign * first),
      [right, bottom] = at(end - 1, edge);
    const bandBox: Box = [
      Math.min(x, right),
      Math.min(z, bottom),
      Math.max(x, right),
      Math.max(z, bottom),
    ];
    for (const id of roles) {
      if (!bounds.has(id)) throw RangeError("Roadside must reference a declared role");
      const prior = bounds.get(id) ?? [0, 0, size - 1, size - 1];
      const region = [
        Math.max(prior[0], bandBox[0]),
        Math.max(prior[1], bandBox[1]),
        Math.min(prior[2], bandBox[2]),
        Math.min(prior[3], bandBox[3]),
      ] as const;
      if (region[0] > region[2] || region[1] > region[3])
        throw RangeError("The existing role region does not intersect the roadside band");
      bounds.set(id, region);
    }
  }
  if (samples.size > 4096) throw RangeError("Roadside exceeds the existing paint limit");
  // Persist only general clauses, not the adapter's convenience syntax. An
  // ordinary replay cannot accidentally generate a second row of fixtures.
  return {
    ...base,
    samples: [...sketch.samples, ...added],
    items: sketch.items.map((item) => {
      const region = bounds.get(item.id);
      return region === item.region ? item : { ...item, ...(region && { region }) };
    }),
  };
}

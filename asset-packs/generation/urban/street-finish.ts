import type { RoadEdits, RoadLink } from "@scenurgy/routes-pack/roadway";
import type { Context } from "../contracts";
import { dice } from "../core";
import type { RouteSpec, StreetLink } from "./types";

type Section = NonNullable<RoadLink["section"]>;
type Course = "service" | "residential" | "collector" | "arterial";
type Arm = { span: StreetLink; section: Section };
const rank = { service: 0, residential: 1, collector: 2, arterial: 3 } as const;

/** @param context - Resolved owner context. @returns Whether ordinary modern
 * asphalt replaces the original road finish. Higher-tech concrete is explicit. */
export function regionalAsphalt(context: Context) {
  return (
    context.region === "russia" &&
    (context.era ?? "modern") === "modern" &&
    (context.scifi ?? 0) <= 0.65
  );
}

/** @param span - Directed survey with the real transfer and deck roles.
 * @param section - Already allocated lanes; footways cannot count towards
 * a second clear lane. @returns The programme of this arm, not of its hub. */
export function streetCourse(span: StreetLink, section: Section): Course {
  const lanes = section.lanes ?? 1;
  if (span.use || lanes >= 3) return "arterial";
  if (span.deck) return "collector";
  if (lanes === 1) return "service";
  // A tight pair of 2.75 m neighbourhood lanes is not a pair of through
  // lanes. Distinguish the two before choosing either markings or pigment.
  return (section.laneWidth ?? 0) >= 3 ? "collector" : "residential";
}

/** @param context - District density and maintenance, not a random switch.
 * @param span - Admitted use. @param section - Immutable physical allocation.
 * @returns Optical overrides only. A zebra still needs a nonzero paint
 * width on its approach; dedicated rails suppress paint in the caller. */
export function streetPaint(context: Context, span: StreetLink, section: Section): Section {
  const kind = streetCourse(span, section);
  const major = kind === "arterial";
  const through = major || kind === "collector";
  // Delineate an open low-density road or a deck. In built-up streets a
  // raised kerb already defines the edge, with frequent openings for yards.
  const edge = major || !!span.deck || (through && (context.density ?? 0.7) < 0.28);
  return {
    stripe: major ? 0.13 : through || span.crossing ? 0.09 : 0,
    edgeLine: Number(edge),
    doubleLine: Number((section.lanes ?? 1) >= 4),
  };
}

/** Two binder/aggregate families per programme, packed as sRGB8. A change
 * in road role is visible from the air, but not a per-segment random stripe. */
const courses = {
  service: [0x7b7771, 0x747678],
  residential: [0x6c6963, 0x65686a],
  collector: [0x605e5b, 0x585e63],
  arterial: [0x515352, 0x4b5056],
} as const;

/** @param route - A local set of signed sockets. @param arms - Their real
 * cross-sections. @returns The wearing course of a matching through pair
 * at a ground-level T. The minor arm can meet it at its own mouth without
 * leaving a darker rectangular resurfacing band on the continuous road.
 * Keep the dominant class at merges, rail junctions and four-arm squares. */
function apronCourse(route: RouteSpec, arms: readonly Arm[]): Course | undefined {
  const first = arms[0];
  if (
    arms.length !== 3 ||
    !first ||
    route.tram?.length ||
    arms.some(({ span }) => span.bend || span.deck || span.transitOnly || span.use === "ramp")
  )
    return undefined;
  const centre = [first.span.from, first.span.to].find((n) =>
    arms.every(({ span }) => span.from === n || span.to === n),
  );
  const at = centre === undefined ? undefined : route.nodes[centre];
  if (!at) return undefined;
  const spokes = arms.flatMap(({ span, section }) => {
    const end = route.nodes[span.from === centre ? span.to : span.from];
    if (!end) return [];
    const x = end.x - at.x,
      z = end.z - at.z;
    return [
      { x, z, length: Math.hypot(x, z), width: span.width, role: streetCourse(span, section) },
    ];
  });
  for (const [i, a] of spokes.entries())
    for (const b of spokes.slice(i + 1))
      if (
        a.role === b.role &&
        Math.abs(a.width - b.width) <= 0.6 &&
        a.length > 0 &&
        b.length > 0 &&
        a.x * b.x + a.z * b.z <= -0.985 * a.length * b.length
      )
        return a.role;
  return undefined;
}

/** @param context - Owner axes. @param seed - Common map seed across pages.
 * @param route - The complete signed local assembly.
 * @param arms - Actual cross-sections after lane allocation.
 * @returns One wearing course for the assembly. Each attached arm keeps its
 * own paint and the shared limits on corner stripes. */
export function streetFinish(
  context: Context,
  seed: number,
  route: RouteSpec,
  arms: readonly Arm[],
): RoadEdits {
  let dominant: Course = "service";
  let edges = true;
  for (const { span, section } of arms) {
    if (span.transitOnly) {
      edges = false;
      continue;
    }
    const role = streetCourse(span, section);
    if (rank[role] > rank[dominant]) dominant = role;
    if (!streetPaint(context, span, section).edgeLine) edges = false;
  }
  const course = apronCourse(route, arms) ?? dominant;
  // Quantised deliveries avoid unbounded material keys on long flights.
  // Age lightens the binder, not illumination. Wet darkening and physical
  // rut placement stay in Routes; zero wear never creates repairs.
  const wear = context.roadWear ?? 0;
  const worn = wear >= 0.36;
  const warm = dice(seed, "road-aggregate:" + course) < 0.5;
  const pavement = courses[course][warm ? 0 : 1] + (worn ? 0x050504 : 0);
  const quiet = course === "residential" || course === "service";
  const chalk = dominant === "arterial" ? 0xe8e7dd : worn ? 0xbab9b1 : 0xd2d1c7;
  return {
    pavement,
    shoulderColor: pavement + (quiet ? 0x030302 : 0x070605),
    // Local rolled footways and exposed concrete aggregate should read as
    // separate materials even in diffuse light, not a continuous pale pad.
    // Keep the earlier palette on an explicit low-detail street.
    walkColor: context.urbanDetail === 0
      ? warm ? 0xa5a095 : 0x9e9d99
      : quiet ? warm ? 0xa29e98 : 0x999b97 : warm ? 0x938f87 : 0x8b9092,
    curbColor: context.urbanDetail === 0
      ? warm ? 0xaaa699 : 0xa8a8a4
      : warm ? 0xc6c1b6 : 0xbfc0bc,
    // Lighter kerb faces, duller pavement. The original 15 cm mechanical
    // step, sidewalk depth and garage access clearances do not change.
    roughness: (quiet ? 0.93 : 0.88) - 0.08 * (context.cost ?? 0.5),
    wear: (quiet ? 0.31 : 0.18) + 0.24 * (1 - (context.cost ?? 0.5)),
    lineColor: chalk,
    medianColor: chalk,
    edgeLine: Number(edges),
    stripe: dominant === "arterial" ? 0.13 : 0.09,
  };
}

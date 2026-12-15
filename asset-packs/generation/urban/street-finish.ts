import type { RoadEdits, RoadLink } from "@scenurgy/routes-pack/roadway";
import type { Context } from "../contracts";
import { dice } from "../core";
import type { StreetLink } from "./types";

type Section = NonNullable<RoadLink["section"]>;
type Course = "service" | "residential" | "collector" | "arterial";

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
  service: [0x8a867f, 0x818282],
  residential: [0x79756f, 0x707375],
  collector: [0x686662, 0x606468],
  arterial: [0x565654, 0x4f5459],
} as const;

/** @param context - Owner axes. @param seed - Common map seed across pages.
 * @param arms - Actual cross-sections. @returns One mixed delivery per road
 * assembly, including the apron. A mixed hub uses the highest-order street,
 * but each attached arm keeps its own paint and no spurious corner stripes. */
export function streetFinish(
  context: Context,
  seed: number,
  arms: readonly { span: StreetLink; section: Section }[],
): RoadEdits {
  const rank = { service: 0, residential: 1, collector: 2, arterial: 3 };
  let course: Course = "service";
  let edges = true;
  for (const { span, section } of arms) {
    if (span.transitOnly) {
      edges = false;
      continue;
    }
    const role = streetCourse(span, section);
    if (rank[role] > rank[course]) course = role;
    if (!streetPaint(context, span, section).edgeLine) edges = false;
  }
  // Quantised deliveries avoid unbounded material keys on long flights.
  // Age lightens the binder, not illumination. Wet darkening and physical
  // rut placement stay in Routes; zero wear never creates repairs.
  const wear = context.roadWear ?? 0;
  const worn = wear >= 0.36;
  const warm = dice(seed, "road-aggregate:" + course) < 0.5;
  const pavement = courses[course][warm ? 0 : 1] + (worn ? 0x090806 : 0);
  const quiet = course === "residential" || course === "service";
  const chalk = course === "arterial" ? 0xe8e7dd : worn ? 0xbab9b1 : 0xd2d1c7;
  return {
    pavement,
    shoulderColor: pavement + (quiet ? 0x060503 : 0x0b0a08),
    walkColor: warm ? 0xa5a095 : 0x9e9d99,
    curbColor: warm ? 0xaaa699 : 0xa8a8a4,
    // Lighter kerb faces, duller pavement. The original 15 cm mechanical
    // step, sidewalk depth and garage access clearances do not change.
    roughness: (quiet ? 0.93 : 0.88) - 0.08 * (context.cost ?? 0.5),
    wear: (quiet ? 0.31 : 0.18) + 0.24 * (1 - (context.cost ?? 0.5)),
    lineColor: chalk,
    medianColor: chalk,
    edgeLine: Number(edges),
    stripe: course === "arterial" ? 0.13 : 0.09,
  };
}

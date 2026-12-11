/** One stable headless case in the current authoring harness. No path or expression is supplied by the caller. */
export interface BuilderCase {
  /** Local ID within the provider, stable even when an English test title changes. */
  readonly name: string;
  /** Public operation ID in the production registry. */
  readonly provider: string;
  /** Local test file which opens the actual provider and inspects its outputs. */
  readonly file: string;
  /** Exact executable title; a rename without updating this catalog must fail, not skip. */
  readonly title: string;
  /** Fixed World seeds in the underlying fixture, not runtime randomness. */
  readonly seeds: readonly number[];
  /** Human-readable scope of the independent oracle. Never a replacement for executing it. */
  readonly probes: string;
}

const chair = {
  provider: "chair",
  file: "tests/integration/assets/chair.test.ts",
  seeds: [1729],
} as const;
const table = {
  provider: "table",
  file: "tests/integration/assets/table.test.ts",
  seeds: [1729],
} as const;
const arclight = {
  provider: "arclight",
  file: "tests/integration/assets/arclight.test.ts",
  seeds: [1729],
} as const;
const venator = {
  provider: "venator",
  file: "tests/integration/assets/venator.test.ts",
  seeds: [1729],
} as const;
const invisibleHand = {
  provider: "invisible-hand",
  file: "tests/integration/assets/invisible-hand.test.ts",
  seeds: [1729],
} as const;
const millenniumFalcon = {
  provider: "millennium-falcon",
  file: "tests/integration/assets/millennium-falcon.test.ts",
  seeds: [1729],
} as const;
const deathStar = {
  provider: "death-star",
  file: "tests/integration/assets/death-star.test.ts",
  seeds: [1729],
} as const;
const laat = {
  provider: "laat",
  file: "tests/integration/assets/laat.test.ts",
  seeds: [1729],
} as const;
const starDestroyer = {
  provider: "star-destroyer",
  file: "tests/integration/assets/star-destroyer.test.ts",
  seeds: [1729],
} as const;

const munificent = {
  provider: "munificent",
  file: "tests/integration/assets/munificent.test.ts",
  seeds: [1729],
} as const;

/** Test-side selection metadata. The production application never imports this list or branches on its IDs. */
export const builderCases: readonly BuilderCase[] = [
  ...(
    [
      ["ladder", "oak"],
      ["upholstered", "walnut"],
    ] as const
  ).map(([style, wood]) => ({
    ...chair,
    name: style + "-" + wood,
    title: `materializes '${style}'/'${wood}' stock, preserves its contacts and checks emitted construction joins`,
    probes:
      "Emitted stock extents, floor contact, convex joint overlap and near/far triangles and surface slots.",
  })),
  {
    ...chair,
    name: "transformed-support",
    title: "checks transformed floor support on the emitted triangles of the actual chair",
    probes:
      "Rotated/translated bounds and contacts, missing context, forged foot contact, cancellation and bounded work.",
  },
  ...(
    [
      ["apron", "oak"],
      ["trestle", "walnut"],
    ] as const
  ).map(([style, wood]) => ({
    ...table,
    name: style + "-" + wood,
    title: `builds '${style}' joinery with a real flat tabletop and clear long-side approach`,
    probes:
      "Indexed tabletop ray/triangle intersections, knee clearance, foot support and part-to-slot preservation.",
  })),
  {
    ...table,
    name: "thin-long-boundary",
    seeds: [1729, 1730],
    title:
      "keeps the thinnest long tabletop usable and preserves seed-independent assignment and bounds",
    probes:
      "Extreme valid dimensions and load contract, repeated seeds, out-of-domain width and insufficient work.",
  },
  {
    provider: "site",
    name: "stock-matrix",
    file: "tests/integration/assets/site-geometry.test.ts",
    title:
      "measured site stock geometry reads footprints, bounds, normals and every attributed index across all forms, three production styles and both LODs",
    seeds: [8137, 8138, 8139],
    probes:
      "108 prepared representations across the installed forms, periods and LODs. Read back actual vertices, normalized normals, complete picking ranges and rotated reservation bounds.",
  },
  {
    ...arclight,
    name: "flight-bay",
    title: "measures the split prow and sliding flight bay at every Arclight LOD",
    probes:
      "Transverse triangle sections through both bow prongs and three door openings, dorsal rays into the bay and measured LOD triangle reductions.",
  },
  {
    ...arclight,
    name: "hull-matrix",
    seeds: [1729, 911, 2603],
    title: "measures 100 seeded Arclight assignments and counts their separate stern outlets",
    probes:
      "Actual tip-to-stern length, symmetric beam and separate engine outlets across two extreme hulls at all LODs and 98 interior recombinations at rotating LODs.",
  },
  {
    ...arclight,
    name: "controls",
    seeds: [1729, 911],
    title: "rebuilds identical Arclight buffers and measures independent hull and finish controls",
    probes:
      "Retry and seed fingerprints of actual geometry, all four bound paint schemes, light assignments, density, beam and bridge controls.",
  },
  {
    ...arclight,
    name: "admission",
    title: "rejects invalid Arclight assignments and honors cancellation and each gallery budget",
    probes:
      "Out-of-range and foreign assignments, unsupported LOD, independently exhausted memory, triangle and work budgets, and aborted prepare/build calls.",
  },
  {
    ...venator,
    name: "silhouette",
    title: "Venator silhouette",
    probes:
      "Measure hull sections, command towers and stern geometry on indexed triangles in the local metre frame.",
  },
  {
    ...venator,
    name: "hangar",
    title: "Venator hangar",
    probes:
      "Probe the dorsal hangar with rays across door positions and compare the opening with its collision proxies.",
  },
  {
    ...venator,
    name: "construction",
    title: "Venator construction",
    probes: "Inspect real LODs, independent resource limits and rejection of invalid assignments.",
  },
  {
    ...venator,
    name: "variations",
    title: "Venator variations",
    seeds: [1729, 911, 2603],
    probes:
      "Compare seeded surface detail and independently varied dimensions, markings and lights on the same class.",
  },
  {
    ...invisibleHand,
    name: "silhouette",
    title: "Invisible Hand silhouette",
    probes: "Measure the rounded prow, aft command spire and stern outlets on indexed geometry.",
  },
  {
    ...invisibleHand,
    name: "hangar",
    title: "Invisible Hand hangar",
    probes: "Check the passage through both sides of the hull as the lateral shutters retract.",
  },
  {
    ...invisibleHand,
    name: "construction",
    title: "Invisible Hand construction",
    probes: "Inspect the production LODs, their semantic bindings and independent resource limits.",
  },
  {
    ...invisibleHand,
    name: "variations",
    title: "Invisible Hand variations",
    seeds: [1729, 911, 2603],
    probes: "Exercise dimensions, paint, navigation lights and seeded surface detail.",
  },
  {
    ...millenniumFalcon,
    name: "silhouette",
    title: "Millennium Falcon silhouette",
    probes: "Measure the circular hull, forked bow and offset cockpit on the indexed exterior.",
  },
  {
    ...millenniumFalcon,
    name: "machinery",
    title: "Millennium Falcon machinery",
    probes: "Inspect the freighter's mechanical wells, dorsal exhausts and sensor assembly.",
  },
  {
    ...millenniumFalcon,
    name: "construction",
    title: "Millennium Falcon construction",
    probes: "Check the LODs, part and material bindings, admission and resource limits.",
  },
  {
    ...millenniumFalcon,
    name: "variations",
    title: "Millennium Falcon variations",
    seeds: [1729, 911, 2603],
    probes: "Exercise hull dimensions, sensor options, paint, lights and seeded panel variation.",
  },
  {
    ...deathStar,
    name: "scale",
    title: "Death Star scale and detail levels",
    seeds: [1729, 911, 2603],
    probes:
      "Check 101 control assignments and measure the polar span, equatorial trench, part coverage and buffer costs at three scales and all LODs.",
  },
  {
    ...deathStar,
    name: "construction",
    title: "Death Star progressive construction",
    probes:
      "Trace both flanks through indexed armour and exposed framework as the unfinished region grows.",
  },
  {
    ...deathStar,
    name: "dish",
    title: "Death Star dish travel",
    probes:
      "Measure the concave dish and its axial travel on the complete and unfinished station at every LOD.",
  },
  {
    ...deathStar,
    name: "admission",
    title: "Death Star admission and resource limits",
    probes:
      "Reject malformed assignments, a foreign design, unsupported LODs, cancelled jobs and exhausted resource budgets.",
  },
  {
    ...deathStar,
    name: "replay",
    title: "Death Star sealed replay and lighting",
    seeds: [1729, 911],
    probes:
      "Rebuild sealed recipes in a fresh registry, reject altered recipes and compare seeded geometry and light bindings.",
  },
  {
    ...laat,
    name: "silhouette",
    title: "measures the LAAT/i paired canopies, nacelles, sloping wings and separate flank pods",
    probes:
      "Check both visible canopy lenses, mirrored nacelle ends, wing slope, paired nose tips and optional flank pods at every LOD.",
  },
  {
    ...laat,
    name: "troop-bay",
    title: "measures LAAT/i troop bay clearance and boarding surfaces throughout the door travel",
    probes:
      "Cast rays through the complete render geometry and the independent solid proxies on both flanks. Measure the cabin boarding surface.",
  },
  ...["crimson", "cobalt", "ochre", "graphite"].map((livery) => ({
    ...laat,
    name: "matrix-" + livery,
    title: "measures 25 " + livery + " LAAT/i assignments",
    seeds: [1729, 911, 2603],
    probes:
      "Measure indexed dimensions, equipment options, lighting, owners and triangle counts across a quarter of the 100-assignment matrix.",
  })),
  {
    ...laat,
    name: "controls",
    title:
      "retains LAAT/i geometry and owners across material changes, cold replay and a signed placement",
    seeds: [1729, 911],
    probes:
      "Replay a saved podless recipe, change paint and lighting, and test an ochre gunship's rotated and translated boarding deck against its indexed triangles.",
  },
  {
    ...laat,
    name: "admission",
    title:
      "bounds all LAAT/i LODs and rejects invalid assignments, forged recipes and canceled work",
    probes:
      "Check geometry costs at all three LODs, input and recipe rejection, unsupported levels, independent budgets and cancellation.",
  },
  {
    ...munificent,
    name: "silhouette",
    title: "Munificent silhouette",
    probes:
      "Measure the bow and stern openings, wing span and fin crowns at all three LODs. Check that the solid proxies clear the bow gap.",
  },
  {
    ...munificent,
    name: "machinery",
    title: "Munificent machinery",
    probes:
      "Trace hits against five recessed emitters and their rims, the ten waist links, the gaps between them and the bridge visor.",
  },
  {
    ...munificent,
    name: "construction",
    title: "Munificent construction",
    probes:
      "Compose the ventral port through its parents. Check contact, replay, geometry costs, cancellation and independent resource limits.",
  },
  {
    ...munificent,
    name: "variations",
    title: "Munificent variations",
    seeds: [1729, 911, 2603],
    probes:
      "Vary dimensions, markings, lights and seeded panelling. Measure the resulting silhouette and check invalid assignments.",
  },
  {
    ...starDestroyer,
    name: "hull",
    title: "Star Destroyer hull and detail levels",
    seeds: [1729, 911, 2603],
    probes:
      "Measure the wedge and its surface bindings on indexed hull geometry and compare costs across the three detail levels.",
  },
  {
    ...starDestroyer,
    name: "hangar",
    title: "Star Destroyer hangar travel and contacts",
    probes:
      "Probe the ventral opening as the hangar doors move and compare visible clearance with the collision geometry.",
  },
  {
    ...starDestroyer,
    name: "bridge",
    title: "Star Destroyer bridge and seven drives",
    probes:
      "Locate the command tower and distinguish the three main outlets and four smaller drives on the stern.",
  },
  {
    ...starDestroyer,
    name: "replay",
    title: "Star Destroyer sealed replay and lighting",
    seeds: [1729, 911],
    probes:
      "Reopen a sealed recipe, reject a tampered recipe and check the engine and running light circuits.",
  },
  {
    ...starDestroyer,
    name: "admission",
    title: "Star Destroyer budgets and cancellation",
    probes:
      "Reject an unsupported detail level, exhausted memory, triangle and work budgets, and canceled requests.",
  },
];

/** @param fixture Trusted test catalog entry. @returns Unique, replayable public ID. */
export function caseId(fixture: BuilderCase): string {
  return fixture.provider + "/" + fixture.name;
}

/** @param args Literal user arguments. @param cases Closed trusted registry. @returns Either a nonempty bounded selection or a diagnostic; never widens a miss to all cases. */
export function selectBuilderCases(
  args: readonly string[],
  cases: readonly BuilderCase[] = builderCases,
):
  | { readonly kind: "run" | "list"; readonly cases: readonly BuilderCase[] }
  | { readonly kind: "invalid"; readonly diagnostic: string } {
  const invalid = (diagnostic: string) => ({ kind: "invalid" as const, diagnostic });
  const identity = new Set(cases.map(caseId));
  const probes = new Set(cases.map((c) => c.file + "\u0000" + c.title));
  if (
    cases.length < 1 ||
    cases.length > 64 ||
    identity.size !== cases.length ||
    probes.size !== cases.length
  )
    return invalid("Fixture catalog exceeds its limit or has missing/duplicate case identities.");
  if (args.length > 5) return invalid("Use only --list, --provider ID and --case ID.");
  let provider: string | undefined,
    name: string | undefined,
    list = false;
  for (let index = 0; index < args.length; index++) {
    const flag = args[index];
    if (flag === "--list" && !list) {
      list = true;
      continue;
    }
    const value = args[index + 1];
    if (
      typeof value !== "string" ||
      !/^[a-z][a-z0-9-]{0,47}(?:\/[a-z][a-z0-9-]{0,47})?$/.test(value)
    )
      return invalid("Expected a literal published provider or case ID. Use --list.");
    if (flag === "--provider" && provider === undefined) provider = value;
    else if (flag === "--case" && name === undefined) name = value;
    else return invalid("Unknown or repeated option. Use --list, --provider ID and --case ID.");
    index++;
  }
  const selected = cases.filter(
    (c) =>
      (provider === undefined || provider === c.provider) &&
      (name === undefined || name === caseId(c) || name === c.name),
  );
  if (selected.length === 0) return invalid("No such case in that provider. Use --list.");
  if (name !== undefined && selected.length !== 1)
    return invalid("Ambiguous case; use provider/case or --provider.");
  return { kind: list ? "list" : "run", cases: selected };
}

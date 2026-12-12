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

const automobile = {
  provider: "modern-car",
  file: "tests/integration/assets/automobile.test.ts",
  seeds: [1729],
} as const;

/** Test-side selection metadata. The production application never imports this list or branches on its IDs. */
export const builderCases: readonly BuilderCase[] = [
  {
    provider: "levels",
    name: "apertures",
    file: "tests/unit/assets/levels-shell.test.ts",
    title:
      "level materialization fits four door kinds, keeping the control pickable but the open aperture completely clear",
    seeds: [813],
    probes:
      "First-hit and contact-mesh rays through a box to arch transition for four closed and four retracted partitions.",
  },
  {
    provider: "levels",
    name: "flight",
    file: "tests/unit/assets/levels-shell.test.ts",
    title:
      "level materialization contacts and opposing sockets survive representation changes on an unseen compound flight",
    seeds: [296],
    probes:
      "Unseen angle, widths, negative grade and taper: all real tread elevations, contact identity, opposing socket rotations, buffer and cancellation checks at three LODs.",
  },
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
  {
    ...automobile,
    name: "catalog",
    title:
      "discovers a road car through the installed catalog and resolves its construction vocabulary",
    probes:
      "Verify scoped discovery in a new setting and the bundled worker, reject a foreign digest and resolve real part types, materials and supports.",
  },
  {
    ...automobile,
    name: "contacts",
    title:
      "matches parked tyre contacts and glass opacity to actual indexed geometry across three resolutions",
    probes:
      "Compose tyre support poses, measure the ground patches and wheelbase, inspect optical slots and compare all three triangle and byte counts.",
  },
  {
    ...automobile,
    name: "replay",
    title: "replays the road car from detached recipe data and changes only the selected finish",
    seeds: [1729, 911],
    probes:
      "Reopen serialized construction in a fresh registry, reject a changed recipe, hash real geometry and compare rendered paint bindings.",
  },
  {
    ...automobile,
    name: "admission",
    title: "rejects invalid automobile pins and honors resource limits and cancellation",
    probes:
      "Refuse foreign designs, unknown controls, invalid dimensions, unsupported levels, exhausted per-level budgets and cancelled jobs.",
  },
  ...["even", "odd"].flatMap((batch, parity) => [
    {
      ...automobile,
      name: "showroom-" + batch,
      title: "materializes the " + batch + " car presets with independent editor values",
      seeds: [
        71026, 13082, 57134, 61687, 40921, 39357, 82477, 21537, 49752, 95264, 87519, 73110, 52061,
        21049, 16014, 28379, 67385, 47513, 83675, 70429, 61821, 34813, 81755, 9843, 32752, 45119,
        60294, 17832,
      ].filter((_, i) => i % 2 === parity),
      probes:
        "Validate complete editor assignments and measure near geometry and glass opacity on alternating showroom entries.",
    },
    ...[17, 79, 193, 421].map((seed) => ({
      ...automobile,
      name: "matrix-" + String(seed) + "-" + batch,
      title: "measures " + batch + " recombined road cars at seed " + String(seed),
      seeds: [seed],
      probes:
        "Measure alternating rows of 25 non-preset assignments at rotating detail levels. Check road plane, roof height, bumper extents, type resolution and triangle limits.",
    })),
  ]),
  {
    ...automobile,
    name: "windows",
    file: "tests/integration/assets/automobile-cabin.test.ts",
    seeds: [87],
    title: "joins the roof, pillars and actual panes without gaps at every resolution",
    probes:
      "Pair every above-belt edge in opposite directions across material draws and measure the real attachment perimeter, height and glass coverage.",
  },
  {
    ...automobile,
    name: "wheels",
    file: "tests/integration/assets/automobile-wheels.test.ts",
    seeds: [71],
    title:
      "keeps four ground contacts, flange seats and axle identities across three wheel resolutions",
    probes:
      "Measure ground contact, tyre and rim extents, spoke counts, stable axle components and declining wheel costs at two extreme stances.",
  },
  {
    ...automobile,
    name: "rims",
    file: "tests/integration/assets/automobile-wheels.test.ts",
    seeds: [71],
    title:
      "resolves the hub, tyre, spokes and brake through real wheel apertures for six rim designs",
    probes:
      "Cast axle rays into the hub, rubber, spokes and exposed rotors. Compare the six actual spoke silhouettes and reject unsupported counts.",
  },
  {
    provider: "human",
    name: "rig-lods",
    file: "tests/integration/assets/human.test.ts",
    title:
      "preserves semantic ownership, measurable contacts and all facial controls at each detail",
    seeds: [615],
    probes:
      "Restore a short, strongly built figure in a mixed outfit. Measure actual buffers, material ownership, floor contacts and all 52 face channels across three levels.",
  },
  {
    provider: "species",
    name: "hybrid-outfit",
    file: "tests/integration/assets/species.test.ts",
    title:
      "restores a clothed three-way hybrid with visible anatomy, moving tail and stable contacts",
    seeds: [615],
    probes:
      "Cast first-hit rays at horns, lapels, nasal pad, soles and tail. Verify joint ownership, replay and facial streams after changing clothes across three levels.",
  },
  {
    provider: "species",
    name: "full-growth",
    file: "tests/integration/assets/species.test.ts",
    title: "checks the maximum simultaneous growth, admission, replay and cancellation boundaries",
    seeds: [615],
    probes:
      "Set every specialization to one with exposed limbs and braided hair and check optical ranges, declining LODs, budget guards, forged recipes and cancellation.",
  },
  {
    provider: "house",
    name: "openings",
    file: "tests/integration/assets/house.test.ts",
    title: "measures residential glazing and entrance clearance across three levels",
    seeds: [1729],
    probes:
      "Read indexed window and door hits in both directions, compare open and shut contact boxes, and measure foundation support, retained ports and actual mesh costs.",
  },
  {
    provider: "commercial",
    name: "storefront",
    file: "tests/integration/assets/commercial.test.ts",
    title: "picks commercial storefronts and checks the public threshold at every level",
    seeds: [6521],
    probes:
      "Open a public shopping gallery in a cold worker. Check the real display pane, threshold, closed leaf and selective interior geometry against the sealed construction.",
  },
  {
    provider: "apartment",
    name: "openings",
    file: "tests/integration/assets/apartment-openings.test.ts",
    title: "picks apartment glazing and clears perpendicular entrances at three levels",
    seeds: [6521],
    probes:
      "Check both entry ports of an L-shaped block against indexed rays and physical contacts. Pick glass from both sides, distinguish sash and concrete, verify support and mesh costs, then close both doors.",
  },
  {
    provider: "industrial",
    name: "replay",
    file: "tests/integration/assets/industrial.test.ts",
    title:
      "replays an occupied industrial hall with detached yard and stable contact at three levels",
    seeds: [9197, 9198],
    probes:
      "Reopen a mixed sawtooth factory with silo cells, a tank and a service gallery. Compare indexed buffer digests, exact part coverage, port identities, contact and resource budgets across three worker levels.",
  },
  {
    provider: "industrial",
    name: "loading",
    file: "tests/integration/assets/industrial-openings.test.ts",
    title:
      "measures industrial loading clearances, sealed shutters and broken glazing at three levels",
    seeds: [9197],
    probes:
      "Sweep the personnel and vehicle openings against solid contacts, compare raised and closed sectional shutters, trace a pane from both sides, remove the glass and repeat the physical and visual probes.",
  },
  {
    provider: "industrial",
    name: "bridge",
    file: "tests/integration/assets/industrial-openings.test.ts",
    title:
      "sweeps an elevated transfer between staggered industrial halls and through their open wells",
    seeds: [9197],
    probes:
      "Measure support and headroom across an L-shaped pair of buildings. Trace the transfer deck, the upper stair arrivals and the through-holes for both freight shafts at every level.",
  },
  {
    provider: "industrial",
    name: "editions",
    file: "tests/integration/assets/industrial.test.ts",
    title: "retains the three pre-industrial Buildings catalogs without importing newer operations",
    seeds: [9197],
    probes:
      "Check the exact Buildings 1.0, 1.1 and 1.2 manifest digests. Reopen a retained type in each worker and reject the industrial operation against every older lock.",
  },
  {
    provider: "industrial",
    name: "admission",
    file: "tests/integration/assets/industrial.test.ts",
    title:
      "distinguishes industrial recipe errors, scope rejection, cancellation and budget exhaustion",
    seeds: [9197],
    probes:
      "Separate invalid controls, undersized sites, a large contact inventory, unsupported LOD, cancellation and independently exhausted work, byte and triangle allowances.",
  },
  {
    provider: "procedural-ships",
    file: "tests/integration/assets/ship.test.ts",
    seeds: [1729],
    name: "replay",
    title: "links the pinned marine provider in a new setting and guards every replay fence",
    probes:
      "Compare a detached recipe through the bundled worker. Reject forged contacts, cancellation and insufficient output budgets.",
  },
  {
    provider: "procedural-ships",
    file: "tests/integration/assets/ship.test.ts",
    seeds: [1729],
    name: "entry",
    title: "hits the actual window and lintel, not a synthetic door panel, at all three levels",
    probes:
      "Trace an offset door and jamb, glazing and the cabin floor against the real indexed triangles. Repeat with a sealed room.",
  },
  {
    provider: "procedural-ships",
    file: "tests/integration/assets/ship.test.ts",
    seeds: [1729],
    name: "capsule",
    title:
      "moves a real upright Havok capsule through the aperture and blocks a shoulder, tall capsule and sealed wall",
    probes:
      "Use native Havok sweeps and 67 floor probes over a through passage, both landings and narrowed or sealed thresholds.",
  },
  {
    provider: "procedural-ships",
    file: "tests/integration/assets/ship.test.ts",
    seeds: [1729],
    name: "detail",
    title: "skips all room geometry above near while preserving structural entry contacts",
    probes:
      "Change floorboard and ceiling counts, then compare geometry digests at every level and immutable contacts.",
  },
  {
    provider: "civil-aircraft",
    file: "tests/integration/assets/aircraft.test.ts",
    seeds: [1729],
    name: "replay",
    title:
      "links the pinned aircraft in an unrelated setting and replays detached recipes through the bundled worker",
    probes:
      "Restore a pinned worker recipe in an independent registry and compare construction and indexed geometry.",
  },
  {
    provider: "civil-aircraft",
    file: "tests/integration/assets/aircraft.test.ts",
    seeds: [1729],
    name: "optics",
    title:
      "picks individual panes, closed exits, fan spinners, inlet lips, wings and grounded tyres at all levels",
    probes:
      "Measure first-hit ownership of glass, leaves, intake rims, spinners, wing skins and wheels at all three levels.",
  },
  {
    provider: "civil-aircraft",
    file: "tests/integration/assets/aircraft.test.ts",
    seeds: [1729],
    name: "entry",
    title:
      "opens only the requested side, removing its closed leaf from the sight line and stowing wheel supports",
    probes:
      "Trace opposing entry rays after opening a door and verify that the stowed undercarriage releases its support contacts.",
  },
  {
    provider: "civil-aircraft",
    file: "tests/integration/assets/aircraft.test.ts",
    seeds: [1729],
    name: "admission",
    title:
      "rejects incompatible and forged pins and keeps cancellation distinct from insufficient resources",
    probes:
      "Reject incompatible equipment, inconsistent re-seals, cancelled builds and exhausted output leases with their own diagnostics.",
  },
  {
    provider: "modular-truck",
    file: "tests/integration/assets/truck.test.ts",
    seeds: [1729],
    name: "mounts",
    title: "seats the subframe and clears a yawed drawbar jaw at mismatched deck heights",
    probes:
      "Check subframe bearing on both chassis flanges and measure drawbar clearance at opposing pitches and yaw limits from real triangles.",
  },
  {
    provider: "modular-truck",
    file: "tests/integration/assets/truck.test.ts",
    seeds: [1729],
    name: "train",
    title:
      "links truck pins and preserves tyre, articulation and material evidence across all levels",
    probes:
      "Check tyre tangencies, opposing hitch rotations, exact surface identity, digest, triangle and byte reduction on a two-trailer assembly.",
  },
  {
    provider: "modular-truck",
    file: "tests/integration/assets/truck.test.ts",
    seeds: [1729],
    name: "crew",
    title:
      "resolves a raked crew cab, checks the bed gap and fails closed on stale or exhausted builds",
    probes:
      "Resolve extreme crew cab geometry, separate its bed, and reject low budgets, changed digests and cancellation.",
  },
  {
    provider: "modular-truck",
    file: "tests/integration/assets/truck.test.ts",
    seeds: [1729],
    name: "optics",
    title:
      "picks separate tank bands, door skins and transmissive panes without seeing hidden cards",
    probes:
      "Probe front doors, glass, hoop and paint with transverse first-hit rays through every representation.",
  },
  {
    provider: "motorcycle",
    file: "tests/integration/assets/motorcycle.test.ts",
    seeds: [1729, 19],
    name: "outfit",
    title:
      "replays a left electric outfit with independent owners, supports and sockets at all motorcycle LODs",
    probes:
      "Recompose three actual road contacts, independent attachments, wheel spokes and electric component ownership across a cold worker replay.",
  },
  {
    provider: "motorcycle",
    file: "tests/integration/assets/motorcycle.test.ts",
    seeds: [1729],
    name: "optics",
    title: "picks motorcycle rubber, lens and transparent screen without confusing a hidden fork",
    probes:
      "Shoot front and rear rays through the typed material ranges, remove the screen and headlamp, and repeat each detail tier.",
  },
  {
    provider: "motorcycle",
    file: "tests/integration/assets/motorcycle.test.ts",
    seeds: [1729],
    name: "admission",
    title:
      "rejects stale motorcycle data, resealed substitutions, cancellation and exhausted leases",
    probes:
      "Refuse altered digests, resealed sidecar relocation, a foreign design, exhausted leases and a cancelled build.",
  },
  {
    provider: "passenger-bus",
    file: "tests/integration/assets/bus.test.ts",
    seeds: [1729],
    name: "capacity",
    title: "replays a double-deck S bend and explicitly rejects an overfull construction",
    probes: "Reopen six connected decks at both yaw stops and exceed the construction budget.",
  },
  {
    provider: "passenger-bus",
    file: "tests/integration/assets/bus.test.ts",
    seeds: [1729, 19],
    name: "pivots",
    title: "aligns both signed pivots and keeps semantic contacts at every bus LOD",
    probes:
      "Recompose opposing pin poses and wheel contacts in an articulated three-section assembly, then verify indexed owners, byte counts and deterministic rebuilds.",
  },
  {
    provider: "passenger-bus",
    file: "tests/integration/assets/bus.test.ts",
    seeds: [1729],
    name: "admission",
    title: "rejects stale bus recipes, cancellation, foreign pins and exhausted leases",
    probes:
      "Fail closed for a different design, forged digest, aborted request and exhausted work, triangle and byte limits.",
  },
  {
    provider: "passenger-bus",
    file: "tests/integration/assets/bus-openings.test.ts",
    seeds: [1729],
    name: "entries",
    title: "cuts both entry wells, exposes glazing and keeps the saloon clear up to the roof",
    probes:
      "Cast opposed rays through open and shut doorways, test glass and check the roof seam at all three levels.",
  },
  {
    provider: "passenger-bus",
    file: "tests/integration/assets/bus-openings.test.ts",
    seeds: [1729],
    name: "sliding",
    title: "parks the centre slider when its neighbours slide away on a packed double deck",
    probes: "Exercise packed moving leaves with neighbouring pockets on a two-deck vehicle.",
  },
  {
    provider: "passenger-bus",
    file: "tests/integration/assets/bus-openings.test.ts",
    seeds: [1729],
    name: "curtains",
    title: "distinguishes an interior curtain hit, a split window and both entrance lights",
    probes: "Differentiate outward and inward hits on the pane, curtain and both door lights.",
  },
  {
    provider: "passenger-bus",
    file: "tests/integration/assets/bus-egress.test.ts",
    seeds: [1729],
    name: "exit",
    title: "keeps one marked, undivided emergency pane per selected passenger deck",
    probes: "Compare absent and selected exit windows, optical hits and the release fittings.",
  },
  {
    provider: "passenger-bus",
    file: "tests/integration/assets/bus-egress.test.ts",
    seeds: [1729],
    name: "leaves",
    title: "parks telescoping and folding leaves clear of opposing doorways",
    probes: "Measure opposing door gaps, independently address each panel and separate tracks.",
  },
  {
    provider: "modular-train",
    file: "tests/integration/assets/train.test.ts",
    seeds: [1729],
    name: "contacts",
    title: "links rail recipes and verifies contact tangency, optical identity and all levels",
    probes:
      "Check wheel tangency, registered slot types, transmission and three descending levels.",
  },
  {
    provider: "modular-train",
    file: "tests/integration/assets/train.test.ts",
    seeds: [1729],
    name: "residency",
    title: "streams heterogeneous stock through the registry and fences bad demands",
    probes:
      "Stream a shunter, hopper and reversed sleeper through a shared path with independent levels and rejection checks.",
  },
  {
    provider: "modular-train",
    file: "tests/integration/assets/train.test.ts",
    seeds: [0],
    name: "families",
    title: "reduces all rail stock families without changing the requested occurrence",
    probes: "Measure triangle reduction and validate vocabulary across all 29 stock types.",
  },
  {
    provider: "modular-train",
    file: "tests/integration/assets/train.test.ts",
    seeds: [0],
    name: "endpoints",
    title: "keeps every stock type within the geometry lease at both equipment extremes",
    probes:
      "Set dimensions and equipment ranges to both endpoints and compare finite buffers and bytes across all three levels.",
  },
  {
    provider: "modular-train",
    file: "tests/integration/assets/train-optics.test.ts",
    seeds: [1729],
    name: "glazing",
    title: "picks through the glazing of each repeated coach to the first opaque surface",
    probes:
      "Intersect repeated coaches through their respective panes and seat rows, then check actual far-level omissions.",
  },
  {
    provider: "modular-train",
    file: "tests/integration/assets/train-gallery.test.ts",
    seeds: [173],
    name: "fleet",
    title: "rebuilds all 48 gallery drafts and preserves a 64-car semantic batch",
    probes:
      "Measure the complete 48-design fleet, 64-car transfer, material batching and occurrence addresses.",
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
    cases.length > 128 ||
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

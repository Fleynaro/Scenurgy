import { resolveQuarters } from "../../../levels/invisible-hand/generals-quarters/controls";
import { key as quartersAppearance } from "../../../levels/invisible-hand/generals-quarters/identity";
import { handSalonFixture } from "../../ships/invisible-hand/room-mounts";
import { shutters } from "../../ships/invisible-hand/shutter-plan";
import { baySides, panelId, emitterId, leaves } from "../../ships/laat/layout";
import { metres } from "../../ships/cruiser/mesh";
import { bay } from "../../ships/invisible-hand/loft";
import { defaults as handDefaults } from "../../ships/invisible-hand/parameters";
import { defaults as arcDefaults } from "../../ships/cruiser/parameters";
import { well } from "../../ships/cruiser/decks";
import { surveyTower } from "../../ships/cruiser/inspection";
import { mb2DockAir } from "../../ships/star-destroyer/hangar-mounts";
import { hangar, shuttle, skin } from "../../ships/star-destroyer/layout";
import { defaults as imperialDefaults } from "../../ships/star-destroyer/parameters";
import { starKey } from "../../ships/cruiser/identity";
import * as hmp from "../../ships/hmp-droid-gunship/identity";
import * as cr90 from "../../ships/cr90/identity";
import { cells as corvetteCells } from "../../ships/cr90/bank";
import * as acclamator from "../../ships/acclamator/identity";
import { triStock } from "../../ships/droid-tri-fighter/stock";
import * as arc from "../../ships/arc-170/identity";
import { nimbusStock } from "../../ships/alpha3-vwing/stock";
import { arrowStock } from "../../ships/a-wing/stock";
import * as delta from "../../ships/delta-7/identity";
import * as eta from "../../ships/eta-2-jedi-starfighter/identity";
import * as lambda from "../../ships/lambda/identity";
import * as lucrehulk from "../../ships/lucrehulk/identity";
import { coreLaminates } from "../../ships/lucrehulk/docking";
import { surfaceKey } from "../../ships/naboo-n1-starfighter/refit-controls";
import * as royal from "../../ships/naboo-royal-starship/identity";
import * as firespray from "../../ships/slave-i/identity";
import { torrentStock } from "../../ships/v19-torrent/stock";
import * as xwing from "../../ships/x-wing/identity";
import * as ywing from "../../ships/y-wing/identity";
import * as tie from "../tie/identity";
import { rebelFrames } from "./alliance";
import type { Airframe } from "./stock";

// Expand *exact* owner identities from a bilateral drawing, not arbitrary
// prefixes: a wing's hundreds of decals must never become a load path.
const pair = (...suffixes: string[]) => suffixes.flatMap((s) => ["port" + s, "starboard" + s]);
const keys = (...names: string[]) => names.map(starKey);
const pods = pair(".pod");
const wings = pair(".wing");
const wingPanels = pair("Wing");

// Both fitted modes use the same named pressure panes. Keep the brittle
// stock on its measured, contiguous jamb; neither paint nor transparency
// is used to infer which pieces should separate from the armoured visor.
const mountedSalon = "bridgeShell.dooku.";
const installedSalon = resolveQuarters(handSalonFixture);
const salonPaneSupports = new Map(
  Array.from({ length: 2 * installedSalon.sideBays + installedSalon.bays }, (_, i) => {
    const bay = mountedSalon + "bay." + String(i);
    return [bay + ".pane", bay + ".jamb.left"] as const;
  }),
);

// The newer sheet-metal kits already distinguish lens, alloy and upholstery
// in their construction contracts. Read those actual bindings: dimming a
// lamp, changing paint or folding a wing has no effect on stock selection.
function finishes<T extends string>(
  substances: Readonly<Record<T, string>>,
  paint: (key: T) => string,
  ...transparent: T[]
) {
  const optics: string[] = [],
    padding: string[] = [];
  for (const key of Object.keys(substances) as T[]) {
    if (substances[key] === "lens") optics.push(paint(key));
    if (substances[key] === "hand.vinyl") padding.push(paint(key));
  }
  return { glass: transparent.map(paint), optics, padding };
}
const twinIon = {
  roots: ["pod"],
  members: [
    "rear",
    "throat",
    "window",
    "liner",
    "hinge",
    "lid",
    // At coarse LOD the sleeve touches the pylon through the end
    // flange. Omitting that bridge leaves the entire outer wing aloft.
    ...pair(
      "",
      ".mount",
      ".mount.flange",
      ".mount.insert",
      ".cap",
      ".cap.flange",
      ".cap.insert",
      ".spar",
      ".spar.lower",
      ".spar.upper",
      ".spar.aft",
      ".spar.fore",
    ),
    ...[0, 1, 2].flatMap((i) => pair(".spar.collar" + String(i))),
  ],
  panels: [tie.paint("cell")],
  ...finishes(tie.stocks, tie.paint, "glass"),
};
// The Interceptor's canted arrays use separate mitred rails around each
// cell. The cells are thin non-bearing foil; the diagonal braces contact
// the rails, not the centre spar. Join all four edges of each quadrilateral
// and all three edges of each triangular tip at every detail level.
const interceptorRails = [
  ...[".waist", ".lower.aft", ".upper.aft"].flatMap((panel) =>
    [0, 1, 2, 3].map((edge) => panel + ".rail" + String(edge)),
  ),
  ...[".lower.sweep", ".upper.sweep"].flatMap((panel) =>
    [0, 1, 2].map((edge) => panel + ".rail" + String(edge)),
  ),
];
const twinSide = pair(".lower", ".upper");
// On this folded collector each panel is drawn deliberately 6 mm proud of
// its substrate to avoid z fighting. Rims and traces also have a small air
// gap. Never enlarge the contact tolerance for this: the exact local band
// owns its laminate even when a lower LOD omits the tiny physical clips.
// The decorative hinge slots are sheets 40 mm off the surface too, not
// pivots. The solid divider underneath still relies on measured contact.
const collectorSkins = new Map<string, string>();
for (const substrate of pair("", ".lower", ".upper"))
  for (const face of [".inside", ".outside"]) {
    for (const detail of [".stripe", ".strip", ".hinge"])
      collectorSkins.set(substrate + face + detail, substrate);
    for (const zone of [".aft", ".fore"])
      for (const layer of ["", ".rim", ".traces"])
        collectorSkins.set(substrate + face + zone + layer, substrate);
  }

const wedgeSides = pair("Deck", "Belly");
const transportSides = pair(".deck", ".belly", ".rim", ".transom", ".belt");
const freighterSides = pair("Mandible");

// The declarations are linked explicitly by the pack's Gallery registration.
// Missing parts on a simplified or optional assembly contribute nothing. The
// survey below uses actual surviving IDs and fails closed if no root exists.
export const frames = {
  ...rebelFrames,
  arclight: {
    // The command tower is a solid tapered loft. Its windows and marker
    // strips follow the actual local metal rather than bridging a tear.
    roots: ["hull", "keel"],
    solid: ["hull", "keel", "bridge", ...wingPanels],
    survey: surveyTower,
    inlays: [
      "hull",
      "keel",
      "bridge",
      "bridge.portMast",
      "bridge.starboardMast",
      "engines",
      ...wingPanels,
    ],
    members: ["hangar", "bridge.portMast", "bridge.starboardMast"],
    composite: true,
    machinery: { kind: "honeycomb", pitch: 0.0034 },
    courses: new Map([
      ["bridge", { kind: "machinery" as const, color: [0.29, 0.3, 0.305] as const }],
      ["keel", { kind: "bundles" as const, color: [0.26, 0.27, 0.29] as const }],
      ["hull", { kind: "bundles" as const, color: [0.32, 0.32, 0.34] as const }],
    ]),
    // Side frames project to x=32.5 in the 1 km drawing. Reserve the
    // free channel from the pan to the underside of the sliding leaves.
    // Beam scales X only; tower height never changes the hangar.
    clearances: ({ length, beam }) => {
      const size = {
        length: Number(length ?? arcDefaults.length),
        beam: Number(beam ?? arcDefaults.beam),
      };
      const width = well.halfWidth - well.rib;
      return [
        {
          min: metres(size, [-width, well.pan, well.aft]),
          max: metres(size, [width, well.cover, well.fore]),
        },
      ];
    },
    drives: ["engines"],
    glass: keys("glass", "aqua"),
    optics: keys("beacon", "ion", "core"),
  },
  hand: {
    // The saddle and keel intentionally penetrate the paired loft. Their
    // hidden end caps do not designate rooms. Only the actual transverse
    // flight deck is empty, including with its independently movable doors.
    composite: true,
    machinery: { kind: "machinery", pitch: 0.0068 },
    clearances: ({ length, beam }) => {
      const size = {
        length: Number(length ?? handDefaults.length),
        beam: Number(beam ?? handDefaults.beam),
      };
      return [
        {
          min: metres(size, [-bay.radius, bay.floor, bay.aft]),
          max: metres(size, [bay.radius, bay.top, bay.fore]),
        },
      ];
    },
    inlays: ["hull", "keel", "bridge", "engines", "hangar", ...wingPanels],
    roots: ["hull", "keel"],
    solid: ["hull", "keel", "bridge", ...wingPanels],
    members: ["hangar", ...shutters(0).map((leaf) => leaf.id)],
    drives: ["engines"],
    glass: [...keys("ih-window", "ih-glass"), mountedSalon + quartersAppearance("finish.smoke")],
    laminates: salonPaneSupports,
    optics: keys("ih-signal", "ih-core", "ih-ion"),
  },
  falcon: {
    roots: ["hull"],
    solid: ["hull", ...freighterSides],
    members: ["docks", "cockpit", "dish"],
    drives: ["engines"],
    glass: keys("mf-glass", "mf-window"),
    optics: keys("mf-ion", "mf-core"),
  },
  station: {
    // The open construction sector is scaffolding, not paired spherical skin.
    roots: ["hull"],
    solid: ["hull", "trench"],
    members: ["dish", "framework"],
    optics: keys("station-light", "station-red"),
  },
  laat: {
    // The troop cabin and pilot blisters are intentionally hollow.
    roots: ["hull", "cabin"],
    members: [
      "canopy",
      "doors",
      ...baySides.flatMap((side) => leaves(0).map((_, i) => panelId(side, i))),
      "pods",
      ...wingPanels,
      "forward.frame",
      "upper.frame",
      ...pair(".frame"),
    ],
    drives: ["nacelles"],
    solid: ["nacelles", ...wingPanels],
    glass: keys("laat-clear", "laat-glass", "laatCabin.glass", "laat-window"),
    optics: keys("laat-signal", "laatCabin.window", "laatCabin.signal", "laatCabin.drive"),
    laminates: new Map(baySides.map((side) => [emitterId(side), "nacelles"])),
  },
  munificent: {
    roots: ["hull", "hull.keel", "waist", "waist.stringer"],
    machinery: { kind: "bundles", pitch: 0.0053 },
    composite: true,
    // Resolve both sides of closed lofts and the actual curved canopies.
    // The enamel skin and the return are separately addressable; using
    // only the return provides no opposing face for an overhead cut.
    solid: [
      "hull",
      "hull.keel",
      "hull.chin",
      "hull.port",
      "hull.starboard",
      ...pair("Shell"),
      "hood.port",
      "hood.starboard",
      ...Array.from({ length: 6 }, (_, i) => "hull.web" + String(i)),
      ...Array.from({ length: 8 }, (_, i) => pair("Shell.bay" + String(i))).flat(),
      ...Array.from({ length: 5 }, (_, i) => [
        "hood.port.bay" + String(i),
        "hood.starboard.bay" + String(i),
      ]).flat(),
      "waist",
      "waist.stringer",
      "waist.saddle",
      "engines",
      "engines.sump",
      "fins",
      "fins.upper",
      "fins.lower",
      // The wider end of each fin is its own real course. Its raised foil
      // shares that owner but sits slightly proud for depth precision.
      // Releasing just the centre sheet leaves that foil and its cut lips
      // behind. Give the actual cap to the geometric island solver too.
      "fins.upper.crown",
      "fins.lower.crown",
      // Load-bearing collars between the pedestal, fin roots and the keel.
      // Retain the authored gaps between unrelated nozzle decorations.
      "engines.manifold",
      "engines.upright",
      "engines.sump.shoe",
    ],
    members: [
      "wings.port",
      "wings.starboard",
      "bridge",
      "bridge.head",
      "bridge.neck",
      "engines.bulkhead",
    ],
    drives: [
      "engines",
      "engines.upper",
      "engines.sump",
      "engines.portInner",
      "engines.portOuter",
      "engines.starboardInner",
      "engines.starboardOuter",
    ],
    glass: keys("mun-window", "mun-glass"),
    optics: keys("mun-signal", "mun-ion", "mun-core"),
  },
  imperial: {
    // Both apertures are real cut-outs. The roofs witness the underside
    // of the occupied volume *above* each dock. The deck, shutter position
    // and all cargo fittings remain independent of the protected air.
    composite: true,
    uprights: ["bridgeNeck"],
    clearances: ({ length }) => {
      const scale = Number(length ?? imperialDefaults.length) / 1600;
      return [...[hangar, shuttle].map(({ aft, fore, half, ceiling }) => ({
        min: [-half * scale, -skin(0, aft) * scale, aft * scale] as const,
        max: [half * scale, ceiling * scale, fore * scale] as const,
      })), ...mb2DockAir(scale)];
    },
    // Structural cells in the wedge, service bundles in both tapered
    // pylons and closely packed equipment in the command block. Give
    // all three continuous coordinates across contiguous band owners.
    machinery: { kind: "honeycomb", pitch: 6.5 / 1600 },
    courses: new Map([
      ["bridgeNeck", { kind: "bundles", color: [0.29, 0.295, 0.31] }],
      ["sternSpine", { kind: "bundles", color: [0.29, 0.295, 0.31] }],
      ["bridgeCore", { kind: "machinery", color: [0.26, 0.27, 0.28] }],
      ["bridgePort", { kind: "machinery", color: [0.26, 0.27, 0.28] }],
      ["bridgeStarboard", { kind: "machinery", color: [0.26, 0.27, 0.28] }],
    ] as const),
    inlays: [
      "bridgeCore",
      "bridgePort",
      "bridgeStarboard",
      "bridgeNeck",
      "sternSpine",
      "bayRoof",
      "forwardBay",
    ],
    // The pinned drawing's luminous strip is backed by metal. The refitted
    // visor spans a true opening: it must not manufacture a fictitious solid
    // bridgeCore backing when its glazing is uncovered.
    laminates: new Map([["bridgeWindows", "bridgeCore"]]),
    roots: ["hull", ...wedgeSides],
    solid: [
      "hull",
      ...wedgeSides,
      ...pair("Trench"),
      "transom",
      "terraceBase",
      "terraceMiddle",
      "terraceCrown",
      "forwardBay",
      "bayRoof",
      "bridgeNeck",
      "bridgeCore",
      "bridgePort",
      "bridgeStarboard",
      "sternSpine",
    ],
    members: ["bay", ...pair("Buttress", "Rail")],
    drives: [
      "drive.center",
      "drive.port",
      "drive.starboard",
      "aux.port.upper",
      "aux.port.lower",
      "aux.starboard.upper",
      "aux.starboard.lower",
    ],
    glass: keys("imperial-window", "venatorTower.finish.glass"),
    optics: keys("imperial-core", "imperial-ion"),
  },
  hmp: {
    roots: ["hull"],
    composite: true,
    // Preserve the front slot, both side cutaways and space under the
    // disc. Only closed members contribute bulk to the machinery cut.
    solid: ["hull", "neck", "mask", "belly", ...pair(".deck", ".step", ".cheek", ".boss")],
    members: ["ridge", "shield", ...pair(".bearing", ".leaf", ".saddle", ".keel")],
    drives: pair(".drive"),
    optics: [hmp.paint("eye"), hmp.paint("glow")],
    machinery: { kind: "machinery", pitch: 0.17 / 12.46 },
    laminates: new Map([
      ["port.eye", "port.socket"],
      ["starboard.eye", "starboard.socket"],
      ["port.drive.light", "port.drive"],
      ["starboard.drive.light", "starboard.drive"],
    ]),
  },
  cr90: {
    // Closed drums and yokes, not the void between the three rows.
    // The visor and the equipment stripes are thin secondary layers.
    roots: ["hull"],
    composite: true,
    solid: [
      "hull",
      "neck",
      "waist",
      "aft",
      "transom",
      "tower",
      "keel",
      ...pair(".bridge", ".face", ".dock", ".shoulder"),
      "dorsal.drum",
      "ventral.drum",
      "dorsal.spine",
      "ventral.spine",
      ...corvetteCells().flatMap(({ id }) => [id, id + ".yoke"]),
    ],
    drives: corvetteCells().map((c) => c.id),
    members: ["turntable", ...pair(".sail", ".skeg", ".belt"), "dorsal.trunk", "ventral.trunk"],
    machinery: { kind: "machinery", pitch: 1.05 / 126.68 },
    courses: new Map(
      ["neck", "waist", "aft", ...pair(".dock")].map((id) => [
        id,
        { kind: "bundles" as const, color: [0.255, 0.244, 0.232] as const },
      ]),
    ),
    laminates: new Map([
      ["viewport", "surround"],
      ...corvetteCells().flatMap(({ id }): [string, string][] => [
        [id + ".aperture", id],
        [id + ".annulus", id],
      ]),
    ]),
    ...finishes(cr90.stocks, cr90.paint, "glass"),
  },
  acclamator: {
    roots: ["body", "keel", ...pair(".deck", ".belly")],
    // All six lofts are capped, including the dorsal spine. This transport
    // has no internal deck; the concentric drive lips and the glazing on
    // the capsule are distinct exterior surfaces, never occupied volumes.
    composite: true,
    solid: [
      "body",
      "keel",
      ...transportSides,
      "tail",
      "island",
      "island.roof",
      "mast",
      "bridge",
      "spine",
    ],
    // Four-metre service courses in the reference drawing. Long insulated
    // runs follow the fin, deck trunk and mast; the wider island exposes
    // fractured equipment. No paint stripe or drive recessed face is stock.
    machinery: { kind: "machinery", pitch: 4 / 752 },
    courses: new Map(
      ["tail", "spine", "mast"].map((id) => [
        id,
        { kind: "bundles" as const, color: [0.245, 0.254, 0.265] as const },
      ]),
    ),
    members: pair(".neck", ".brace"),
    drives: pair(".drive", ".aux"),
    ...finishes(acclamator.stocks, acclamator.paint, "glass"),
  },
  lucrehulk: {
    // Either half is a complete inspectable model. The docking arm may retract
    // and the Core Ship may translate; never assert a permanent support link.
    roots: ["carrier", "core"],
    machinery: { kind: "honeycomb", pitch: 0.0046 },
    // Include the actual inward-facing bay surfaces. The opposed deck
    // and ceiling are negative witnesses: a section through the roof
    // must look down onto the built deck, not a plug over the hangar.
    solid: [
      "carrier",
      "core",
      "wall",
      "trench",
      "stern",
      ...pair(
        ".hangar",
        ".hangar.inner",
        ".hangar.outer",
        ".hangar.deck",
        ".hangar.ceiling",
        ".hangar.stop",
      ),
    ],
    laminateDrawing: coreLaminates,
    members: [
      "arm",
      // The outer ring of the telescopic arm is wider than the core
      // socket. Only the actual, capped seat spans the annular gap at
      // release zero. Let contact disappear with the arm or the pose.
      "arm.seat",
      "arm.sleeve",
      "core.neck",
      "core.socket",
      "core.bridge0",
      "core.bridge1",
      "core.mast",
      "core.crossbar",
    ],
    drives: ["drive", ...pair(".drive")],
    ...finishes(lucrehulk.stocks, lucrehulk.paint),
  },
  eta: {
    roots: ["capsule", "cowl"],
    members: [
      // The wing kit uses nautical names; the propulsion pod kit uses
      // left/right. Both spellings occur on the very same assembly.
      ...pair("", ".upper", ".lower", ".upper.hinge", ".lower.hinge"),
      "rim",
      "socket",
    ],
    drives: ["left.pod", "right.pod"],
    solid: ["left.pod", "right.pod", ...pair(".tine")],
    ...finishes(eta.substances, eta.paint, "glaze"),
  },
  nimbus: nimbusStock,
  arrow: arrowStock,
  delta: {
    roots: ["keel", "trunk"],
    solid: ["nose", "tail", ...wings, ...pair(".engine")],
    members: ["tub", "fin", "bulkhead", ...pair(".sill", ".skirt", ".wall", ".leading")],
    drives: pair(".engine"),
    ...finishes(delta.substances, delta.paint, "glass"),
  },
  fighter: {
    ...twinIon,
    // Each hexagonal frame has six closed rail segments and two spoke
    // planes. The collector itself remains a thin, compliant sheet.
    members: [
      ...twinIon.members,
      ...[0, 1, 2, 3, 4, 5].flatMap((i) =>
        pair(...[".edge", ".inner", ".outer"].map((stem) => stem + String(i))),
      ),
    ],
  },
  interceptor: {
    ...twinIon,
    members: [...twinIon.members, ...pair(...interceptorRails, ".lower.brace", ".upper.brace")],
  },
  bomber: {
    ...twinIon,
    members: [...twinIon.members, ...twinSide, "bridge", "bridge.beam", "sleeve", "cap"],
    solid: ["aux", "aux.end"],
    laminates: collectorSkins,
  },
  lambda: {
    roots: ["body", "keel"],
    members: [
      "bow",
      "nose",
      "neck",
      "aft",
      "bridge",
      "dorsal",
      "bonnet",
      ...pair(".arm", ".hub", ".wall", ".pod"),
    ],
    solid: ["dorsal", ...wings],
    drives: ["jets"],
    ...finishes(lambda.substances, lambda.paint, "glass"),
  },
  tri: triStock,
  arc: {
    roots: ["keel", "aft"],
    solid: [
      ...wings,
      ...pair(".beak.shell", ".wing.lower", ".wing.upper", ".pod.cowling", ".pod.trunk"),
    ],
    members: [
      "tail",
      "tail.deck",
      "pilot.floor",
      "navigator.floor",
      "well",
      "left.side",
      "right.side",
      ...pair(".ledge", ".wing.saddle", ".wing.joint"),
    ],
    drives: pods,
    ...finishes(arc.substances, arc.paint, "glass"),
  },
  firespray: {
    // The cargo hold and ramp in this pivoting craft must remain open.
    roots: ["body", "keel"],
    members: [
      "belt",
      "bar",
      "ramp",
      ...pair(".spine", ".entry", ".bearing", ".bearing.arm", ".bearing.shaft"),
    ],
    solid: pair(".skirt", ".bearing.wing"),
    drives: ["distributor", ...pair(".jet")],
    ...finishes(firespray.substances, firespray.paint, "glass"),
  },
  torrent: torrentStock,
  xwing: {
    roots: ["body", "rear"],
    solid: ["nose", ...twinSide, ...pair(".lower.pod", ".upper.pod")],
    members: [
      "coaming",
      "socket",
      "bath",
      ...pair(".lower.hinge", ".lower.shoulder", ".upper.hinge", ".upper.shoulder"),
    ],
    drives: pair(".lower.pod", ".upper.pod"),
    ...finishes(xwing.substances, xwing.paint, "glass"),
  },
  ywing: {
    roots: ["keel", "spar", "stern"],
    solid: ["tank", "pod.nose", ...pair(".pod.head", ".pod")],
    members: [
      "cross",
      "shoulder",
      "pod",
      "pod.floor",
      "bulkhead",
      ...pair(".ledge", ".backing", ".cheek", ".pod.wing", ".pod.hoop"),
    ],
    drives: pods,
    ...finishes(ywing.substances, ywing.paint, "glass"),
  },
  vulture: {
    roots: ["vulture.body.belly", "vulture.body.port", "vulture.body.starboard"],
    solid: [
      "vulture.body.port",
      "vulture.body.starboard",
      "vulture.dome",
      ...twinSide.map((s) => "vulture." + s),
    ],
    members: [
      "vulture.port",
      "vulture.starboard",
      "vulture.port.flange",
      "vulture.starboard.flange",
    ],
    optics: keys("vulture.finish.light"),
  },
  royal: {
    roots: ["shell", "afterbody"],
    solid: ["shell", "afterbody", "prow", ...pair(".foil")],
    members: ["bridge", ...pair(".fore", ".aft")],
    drives: pods,
    glass: [royal.paint("glazing")],
    optics: [royal.paint("light")],
  },
  n1: {
    roots: ["hull"],
    solid: ["nose", "tail", ...wings, ...pair(".nacelle")],
    members: ["socket", "tub", "canopy.rim", ...pair(".leading", ".finial", ".cowl")],
    drives: pair(".nacelle"),
    glass: [surfaceKey("visor")],
    padding: [surfaceKey("seat")],
    optics: [surfaceKey("display"), surfaceKey("drive")],
  },
} satisfies Record<string, Airframe>;

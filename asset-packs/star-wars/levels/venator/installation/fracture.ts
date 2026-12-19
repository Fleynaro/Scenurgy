import type {
  AssetPart,
  FractureComponent,
  FractureRecipe,
  GalleryMesh,
} from "@scenurgy/asset-sdk";
import { driveParts } from "../../../spacecraft/ships/venator/drives";
import { shoulderRoles, type RefitSkin } from "../../../spacecraft/ships/venator/refit-skin";
import type { VenatorRefitParameters } from "../../../spacecraft/ships/venator/refit";
import type { Role as HangarRole } from "../../invisible-hand/main-hangar/identity";
import type { BridgeRole } from "../bridge/identity";
import { metres } from "../../../spacecraft/ships/cruiser/mesh";
import {
  mountedAft,
  venatorDatums,
  venatorSockets,
  waistBack,
} from "../../../spacecraft/ships/venator/mounts";
import type { FrameMember } from "./framing";
import { sideDoorParts } from "./side-doors";
import { scopedLevelId } from "../../shared/assembly";

// Art direction in the same 1,000-unit drawing frame as the hull writer.
// Values describe the *newly exposed* cross-section, not the outer paint.
// A continuous ribbon may tear but must not detach just because one small
// portion was hit; only discrete fittings get the breakaway flag.
type Stock = readonly [
  resistance: number,
  depth: number,
  jaggedness: number,
  give: number,
  pigment?: FractureComponent["coreColor"],
  detachable?: true,
];
/** @param color - Optional stock pigment in the provider's sRGB palette.
 * @returns Neutral pigment for the exposed monolithic stock only. */
function cutMetal(
  color: FractureComponent["coreColor"],
): NonNullable<FractureComponent["coreColor"]> {
  // An exposed solid reveals carbonised backing, not the lacquer on its skin.
  // Keep the value contrast between stocks without blue or copper filaments.
  // Independently modelled open framing retains its own authored materials.
  const [r, g, b] = color ?? [0.28, 0.29, 0.3];
  // Match the authored two-decimal palette. Thousands of mounted small
  // fittings should not carry redundant fractional tails in the packet.
  const gray = Math.round(19.5 + 43 * (0.21 * r + 0.72 * g + 0.07 * b)) / 100;
  return [gray, gray, gray];
}

// The fourth channel is the visible give under a blunt *game* contact,
// not a real material coefficient or the inverse of fracture resistance.
// For example, a brittle pane chips easily but should not stretch like foil.
// This gain applies at the touched owner; connected seams move together.
const plating = (dent: number): Stock => [0.88, 7.5, 0.42, dent, [0.18, 0.21, 0.24]];
const armour = plating(0.8);
const spine = plating(0.66);
const spar: Stock = [0.77, 3.8, 0.32, 0.28, [0.29, 0.31, 0.34]];
const drive: Stock = [0.51, 2.7, 0.85, 0.32, [0.2, 0.16, 0.14]];
const casing: Stock = [0.56, 1.75, 0.68, 0.78, [0.23, 0.25, 0.27]];
const rack: Stock = [0.36, 0.72, 0.91, 0.6, [0.28, 0.21, 0.15]];
const glass: Stock = [0.17, 0.18, 0.98, 0, [0.39, 0.57, 0.63], true];
const optical: Stock = [0.12, 0.045, 0.84, 0, undefined, true];
// Standard interior alloy uses the shared neutral section pigment.
const bracket: Stock = [0.45, 0.16, 0.58, 0, undefined, true];
const panel: Stock = [0.38, 0.24, 0.73, 0.54];
const deck: Stock = [0.65, 0.59, 0.37, 0.23];

type ShellPart = Parameters<RefitSkin["use"]>[0];
type Mount = readonly [stock: Stock, support?: ShellPart];

// Only the main load paths participate in island separation. A bridge
// window, long cable, catwalk or deck must not weld a severed wing back on.
const loadPaths = {
  hull: "root",
  keel: "carrier",
  portWing: "carrier",
  starboardWing: "carrier",
  hangar: "carrier",
  bridge: "carrier",
  portPylon: "carrier",
  starboardPylon: "carrier",
  // The raked spine crosses the actual stern plate at z=-355. Its distal
  // shell can lose every seam even while the transom and flanges survive.
  // Keep those appliqués out of the structural graph.
  sternYoke: "carrier",
} as const satisfies Partial<Record<ShellPart, FractureComponent["structure"]>>;
const structure: Readonly<Partial<Record<string, FractureComponent["structure"]>>> = loadPaths;
const driveOwners = new Set<string>(driveParts);

/** The physical carrier differs from optical grouping: each command pod sits
 * on its own pylon, not directly on the common bridge. The two chains must
 * remain independent even though both use the very same glazing material. */
function shellStock(
  p: VenatorRefitParameters,
): Record<Exclude<ShellPart, (typeof driveParts)[number]>, Mount> {
  // More ribs stiffen a shutter but do not thicken the decorative skin.
  // Across the allowed 6–48 ribs, leaf give falls from 88% to 46%.
  // Even the stiffest infill yields more readily than a rib itself.
  const leaf: Stock = [
    0.44 + p.doorRibs / 200,
    1.2,
    0.58,
    (94 - p.doorRibs) / 100,
    [0.31, 0.26, 0.25],
  ];
  const rib: Stock = [0.63, 0.86, 0.28, 0.35, [0.35, 0.36, 0.36]];
  const pod: Stock = [0.58, 1.45, 0.61, 0.33, [0.21, 0.24, 0.28], true];
  return {
    hull: [spine],
    keel: [[0.96, 9, 0.31, 0.16, [0.22, 0.24, 0.28]], "hull"],
    portWing: [armour, "hull"],
    starboardWing: [armour, "hull"],
    ...shoulderRoles<Stock>(bracket, optical),
    portServiceBank: [rack, "portWing"],
    starboardServiceBank: [rack, "starboardWing"],
    portWaistFrame: [spar, "portWing"],
    waistFrame: [spar, "starboardWing"],
    portGuides: [optical, "portWaistFrame"],
    starboardGuides: [optical, "waistFrame"],
    hangar: [spar, "hull"],
    portGallery: [casing, "hangar"],
    starboardGallery: [casing, "hangar"],
    portLeaf: [leaf, "portGallery"],
    starboardLeaf: [leaf, "starboardGallery"],
    portRoll: [leaf, "portLeaf"],
    starboardRoll: [leaf, "starboardLeaf"],
    portRibs: [rib, "portLeaf"],
    starboardRibs: [rib, "starboardLeaf"],
    bridge: [spar, "hull"],
    portPylon: [spar, "bridge"],
    starboardPylon: [spar, "bridge"],
    portPod: [pod, "portPylon"],
    starboardPod: [pod, "starboardPylon"],
    portVisor: [glass, "portPod"],
    starboardVisor: [glass, "starboardPod"],
    dockRim: [spar, "keel"],
    dockCeiling: [casing, "keel"],
    serviceTrench: [rack, "keel"],
    // Equal stock does not imply that these independent pieces move together.
    engines: [drive, "hull"],
    sternYoke: [drive, "hull"],
  };
}

// Resolve both interior vocabularies from the registered construction *types*,
// never by inspecting a part's name, brightness or material-batch ordering.
const roles = new Map<string, Stock>();
function bind(stock: Stock, ...names: (HangarRole | BridgeRole)[]) {
  for (const name of names) {
    roles.set("star-wars:main.part." + name, stock);
    roles.set("star-wars:venatorTower.part." + name, stock);
  }
}
bind(
  deck,
  "deck",
  "floor",
  "apron",
  "beam",
  "shell",
  "roof",
  "wall",
  "post",
  "brace",
  "frame",
  "tread",
);
bind(glass, "pane", "window");
bind(optical, "screen", "lens", "lamp", "light", "indicator", "button", "switch");
bind(
  bracket,
  "grille",
  "vent",
  "trim",
  "bezel",
  "fastener",
  "slat",
  "latch",
  "seal",
  "hose",
  "socket",
  "pipe",
);
bind([0.06, 0.025, 0.1, 0, [0.12, 0.23, 0.29]], "field");

// Attachment origins are pose-only records. Anchor each installed root
// directly to the visible structural owner so a detached command pod never
// leaves a floating bridge interior. All siblings reuse the same edge list.
const roomAnchors = {
  forebay: ["hull"],
  aftbay: ["starboardWing"],
  portAftbay: ["portWing"],
  bridgeDeck: ["starboardPod"],
  portBridgeDeck: ["portPod"],
} as const satisfies Record<string, readonly ShellPart[]>;
export type VenatorRoom = keyof typeof roomAnchors;

interface RoomStock {
  readonly id: VenatorRoom;
  readonly parts: readonly AssetPart[];
}

/** @param p - Validated Models edition in the hull's physical scale.
 * @param meshes - The exact assembled draw list for this LOD.
 * @param rooms - Borrowed construction tables of the installed rooms only.
 * @param frame - Only enabled, physically present members.
 * @returns Plain transferable records, one per visible owner. No mesh,
 * material, collider, pose or pre-tessellated fragment is copied here. */
export function venatorFracture(
  p: VenatorRefitParameters,
  meshes: readonly GalleryMesh[],
  rooms: readonly RoomStock[],
  frame?: readonly FrameMember[],
): FractureRecipe {
  const visible = new Set<string>();
  for (const mesh of meshes) {
    // Match the runtime's contact survey: a visible optical membrane has no
    // physical stock, therefore must not create an unbound fracture owner.
    if (mesh.background || mesh.nonSolid || mesh.fractureStatic) continue;
    if (mesh.surfaces?.length) {
      for (const { part } of mesh.surfaces) visible.add(part);
    } else visible.add(mesh.part);
  }

  const components: FractureComponent[] = [];
  // The explicitly installed open lattice remains inspectable. The default
  // solid edition has no pre-existing interior mesh. These covering skins
  // bound one core; doors, applied details and occupants are independent.
  const solid = new Set<ShellPart>([
    "hull",
    "keel",
    "portWing",
    "starboardWing",
    "bridge",
    "portPylon",
    "starboardPylon",
    // A recessed belt is also the side wall, not just a rack mounted on
    // a continuous plate. It must be cut against the very same planes as
    // the sloped armour above and below. The sleeves themselves still
    // reserve real empty space at both lateral mouths.
    "portServiceBank",
    "starboardServiceBank",
    "portWaistFrame",
    "waistFrame",
    "serviceTrench",
    "dockCeiling",
    "dockRim",
  ]);

  function add(
    part: string,
    [toughness, depth, roughness, dent, coreColor, breakaway]: Stock,
    support?: string | readonly string[],
    anchor?: readonly ShellPart[],
  ) {
    if (!visible.has(part)) return;
    const candidates = typeof support === "string" ? [support] : support;
    const supports = candidates?.filter((id) => visible.has(id));
    const structureKind = driveOwners.has(part) ? "carrier" : structure[part];
    // Keep neutral, unpainted room fittings on the shared default.
    const pigment = frame || (anchor && !coreColor) ? coreColor : cutMetal(coreColor);
    components.push({
      part,
      toughness,
      ...(!frame && solid.has(part as ShellPart) && { solid: true }),
      ...(structureKind && { structure: structureKind }),
      // Scale in integer drawing millimetres before division. Keeps decimals
      // stable across editor lengths and avoids long float tails in exports.
      thickness: (Math.round(depth * 1000) * p.length) / 1_000_000,
      roughness,
      // Rigid lenses, panes and small fittings use the default stiff contact.
      ...(dent > 0 && { dent }),
      ...(pigment && { coreColor: pigment }),
      ...(breakaway && { breakaway }),
      // Either command pod can outlive its narrow neck in the artwork.
      // A surviving pylon foot is not a mount for the pod above the cut.
      ...((part === "portPod" || part === "starboardPod" || driveOwners.has(part)) && {
        contactMount: true as const,
      }),
      // Pose-only anchors and fittings suppressed at this LOD carry no
      // triangles. They must never look like already-destroyed supports.
      ...(supports?.length ? { supports } : anchor && { supports: anchor }),
    });
  }

  for (const [part, [stock, support]] of Object.entries(shellStock(p))) add(part, stock, support);
  for (const part of driveParts) add(part, drive, ["hull", "engines"]);
  for (const side of [-1, 1] as const)
    for (const part of sideDoorParts(side))
      add(part, casing, side < 0 ? "portWing" : "starboardWing");
  for (const room of rooms) {
    const anchor = roomAnchors[room.id];
    if (!visible.has(anchor[0])) throw Error("Missing Venator room mount: " + room.id);
    const scope = (id: string) => scopedLevelId(room.id, id, "/venator/installation");
    for (const { id, type, parent } of room.parts) {
      add(scope(id), roles.get(type) ?? panel, parent && scope(parent), anchor);
    }
  }
  if (frame) {
    // Deep stiffeners survive the first breach more often than the outer
    // plating. Subsequent contacts can still tear every exposed member.
    const frameStock: Record<FrameMember["role"], Stock> = {
      chord: [0.99, 1.6, 0.41, 0.21, [0.37, 0.39, 0.42]],
      runner: [0.95, 1.45, 0.33, 0.26],
      brace: [0.83, 0.74, 0.56, 0.35],
      deck: [0.77, 0.48, 0.68, 0.43],
      conduit: [0.38, 0.27, 0.86, 0.9, [0.44, 0.23, 0.16]],
    };
    for (const member of frame) add(member.part, frameStock[member.role], member.anchor);
  }
  if (components.length !== visible.size)
    throw Error("Venator fracture recipe is missing a visible construction owner");
  if (frame) return { scale: p.length, components };
  const [, mainY, mainZ] = venatorDatums.main,
    [aftX, aftY, aftZ] = mountedAft;
  const main = venatorSockets.main,
    aft = venatorSockets.aft;
  const width = p.includeInteriors ? main.width / 2 : main.clearWidth / 2 + 0.3;
  const depth = main.depth / 2;
  // Clearance is a negative volume, never a source of filling. Register
  // the sleeves of both lateral mouths and the upward-open flight well.
  // A fitted room has a wider working envelope than the exterior reveal.
  const clearances = [
    { min: metres(p, [-width, mainY, mainZ - depth]), max: metres(p, [width, 100, mainZ + depth]) },
    ...([-1, 1] as const).map((side) => {
      const id: VenatorRoom = side < 0 ? "portAftbay" : "aftbay";
      const fitted = rooms.some((room) => room.id === id);
      const limit = fitted ? aftX - aft.depth / 2 : waistBack;
      const half = (fitted ? aft.width : aft.clearWidth) / 2;
      return {
        min: metres(p, [side < 0 ? -150 : limit, aftY, aftZ - half]),
        max: metres(p, [
          side < 0 ? -limit : 150,
          aftY + (fitted ? aft.height : aft.clearHeight),
          aftZ + half,
        ]),
      };
    }),
  ];
  // Six metres per course in the reference drawing. This is a UV scale,
  // not physical hardware, scene lighting or a second set of decks.
  return { scale: p.length, components, section: { pitch: p.length * 0.006, clearances } };
}

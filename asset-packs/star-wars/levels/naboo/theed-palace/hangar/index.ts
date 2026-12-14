import { interiorStage } from "../../../shared/interior-stage";
import {
  GallerySurfaceMapBudget,
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import { buildModule } from "@scenurgy/levels-pack";
import { parseLocalId } from "@scenurgy/contracts";
import { buildNabooRoyalStarship } from "../../../../spacecraft/ships/naboo-royal-starship";
import { N1_HANGAR_FINISH, placeNabooN1 } from "../../../../spacecraft/ships/naboo-n1-starfighter";
import {
  admit,
  examples,
  fieldsFor,
  type Detail,
  type HangarControls,
  type ModuleKind,
} from "./controls";
import { moduleJoints } from "./ports";
import { planNabooHangar } from "./plan";
import { Masonry } from "./surface";
import { vaultBay } from "./vault-bay";
import { dockingAlcove } from "./docking-alcove";
import { serviceDeck } from "./service-deck";
import { boardingStair } from "./boarding-stair";
import { bulkhead, flightShutter } from "./bulkhead";
import { describe } from "./assembly";
export { verifyTheedConstruction, hangarBudget } from "./assembly";
export { nabooArchitectureSymbols } from "./identity";
export { planNabooHangar, hangarIntent, type HangarPlan } from "./plan";
export { admit as admitHangar, fieldsFor, type HangarControls, type Detail } from "./controls";
export { verifyMate, matingPose, placed, moduleJoints, type Joint } from "./ports";

/** @param kind - Independent geometry provider. @param lod - Single requested
 * representation. @param changes - Sparse dimensional patch.
 * @param terminalFrame - Omit the fore rib on a non-final bay to avoid
 * coincident pier faces where the next bay owns the same seam. @returns All
 * optical ranges, physical contact and mating poses in this module's frame. */
export async function buildTheedModule(
  kind: Exclude<ModuleKind, "hall">,
  lod: Detail = 0,
  changes: Partial<HangarControls> = {},
  terminalFrame = true,
) {
  const c = admit({ ...changes, lod }),
    w = new Masonry(c, lod);
  switch (kind) {
    case "vault":
      vaultBay(w, "bay", 0, terminalFrame);
      break;
    case "deck":
      serviceDeck(w, "deck", 0);
      break;
    case "alcove":
      dockingAlcove(w, "alcove", [0, 0, 0], 0);
      break;
    case "stair":
      boardingStair(w, "stair", [0, 0, 0]);
      break;
  }
  const meshes = w.draws(),
    contact = new Float32Array(w.contact),
    ports = moduleJoints(kind, c);
  const construction = await describe(kind, meshes, meshes, ports, contact, c);
  return {
    meshes,
    contact,
    ports,
    construction,
    c,
    facts: { LOD: lod, "Attachment points": ports.length, "Contact faces": contact.length / 9 },
  };
}
/** @param lod - Requested representation. @param changes - Validated again
 * on entry. @returns Geometry with an explicit planning witness, not a World
 * write. Contact describes the architecture and run, not separate ship hulls. */
export async function buildNabooHangar(lod: Detail = 0, changes: Partial<HangarControls> = {}) {
  const plan = planNabooHangar({ ...changes, lod }),
    { c } = plan,
    w = new Masonry(c, lod);
  for (const [i, z] of plan.centres.entries()) {
    vaultBay(w, "bay." + String(i), z, i === c.bays - 1);
    serviceDeck(w, "bay." + String(i) + ".deck", z);
  }
  for (const berth of plan.berths) {
    w.section = berth.at[0] > 0 ? "east" : "west";
    dockingAlcove(w, berth.id, berth.at, berth.yaw);
  }
  bulkhead(w, plan);
  if (c.flightGate) flightShutter(w, plan);
  if (plan.stair) boardingStair(w, "stair", plan.stair.at, plan.stair.yaw);
  const architecture = w.draws();
  // A camera section cut is presentation only. It never modifies the
  // sockets, contacts or placements used by the fully assembled hall.
  const intact = architecture.slice();
  const corridor = c.approach ? await buildModule(plan.run, 327, lod) : undefined;
  const contact = new Float32Array(w.contact.length + (corridor?.contact.length ?? 0));
  contact.set(w.contact);
  if (corridor) {
    contact.set(corridor.contact, w.contact.length);
    intact.push(...corridor.mesh);
  }
  if (c.royal) {
    for (const m of buildNabooRoyalStarship(lod).meshes) {
      intact.push({
        ...m,
        part: "royal." + m.part,
        surfaces: (m.surfaces ?? []).map((s) => ({
          ...s,
          part: "royal." + s.part,
          slot: parseLocalId("royal." + s.slot, ""),
        })),
      });
    }
  }
  for (const craft of plan.fighters) {
    // Resolve each small craft at its parent's requested detail. At full
    // occupancy the swept bays, not an unbounded list of ships, cap work.
    placeNabooN1(intact, lod, craft, c.bronze ? N1_HANGAR_FINISH : {});
  }
  const triangles = intact.reduce((n, m) => n + m.indices.length / 3, 0);
  const textures = new GallerySurfaceMapBudget();
  const bytes = intact.reduce(
    (n, m) =>
      n +
      m.indices.byteLength +
      m.positions.byteLength +
      (m.normals?.byteLength ?? 0) +
      (m.colors?.byteLength ?? 0) +
      textures.bytes(m.surfaceMap, m.positions.length / 3),
    0,
  );
  if (triangles > 350000 || bytes > 32 * 1024 * 1024)
    throw new RangeError("Hangar assembly budget exhausted");
  const ports = [plan.passage, plan.flight, ...plan.mounts];
  const construction = await describe(
    "hall",
    architecture,
    intact,
    ports,
    contact,
    c,
    plan,
    corridor?.construction,
  );
  const meshes = c.cutaway
    ? intact.filter(
        (m) =>
          m.part !== "hangar.roof" && m.part !== "hangar.east" && !m.part.includes(".east.n1."),
      )
    : intact;
  return {
    meshes,
    intact,
    contact,
    ports,
    plan,
    construction,
    facts: {
      LOD: lod,
      "Bay count": c.bays,
      "Interior span": String(c.span) + " m",
      "Deck length": String(2 * plan.half) + " m",
      "N-1 craft": plan.fighters.length,
      "Royal Starship": c.royal ? "J-type 327 Nubian" : "Not berthed",
      Passage: c.approach ? "Connected · " + c.endProfile : "Open socket",
      Section: c.cutaway ? "Roof and east arcade hidden" : "Intact",
      "Flight opening": c.flightGate ? "Sealed" : "Open",
      "Contact faces": contact.length / 9,
      "Mesh bytes": bytes,
    },
  };
}

const rows = {
  hall: examples("hall", [
    [
      "Theed · cutaway",
      "Naboo Royal Starship and three pairs of bronze N-1s. East row hidden for inspection.",
      { cutaway: true },
    ],
    [
      "Theed Palace hangar",
      "Intact limestone vault, boarding stair and connected Levels entrance.",
      {},
    ],
    [
      "Vacant hall",
      "Unoccupied floor, all receiver cups and a square passage socket.",
      { royal: false, boarding: false, pairs: 0, approach: false },
    ],
    [
      "Midnight gallery",
      "High blue metal arcade, asymmetric yellow N-1 berths and a curved, round link.",
      {
        royal: false,
        boarding: false,
        pairs: 2,
        bronze: false,
        westRack: 0,
        eastRack: 1,
        bays: 4,
        span: 42,
        spring: 22,
        rise: 9.5,
        archPower: 1.2,
        flutes: 4,
        tiers: 4,
        lights: 3,
        panels: 2,
        tracks: false,
        stone: 0x72879e,
        alloy: 0x243044,
        light: 0xa9edff,
        bend: 32,
        endProfile: "round",
        cutaway: true,
      },
    ],
    [
      "Copper drydock",
      "Broad, low, empty copper-sided workshop, one level of sockets and tiled steel deck.",
      {
        bays: 5,
        span: 62,
        pitch: 15,
        spring: 14,
        rise: 2,
        archPower: 3.1,
        flutes: 1,
        pier: 2.8,
        lights: 1,
        tiers: 1,
        panels: 4,
        curvature: 1.15,
        railWidth: 3.3,
        panelRows: 6,
        lanes: 4,
        stone: 0xa36f52,
        alloy: 0x533326,
        floor: 0x404a4c,
        brass: 0xeb9254,
        wear: 0.78,
        light: 0xffae64,
        royal: false,
        boarding: false,
        pairs: 0,
        bend: -21,
        endProfile: "vault",
        portalX: -8,
        cutaway: true,
      },
    ],
  ]),
  vault: examples("vault", [
    ["Palace span", "Paired metal shafts and ivory lamp brackets.", {}],
    [
      "Pointed arcade",
      "Narrow, tall, four flutes per pier.",
      { span: 42, rise: 11, archPower: 1.15, spring: 21, flutes: 4, lights: 3, stone: 0x72879e },
    ],
    [
      "Low span",
      "Wide crown and massive imposts.",
      { span: 64, spring: 14, rise: 2.5, archPower: 3.4, pier: 2.8, flutes: 1, lights: 0 },
    ],
  ]),
  alcove: examples("alcove", [
    ["Theed berth", "A hollow receiver and six panels per tier.", {}],
    [
      "Shallow service nook",
      "One deep receiver in a shallow bronze niche.",
      {
        spring: 14,
        recess: 6.5,
        tiers: 1,
        panels: 4,
        curvature: 1,
        receiver: 0.32,
        stone: 0xa66a42,
      },
    ],
    [
      "Deep rack",
      "Four independent sockets under a high lintel.",
      { spring: 24, tiers: 4, panels: 1, curvature: 3, light: 0x90dfff },
    ],
  ]),
  deck: examples("deck", [
    ["Axial service track", "Inset dual rails with register lights.", {}],
    [
      "Open apron",
      "No track, one broad plate on each side.",
      { tracks: false, lanes: 1, panelRows: 2, floor: 0x65747e },
    ],
    [
      "Tessellated floor",
      "Broad copper inlay and close plate joints.",
      { lanes: 5, panelRows: 7, inset: 0.045, railWidth: 3.4, brass: 0xe97f52 },
    ],
  ]),
  stair: examples("stair", [
    ["Royal landing", "Open stair to the starboard sill.", {}],
    [
      "Tall access",
      "High sill with twin safety rails.",
      { stairHeight: 4.2, stairRun: 5.4, steps: 19, handrails: true, brass: 0x7893b1 },
    ],
    [
      "Low tender",
      "Compact, low boarding step.",
      { stairHeight: 1.3, stairWidth: 1.1, stairRun: 2, landing: 0.7, steps: 6, brass: 0xdc7539 },
    ],
  ]),
};
/** @param kind - Independent builder. @param suffix - Bookmark suffix.
 * @param name - Display label. @param description - Scope of this tool.
 * @returns Declarative Models adapter. No presets are inspected by geometry. */
function card(kind: ModuleKind, suffix: string, name: string, description: string): GalleryBuilder {
  const fields = fieldsFor(kind);
  return {
    id: "theed-" + suffix,
    name,
    description,
    fields,
    category: "Levels",
    tags: ["Star Wars", "Naboo", "Theed", "architecture", "hangar"],
    heavy: kind === "hall",
    ...(kind === "hall" && { previewImage: new URL("./previews/royal.jpg", import.meta.url).href }),
    presets: rows[kind],
    async build(values): Promise<GalleryModel> {
      const c = admit(checkedGalleryValues({ fields }, values));
      const lod = c.lod as Detail;
      const { meshes, facts } =
        kind === "hall" ? await buildNabooHangar(lod, c) : await buildTheedModule(kind, lod, c);
      return {
        meshes,
        facts,
        stage:
          kind === "hall"
            ? interiorStage({
                width: c.span,
                height: c.spring,
                depth: c.pitch * c.bays,
                heading: Math.PI,
                cutaway: c.cutaway,
                tint: c.light,
                glow: c.lights ? c.glow : 0,
                sky: "day",
                camera: [
                  0.39 * c.span,
                  0.74 * c.spring,
                  0.48 * c.pitch * c.bays,
                  -0.08 * c.span,
                  0.26 * c.spring,
                  0.15 * c.pitch * c.bays,
                  0.8,
                ],
              })
            : {
                profile: "deck" as const,
                elevation: kind === "deck" ? 0.88 : kind === "stair" ? 0.44 : 0.21,
              },
      };
    },
  };
}
export const nabooHangarCards = [
  card(
    "hall",
    "palace-hangar",
    "Theed Palace hangar",
    "A vaulted flight hall with optional Royal Starship, N-1 berths and a true Levels adapter.",
  ),
  card(
    "vault",
    "vault-bay",
    "Theed · Vault bay",
    "One structural arch bay, fluted supports and capsule lamps.",
  ),
  card(
    "alcove",
    "docking-alcove",
    "Theed · Docking alcove",
    "Recessed receiver pockets with service banks and hollow sockets.",
  ),
  card(
    "deck",
    "service-deck",
    "Theed · Service deck",
    "Repeatable floor panel, axial track and drains.",
  ),
  card(
    "stair",
    "boarding-stair",
    "Theed · Boarding stair",
    "Freestanding steps from deck to hatch.",
  ),
] satisfies readonly GalleryBuilder[];

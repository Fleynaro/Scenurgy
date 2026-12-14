import type { GalleryMotionParent } from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { mountEquipmentRig } from "../../../props/invisible-hand/hangar-equipment/rig";
import { levelView } from "../../shared/view";
import { interiorStage } from "../../shared/interior-stage";
import {
  assetRecipeLimits,
  composePoses,
  validateBuiltAsset,
  rotateVector,
  type AssetBounds,
  type AttachmentPort,
  type GalleryBuilder,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import { canonicalHash, parseLocalId, type Vec3 } from "@scenurgy/contracts";
import {
  buildEta2,
  decodeEta2Parameters,
  eta2Anakin,
  eta2ObiWan,
  eta2Construction,
  type Eta2Controls,
} from "../../../spacecraft/ships/eta-2-jedi-starfighter";
import { buildVultureDroid } from "../../../spacecraft/ships/vulture-droid";
import { buildMtt } from "../../../vehicles/ground/mtt";
import { buildDroid } from "../../../props/droids";
import {
  buildHangarEquipment,
  type EquipmentKind,
} from "../../../props/invisible-hand/hangar-equipment";
import { fixed, LevelAssembly, type LevelOccurrence } from "../../shared/assembly";
import {
  mainHangarDefaults,
  buildMainHangar,
  checkMainSeat,
  mainHangarSurvey,
  mainHangarBackdrop,
} from "../main-hangar";
import { approachMainHangar } from "./approach";
import { attestFloor, boxContact, framesFor, hasFloorContact, modulePort } from "../contact";
import { hangarSceneReason } from "./identity";
import {
  assertParkingClear,
  decodeParking,
  mapParking,
  parkedBounds,
  parkingWireBudget,
  planParking,
  storyParking,
  upright,
  verifyHangarMount,
  type ParkingOrder,
} from "./placement";

type Detail = 0 | 1 | 2;
type Main = Awaited<ReturnType<typeof buildMainHangar>>;
type FixtureEdits = Readonly<Record<string, number | boolean>>;
export interface MainHangarSceneEdits {
  readonly hangar?: NonNullable<Parameters<typeof buildMainHangar>[1]>;
  readonly deck?: NonNullable<Parameters<typeof buildMainHangar>[2]>;
  readonly parking?: readonly ParkingOrder[];
  readonly eta?: Readonly<Record<string, Partial<Eta2Controls>>>;
  readonly openCanopies?: boolean;
  readonly equipment?: boolean;
  /** Optional per-installed-fixture articulation. An ordinary environment
   * keeps its original static draw and collision budget. */
  readonly equipmentMotion?: boolean;
  readonly droids?: boolean;
  readonly approach?: boolean;
}
interface Resident extends LevelOccurrence {
  readonly mount: AttachmentPort;
}
const budget = {
  maxTriangles: 480_000,
  maxBytes: 56 * 1024 ** 2,
  maxRecords: 66_000,
  maxDraws: 1200,
};

/** @param model - Provider-owned, local construction and optical streams.
 * @returns Only its actual deckMount v1 contract, never an inferred centroid. */
function localDeck(model: Omit<Resident, "mount">): Resident {
  const port = model.construction.attachments.find(
    (p) => p.contract === "star-wars:hand.deckMount" && p.version === 1,
  );
  if (!port) throw RangeError("Craft does not declare a docked mounting contract");
  return { ...model, mount: modulePort(model.construction, port) };
}

/** @param order - Identified vehicle and thin composition choices.
 * @returns Usual provider geometry. Static support proxies come from the
 * published construction, never from a separate silhouette approximation. */
async function parked(
  lod: Detail,
  order: ParkingOrder,
  edits: MainHangarSceneEdits,
): Promise<Resident> {
  if (order.craft === "eta-2") {
    const base = order.livery === "obi-wan" ? eta2ObiWan : eta2Anakin;
    const p = decodeEta2Parameters({
      ...base,
      ...(edits.openCanopies ? { canopy: 62, cover: false } : {}),
      ...edits.eta?.[order.id],
    });
    const construction = eta2Construction(p);
    return localDeck({ ...buildEta2(lod, p), construction, contact: boxContact(construction) });
  }
  const scale = order.scale ?? 1;
  return localDeck(
    order.craft === "vulture"
      ? await buildVultureDroid(lod, { scale })
      : await buildMtt(lod, { scale }),
  );
}

/** @param hall - As-built structural interior. @returns Rail/floor
 * locations for reusable fixtures. The deck owns all support triangles. */
function dressFloor(hall: Main, crew: boolean) {
  const { x, z } = hall.plan;
  const crewMarks: { id: string; kind: "astromech" | "b1-battle-droid"; at: Vec3; yaw: number }[] =
    crew
      ? [
          { id: "artoo", kind: "astromech", at: [-0.82 * x, 0, 0.39 * z], yaw: Math.PI * 0.04 },
          {
            id: "utility-1",
            kind: "b1-battle-droid",
            at: [-0.84 * x, 0, -0.18 * z],
            yaw: Math.PI * 0.46,
          },
          {
            id: "utility-2",
            kind: "b1-battle-droid",
            at: [0.85 * x, 0, 0.26 * z],
            yaw: -Math.PI * 0.48,
          },
        ]
      : [];
  return crewMarks;
}

/** @param lod - One resident representation.
 * @param edits - Independent bay, deck and placement recipes. @returns Models
 * output with physical support and joints witnessed against actual providers.
 * Inspectability never mutates the complete geometry or a World. */
export async function buildMainHangarScene(lod: Detail = 0, edits: MainHangarSceneEdits = {}) {
  const hall = await buildMainHangar(lod, edits.hangar, edits.deck);
  const park = planParking(hall.deck.plan.mounts, edits.parking ?? storyParking);
  const assembled = new LevelAssembly({
    label: "Dressed Invisible Hand hangar",
    path: "/main-hangar-scene",
    accuracy: "conservative",
    fixedReason: hangarSceneReason,
    budget,
    survey: mainHangarSurvey,
  });
  assembled.append("room", fixed, { ...hall, meshes: hall.complete });
  const floor = hall.deck.contact;
  const occupied: AssetBounds[] = [];
  const envelope: AssetBounds = {
    min: [-hall.plan.x, -0.05, -hall.plan.z],
    max: [hall.plan.x, hall.plan.h, hall.plan.z],
  };
  let supports = 0,
    fixtures = 0;
  for (const { order, mount, pose } of park) {
    const model = await parked(lod, order, edits);
    verifyHangarMount(mount.port, model.mount, pose, pose);
    const reserve = parkedBounds(model.construction.bounds, pose);
    assertParkingClear(order.id, reserve, envelope, occupied);
    supports += attestFloor(floor, model.construction, pose);
    occupied.push(reserve);
    assembled.append("parked." + order.id, pose, model);
  }

  const controls: MechanismControl[] = [];
  const parents: GalleryMotionParent[] = [];
  function equipment(
    kind: EquipmentKind,
    id: string,
    host: AttachmentPort,
    yaw: number,
    scope: FixtureEdits = {},
  ) {
    const prop = buildHangarEquipment(kind, lod, scope, edits.equipmentMotion === true);
    const pose = upright(host.pose.position, yaw);
    const local = modulePort(prop.construction, prop.mount);
    // Hanging/wall attachments face their supporting surfaces; deck-born
    // fixtures share their floor datum and use their requested heading.
    if (host.contract === "star-wars:hand.deckMount") {
      verifyHangarMount(host, local, pose, pose);
      supports += attestFloor(floor, prop.construction, pose);
    } else
      checkMainSeat(
        host,
        { ...local, pose: composePoses(pose, local.pose) },
        kind !== "wall-tanks",
      );
    const key = "fixture." + id;
    assembled.append(key, pose, prop);
    const rig = mountEquipmentRig(prop, { path: [key], pose, part: (part) => key + "." + part });
    controls.push(...(rig.mechanisms?.controls ?? []));
    parents.push(...(rig.motionParents ?? []));
    fixtures++;
  }
  if (edits.equipment !== false) {
    for (const [i, host] of hall.craneSeats.entries())
      equipment(
        "ceiling-arm",
        `overhead.${String(i)}`,
        host,
        i % 2 ? Math.PI : 0,
        i === 0 || i === 3 ? { scale: 0.39 } : {},
      );
    for (const [i, host] of hall.wallSeats.entries()) {
      const f = rotateVector([0, 0, 1], host.pose.rotation);
      equipment("wall-tanks", `tanks.${String(i)}`, host, Math.atan2(f[0], f[2]));
    }
    for (const [i, host] of hall.fanSeats.filter((_, i) => i % 2 === 0).entries())
      equipment("duct-fan", `fan.${String(i)}`, host, 0);
    for (const [i, host] of hall.cableSeats.entries())
      equipment("cable-harness", `harness.${String(i)}`, host, 0);
    for (const [i, host] of hall.deck.plan.arms.entries())
      equipment("ground-arm", `arm.${String(i)}`, host.port, host.yaw);
    for (const [i, host] of hall.deck.plan.clusters.entries())
      equipment("utility-cylinder", `cylinder.${String(i)}`, host.port, host.yaw, {
        count: 1 + (i % 4),
      });
  }
  const crew = dressFloor(hall, edits.droids !== false);
  for (const figure of crew) {
    const body = buildDroid(figure.kind, lod),
      pose = upright(figure.at, figure.yaw);
    if (!hasFloorContact(floor, figure.at))
      throw RangeError("Static droid placement has no walkable deck");
    const reserve = parkedBounds(body.construction.bounds, pose);
    assertParkingClear(figure.id, reserve, envelope, occupied);
    supports += attestFloor(floor, body.construction, pose);
    occupied.push(reserve);
    assembled.append("droid." + figure.id, pose, {
      ...body,
      contact: boxContact(body.construction),
    });
  }
  const door = hall.doors[0];
  if (edits.approach && door) {
    const port = hall.construction.attachments.find((p) => p.id === "shell." + door.port.id);
    if (!port) throw RangeError("No exterior crew corridor mount");
    const approach = await approachMainHangar(lod, { socket: door.socket, port });
    assembled.append("access", fixed, { ...approach, meshes: approach.intact });
  }
  const result = assembled.finish(lod, edits.hangar?.cutaway ?? false);
  // Expose every actual open crew aperture in the final scoped assembly.
  // Ship layouts can address either bank without re-running the hangar builder.
  const crewFrames = framesFor(result.construction);
  const crewDoors = hall.doors.map((door) => {
    const port = result.construction.attachments.find((p) => p.id === "room.shell." + door.port.id);
    if (!port) throw RangeError("Assembled hangar lost crew port " + door.port.id);
    return { socket: door.socket, port: modulePort(result.construction, port, crewFrames) };
  });
  const backdrop =
    hall.plan.c.spaceView && hall.flight.open ? [mainHangarBackdrop(lod, hall.plan.c.seed)] : [];
  return {
    ...result,
    crewDoors,
    ...(controls.length ? { mechanisms: { schemaVersion: 1 as const, controls } } : {}),
    ...(parents.length ? { motionParents: parents } : {}),
    meshes: backdrop.length ? [...result.meshes, ...backdrop] : result.meshes,
    ...(backdrop.length ? { presentation: "space" as const } : {}),
    facts: {
      LOD: lod,
      "Parked vehicles": park.length,
      "Static droids": crew.length,
      "Mounted fixtures": fixtures,
      "Checked floor bearings": supports,
      "Crew passages": hall.doors.length,
      "Flight gate": hall.flight.open ? "Open" : "Shut",
      "Triangles (intact)": result.triangles,
      "Physical faces": result.contact.length / 9,
    },
  };
}

/** @param result - The complete assembly, including hidden survey parts.
 * @returns Independent SDK validation of actual optical slots, geometry,
 * contact declarations and representation ownership. */
export async function verifyMainHangarScene(
  result: Awaited<ReturnType<typeof buildMainHangarScene>>,
) {
  const geometry = result.complete.map((m, index): GeometryBatch => {
    if (!m.surfaces?.length || !m.normals) throw RangeError("Unowned hangar scene draw");
    return {
      id: parseLocalId(`hangar.${String(index)}`, "/main-hangar/geometry"),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
      ...(m.colors ? { colors: m.colors } : {}),
      mapping: m.surfaceMap
        ? { kind: "uv0", uv: m.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(["star-wars:decorated-main-hangar/v1"]);
  const data = {
    provider: hangarSceneReason,
    outputType: hangarSceneReason,
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: result.construction,
  };
  const n = budget.maxRecords;
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxBytes: n * 416,
    maxArrayItems: n,
    maxNodes: n * 24,
  });
  return validateBuiltAsset(
    { ...data, digest },
    {
      schemaVersion: 1,
      recipe: digest,
      level: result.facts.LOD,
      geometry,
    },
    budget,
  );
}

const snapshot = (
  parking: readonly ParkingOrder[],
  changes: Record<string, boolean | number> = {},
) => ({
  parking: JSON.stringify(parking, null, 2),
  lod: 0,
  cutaway: false,
  closed: false,
  spaceView: true,
  openCanopies: true,
  droids: true,
  equipment: true,
  equipmentMotion: false,
  approach: false,
  ...changes,
});
export const mainHangarSceneGallery: GalleryBuilder = {
  id: "invisible-hand-main-hangar-scene",
  name: "Invisible Hand · Main Hangar",
  category: "Levels",
  heavy: true,
  previewImage: new URL("./flight-bay.jpg", import.meta.url).href,
  description:
    "The main fighter bay, independently fitted overhead equipment, service deck and editable docked craft.",
  tags: ["Star Wars", "Invisible Hand", "main hangar", "Eta-2", "Vulture Droid", "MTT", "Levels"],
  fields: [
    {
      key: "parking",
      label: "Parking inventory",
      kind: "json",
      maxBytes: parkingWireBudget.maxBytes,
      group: "Deck",
      help: "List of {id,craft,berth,heading,scale?,livery?}. Berth is {id} or {bank,index}.",
    },
    { key: "openCanopies", label: "Open Eta-2 canopies", kind: "toggle", group: "Deck" },
    { key: "droids", label: "Static droids", kind: "toggle", group: "Deck" },
    { key: "equipment", label: "Service equipment", kind: "toggle", group: "Deck" },
    { key: "equipmentMotion", label: "Animate service equipment", kind: "toggle", group: "Deck" },
    { key: "closed", label: "Close flight shutter", kind: "toggle", group: "Access" },
    { key: "approach", label: "Add native crew corridor", kind: "toggle", group: "Access" },
    { key: "spaceView", label: "Space behind mouth", kind: "toggle", group: "Inspection" },
    { key: "cutaway", label: "Survey cutaway", kind: "toggle", group: "Inspection" },
    {
      key: "lod",
      label: "Detail level",
      kind: "range",
      min: 0,
      max: 2,
      step: 1,
      group: "Inspection",
    },
  ],
  presets: [
    {
      name: "Episode III · Parked craft",
      description: "Two Eta-2 variants and an MTT, with the floor kept clear around the bays.",
      values: snapshot(storyParking),
    },
    {
      name: "Battle Over Coruscant · Hangar",
      description: "Alternate deck dressing with a bronze Vulture Droid and closed canopies.",
      values: snapshot(mapParking, { openCanopies: false }),
    },
    {
      name: "Shut-down survey",
      description: "No craft, actual closed flight shutter, visible native crew approach.",
      values: snapshot([], {
        closed: true,
        spaceView: false,
        droids: false,
        cutaway: true,
        lod: 1,
        approach: true,
      }),
    },
  ],
  async build(data, project = levelView) {
    const {
      parking,
      lod,
      cutaway,
      closed,
      spaceView,
      openCanopies,
      droids,
      equipment,
      equipmentMotion = false,
      approach,
    } = data;
    if (
      typeof parking !== "string" ||
      (lod !== 0 && lod !== 1 && lod !== 2) ||
      typeof cutaway !== "boolean" ||
      typeof closed !== "boolean" ||
      typeof spaceView !== "boolean" ||
      typeof openCanopies !== "boolean" ||
      typeof droids !== "boolean" ||
      typeof equipment !== "boolean" ||
      typeof equipmentMotion !== "boolean" ||
      typeof approach !== "boolean"
    )
      throw RangeError("Invalid hangar gallery controls");
    const result = await buildMainHangarScene(lod, {
      parking: decodeParking(parking),
      hangar: { cutaway, flightClosed: closed, spaceView },
      openCanopies,
      droids,
      equipment,
      equipmentMotion,
      approach,
    });
    const { width, height, depth, lamp, gain } = mainHangarDefaults;
    return project(
      {
        ...result,
        stage: interiorStage({
          width,
          height,
          depth,
          cutaway,
          heading: Math.PI,
          tint: lamp,
          glow: gain,
          camera: [
            0.39 * width,
            0.43 * height,
            0.37 * depth,
            -0.22 * width,
            0.29 * height,
            -0.14 * depth,
            1.04,
          ],
        }),
      },
      result,
    );
  },
};

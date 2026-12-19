import {
  checkedGalleryValues,
  GallerySurfaceMapBudget,
  applyPose,
  type GalleryCameraLocation,
  type GalleryStage,
  type GalleryBuilder,
  type GalleryField,
  type GalleryMesh,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { LevelOccurrence } from "../../shared/assembly";
import { metres } from "../../../spacecraft/ships/cruiser/mesh";
import previous from "../../../spacecraft/ships/venator/gallery";
import {
  pairedBridgeMount,
  sideHangarMount,
  venatorMounts,
  type VenatorMount,
} from "../../../spacecraft/ships/venator/mounts";
import {
  decodeVenatorRefitParameters,
  refitDefaults,
  refitRanges,
  venatorRefitDesign,
  type VenatorRefitParameters,
} from "../../../spacecraft/ships/venator/refit";
import type { VenatorRoom } from "./fracture";
import { installRoom } from "./placement";
import { flightDeckDoors } from "./shutters";
import { sideBayDoors } from "./side-doors";
import { buildVenatorInspectionHull } from "./hull";
import { bridgeFrames } from "../replacement-bridge/cameras";
import { flightStudy } from "../study";

export { installRoom };
export type { ShipInstallFrame } from "./placement";

const additions = {
  frameDensity: 0,
  destructible: false,
  includeInteriors: refitDefaults.includeInteriors,
  keelMarkings: refitDefaults.keelMarkings,
  ventralRecess: refitDefaults.ventralRecess,
  doorRibs: refitDefaults.doorRibs,
} as const;

const refitFields: readonly GalleryField[] = [
  ...previous.fields.map((field) =>
    field.key === "bayOpening"
      ? {
          ...field,
          label: "Initial hangar opening",
          help: "Initial position of the main shutters. Operate them live under Main hangar doors.",
        }
      : field,
  ),
  {
    kind: "range",
    key: "ventralRecess",
    label: "Ventral receiver depth",
    group: "Hull",
    unit: "m",
    ...refitRanges.ventralRecess,
  },
  {
    kind: "toggle",
    key: "keelMarkings",
    label: "Ventral insignia",
    group: "Exterior",
  },
  {
    kind: "range",
    key: "doorRibs",
    label: "Dorsal door ribs",
    group: "Hull",
    ...refitRanges.doorRibs,
  },
  {
    kind: "toggle",
    key: "includeInteriors",
    label: "Generate interiors",
    help: "Add the dorsal main hangar and both surveyed command bridges at Near/Mid detail. Both side hangars are already installed on every ship.",
    group: "Interiors",
  },
];

const damageFields: readonly GalleryField[] = [
  ...refitFields,
  {
    kind: "toggle",
    key: "destructible",
    label: "Destructible",
    help: "Prepare this model for the flight sandbox. Leave off for ordinary inspection.",
    group: "Simulation",
  },
];

const fields: readonly GalleryField[] = [
  ...damageFields,
  {
    kind: "range",
    key: "frameDensity",
    label: "Structural frame density",
    help: "Internal ribs, decks and service runs revealed by hull damage. Zero omits all stock. Independent of mounted rooms.",
    group: "Interiors",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
  },
];

const budget = {
  triangles: [300000, 180000, 50000],
  bytes: [32 * 1024 * 1024, 24 * 1024 * 1024, 8 * 1024 * 1024],
  draws: [720, 540, 200],
} as const;

function residentSize(draws: readonly GalleryMesh[], lod: 0 | 1 | 2) {
  const atlas = new GallerySurfaceMapBudget();
  let triangles = 0,
    bytes = 0;
  for (const m of draws) {
    triangles += m.indices.length / 3;
    bytes +=
      m.positions.byteLength +
      m.indices.byteLength +
      (m.normals?.byteLength ?? 0) +
      (m.colors?.byteLength ?? 0) +
      (m.flow?.byteLength ?? 0) +
      atlas.bytes(m.surfaceMap, m.positions.length / 3);
  }
  if (
    triangles > budget.triangles[lod] ||
    bytes > budget.bytes[lod] ||
    draws.length > budget.draws[lod]
  )
    throw Error("Venator inspection resident budget exceeded; choose a coarser detail");
  return { triangles, bytes };
}
/** Install the same local room and eye frame in ship metres.
 * @param id - Stable prefix shared by occurrence parts and the camera selector.
 * @param room - Independently built room with geometry in its local metre frame.
 * @param mount - Envelope-compatible room placement on the carrier hull.
 * @param stage - Standalone room's already authored inspection viewpoint.
 * @param label - Destination name in the Models selector.
 * @param description - Explains the location and viewing direction.
 * @returns Mounted geometry and optional, geometry-owned inspection location. */
function installed(
  id: VenatorRoom,
  room: Pick<LevelOccurrence, "meshes" | "construction">,
  mount: VenatorMount,
  stage: Pick<GalleryStage, "camera">,
  label: string,
  description: string,
) {
  const angle = (mount.yaw * Math.PI) / 360;
  const pose = {
    position: mount.position,
    rotation: [0, Math.sin(angle), 0, Math.cos(angle)] as const,
  };
  const meshes = installRoom(room.meshes, id, { localScale: mount.scale, pose }).map((draw) => {
    // The standalone study may carry one local floor mirror. A full flight
    // asset shares neither that camera nor its single plane, so it only keeps
    // the authored PBR finish. No texture reflects from ship-space y=0.
    if (!("planarReflection" in draw)) return draw;
    const solid = { ...draw };
    Reflect.deleteProperty(solid, "planarReflection");
    return solid;
  });
  // Apply local scaling before rotating the eye and target, as for room vertices.
  const point = ([x, y, z]: Vec3) =>
    applyPose([x * mount.scale[0], y * mount.scale[1], z * mount.scale[2]], pose);
  const witness = meshes
    .flatMap((mesh) => mesh.surfaces ?? [])
    .find((range) => range.indexCount >= 3);
  const c = stage.camera;
  const camera: GalleryCameraLocation | undefined =
    c && witness
      ? {
          id,
          label,
          description,
          eye: point([c[0], c[1], c[2]]),
          target: point([c[3], c[4], c[5]]),
          fov: c[6],
          owners: [witness.part],
        }
      : undefined;
  // Borrow the role table during assembly only; do not retain room colliders
  // on a gallery model. This camera is not a gameplay spawn or teleport.
  // This oblique exterior approach shares the occurrence frame: changing
  // ship length or beam never leaves the camera pointed at the old location.
  const side = id === "aftbay" ? "Starboard" : id === "portAftbay" ? "Port" : undefined;
  const approach: GalleryCameraLocation | undefined =
    side && witness
      ? {
          id: id + "-approach",
          label: side + " hangar approach",
          description:
            "Outside the waist below the command island, looking through the side entrance.",
          eye: point([-30, 21, 100]),
          target: point([0, 7, 27]),
          fov: 0.94,
          owners: [witness.part],
        }
      : undefined;
  const flank: GalleryCameraLocation | undefined =
    approach && side
      ? {
          ...approach,
          id: id + "-context",
          label: side + " hangar · hull context",
          description:
            "The side entrance sits below the twin towers between the forward shoulder and the flared aft wing.",
          eye: point([-145, 128, 337]),
          target: point([-18, 19, 0]),
          fov: 0.97,
        }
      : undefined;
  return { id, meshes, parts: room.construction.parts, camera, approach, flank, point };
}

/** @param input - Validated Models assignments, also accepted as sparse overrides.
 * @returns The actual refit hull and its two permanent depth-placed side hangars, plus optional deck
 * modules. The separately walkable level is not the exterior draw packet. */
export async function buildVenatorInspection(input: GalleryValues = {}) {
  const first = previous.presets[0];
  if (!first) throw Error("Missing default Venator");
  const values = checkedGalleryValues({ fields }, { ...first.values, ...additions, ...input });
  // This switch belongs to the composite Models builder, not the pinned
  // exterior recipe or the historical World provider's accepted inputs.
  const { seed, lod: name, destructible, frameDensity, ...parameters } = values;
  const lod = name === "near" ? 0 : name === "mid" ? 1 : 2;
  const requested = decodeVenatorRefitParameters({ ...parameters, design: venatorRefitDesign });
  const enabled = requested.includeInteriors && lod !== 2;
  const adjusted = {
    ...requested,
    includeInteriors: enabled,
    reserveSideHangar: true,
    reservePortHangar: true,
    pairedBridge: enabled,
  };
  const exterior = await buildVenatorInspectionHull(lod, adjusted, Number(seed));

  const rooms = await buildInteriors(lod, adjusted, enabled);
  const sideDoors = ([1, -1] as const).map((side) => sideBayDoors(adjusted, lod, side));
  const dorsal = flightDeckDoors(adjusted);
  const meshes = [
    ...exterior.meshes,
    ...rooms.flatMap((room) => room.meshes),
    ...sideDoors.flatMap(({ meshes }) => meshes),
  ];
  // Ribs belong to the original model, never a patch spawned by an impact.
  // Keep draw order identical to the worker's temporary destructible rebuild.
  const frame = frameDensity
    ? (await import("./framing")).frameVenator(
        adjusted,
        lod,
        Number(frameDensity),
        destructible === true,
      )
    : undefined;
  if (frame) meshes.push(...frame.meshes);
  const { triangles, bytes } = residentSize(meshes, lod);
  const fracture = destructible
    ? (await import("./fracture")).venatorFracture(adjusted, meshes, rooms, frame?.members)
    : undefined;
  return {
    ...exterior,
    mechanisms: {
      ...dorsal,
      controls: [...dorsal.controls, ...sideDoors.map(({ control }) => control)],
    },
    ...(fracture && { fracture }),
    presentation: "space" as const,
    cameraLocations: rooms.flatMap((room) => {
      const { camera, approach, flank } = room;
      const views = [camera, approach, flank].filter((c): c is GalleryCameraLocation => !!c);
      if (camera && (room.id === "bridgeDeck" || room.id === "portBridgeDeck")) {
        views.push({
          ...camera,
          id: room.id + "-bow",
          label: camera.label + " · bow view",
          description: "At the centre pane, looking over the ship's foredeck and out into space.",
          // From the back of the bridge a ray to the bow drops below the sill.
          // Move forward to the viewing ledge so the actual centre pane clears it.
          eye: room.point([0.03, 1.92, -3.08]),
          target: metres(adjusted, [0, 30, 452]),
          fov: 0.91,
        });
        if (room.id === "bridgeDeck") {
          views.push({
            ...camera,
            id: "bridgeDeck-exterior",
            label: "Twin command towers · exterior",
            description: "Outside the command island, facing the twin fitted panoramic visors.",
            // Align just above the glazing from the foredeck side. Far below
            // the sills the observer sees only the pods' opaque undersides.
            eye: metres(adjusted, [47, 44 + (122 * adjusted.bridgeHeight) / 100, -49]),
            target: metres(adjusted, [0, 44 + (115 * adjusted.bridgeHeight) / 100, -156]),
            fov: 0.62,
          });
        }
      }
      return views;
    }),
    meshes,
    facts: {
      ...exterior.facts,
      ...(frame && {
        "Frame triangles": frame.meshes.reduce((n, m) => n + m.indices.length / 3, 0),
      }),
      ...(fracture && { "Fracture components": fracture.components.length }),
      Triangles: triangles,
      Draws: meshes.length,
      "Resident bytes": bytes,
      "Mounted rooms": rooms.length,
      "Starboard hangar": "Installed in side waist",
      "Port hangar": "Installed in side waist",
      "Command bridges": enabled ? "Port + starboard, in upper pods" : "Closed exterior shells",
      Interiors: enabled
        ? "Mounted"
        : requested.includeInteriors
          ? "Side hangars only at far LOD"
          : "Side hangars only",
    },
  };
}

async function buildInteriors(lod: 0 | 1 | 2, parameters: VenatorRefitParameters, decks: boolean) {
  const mounts = venatorMounts(parameters);
  // Build once, then mount at both machined openings with opposite proper
  // rotations. At Far, the full working floor and crew bulkhead still exist.
  const { buildVenatorAftHangar, buildVenatorMainHangar } = await import("../hangars");
  const aft = await buildVenatorAftHangar(lod);
  const bay = installed(
    "aftbay",
    aft,
    mounts.aft,
    flightStudy(aft.plan),
    "Starboard hangar · inside",
    "On the landing deck below the command island, looking out through the starboard waist.",
  );
  const portBay = installed(
    "portAftbay",
    aft,
    sideHangarMount(parameters, -1),
    flightStudy(aft.plan),
    "Port hangar · inside",
    "On the landing deck below the command island, looking out through the port waist.",
  );
  if (!decks || lod === 2) return [bay, portBay];
  const { buildVenatorReplacementBridge } = await import("../replacement-bridge");
  // Generate one procedural room at the requested detail and mount it twice.
  // Immutable material and index buffers are shared; transformed positions,
  // normals, picks and fracture support are separate for each physical pod.
  const [main, bridge] = await Promise.all([
    buildVenatorMainHangar(lod, { shutters: false }),
    buildVenatorReplacementBridge({ lod }, true),
  ]);
  return [
    installed(
      "forebay",
      main,
      mounts.main,
      flightStudy(main.plan),
      "Main hangar",
      "Inside the dorsal flight deck, looking ahead along the flight lane.",
    ),
    bay,
    portBay,
    installed(
      "bridgeDeck",
      bridge,
      pairedBridgeMount(parameters, 1),
      { camera: bridgeFrames["forward-glazing"] },
      "Starboard bridge",
      "Inside the upper starboard command pod, looking forward across the recessed stations.",
    ),
    installed(
      "portBridgeDeck",
      bridge,
      pairedBridgeMount(parameters, -1),
      { camera: bridgeFrames["forward-glazing"] },
      "Port bridge",
      "Inside the upper port command pod, looking forward across the recessed stations.",
    ),
  ];
}

export const venatorInspectionCard: GalleryBuilder = {
  ...previous,
  description:
    "Inspect both permanent side hangars below the command island. The dorsal flight deck and both upper bridge interiors are optional.",
  fields,
  previewImage: new URL("../../../spacecraft/ships/venator/refit-flight.jpg", import.meta.url).href,
  previousSettings: [
    { fields: previous.fields, additions },
    {
      fields: refitFields,
      additions: { destructible: false, frameDensity: 0 },
    },
    { fields: damageFields, additions: { frameDensity: 0 } },
    // A retired toggle is accepted only on import of a complete older
    // settings file. It is not a hidden control or a live build input.
    {
      fields: [...fields, { kind: "toggle", key: "compartments", label: "Basic compartments" }],
      additions: {},
      retired: ["compartments"],
    },
  ],
  presets: [
    ...previous.presets.map((preset, index) => ({
      ...preset,
      ...(index === 2 && {
        description:
          "Fully retract the dorsal doors on a cobalt hull and inspect the installed flight decks.",
      }),
      values: { ...preset.values, ...additions, includeInteriors: index === 2 },
    })),
    {
      name: "Republic flight deck",
      description: "Mid-travel red shutters reveal the long fitted forebay.",
      values: {
        ...previous.presets[0]?.values,
        ...additions,
        bayOpening: 72,
        includeInteriors: true,
      },
    },
  ],
  build: buildVenatorInspection,
};

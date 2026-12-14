import {
  checkedGalleryValues,
  GallerySurfaceMapBudget,
  type GalleryBuilder,
  type GalleryField,
  type GalleryMesh,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import type { LevelOccurrence } from "../../shared/assembly";
import previous from "../../../spacecraft/ships/venator/gallery";
import { venatorMounts, type VenatorMount } from "../../../spacecraft/ships/venator/mounts";
import {
  decodeVenatorRefitParameters,
  refitDefaults,
  refitRanges,
  venatorRefitDesign,
} from "../../../spacecraft/ships/venator/refit";
import type { VenatorRoom } from "./fracture";
import { installRoom } from "./placement";
import { flightDeckDoors } from "./shutters";
import { buildVenatorInspectionHull } from "./hull";

export { installRoom };
export type { ShipInstallFrame } from "./placement";

const additions = {
  frameDensity: 0,
  compartments: true,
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
    help: "Install the main hangar, aft hangar and command bridge in their hull openings. Far detail uses the plain exterior.",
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

const framedFields: readonly GalleryField[] = [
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

const fields: readonly GalleryField[] = [
  ...framedFields,
  {
    kind: "toggle",
    key: "compartments",
    label: "Basic compartments",
    help: "Build service decks, corridors and storage inside the hull only when damage is enabled. Independent of fitted hangars and bridge.",
    group: "Interiors",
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
function installed(id: VenatorRoom, room: LevelOccurrence, mount: VenatorMount) {
  const angle = (mount.yaw * Math.PI) / 360;
  const meshes = installRoom(room.meshes, id, {
    localScale: mount.scale,
    pose: {
      position: mount.position,
      rotation: [0, Math.sin(angle), 0, Math.cos(angle)],
    },
  });
  // Borrow the already built role table during assembly only. Neither the
  // room construction nor its colliders are stored on the gallery model.
  return { id, meshes, parts: room.construction.parts };
}
/** @param input - Validated Models assignments, also accepted as sparse overrides.
 * @returns The actual production refit hull plus opt-in, depth-placed gallery
 * draws. The separately walkable level is not the exterior draw packet. */
export async function buildVenatorInspection(input: GalleryValues = {}) {
  const first = previous.presets[0];
  if (!first) throw Error("Missing default Venator");
  const values = checkedGalleryValues({ fields }, { ...first.values, ...additions, ...input });
  // This switch belongs to the composite Models builder, not the pinned
  // exterior recipe or the historical World provider's accepted inputs.
  const { seed, lod: name, destructible, frameDensity, compartments, ...parameters } = values;
  const lod = name === "near" ? 0 : name === "mid" ? 1 : 2;
  const requested = decodeVenatorRefitParameters({ ...parameters, design: venatorRefitDesign });
  const enabled = requested.includeInteriors && lod !== 2;
  const adjusted = { ...requested, includeInteriors: enabled };
  const exterior = await buildVenatorInspectionHull(lod, adjusted, Number(seed));

  const rooms = enabled ? await buildInteriors(lod, venatorMounts(adjusted)) : [];
  const meshes = [...exterior.meshes, ...rooms.flatMap((room) => room.meshes)];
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
  // The worker can install these few extra draws on first activation
  // without retransmitting the intact hull. Never reorder its prefix.
  const lining =
    destructible && compartments
      ? (await import("./compartments")).buildCompartments(adjusted, lod, Boolean(frame))
      : undefined;
  if (lining) meshes.push(...lining.meshes);
  const { triangles, bytes } = residentSize(meshes, lod);
  const fracture = destructible
    ? (await import("./fracture")).venatorFracture(
        adjusted,
        meshes,
        rooms,
        frame?.members,
        lining?.members,
      )
    : undefined;
  return {
    ...exterior,
    mechanisms: flightDeckDoors(adjusted),
    ...(fracture && { fracture }),
    presentation: "space" as const,
    meshes,
    facts: {
      ...exterior.facts,
      ...(frame && {
        "Frame triangles": frame.meshes.reduce((n, m) => n + m.indices.length / 3, 0),
      }),
      ...(lining && {
        "Compartment triangles": lining.meshes.reduce((n, m) => n + m.indices.length / 3, 0),
      }),
      ...(fracture && { "Fracture components": fracture.components.length }),
      Triangles: triangles,
      Draws: meshes.length,
      "Resident bytes": bytes,
      "Mounted rooms": enabled ? 3 : 0,
      Interiors: enabled
        ? "Mounted"
        : requested.includeInteriors
          ? "Omitted at far LOD"
          : "Disabled",
    },
  };
}

async function buildInteriors(lod: 0 | 1, mounts: ReturnType<typeof venatorMounts>) {
  // Far and disabled builds neither construct nor import the architecture.
  const [{ buildVenatorMainHangar, buildVenatorAftHangar }, { buildVenatorBridge }] =
    await Promise.all([import("../hangars"), import("../bridge")]);
  const [main, aft, bridge] = await Promise.all([
    buildVenatorMainHangar(lod, { shutters: false }),
    buildVenatorAftHangar(lod),
    buildVenatorBridge(lod),
  ]);
  return [
    installed("forebay", main, mounts.main),
    installed("aftbay", aft, mounts.aft),
    installed("bridgeDeck", bridge, mounts.bridge),
  ];
}

export const venatorInspectionCard: GalleryBuilder = {
  ...previous,
  description:
    "Inspect the corrected keel, red flight shutters and optional full-size hangars and upper bridge inside the hull.",
  fields,
  previewImage: new URL("../../../spacecraft/ships/venator/refit-flight.jpg", import.meta.url).href,
  previousSettings: [
    { fields: previous.fields, additions },
    {
      fields: refitFields,
      additions: { destructible: false, frameDensity: 0, compartments: true },
    },
    { fields: damageFields, additions: { frameDensity: 0, compartments: true } },
    { fields: framedFields, additions: { compartments: true } },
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

import type {
  GalleryCameraLocation,
  GalleryMesh,
  GalleryModel,
  GalleryStage,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { key } from "../../../levels/venator/bridge/identity";
import { bridgeFrames } from "../../../levels/venator/replacement-bridge/cameras";
import type { InteriorCamera } from "../../../levels/shared/interior-stage";
import { commandBridgePoint, imperialBridgeServiceLead } from "./bridge-datum";

const classLength = 1600;
export const imperialBridgeOwner = "imperialBridge";
const path = "/imperial/command-bridge";

interface BridgeMount {
  readonly length: number;
  readonly runningLights: boolean;
}

const owner = (local: string) => imperialBridgeOwner + "." + local;

/** @param draw - A real stock batch from the one surveyed bridge builder.
 * @param scale - Uniform positive hull scale. @returns A fresh occurrence
 * with the same indices, UVs, procedural maps, glazing and surface boundaries. */
function mounted(draw: GalleryMesh, scale: number): GalleryMesh {
  if (
    !draw.normals ||
    !draw.surfaces?.length ||
    draw.positions.length % 3 !== 0 ||
    draw.positions.length !== draw.normals.length ||
    draw.skin ||
    draw.background
  )
    throw Error("The Imperial mount requires rigid, owned bridge stock");
  const positions = new Float32Array(draw.positions.length);
  const normals = new Float32Array(draw.normals.length);
  const origin = commandBridgePoint([0, 0, 0], scale);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = origin[0] - Number(draw.positions[i]) * scale;
    positions[i + 1] = origin[1] + Number(draw.positions[i + 1]) * scale;
    positions[i + 2] = origin[2] - Number(draw.positions[i + 2]) * scale;
    // Rotation only: uniform scale cannot change a unit normal.
    normals[i] = -Number(draw.normals[i]);
    normals[i + 1] = Number(draw.normals[i + 1]);
    normals[i + 2] = -Number(draw.normals[i + 2]);
  }
  return {
    ...draw,
    part: owner(draw.part),
    positions,
    normals,
    // The true glass keeps its optical/picking role in the existing ship
    // inspector. Furniture and room stock are static inspection geometry.
    ...(draw.material === key("finish.glass") ? {} : { fractureStatic: true }),
    surfaces: draw.surfaces.map((r) => ({
      ...r,
      part: owner(r.part),
      slot: parseLocalId(owner(r.slot), path),
      ...(r.sourcePart === undefined ? {} : { sourcePart: owner(r.sourcePart) }),
    })),
  };
}

/** @param model - Checked hull with the central viewport reservation already cut.
 * @param lod - Same distance tier used by that hull, never a texture tier.
 * @param options - Validated length and living-light circuit from that hull build.
 * @returns An inspection composition of that hull and exactly one reused bridge.
 * Near and Mid keep the true room; Far uses only its authored forward frontage.
 * This mount adds no World spawn, weapon functionality or gameplay navigation. */
export async function mountImperialBridge(
  model: GalleryModel,
  lod: 0 | 1 | 2,
  options: BridgeMount,
): Promise<GalleryModel> {
  const scale = options.length / classLength;
  if (!(Number.isFinite(scale) && scale >= 0.5 && scale <= 1.5))
    throw RangeError("Invalid Imperial command bridge scale");
  // The standalone bridge's mirror is a static local-plane presenter; using
  // that plane on a long composite ship is wrong. Keep the donor's PBR stock
  // (and stock variation seed) instead of relighting or painting new pixels.
  const source = await import("../../../levels/venator/replacement-bridge");
  const glow = options.runningLights ? undefined : 0;
  const room =
    lod === 2
      ? await source.buildVenatorBridgeFrontage(glow)
      : await source.buildVenatorReplacementBridge(
          { lod, deckReflection: 0, ...(glow === undefined ? {} : { glow }) },
          { serviceLeadZ: imperialBridgeServiceLead() },
        );
  const meshes = room.meshes.map((draw) => mounted(draw, scale));
  const present = meshes.flatMap((m) => m.surfaces ?? []);
  const cameraLocations = [...(model.cameraLocations ?? [])];
  const visor = present.find((r) => r.part === owner("bridge.shell.visor.centre.glass"))?.part;
  const s = ([x, y, z]: Vec3): Vec3 => [scale * x, scale * y, scale * z];
  if (!visor) throw Error("The Imperial bridge is missing its surveyed centre pane");
  cameraLocations.push(
    {
      id: "imperial-command-head",
      label: "Imperial command head",
      description: "From the bow, framing the single central bridge beneath the antenna.",
      eye: s([0, 309, -252]),
      target: s([0, 286, -456]),
      fov: 0.91,
      owners: [visor],
    },
    {
      id: "imperial-bridge-exterior",
      label: "Imperial bridge · outside",
      description: "A close diagonal view of the metal collar meeting the surveyed glazing.",
      eye: s([20, 299, -419]),
      target: s([0, 287.7, -456]),
      fov: 0.71,
      owners: [visor],
    },
  );
  /** The owner guard avoids offering the aft room or any interior-only camera
   * when the active representation has no room behind the outer glazing. */
  const camera = (
    id: string,
    label: string,
    description: string,
    frame: InteriorCamera,
    subject: string,
  ) => {
    const witness = present.find((r) => r.part.startsWith(owner(subject)))?.part;
    if (witness)
      cameraLocations.push({
        id,
        label,
        description,
        eye: commandBridgePoint([frame[0], frame[1], frame[2]], scale),
        target: commandBridgePoint([frame[3], frame[4], frame[5]], scale),
        fov: frame[6],
        owners: [witness],
      });
  };
  if (lod !== 2) {
    camera(
      "imperial-bridge",
      "Imperial bridge · inside",
      "From the raised walkway, facing the nine windows and two operator pits.",
      bridgeFrames["forward-glazing"],
      "bridge.consoles.bow.",
    );
    camera(
      "imperial-bridge-bow",
      "Imperial bridge · through the glass",
      "From beside the sill, looking out through the actual pane along the ship's forward deck.",
      [0.04, 1.82, -2.64, 0.04, -0.435, -12.2, 0.89],
      "bridge.consoles.bow.",
    );
    camera(
      "imperial-bridge-aft",
      "Imperial bridge · holotable",
      "From the back of the command room, looking across the holotable toward the aft door.",
      bridgeFrames["aft-holotable"],
      "bridge.fittings.holo.",
    );
  }
  const stage: GalleryStage = {
    profile: "orbit",
    floor: "none",
    sky: "stars",
    ...model.stage,
  };
  return {
    ...model,
    meshes: [...model.meshes, ...meshes],
    cameraLocations,
    stage,
    facts: {
      ...model.facts,
      "Imperial command bridges": 1,
      "Bridge interior": lod === 2 ? "Exterior frontage only" : "Surveyed command room",
      "Bridge triangles": room.facts.Triangles,
    },
  };
}

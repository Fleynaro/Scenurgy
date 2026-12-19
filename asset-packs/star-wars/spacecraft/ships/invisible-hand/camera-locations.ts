import type { GalleryCameraLocation, GalleryMesh, GalleryStage } from "@scenurgy/asset-sdk";
import type { HandParameters } from "./parameters";
import { handGrievousExterior, handRoomPoint, handRoomStage, handSalonExterior } from "./embedded-rooms";

/** Bind authored points to real geometry from the corresponding installed room, not
 * to a configuration flag. A different LOD may witness the same point with different owners. */
export function cameraAt(
  id: string,
  label: string,
  description: string,
  stage: GalleryStage,
  meshes: readonly GalleryMesh[],
): GalleryCameraLocation | undefined {
  const mesh = meshes.find((draw) => !draw.background && draw.indices.length >= 3);
  const witness = mesh?.surfaces?.find((range) => range.indexCount >= 3)?.part ?? mesh?.part;
  if (!witness || !stage.camera) return undefined;
  const [x, y, z, a, b, c, fov] = stage.camera;
  return { id, label, description, eye: [x, y, z], target: [a, b, c], fov, owners: [witness] };
}

type Shape = Pick<HandParameters, "length" | "beam" | "bridgeHeight">;
/** @param p - Ship proportions. @param meshes - The installed exterior envelopes.
 * @returns Exterior cameras available in either representation of the ship. */
export function handBridgeShellLocations(p: Shape, meshes: readonly GalleryMesh[]): GalleryCameraLocation[] {
  return [
    cameraAt("grievous-exterior", "Grievous: outside windows",
      "Above the forward rib, facing the mounted command bridge.", handGrievousExterior(p),
      meshes.filter((m) => m.part.startsWith("bridgeShell.grievous."))),
    cameraAt("dooku-exterior", "Dooku: outside windows",
      "Outside the upper tower, facing the fitted observation glass.", handSalonExterior(p),
      meshes.filter((m) => m.part.startsWith("bridgeShell.dooku."))),
  ].filter((location): location is GalleryCameraLocation => location !== undefined);
}
/** Ship-specific camera authoring belongs here; the workbench never knows these IDs. */
export function handBridgeLocations(
  p: Shape,
  meshes: readonly GalleryMesh[],
): GalleryCameraLocation[] {
  const parts = (room: string) => meshes.filter((m) => m.part.startsWith("interior." + room + "."));
  const grievous = parts("grievous"),
    dooku = parts("dooku"),
    pods = parts("escape");
  const aft = handRoomPoint("dooku", [1.5, 5.0, -6.4], p);
  const door = handRoomPoint("dooku", [0, 4.1, -14.1], p);
  return [
    cameraAt(
      "grievous",
      "Grievous bridge",
      "Inside the forward bridge, looking across the command deck.",
      handRoomStage("grievous", p),
      grievous,
    ),
    cameraAt(
      "grievous-bow",
      "Grievous: bow",
      "At the forward bridge glazing, looking down along the nose.",
      handRoomStage("grievous", p, true),
      grievous,
    ),
    cameraAt(
      "dooku",
      "Dooku salon",
      "Inside the upper tower, facing the observation chair and bow glazing.",
      handRoomStage("dooku", p),
      dooku,
    ),
    cameraAt(
      "dooku-bow",
      "Dooku: bow",
      "At the upper glazing, looking across the actual ship.",
      handRoomStage("dooku", p, true),
      dooku,
    ),
    cameraAt(
      "dooku-threshold",
      "Dooku: rear door",
      "Inside the upper gallery looking toward the aft doorway.",
      {
        profile: "interior",
        camera: [...aft, ...door, 0.9],
      },
      dooku,
    ),
    cameraAt(
      "escape",
      "Escape-pod gallery",
      "Inside the dorsal gallery beside the escape-pod hatches.",
      handRoomStage("escape", p),
      pods,
    ),
  ].filter((location): location is GalleryCameraLocation => location !== undefined);
}

import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { DriveVehicle } from "../drive/vehicle";

/** A bounded local spawn group, not a world generation rule. Reuse one
 * assembled shape and change only body paint for the additional cars. */
export function cityGarage(vehicle: DriveVehicle): readonly DriveVehicle[] {
  const coats: readonly GalleryMesh["color"][] = [
    [0.18, 0.42, 0.69],
    [0.71, 0.26, 0.19],
  ];
  return [
    vehicle,
    ...coats.map((color) => ({
      ...vehicle,
      model: {
        ...vehicle.model,
        meshes: vehicle.model.meshes.map((mesh) =>
          mesh.material.endsWith("finish-body") ? { ...mesh, color } : mesh,
        ),
      },
    })),
  ];
}

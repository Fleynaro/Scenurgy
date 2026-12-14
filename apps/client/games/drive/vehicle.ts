import {
  checkedGalleryValues,
  type GalleryGeometryQuality,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { performer, type Performer } from "../performer";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { vehicleChassis, type SeatPort, type VehicleChassis } from "@scenurgy/vehicles-pack/motion";
import { bindMechanisms } from "../../gallery/interactions/partition";

/** Fully built worker payload. No callbacks, Babylon objects or live controls. */
export interface DriveVehicle {
  readonly model: GalleryModel;
  readonly rig: VehicleChassis;
  readonly crew: readonly { readonly seat: SeatPort; readonly actor: Performer }[];
}

/** @param values - Exact registered card assignment. @param geometryQuality -
 * Device budget, separate from camera LOD. @param passengers - Requested companions
 * (0..3), clipped to real ports. @returns Data for one player vehicle.
 * Model inspection may intentionally hide the cabin; driving loads that cabin
 * locally at least at Mid, without changing the saved inspection parameters.
 * Flight fracture stock is not needed to collide with world objects. */
export async function buildDriveVehicle(
  values: GalleryValues,
  geometryQuality: GalleryGeometryQuality,
  passengers: number = geometryQuality === "high" || geometryQuality === "ultra" ? 3 : 1,
): Promise<DriveVehicle> {
  if (!Number.isInteger(passengers) || passengers < 0 || passengers > 3)
    throw RangeError("Invalid passenger count");
  const card = gallery.find((item) => item.id === "modern-car");
  if (!card?.buildGeometry) throw Error("Missing drive provider");
  const parameters = checkedGalleryValues(card, values);
  const assignment = {
    ...parameters,
    cabinDetails: true,
    destructible: false,
    lod: parameters.lod === "near" ? "near" : "mid",
  };
  const source = await card.buildGeometry(assignment, { geometryQuality });
  const rig = vehicleChassis(source);
  if (
    !source.mechanisms ||
    !rig ||
    rig.wheels.length !== 4 ||
    !rig.seats.some((seat) => seat.steering)
  )
    throw Error("Vehicle has no usable driving position");
  // Partition the ephemeral mount by the channels this game will consume.
  // Closed doors and dormant lamps keep their surfaces, materials and exact
  // part ranges but need no extra transform draws or per-frame hinge solve.
  // Never remove controls from the provider or mutate the user's Models build.
  const model = bindMechanisms({
    meshes: source.meshes,
    mechanisms: {
      schemaVersion: 1,
      controls: source.mechanisms.controls.filter((control) => "drive" in control),
    },
    ...(source.motionParents && { motionParents: source.motionParents }),
  });
  const driver = await performer(true, geometryQuality === "eco" ? 2 : 1);
  const places = rig.seats.filter((seat) => !seat.steering).slice(0, passengers);
  const crew = rig.seats.filter((seat) => seat.steering).map((seat) => ({ seat, actor: driver }));
  if (places.length) {
    const actor = await performer(false, 2);
    for (const seat of places) crew.push({ seat, actor });
  }
  return { model, rig, crew };
}

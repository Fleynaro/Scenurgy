import {
  checkedGalleryValues,
  type GalleryGeometryQuality,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { performer, type Performer } from "../performer";
import { resolveRoadCard } from "./providers";
import {
  centerRoadVehicle,
  vehicleChassis,
  type SeatPort,
  type VehicleChassis,
} from "@scenurgy/vehicles-pack/motion";
import { bindMechanisms } from "../../gallery/interactions/partition";
import {
  defaultRoadModel,
  driveConfigurationError,
  roadModels,
  supportsDrive,
  type RoadModel,
} from "../drive-catalog";

/** Fully built worker payload. No callbacks, Babylon objects or live controls. */
export interface DriveVehicle {
  readonly model: GalleryModel;
  readonly rig: VehicleChassis;
  readonly boardingDoor?: string;
  readonly crew: readonly { readonly seat: SeatPort; readonly actor: Performer }[];
}

/** Bike installations have a handlebar rather than a steering wheel. */
export function isDriverSeat(seat: SeatPort): boolean {
  return !!(seat.steering || seat.straddle?.handlebar);
}

/** @param values - Exact registered card assignment. @param geometryQuality -
 * Device budget, separate from camera LOD. @param passengers - Requested companions
 * (0..3), clipped to real ports. @param model - Exact installed road product.
 * @returns Data for one player vehicle.
 * Model inspection may intentionally hide the cabin; driving loads that cabin
 * locally at least at Mid, without changing the saved inspection parameters.
 * Flight fracture stock is not needed to collide with world objects. */
export async function buildDriveVehicle(
  values: GalleryValues,
  geometryQuality: GalleryGeometryQuality,
  passengers: number | undefined = undefined,
  model: RoadModel = defaultRoadModel,
  boarding = false,
): Promise<DriveVehicle> {
  if (!supportsDrive(model)) throw RangeError("Invalid driving vehicle");
  const stock = roadModels[model];
  const count =
    passengers ??
    Math.min(stock.passengers, geometryQuality === "high" || geometryQuality === "ultra" ? 3 : 1);
  if (!Number.isInteger(count) || count < 0 || count > stock.passengers)
    throw RangeError("Invalid passenger count");
  const card = resolveRoadCard(model);
  if (!card.buildGeometry) throw Error("Missing drive provider");
  const parameters = checkedGalleryValues(card, values);
  const limitation = driveConfigurationError(model, parameters);
  if (limitation) throw Error(limitation);
  // An installed motorcycle may need different grips for a safe reach, but
  // the eligibility and fit still belong to its own provider. Do not write
  // these disposable parameters back into the Models draft.
  const ridden =
    model === "vehicles/motorcycle"
      ? (await import("@scenurgy/vehicles-pack/motorcycles/layout")).fitDriveMotorcycle(parameters)
      : {};
  const assignment = {
    ...parameters,
    ...(Object.hasOwn(parameters, "cabinDetails") && { cabinDetails: true }),
    ...(Object.hasOwn(parameters, "destructible") && { destructible: false }),
    ...ridden,
    ...(model === "vehicles/passenger-bus" && { doorOpen: 0 }),
    lod: parameters.lod === "near" ? "near" : "mid",
  };
  const source = centerRoadVehicle(await card.buildGeometry(assignment, { geometryQuality }));
  const rig = vehicleChassis(source);
  const seat = rig?.seats.find(isDriverSeat);
  if (!source.mechanisms || !rig || !seat) throw Error("Vehicle has no usable driving position");
  // Partition the ephemeral mount by the channels this game will consume.
  // Closed doors and dormant lamps keep their surfaces, materials and exact
  // part ranges but need no extra transform draws or per-frame hinge solve.
  // Never remove controls from the provider or mutate the user's Models build.
  // The seat owns the entry port. Names such as “left” are not a
  // coordinate convention: imported meshes may use either handedness.
  const boardingDoor = boarding ? seat.entryDoor : rig.passage?.door;
  if (
    boarding &&
    !source.mechanisms.controls.some(
      (control) =>
        control.id === boardingDoor &&
        control.outputs.some((out) => out.kind === "hinge" && out.pivot[0] * seat.support[0] > 0),
    )
  )
    throw Error("The city garage requires an installed driver-side door.");
  const linked = new Set(source.motionParents?.flatMap(({ part, parent }) => [part, parent]));
  const drawing = bindMechanisms({
    meshes: source.meshes,
    mechanisms: {
      schemaVersion: 1,
      controls: source.mechanisms.controls.filter(
        (control) =>
          "drive" in control ||
          control.id === boardingDoor ||
          control.outputs.some(({ part }) => linked.has(part)),
      ),
    },
    ...(source.motionParents && { motionParents: source.motionParents }),
  });
  const driver = await performer(true, geometryQuality === "eco" ? 2 : 1);
  const places = rig.seats.filter((seat) => !isDriverSeat(seat)).slice(0, count);
  const crew = [{ seat, actor: driver }];
  if (places.length) {
    const actor = await performer(false, 2);
    for (const seat of places) crew.push({ seat, actor });
  }
  return { model: drawing, rig, crew, ...(boardingDoor && { boardingDoor }) };
}

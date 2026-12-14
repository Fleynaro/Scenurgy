import type { AssetConstruction, GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { galleryArticulation, type GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import {
  MECHANISM_TICKS_PER_SECOND,
  validateMechanismManifest,
  type MechanismManifest,
} from "@scenurgy/asset-sdk/mechanisms";
import type { LiftPlan } from "./plan";

/** Fit a single car to the shaft without crossing open thresholds.
 * The old parked inspection is still available, but an open boarding
 * threshold cannot claim safe travel. Landings and all their geometry
 * remain stationary; the actual built cabin and its fittings translate. */
export function councilLiftMotion(
  plan: LiftPlan,
  meshes: readonly GalleryMesh[],
): MechanismManifest | undefined {
  if (plan.c.openParked) return;
  const owners = new Set(
    meshes.flatMap((mesh) => mesh.surfaces?.map(({ part }) => part) ?? [mesh.part]),
  );
  const cabin = [...owners]
    .filter((part) => part === "hall.cabin" || part.startsWith("hall.cabin."))
    .sort();
  if (!cabin.length) return;
  const manifest: MechanismManifest = {
    schemaVersion: 1,
    controls: [
      {
        id: "travel",
        label: "Council lift",
        initial: plan.c.landing - 1,
        // 6 m/s display speed; bounded 7–40 metre rises use the same dock frames.
        durationTicks: Math.round(plan.c.rise * 10),
        stops: [
          { id: "lower", label: "Lower landing", value: 0 },
          { id: "upper", label: "Upper landing", value: 1 },
        ],
        outputs: cabin.map((part) => ({ part, kind: "translate", delta: [0, plan.c.rise, 0] })),
      },
    ],
  };
  validateMechanismManifest(manifest, owners);
  return manifest;
}

/** A stationary docked cabin can safely operate only the paired lobby and
 * cabin aperture on that stop. The opposite landing is never addressable,
 * and the same owner cannot be operated during a moving-cabin preview. */
export function councilDoorMotion(
  plan: LiftPlan,
  stop: LiftPlan["stops"][number],
  room: GalleryModel & { readonly construction: AssetConstruction },
): MechanismManifest | undefined {
  if (!stop.parked || stop.closed) return undefined;
  const motions: GalleryJoint["motions"][number][] = [];
  const travel = plan.c.doorWidth / 2;
  for (const s of [-1, 1]) {
    const leaf = s < 0 ? "left" : "right";
    // Lobby and car leaves face each other. Both share the same centre
    // slot, but local left and right run along opposite global directions.
    motions.push(
      {
        root: "hall." + stop.id + ".threshold.leaves." + leaf,
        kind: "translate",
        delta: [s * stop.side * travel, 0, 0],
      },
      {
        root: "hall.cabin." + stop.id + ".leaves." + leaf,
        kind: "translate",
        delta: [-s * stop.side * travel, 0, 0],
      },
    );
  }
  const articulation = galleryArticulation([
    {
      id: "docked-doors",
      path: [stop.id],
      label: "Docked doors",
      initial: 1,
      durationTicks: MECHANISM_TICKS_PER_SECOND,
      motions,
    },
  ]);
  articulation.capture(room.construction);
  return articulation.publish(room).mechanisms;
}

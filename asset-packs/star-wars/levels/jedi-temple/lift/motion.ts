import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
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
          { id: "lower", label: "Lower lobby", value: 0 },
          { id: "upper", label: "Council gallery", value: 1 },
        ],
        outputs: cabin.map((part) => ({ part, kind: "translate", delta: [0, plan.c.rise, 0] })),
      },
    ],
  };
  validateMechanismManifest(manifest, owners);
  return manifest;
}

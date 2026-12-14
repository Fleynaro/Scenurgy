import type { AssetConstruction, GalleryModel } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismControl, MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import { radians } from "./sheet-metal";

type Motion = (
  | { readonly kind: "hinge"; readonly pivot: Vec3; readonly axis: Vec3; readonly radians: number }
  | { readonly kind: "translate"; readonly delta: Vec3 }
) & { readonly root: string };

interface Joint {
  readonly id: string;
  readonly label: string;
  /** Normalized initial position already emitted by the shape provider. */
  readonly initial: number;
  /** Full range ticks. The same authored motion can move several roots. */
  readonly durationTicks: number;
  readonly motions: readonly Motion[];
}

/** Reuse the installed geometry's construction ancestry. Named occurrences
 * need not share a string prefix; a fixed rim named "canopy.rim" is not a
 * child of the moving glazing if its actual parent is the hull. A coarse
 * representation may omit smaller children but never invent surfaces. */
export function galleryArticulation(joints: readonly Joint[]) {
  let stock: AssetConstruction | undefined;
  return {
    capture(construction: AssetConstruction) {
      stock = construction;
    },
    publish(model: GalleryModel): GalleryModel {
      if (!joints.length) return model;
      if (!stock) throw Error("No checked construction for ship articulation");
      const parents = new Map<string, string | undefined>(
        stock.parts.map((part) => [part.id, part.parent]),
      );
      const owners = new Set(
        model.meshes.flatMap((m) => m.surfaces?.map(({ part }) => part) ?? [m.part]),
      );
      const controls: MechanismControl[] = [...(model.mechanisms?.controls ?? [])];
      for (const joint of joints) {
        const outputs: MechanismOutput[] = [];
        const roots = new Map(joint.motions.map(({ root, ...motion }) => [root, motion]));
        for (const part of owners)
          for (let at: string | undefined = part; at !== undefined; at = parents.get(at)) {
            const motion = roots.get(at);
            if (!motion) continue;
            outputs.push({ ...motion, part });
            break;
          }
        if (outputs.length)
          controls.push({
            id: joint.id,
            label: joint.label,
            initial: joint.initial,
            durationTicks: joint.durationTicks,
            outputs: outputs.sort((a, b) => a.part.localeCompare(b.part)),
          });
      }
      if (!controls.length) return model;
      const mechanisms = { schemaVersion: 1, controls } as const;
      validateMechanismManifest(mechanisms, owners);
      return { ...model, mechanisms };
    },
  };
}

/** Share the same normalized initial/full-angle mapping as the geometry
 * writer while preserving its own handed axis, pivot and max travel. */
export function boardCanopy(
  root: string,
  label: string,
  pivot: Vec3,
  axis: Vec3,
  degrees: number,
  maximum: number,
  direction = 1,
  id = "canopy",
): Joint {
  return {
    id,
    label,
    initial: degrees / maximum,
    durationTicks: 52,
    motions: [{ root, kind: "hinge", pivot, axis, radians: radians(direction * maximum) }],
  };
}

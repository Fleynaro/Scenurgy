import type { AssetConstruction } from "./construction";
import type { GalleryModel } from "./gallery";
import { validateMechanismManifest } from "./mechanisms";
import type { MechanismControl, MechanismOutput } from "./mechanisms";

type OwnedMotion<T = MechanismOutput> = T extends MechanismOutput
  ? Omit<T, "part"> & { readonly root: string }
  : never;

export interface GalleryJoint {
  readonly path?: readonly string[];
  /** Intentionally fixed children, even below the moving part in construction. */
  readonly fixed?: readonly string[];
  readonly id: string;
  readonly label: string;
  /** Normalized initial position already emitted by the shape provider. */
  readonly initial: number;
  /** Full range ticks. The same authored motion can move several roots. */
  readonly durationTicks: number;
  /** Stable physical detents, including the pose already present in geometry.
   * The generic runtime validates IDs, order, range and initial membership. */
  readonly stops?: NonNullable<MechanismControl["stops"]>;
  readonly motions: readonly OwnedMotion[];
}

/** Reuse the installed geometry's construction ancestry. Named occurrences
 * need not share a string prefix; a fixed rim named "canopy.rim" is not a
 * child of the moving glazing if its actual parent is the hull. A coarse
 * representation may omit smaller children but never invent surfaces. */
export function galleryArticulation(joints: readonly GalleryJoint[]) {
  let stock: AssetConstruction | undefined;
  return {
    capture(construction: AssetConstruction) {
      stock = construction;
    },
    publish(model: GalleryModel): GalleryModel {
      if (!joints.length) return model;
      if (!stock) throw Error("No checked construction for model articulation");
      const parents = new Map<string, string | undefined>(
        stock.parts.map((part) => [part.id, part.parent]),
      );
      const owners = new Set(
        model.meshes.flatMap((m) => m.surfaces?.map(({ part }) => part) ?? [m.part]),
      );
      const controls: MechanismControl[] = [...(model.mechanisms?.controls ?? [])];
      for (const joint of joints) {
        const outputs: MechanismOutput[] = [];
        const roots = new Map<string, MechanismOutput[]>();
        for (const { root, ...motion } of joint.motions) {
          const chain = roots.get(root) ?? [];
          chain.push({ ...motion, part: root });
          roots.set(root, chain);
        }
        const fixed = new Set(joint.fixed);
        for (const part of owners)
          for (let at: string | undefined = part; at !== undefined; at = parents.get(at)) {
            if (fixed.has(at)) break;
            const chain = roots.get(at);
            if (!chain) continue;
            for (const motion of chain) outputs.push({ ...motion, part });
            break;
          }
        if (outputs.length)
          controls.push({
            id: joint.id,
            ...(joint.path && { path: joint.path }),
            label: joint.label,
            initial: joint.initial,
            durationTicks: joint.durationTicks,
            ...(joint.stops && { stops: joint.stops }),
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

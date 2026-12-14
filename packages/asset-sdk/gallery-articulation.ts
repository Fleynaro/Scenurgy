import type { AssetConstruction } from "./construction";
import type { GalleryModel } from "./gallery";
import { validateMechanismManifest } from "./mechanisms";
import type { MechanismControl, MechanismOutput, MechanismManifest } from "./mechanisms";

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
  readonly endpointLabels?: NonNullable<MechanismControl["endpointLabels"]>;
  readonly pulse?: true;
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
    /** Resolve controls directly against the full analytical slot survey.
     * No temporary meshes or visibility-dependent metadata on a cold read. */
    inventory(): MechanismManifest {
      if (!stock) throw Error("No checked construction for fixture articulation");
      const manifest = resolve(stock, new Set(stock.slots.map((slot) => String(slot.part))), true);
      if (!manifest || manifest.controls.length !== joints.length)
        throw Error("Missing physical fixture joint");
      return manifest;
    },
    publish(model: GalleryModel): GalleryModel {
      if (!joints.length) return model;
      if (!stock) throw Error("No checked construction for model articulation");
      const owners = new Set(
        model.meshes.flatMap((m) => m.surfaces?.map(({ part }) => part) ?? [m.part]),
      );
      const mechanisms = resolve(stock, owners, false, model.mechanisms);
      return mechanisms ? { ...model, mechanisms } : model;
    },
  };

  function resolve(
    stock: AssetConstruction,
    owners: ReadonlySet<string>,
    durable: boolean,
    base?: MechanismManifest,
  ) {
    const parents = new Map<string, string | undefined>(
      stock.parts.map((part) => [part.id, part.parent]),
    );
    const controls: MechanismControl[] = [...(base?.controls ?? [])];
    for (const joint of joints) {
      const outputs: MechanismOutput[] = [];
      const roots = new Map<string, MechanismOutput[]>();
      for (const { root, ...motion } of joint.motions) {
        const chain = roots.get(root) ?? [];
        chain.push({ ...motion, part: root });
        roots.set(root, chain);
      }
      const fixed = new Set(joint.fixed);
      for (const part of owners) {
        let depth = 0;
        for (let at: string | undefined = part; at !== undefined; at = parents.get(at)) {
          if (++depth > parents.size + 1) throw Error("Cyclic articulation hierarchy");
          if (fixed.has(at)) break;
          const chain = roots.get(at);
          if (!chain) continue;
          for (const motion of chain) outputs.push({ ...motion, part });
          break;
        }
      }
      if (outputs.length)
        controls.push({
          id: joint.id,
          ...(joint.path && { path: joint.path }),
          label: joint.label,
          initial: joint.initial,
          durationTicks: joint.durationTicks,
          ...(joint.stops && { stops: joint.stops }),
          ...(joint.endpointLabels && { endpointLabels: joint.endpointLabels }),
          ...(joint.pulse && { pulse: joint.pulse }),
          // Preserve Gallery draw membership, but durable addresses must
          // have locale-independent order. Stable sort retains the phase
          // sequence on a member driven by multiple operations.
          outputs: outputs.sort((a, b) =>
            durable
              ? a.part < b.part
                ? -1
                : a.part > b.part
                  ? 1
                  : 0
              : a.part.localeCompare(b.part),
          ),
        });
    }
    if (!controls.length) return;
    const mechanisms = { schemaVersion: 1, controls } as const;
    validateMechanismManifest(mechanisms, owners);
    return mechanisms;
  }
}

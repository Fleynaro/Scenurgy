import { applyPose, galleryEmitterBanks, rotateVector } from "@scenurgy/asset-sdk";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import {
  mountMechanismControl,
  validateMechanismManifest,
  type MechanismControl,
} from "@scenurgy/asset-sdk/mechanisms";
import type { Draft, V } from "./draft";
import { houses } from "./symbols";

interface GateLeaf {
  readonly pivot: V;
  readonly radians: number;
  readonly from: number;
  readonly parts: ReadonlySet<string>;
}

/** Emit the initial pose as actual stock rather than an animation overlay.
 * Native signed drawings never call this. Preview cutaways can omit a
 * member without publishing a phantom control for it. */
export function bookGate(
  d: Draft,
  path: readonly string[],
  label: string,
  initial: number,
  leaves: readonly GateLeaf[],
) {
  if (!d.interactive) return;
  const controls = leaves.flatMap((leaf) =>
    [...leaf.parts].map((part) => ({
      kind: "hinge" as const,
      part,
      axis: [0, 1, 0] as const,
      pivot: leaf.pivot,
      radians: leaf.radians,
    })),
  );
  if (initial) {
    for (const leaf of leaves) {
      const angle = initial * leaf.radians;
      const pose = {
        position: leaf.pivot,
        rotation: [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)] as const,
      };
      const spin = (p: V) =>
        applyPose([p[0] - leaf.pivot[0], p[1] - leaf.pivot[1], p[2] - leaf.pivot[2]], pose);
      // The builder captures a dedicated group of stock, not a prefix guessed
      // from draw calls. Poses are rigid and preserve semantic range names.
      for (let i = d.shapes.length - 1; i >= leaf.from; i--) {
        const s = d.shapes[i];
        if (!s || !leaf.parts.has(s.id)) continue;
        d.shapes[i] = {
          ...s,
          center: spin(s.center),
          ...(s.points ? { points: s.points.map(spin) } : {}),
          ...(s.outward ? { outward: rotateVector(s.outward, pose.rotation) } : {}),
          options: { ...s.options, rotateY: (s.options.rotateY ?? 0) + angle },
        };
      }
    }
  }
  if (controls.length)
    d.galleryControls.push({
      id: "open",
      path,
      label,
      initial,
      durationTicks: 64,
      outputs: controls,
    });
}

/** Child stock and its hinge lines get the same rigid building placement.
 * IDs already identify the wing/tower occurrence before composition. */
export function placeGalleryMotion(parent: Draft, child: Draft, position: V, yaw = 0) {
  const rotation = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] as const;
  for (const c of child.galleryControls)
    parent.galleryControls.push(
      mountMechanismControl(c, { part: (id) => id, path: [], pose: { position, rotation } }),
    );
}

/** Retain a control only when its moving stock survived the same projection. */
export function publishBuildingMotion(d: Draft, model: GalleryModel): GalleryModel {
  const emissionControls = architecturalCircuits(d, model);
  if (emissionControls.length) model = { ...model, emissionControls };
  if (!d.galleryControls.length) return model;
  const owners = new Set(
    model.meshes.flatMap(
      (m) => m.surfaces?.map(({ part, sourcePart }) => sourcePart ?? part) ?? [m.part],
    ),
  );
  const controls: MechanismControl[] = d.galleryControls.flatMap((c) => {
    const outputs = c.outputs.filter((o) => owners.has(o.part));
    return outputs.length ? [{ ...c, outputs }] : [];
  });
  if (!controls.length) return model;
  const mechanisms = { schemaVersion: 1, controls } as const;
  validateMechanismManifest(mechanisms, owners);
  return { ...model, mechanisms };
}

/** @param d - Post-cut survey shared by all four building families.
 * @param model - Actual finish ratings after seeded wear and weathering.
 * @returns Separate architectural circuits. Only the construction-owned light
 * channel participates; omit plain soffit paint and incidental coloured metal.
 * Source IDs survive fracture's split material aliases. Group rank-and-file
 * strips so a high-rise does not allocate per-window lights or draw commands. */
function architecturalCircuits(d: Draft, model: GalleryModel) {
  const material = houses.paint("light");
  const light = model.meshes.find((m) => m.material === material);
  if (!light?.emission || !light.color.some((c) => c > 0)) return [];
  const owners = new Map<string, string[]>();
  for (const shape of d.shapes) {
    if (shape.finish !== "light" || shape.type === "Ceiling") continue;
    const group = owners.get(shape.type) ?? [];
    group.push(shape.id);
    owners.set(shape.type, group);
  }
  return [...owners].flatMap(([type, parts]) =>
    galleryEmitterBanks({
      path: ["lighting", type],
      label: type.replace(/([a-z])([A-Z])/gu, "$1 $2") + " brightness",
      material,
      parts,
      emission: light.emission ?? 0,
    }),
  );
}

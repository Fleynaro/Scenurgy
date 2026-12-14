import type {
  AssetConstruction,
  GalleryMesh,
  GalleryModel,
  GalleryMotionParent,
} from "@scenurgy/asset-sdk";
import {
  mountMechanismControl,
  type MechanismControl,
  type MechanismMount,
  type MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";
import type { Controls } from "../../shared/contract";
import type { EquipmentKind } from "./identity";

type Rig = Pick<GalleryModel, "mechanisms" | "motionParents">;

/** @param kind - Physical fixture, not a presentation preset.
 * @param source - Measured local part frames in metres, including scale.
 * @param meshes - Actual projection; omitted fingers and vanes cannot move.
 * @param settings - Fully resolved recipe. Mouth is already the face-to-face
 * clearance between the shoes; do not also subtract the grips' thickness.
 * @param prefix - Optional placement namespace on incoming surface owners.
 * @returns The serializable device rig in local coordinates. A host drives
 * the joint deltas through the same rigid hierarchy it uses for rendering. */
export function equipmentRig(
  kind: EquipmentKind,
  source: AssetConstruction,
  meshes: readonly GalleryMesh[],
  settings: Controls,
  prefix = "",
): Rig {
  if (kind !== "ground-arm" && kind !== "ceiling-arm" && kind !== "duct-fan") return {};
  const actual = new Set<string>();
  for (const mesh of meshes)
    for (const range of mesh.surfaces ?? []) {
      const part = range.sourcePart ?? range.part;
      if (part.startsWith(prefix)) actual.add(part.slice(prefix.length));
    }
  const controls: MechanismControl[] = [];
  const links: GalleryMotionParent[] = [];
  const path = [kind];
  if (kind === "duct-fan") {
    // At far LOD the backing disc is round and the grille is stationary.
    // Do not publish a meaningless dial for a silhouette-only impeller.
    const blades = [...actual].filter((id) => /^duct-fan\.vane\d+$/u.test(id));
    if (!blades.length) return {};
    const rotor = kind + ".rotor";
    if (actual.has(rotor)) blades.push(rotor);
    controls.push({
      path,
      id: "phase",
      label: "Impeller phase",
      initial: 0,
      durationTicks: 60,
      outputs: blades.map((part) => ({
        kind: "hinge",
        part,
        pivot: [0, 0, 0],
        axis: [0, 1, 0],
        radians: 2 * Math.PI,
      })),
    });
  } else {
    let parent: string | undefined;
    const sideSign = kind === "ground-arm" ? 1 : -1;
    const joints = [
      ["shoulder", "Shoulder", "boom0", "hinge0"],
      ["elbow", "Elbow", "boom1", "hinge1"],
      ["extension", "Extension bearing", "boom2", "hinge2"],
      ["wrist", "Wrist", "head", "wrist"],
    ] as const;
    for (const [id, label, link, pin] of joints) {
      const root = kind + "." + link;
      const frame = source.parts.find((p) => p.id === root);
      if (!frame) continue;
      const lead = root + (link === "head" ? ".bridge" : ".spine");
      if (!actual.has(lead)) throw Error("Missing mechanical carrier " + lead);
      const outputs: MechanismOutput[] = [];
      for (const part of actual) {
        if (!part.startsWith(root + ".") && !part.startsWith(kind + "." + pin + ".")) continue;
        if (settings.fork && /^.+\.head\.(?:left|right)(?:Grip|Shoe)?$/u.test(part)) continue;
        // The generated posture is the middle of a local trim envelope,
        // not an Euler angle relative to the world's vertical. ±5° per
        // bearing leaves the longest edited chain on its mounted side.
        outputs.push({
          part,
          kind: "hinge",
          pivot: frame.pose.position,
          axis: [sideSign, 0, 0],
          radians: Math.PI / 18,
        });
        if (parent) links.push({ part, parent });
      }
      controls.push({ id, path, label, initial: 0.5, durationTicks: 26, outputs });
      parent = lead;
    }
    if (settings.fork && parent) {
      const outputs: MechanismOutput[] = [];
      const half = Number(settings.scale) * Number(settings.mouth) * 0.5;
      for (const part of actual) {
        const jaw = /^.+\.head\.(left|right)(?:Grip|Shoe)?$/u.exec(part);
        if (!jaw) continue;
        outputs.push({ part, kind: "translate", delta: [jaw[1] === "left" ? -half : half, 0, 0] });
        links.push({ part, parent });
      }
      controls.push({
        id: "grip",
        path,
        label: "Fork aperture",
        initial: 1,
        durationTicks: 38,
        outputs,
        endpointLabels: ["Closed", "Open"],
      });
    }
  }
  return {
    mechanisms: { schemaVersion: 1, controls },
    ...(links.length && { motionParents: links }),
  };
}

/** @param rig - Local arm or impeller, optional at this detail level.
 * @param mount - Exact placement and ID resolver from the mesh writer.
 * @returns Transformed pivots, axes and namespaced rigid links. */
export function mountEquipmentRig(rig: Rig, mount: MechanismMount): Rig {
  if (!rig.mechanisms) return {};
  return {
    mechanisms: {
      schemaVersion: 1,
      controls: rig.mechanisms.controls.map((c) => mountMechanismControl(c, mount)),
    },
    ...(rig.motionParents && {
      motionParents: rig.motionParents.map(({ part, parent }) => ({
        part: mount.part(part),
        parent: mount.part(parent),
      })),
    }),
  };
}

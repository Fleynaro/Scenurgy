import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateCapsule } from "@babylonjs/core/Meshes/Builders/capsuleBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Scene } from "@babylonjs/core/scene";
import type { FloorEvidence } from "@scenurgy/asset-sdk";
import type { RestCapsule, RestPose } from "@scenurgy/generation/rest";
import { makePreviewFinish } from "./preview-finishes";

/** Distinct, labelled pigments link each controlled participant to the
 * uncluttered viewer. These are test bodies, not character skins. */
export function actorLegend(index: number) {
  const blue = index % 2 === 0;
  return {
    label: String.fromCharCode(65 + index) + (blue ? " · Blue" : " · Amber"),
    rgb: blue ? "#44B0DE" : "#EA9D45",
  };
}

/** @param scene - Owns the returned mesh and shader lifetime.
 * @param floor - Actual bounded support, not the asset's visual AABB. */
export function supportSheet(scene: Scene, floor: FloorEvidence) {
  const sheet = CreateGround(
    "support",
    {
      width: floor.max[0] - floor.min[0],
      height: floor.max[1] - floor.min[1],
    },
    scene,
  );
  sheet.position.set(
    (floor.min[0] + floor.max[0]) / 2,
    floor.height,
    (floor.min[1] + floor.max[1]) / 2,
  );
  sheet.material = makePreviewFinish("studio:floor", scene);
  sheet.receiveShadows = true;
  sheet.freezeWorldMatrix();
  return sheet;
}

const up = Vector3.Up();
/** @param capsule - Initial verified endpoints (world metres, cap centres).
 * @param name - Inspector-only mesh id. @param material - Shared actor tint.
 * Keep the rounded ends true to the contact radius. Stretching a unit
 * capsule every frame would flatten its tips and misrepresent foot contact. */
function member(capsule: RestCapsule, name: string, material: PBRMaterial) {
  const { from, to, radius } = capsule;
  const span = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const mesh =
    span === 0
      ? CreateSphere(name, { diameter: 2 * radius, segments: 12 }, material.getScene())
      : CreateCapsule(
          name,
          {
            height: span + 2 * radius,
            radius,
            tessellation: 16,
            subdivisions: 1,
            capSubdivisions: 5,
          },
          material.getScene(),
        );
  mesh.material = material;
  const direction = new Vector3(),
    rotation = Quaternion.Identity();
  mesh.rotationQuaternion = rotation;
  let previous: RestCapsule | undefined;
  return (next: RestCapsule) => {
    const a = next.from,
      b = next.to;
    if (next.id !== capsule.id || next.radius !== radius)
      throw Error("The verified actor body changed.");
    if (
      previous &&
      a.every((v, i) => v === previous?.from[i]) &&
      b.every((v, i) => v === previous?.to[i])
    )
      return;
    direction.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (Math.abs(direction.length() - span) > 1e-7)
      throw Error("An articulated segment changed length.");
    mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    if (span > 0) Quaternion.FromUnitVectorsToRef(up, direction.normalize(), rotation);
    mesh.markAsDirty();
    previous = next;
  };
}

/** @param scene - Disposes all retained actor geometry and materials.
 * @param start - First authoritative frame, including a cold mid-stroke restore.
 * @returns A projection function accepting only the existing bodies. Neither
 * capsule construction nor movement relies on a chair-specific joint name. */
export function mountOccupants(scene: Scene, start: readonly RestPose[]) {
  const actors = start.map((actor, i) => {
    const { label, rgb } = actorLegend(i);
    const material = new PBRMaterial(label, scene);
    material.albedoColor = Color3.FromHexString(rgb).toLinearSpace();
    material.metallic = 0.08;
    material.roughness = 0.41;
    const pieces = actor.capsules.map((c) => member(c, actor.id + "/" + c.id, material));
    return (pose: RestPose) => {
      if (pose.id !== actor.id || pose.capsules.length !== pieces.length)
        throw Error("Invalid verified actor.");
      pieces.forEach((apply, k) => {
        const c = pose.capsules[k];
        if (!c) throw Error("Missing capsule");
        apply(c);
      });
    };
  });
  let previous: readonly RestPose[] | undefined;
  function project(poses: readonly RestPose[]) {
    if (previous === poses) return;
    if (poses.length !== actors.length) throw Error("Unexpected actor count.");
    actors.forEach((update, i) => {
      const pose = poses[i];
      if (!pose) throw Error("Missing actor.");
      update(pose);
    });
    previous = poses;
  }
  project(start);
  return project;
}

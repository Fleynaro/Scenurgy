import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import { compileSeatedContact } from "@scenurgy/animations-pack/kinematics";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import type { GalleryMesh, MotionVec } from "@scenurgy/asset-sdk";
import { compileVehicleDrive, type VehicleDriveSample } from "@scenurgy/vehicles-pack/motion";
import { applyMechanismTransform, ownerOf } from "../../gallery/interactions/player";
import { RigPlayer } from "../../gallery/rendering/rig";
import { damageSkin, wheelCamber, type WheelWear } from "./damage-skin";
import { damageParts } from "./damage-parts";
import type { DriveDamageHit } from "./physics-damage";
import type { DriveVehicle } from "./vehicle";

/** @param scene - Game's right-handed physical scene. @param parent - Chassis transform owned
 * by the session. @param vehicle - Installed, partitioned worker result.
 * @returns A single-owner mount. No wheel re-builds, per-tick vertex uploads or mesh picking. */
export function mountDriveVehicle(scene: Scene, parent: TransformNode, vehicle: DriveVehicle) {
  const { model } = vehicle;
  if (!model.mechanisms) throw Error("Missing drive calibration");
  const drive = compileVehicleDrive(model.mechanisms);
  const skin = damageSkin(vehicle.rig.deformation);
  const parts = damageParts(vehicle.rig, parent);
  const camber = wheelCamber(vehicle.rig.wheels);
  // Ranges with identical motion chains already share a native draw. Keep
  // exactly one transform for its owner plus all carrier joints, not one
  // quaternion evaluation per decorative spoke or neighbouring tread.
  const parents = new Map(model.motionParents?.map((link) => [link.part, link.parent]));
  const active = new Set(model.meshes.map(ownerOf));
  // Set iteration visits newly added parents. Deduplication ends the walk
  // at a root or an ancestor already requested by another live batch.
  for (const part of active) {
    const carrier = parents.get(part);
    if (carrier !== undefined) active.add(carrier);
  }
  const motion = compileDirectMechanismRig(
    {
      schemaVersion: 1,
      controls: model.mechanisms.controls.map((c) => ({
        ...c,
        outputs: c.outputs.filter((output) => active.has(output.part)),
      })),
    },
    model.motionParents?.filter((link) => active.has(link.part)),
  );
  const stock = new Map<string, Mesh[]>();
  const materials = new Map<string, PBRMaterial>();
  const meshes: Mesh[] = [],
    players: RigPlayer[] = [];
  const drivers: ((steering: number) => void)[] = [];
  const scratch = Matrix.Identity();
  let lastSteering = 0;
  let eye: MotionVec | undefined;
  let face: ((active: boolean) => void) | undefined;
  let driver: Mesh | undefined;
  const leaf = model.mechanisms.controls.find((control) => control.id === vehicle.boardingDoor);
  const doorKey = leaf && mechanismAddressKey(leaf);
  let door = 0;
  const previous = new Map<string, number>();

  /** @param source - Rigid calibrated batch or a skinned occupant. @param name - Occurrence ID.
   * @returns Newly retained mesh with a shared local material. */
  function upload(source: GalleryMesh, name: string) {
    const mesh = new Mesh(name, scene);
    meshes.push(mesh);
    mesh.parent = parent;
    mesh.renderingGroupId = 1;
    mesh.isPickable = false;
    const data = new VertexData();
    data.positions = source.positions;
    data.indices = source.indices;
    if (source.normals) data.normals = source.normals;
    else {
      data.normals = new Float32Array(source.positions.length);
      VertexData.ComputeNormals(source.positions, source.indices, data.normals, {
        useRightHandedSystem: true,
      });
    }
    if (source.colors) data.colors = source.colors;
    data.applyToMesh(mesh);
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    const key = JSON.stringify([
      source.material,
      source.color,
      source.roughness,
      source.metallic,
      source.opacity,
      source.emission,
      source.frontFacesOnly,
    ]);
    let finish = materials.get(key);
    if (!finish) {
      finish = new PBRMaterial(source.material, scene);
      materials.set(key, finish);
      finish.albedoColor = Color3.FromArray(source.color).toLinearSpace();
      finish.metallic = source.metallic ?? 0;
      finish.roughness = source.roughness ?? 0.7;
      finish.emissiveColor = finish.albedoColor.scale(source.emission ?? 0);
      finish.alpha = source.opacity ?? 1;
      finish.backFaceCulling = !!source.frontFacesOnly;
      finish.twoSidedLighting = !source.frontFacesOnly;
    }
    mesh.material = finish;
    return mesh;
  }
  /** Dispose owned GPU assets even when an invalid skin interrupts installation. */
  function dispose() {
    parts.dispose();
    for (const player of players) player.dispose();
    for (const mesh of meshes) mesh.dispose();
    for (const material of materials.values()) material.dispose();
    players.length = drivers.length = meshes.length = 0;
    skin.dispose();
    stock.clear();
    materials.clear();
  }
  try {
    for (const source of model.meshes) {
      const key = ownerOf(source);
      const group = stock.get(key) ?? [];
      const mesh = upload(source, key);
      group.push(mesh);
      skin.bind(source, mesh);
      parts.bind(source, mesh);
      stock.set(key, group);
    }
    for (const { actor, seat } of vehicle.crew) {
      const seated = compileSeatedContact(actor.rig, actor.crown, seat);
      const mesh = upload(actor.mesh, seat.part + ".occupant");
      mesh.position.set(...seated.origin);
      mesh.scaling.setAll(seated.size);
      const player = new RigPlayer(scene, actor.rig, [{ mesh, source: actor.mesh }], () => {});
      players.push(player);
      player.solve(seated.sample(0));
      if (seat.steering || seat.straddle?.handlebar) {
        const view = actor.firstPerson;
        const draw = mesh.subMeshes[0];
        if (!view || !draw || mesh.subMeshes.length !== 1) throw Error("Missing cockpit partition");
        eye = seated.eye(view.eye);
        const full = draw.indexCount;
        driver = mesh;
        face = (active) => {
          draw.indexCount = active ? view.bodyIndices : full;
        };
        drivers.push((value) => {
          player.solve(seated.sample(value));
        });
      }
    }
    if (!eye || !face) throw Error("Missing driver viewpoint");
  } catch (error) {
    dispose();
    throw error;
  }
  function articulate(fractions: ReadonlyMap<string, number>) {
    for (const pose of motion.sample(fractions)) {
      const group = stock.get(pose.part);
      if (group)
        for (const mesh of group) {
          applyMechanismTransform(mesh, pose, scratch);
          camber.apply(pose.part, mesh);
        }
    }
  }
  return {
    /** Parts measure the new shape. Reversing this order would detach pristine
     * stock, and would paint the wrong contact patch on a buckled panel. */
    dent(hit: DriveDamageHit) {
      // Optional bodywork tuning must not rescue a malformed base stamp.
      if (
        !(hit.radius > 0 && hit.depth > 0 && hit.severity > 0) ||
        !Number.isFinite(hit.radius + hit.depth + hit.severity)
      )
        return;
      const local = hit.bodywork ? { ...hit, ...hit.bodywork } : hit;
      skin.dent(local);
      parts.dent(local);
    },
    parts: parts.state,
    frameDamage: parts.frame,
    repair() {
      parts.repair();
      skin.repair();
      if (camber.update() && previous.size) articulate(previous);
    },
    /** Midpoint between the driver's actual corneal anchors; chassis-local metres. */
    eye,
    /** @param active - Hide only the inside of the driver's head at the eye point. */
    cockpit: face,
    driverVisible(visible: boolean) {
      driver?.setEnabled(visible);
    },
    setDoor(amount: number) {
      if (doorKey === undefined || amount === door) return;
      door = amount;
      previous.set(doorKey, amount);
      articulate(previous);
    },
    /** @param state - Absolute telemetry so waiting on a page never causes hidden phase drift. */
    sample(state: VehicleDriveSample & { readonly damage?: WheelWear }) {
      const steering = state.steering ?? 0;
      // Compare normalized strokes, not references to the mutable physics
      // sample. A stopped car can stay in a moving scene without invalidating
      // every wheel transform. Sampling still validates each submitted value.
      const fractions = drive.sample(state);
      let changed = camber.update(state.damage);
      for (const [key, value] of fractions) {
        if (previous.get(key) === value) continue;
        changed = true;
        previous.set(key, value);
      }
      if (!changed) return;
      // Include the independently controlled boarding leaf on all steering samples.
      articulate(vehicle.rig.passage ? previous : fractions);
      if (steering !== lastSteering) {
        for (const solve of drivers) solve(steering);
        lastSteering = steering;
      }
    },
    dispose,
  };
}

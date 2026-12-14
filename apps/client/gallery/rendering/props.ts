import { galleryFlowStride } from "@scenurgy/asset-sdk";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { AssetRig, GalleryMesh, MotionFrame, MotionProp } from "@scenurgy/asset-sdk";
import { Microstructure } from "./microstructure";
import { RigPlayer } from "./rig";

/**
 * @param scene - Borrowed Y-up inspection scene.
 * @param prop - Declared dimensions are full spans, in metres.
 * @returns One or more unparented proxy draws. Shape axes follow the SDK rather than
 * any authored action. Torus geometry starts in XZ. Rotate inside the local frame so
 * a sampled orientation rotates the ring and the cup handle about their own origins.
 */
function meshes(scene: Scene, { id, shape, size: [x, y, z] }: MotionProp): Mesh[] {
  switch (shape) {
    case "box":
      return [CreateBox(id, { width: x, height: y, depth: z }, scene)];
    case "sphere":
      return [CreateSphere(id, { diameterX: x, diameterY: y, diameterZ: z, segments: 14 }, scene)];
    case "cylinder": {
      const cylinder = CreateCylinder(id, { height: y, diameter: 1 }, scene);
      cylinder.scaling.set(x, 1, z);
      return [cylinder];
    }
    case "ring": {
      const diameter = Math.min(x, y);
      const thickness = Math.min(diameter * 0.45, z);
      const ring = CreateTorus(
        id,
        { diameter: diameter - thickness, thickness, tessellation: 32 },
        scene,
      );
      ring.rotation.x = Math.PI / 2;
      ring.scaling.set(x / diameter, z / thickness, y / diameter);
      return [ring];
    }
    case "cup": {
      const body = CreateCylinder(
        id,
        { height: y, diameter: 1, cap: Mesh.CAP_START, sideOrientation: Mesh.DOUBLESIDE },
        scene,
      );
      body.scaling.set(x, 1, z);
      const rim = CreateTorus(id + " rim", { diameter: 1, thickness: 0.06 }, scene);
      rim.position.y = y / 2;
      rim.scaling.set(x, x, z);
      const handle = CreateTorus(
        id + " handle",
        { diameter: y * 0.55, thickness: Math.min(x, y) * 0.1 },
        scene,
      );
      handle.rotation.x = Math.PI / 2;
      handle.position.x = -x / 2;
      return [body, rim, handle];
    }
    case "actor":
      return [];
  }
}

/** @param scene - Active isolated scene.
 * @param shadows - Borrowed gallery shadow map.
 * @param rig - Skeleton template for independently posed partners.
 * @param draws - Existing model geometry and finishes, never owned by this lease.
 * @param descriptors - Admitted kinematic props. Actor positions denote a local origin.
 * @param parent - Optional partner origin. Its attachments use local stage coordinates.
 * @returns Pose and release operations for this score only. No simulation bodies are created.
 */
export function createProps(
  scene: Scene,
  shadows: Pick<ShadowGenerator, "addShadowCaster" | "removeShadowCaster">,
  rig: AssetRig,
  draws: readonly { mesh: Mesh; source: GalleryMesh }[],
  descriptors: readonly MotionProp[],
  parent?: TransformNode,
): { update(poses: MotionFrame["props"]): void; dispose(): void } {
  const roots = new Map<string, TransformNode>();
  const partners = new Map<string, RigPlayer>();
  const finishes = new Map<string, PBRMaterial>();
  const children = new Map<string, ReturnType<typeof createProps>>();
  const effects = new Map<string, PBRMaterial>();
  // Work in the current stage, which can itself be a rotated partner.
  // Reuse the vector across spans. Cylinder meshes point along +Y.
  const lengths = new Map<string, number>(),
    direction = Vector3.Zero();
  const owned: Mesh[] = [];
  /** Drop dependencies in reverse order. A parent disposal also releases its child meshes. */
  function dispose() {
    for (const child of children.values()) child.dispose();
    for (const mesh of owned) shadows.removeShadowCaster(mesh, false);
    for (const partner of partners.values()) partner.dispose();
    for (const root of roots.values()) root.dispose();
    for (const finish of finishes.values()) finish.dispose();
  }
  try {
    for (const prop of descriptors) {
      const root = new TransformNode(prop.id, scene);
      if (prop.end) lengths.set(prop.id, prop.size[1]);
      roots.set(prop.id, root);
      if (parent) root.parent = parent;
      const effect = prop.opacity !== undefined || prop.emission !== undefined;
      root.rotationQuaternion = Quaternion.Identity();
      if (prop.shape === "actor") {
        const clone = draws.map(({ mesh, source }) => {
          const child = mesh.clone(prop.id + "/" + source.part, root, true);
          // A partner must never write the live actor's expression stream. Shadow and
          // lighting resources are shared, while each skeleton owns its own bone texture.
          child.makeGeometryUnique();
          // The primary performer may be in an inspection mask during replacement.
          if (child.getTotalIndices() !== source.indices.length) child.setIndices(source.indices);
          if (source.detail?.strength)
            child.setVerticesData(
              "detailCoord",
              source.flow ?? source.positions,
              false,
              source.flow ? galleryFlowStride(source.detail) : 3,
            );
          if (source.participantTint) {
            const key = prop.color + "/" + source.material;
            let tint = finishes.get(key);
            if (!tint) {
              tint = new PBRMaterial(key, scene);
              tint.albedoColor = Color3.FromHexString(prop.color).toLinearSpace();
              tint.roughness = source.roughness ?? 0.7;
              tint.metallic = source.metallic ?? 0;
              tint.backFaceCulling = false;
              tint.twoSidedLighting = true;
              if (source.detail?.strength) new Microstructure(tint, source.detail);
              finishes.set(key, tint);
            }
            child.material = tint;
          }
          child.setEnabled(true);
          if (source.skin?.morphs.length) {
            child.setVerticesData("position", source.positions, true);
            child.setVerticesData(
              "normal",
              source.normals ?? child.getNormalsData() ?? new Float32Array(source.positions.length),
              true,
            );
          }
          return { mesh: child, source };
        });
        partners.set(prop.id, new RigPlayer(scene, rig, clone, () => {}));
      } else {
        // Even equal colours can have opposite envelopes on one frame.
        // Static finishes still share a material across the score.
        const key = effect ? "effect/" + prop.id : prop.color;
        let finish = finishes.get(key);
        if (!finish) {
          finish = new PBRMaterial(prop.id, scene);
          finish.albedoColor = Color3.FromHexString(prop.color).toLinearSpace();
          finish.roughness = 0.64;
          finish.metallic = 0;
          finishes.set(key, finish);
          if (effect) effects.set(prop.id, finish);
        }
        for (const mesh of meshes(scene, prop)) {
          mesh.parent = root;
          mesh.material = finish;
        }
      }
      for (const mesh of root.getChildMeshes()) {
        if (!(mesh instanceof Mesh)) continue;
        mesh.isPickable = false;
        if (effect) continue;
        mesh.receiveShadows = true;
        shadows.addShadowCaster(mesh, false);
        owned.push(mesh);
      }
      // Allocate after enumerating the actor meshes. Only the child lease
      // registers its own casters, so teardown cannot double-remove them.
      if (prop.actor?.props?.length)
        children.set(prop.id, createProps(scene, shadows, rig, draws, prop.actor.props, root));
    }
    return {
      /** @param poses - Complete frames, including part rotations and local secondary rigs. */
      update(poses: MotionFrame["props"]) {
        // A missing frame hides the prop instead of freezing it at a previous cursor.
        for (const [id, root] of roots) {
          const pose = poses.find((p) => p.id === id);
          root.setEnabled(!!pose && pose.opacity !== 0);
          if (!pose || pose.opacity === 0) continue;
          const effect = effects.get(id);
          if (effect) {
            effect.alpha = pose.opacity ?? 1;
            effect.albedoColor.scaleToRef(pose.emission ?? 0, effect.emissiveColor);
          }
          children.get(id)?.update(pose.actorPose?.props ?? []);
          root.position.set(...pose.at);
          root.rotationQuaternion?.set(...pose.rotation);
          const size = lengths.get(id);
          if (pose.end && size && root.rotationQuaternion) {
            direction.set(...pose.end).subtractInPlace(root.position);
            const span = direction.length();
            // A closed interval has no orientation. Avoid dividing by zero
            // or leaving the last visible length behind on a backward seek.
            if (span < 1e-7) {
              root.setEnabled(false);
              continue;
            }
            root.position.addInPlaceFromFloats(direction.x / 2, direction.y / 2, direction.z / 2);
            root.scaling.y = span / size;
            Quaternion.FromUnitVectorsToRef(
              Vector3.UpReadOnly,
              direction.scaleInPlace(1 / span),
              root.rotationQuaternion,
            );
          }
          const partner = partners.get(id);
          if (partner) {
            if (pose.actorPose) partner.solve(pose.actorPose);
            else partner.set({});
          }
        }
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { MotionVec as V } from "@scenurgy/asset-sdk";
import type { Pilot, PilotStation } from "./pilot-asset";

/** @param scene - Ship's right-handed Babylon scene.
 * @param parent - The very same uncentred-model node as the hull. It
 * already carries the origin correction; never subtract bounds twice.
 * @param station - Authored seat support and viewpoint, +Y up / +Z forward.
 * @param pilot - Pose buffer from the ship worker, in cushion-local metres.
 * @param panes - This hull's cabin glass and its authored exterior alpha.
 * @returns A single pilot and its actual corneal centre in authored space. */
export function mountPilot(
  scene: Scene,
  parent: TransformNode,
  station: PilotStation,
  pilot: Pilot,
  panes?: ReadonlyMap<PBRMaterial, number>,
) {
  const { seat, eye: marker } = station;
  const size = (marker[1] - seat[1]) / pilot.eye[1];
  if (
    !(size > 0) ||
    !Number.isFinite(size) ||
    !marker.every(Number.isFinite) ||
    !seat.every(Number.isFinite) ||
    pilot.bodyIndices <= 0 ||
    pilot.bodyIndices >= pilot.indices.length ||
    pilot.bodyIndices % 3 !== 0
  )
    throw RangeError("Invalid pilot station");
  // A camera mark alone cannot author a new seat. Respect the actual
  // cushion, match its eye height by a uniform scale and keep the
  // corneal offset rather than translating the hips off the support.
  const eye: V = [
    seat[0] + size * pilot.eye[0],
    seat[1] + size * pilot.eye[1],
    seat[2] + size * pilot.eye[2],
  ];
  const mesh = new Mesh("flight.pilot", scene);
  const finish = new PBRMaterial("flight.pilot.fabric", scene);
  function dispose() {
    mesh.dispose();
    finish.dispose();
  }
  try {
    mesh.parent = parent;
    mesh.position.set(...seat);
    mesh.scaling.setAll(size);
    mesh.isPickable = false;
    mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
    const vertex = new VertexData();
    vertex.positions = pilot.positions;
    vertex.normals = pilot.normals;
    vertex.colors = pilot.colors;
    vertex.indices = pilot.indices;
    vertex.applyToMesh(mesh);
    finish.roughness = 0.73;
    finish.metallic = 0;
    finish.backFaceCulling = false;
    finish.twoSidedLighting = true;
    mesh.material = finish;
    const draw = mesh.subMeshes[0];
    if (!draw || mesh.subMeshes.length !== 1) throw Error("Invalid pilot draw");
    return {
      eye,
      /** @param active - Hide the entire seated avatar only in cockpit view. */
      cockpit(active: boolean) {
        mesh.setEnabled(!active);
        // Paired front/back faces at exterior opacity can absorb most
        // of the orbital view. Reduce optical depth inside the canopy:
        // two faces still transmit at least 70% of incident colour.
        // Always start from the original, including repeated transitions.
        if (panes)
          for (const [glass, exterior] of panes)
            glass.alpha = active ? Math.min(0.16, 1 - (1 - exterior) ** 0.2) : exterior;
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

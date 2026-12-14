import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { FlightHost } from "./host";

// A little range-only survey tug. All of its facets are one ordinary lit
// draw; pigment differences identify panels, not baked shadows. The nose
// lies at local +Z=0, so its contact point needn't depend on its size.
function tug(): GalleryMesh {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  // All panels share one opaque draw. Duplicate only hard-edge vertices,
  // not materials or meshes. Eight-sided sections catch rim light from
  // the existing rig, even when the reviewer approaches from underneath.
  function face(points: Vec3[], tint: Vec3) {
    const first = positions.length / 3;
    for (const v of points) {
      positions.push(...v);
      colors.push(...tint, 1);
    }
    for (let i = 1; i < points.length - 1; i++) indices.push(first, first + i, first + i + 1);
  }
  function pod(
    x: number,
    y: number,
    rear: number,
    nose: number,
    w: number,
    h: number,
    taper: number,
    tint: Vec3,
  ) {
    function corner(index: number, front: boolean): Vec3 {
      const angle = ((index + 0.5) * Math.PI) / 4,
        factor = front ? taper : 1;
      return [
        x + w * factor * Math.cos(angle),
        y + h * factor * Math.sin(angle),
        front ? nose : rear,
      ];
    }
    const back: Vec3[] = [],
      cap: Vec3[] = [];
    for (let i = 0; i < 8; i++) {
      const a = corner(i, false),
        b = corner(i, true);
      back.push(a);
      cap.push(b);
      face([a, corner((i + 1) % 8, false), corner((i + 1) % 8, true), b], tint);
    }
    face(back.reverse(), tint);
    face(cap, tint);
  }
  const graphite: Vec3 = [0.05, 0.078, 0.098],
    silver: Vec3 = [0.58, 0.64, 0.68],
    slate: Vec3 = [0.18, 0.24, 0.3],
    caution: Vec3 = [0.96, 0.37, 0.04];
  pod(0, 0, -1.62, -0.12, 0.88, 0.35, 0.55, silver);
  pod(0, 0, -0.21, 0, 0.52, 0.21, 0.91, graphite);
  pod(0, 0, -0.27, -0.22, 0.55, 0.24, 0.94, caution);
  pod(0, 0.27, -1.53, -0.62, 0.34, 0.2, 0.4, slate);
  pod(0, 0.4, -1.37, -0.86, 0.245, 0.076, 0.54, [0.02, 0.09, 0.12]);
  pod(0, 0.38, -1.5, -1.29, 0.3, 0.106, 0.86, silver);
  for (let i = 0; i < 4; i++) pod(0, 0.075 * i - 0.11, -1.66, -1.61, 0.4, 0.025, 1, graphite);
  for (const side of [-1, 1]) {
    // Mirrored outriggers, fenders and recessed thrust pads. These are
    // markers for the press direction, not authored collision surfaces.
    const x = 0.72 * side;
    pod(x, 0, -1.87, -0.98, 0.27, 0.27, 0.76, slate);
    pod(x, 0, -1.95, -1.81, 0.2, 0.2, 1.15, graphite);
    pod(x, 0, -1.98, -1.94, 0.16, 0.16, 1, [0.01, 0.8, 0.98]);
    pod(x, 0, -1.99, -1.975, 0.085, 0.085, 1, [0.46, 0.98, 1]);
    pod(x, 0, -1.7, -1.61, 0.27, 0.27, 0.98, caution);
    pod(x, 0, -1.55, -1.1, 0.26, 0.26, 0.82, silver);
    pod(x, 0, -1.1, -0.73, 0.22, 0.22, 0.4, graphite);
    pod(x * 0.61, 0.2, -1.52, -0.57, 0.105, 0.09, 0.54, slate);
    pod(x * 0.61, 0.24, -1.48, -0.8, 0.061, 0.065, 0.54, silver);
  }
  return {
    part: "survey-tug",
    material: "flight-tug",
    color: [1, 1, 1],
    metallic: 0.34,
    roughness: 0.42,
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    indices: new Uint16Array(indices),
  };
}

/** @param host - Existing Models stage. Neither marker participates in picking.
 * @param frame - Parent in which the worker supplied the local contact.
 * @returns One reusable approach animation and contact footprint. The actual
 * surface response belongs exclusively to the worker, not this illustration. */
export function contactGuide(
  host: Pick<FlightHost, "scene" | "group" | "upload">,
  frame?: TransformNode,
) {
  const body = new Mesh("Flight · survey tug", host.scene);
  host.upload(body, tug());
  const ring = CreateTorus(
    "Flight · footprint",
    { diameter: 2, thickness: 0.025, tessellation: 22 },
    host.scene,
  );
  const edge = new StandardMaterial("Flight · survey edge", host.scene);
  edge.disableLighting = true;
  edge.emissiveColor = new Color3(0.13, 1.24, 1.52);
  edge.disableDepthWrite = true;
  ring.material = edge;
  for (const mesh of [ring, body]) {
    if (frame) mesh.parent = frame;
    mesh.isPickable = false;
    mesh.renderingGroupId = host.group;
    mesh.setEnabled(false);
  }
  const from = Vector3.Zero(),
    to = Vector3.Zero();
  let remaining = 0;
  function footprint(point: Vec3, normal: Vec3, radius: number) {
    const axis = new Vector3(...normal).normalize();
    ring.position.set(...point);
    axis.scaleAndAddToRef(radius * 0.035, ring.position);
    ring.rotationQuaternion = Quaternion.FromUnitVectorsToRef(
      Vector3.Up(),
      axis,
      Quaternion.Identity(),
    );
    ring.scaling.setAll(radius);
    ring.setEnabled(true);
  }
  return {
    approach(origin: Vec3, point: Vec3, normal: Vec3 | undefined, radius: number) {
      remaining = 0;
      to.set(...point);
      const outward = new Vector3(...origin).subtractInPlace(to);
      const distance = outward.length();
      outward.normalize();
      // Keep the helper out of the near plane even when the reviewer flies
      // right up to a plate. The ring still shows the true contact radius.
      const lateral = Vector3.Cross(
        outward,
        Math.abs(outward.y) > 0.97 ? Vector3.Right() : Vector3.Up(),
      ).normalize();
      from.copyFrom(to);
      outward.scaleAndAddToRef(0.22 * distance, from);
      // Choose the approach side that stays above the tangent plane.
      // A fixed side could send the tug through a vertical panel.
      const side = normal && Vector3.Dot(lateral, new Vector3(...normal)) > 0 ? 1 : -1;
      lateral.scaleAndAddToRef(side * 0.44 * distance, from);
      if (normal) {
        new Vector3(...normal).scaleAndAddToRef(0.14 * distance, from);
        footprint(point, normal, radius);
        edge.alpha = 0.43;
      } else ring.setEnabled(false);
      body.position.copyFrom(from);
      body.lookAt(to);
      body.scaling.setAll(Math.min(0.62 * radius, 0.078 * distance));
      body.setEnabled(true);
    },
    show(t: number) {
      Vector3.LerpToRef(from, to, t, body.position);
    },
    hide() {
      body.setEnabled(false);
      ring.setEnabled(false);
    },
    mark(point: Vec3, normal: Vec3, radius: number) {
      footprint(point, normal, radius);
      edge.alpha = 0.84;
      remaining = 0.36;
    },
    tick(dt: number) {
      if (remaining <= 0) return false;
      remaining = Math.max(0, remaining - dt);
      edge.alpha = (0.84 * remaining) / 0.36;
      if (!remaining) ring.setEnabled(false);
      return remaining > 0;
    },
    dispose() {
      ring.dispose();
      edge.dispose();
      body.dispose();
    },
  };
}

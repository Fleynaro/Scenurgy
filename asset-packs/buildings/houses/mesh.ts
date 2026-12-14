import { applyPose, composePoses, rotateVector } from "@scenurgy/asset-sdk";
import type { GeometryBatch, LocalPose, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Draft, Shape, Finish, Options, V } from "./draft";

/** @param id - Physical feature or draw ID. @returns Validated local address. */
export const local = (id: string) => parseLocalId(id, "/houses/feature");
/** @param s - Piece of a feature. @returns Surface key also used in the construction recipe. */
export const slot = (s: Shape) => local(s.id + "." + s.finish);
const origin: V = [0, 0, 0];
/** @param o - Construction angles, radians. @returns The identical rotation for stock and physics.
 * Hamilton products apply the right operand first, so qY qZ qX gives local pitch, slope and yaw. */
export function rotation(o: Options): LocalPose["rotation"] {
  const x = (o.rotateX ?? 0) / 2,
    y = (o.rotateY ?? 0) / 2,
    z = (o.rotateZ ?? 0) / 2;
  if (!x && !y && !z) return [0, 0, 0, 1];
  return composePoses(
    { position: origin, rotation: [0, Math.sin(y), 0, Math.cos(y)] },
    composePoses(
      { position: origin, rotation: [0, 0, Math.sin(z), Math.cos(z)] },
      { position: origin, rotation: [Math.sin(x), 0, 0, Math.cos(x)] },
    ),
  ).rotation;
}

/** @param a - End point. @param b - Start point. @returns Displacement in asset axes. */
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param shape - A rectangular prism or convex sheet. @returns Exact index and vertex charges.
 * Hard corners need four distinct vertices per box face. An n-gon fans into n-2 triangles. */
function counts(shape: Shape) {
  const n = shape.points?.length;
  return n === undefined ? { vertices: 24, indices: 36 } : { vertices: n, indices: 3 * (n - 2) };
}

/** @param d - Single requested draft. @returns Triangle count and upper bound in bytes,
 * charging four bytes per index before choosing a narrower format per material. */
export function budget(d: Draft) {
  let triangles = 0,
    bytes = 0;
  for (const s of d.shapes) {
    const { vertices, indices } = counts(s);
    triangles += indices / 3;
    bytes += 24 * vertices + 4 * indices;
  }
  return { maxTriangles: triangles, maxBytes: bytes };
}

// Corner index bits encode the positive X, Y and Z faces respectively.
// Each cycle below is counterclockwise as viewed from the outside. The section
// reuses corner positions, but neighbouring faces keep different normals.
const faces: readonly (readonly [V, number, number, number, number])[] = [
  [[-1, 0, 0], 0, 4, 6, 2],
  [[1, 0, 0], 1, 3, 7, 5],
  [[0, -1, 0], 0, 1, 5, 4],
  [[0, 1, 0], 2, 6, 7, 3],
  [[0, 0, -1], 0, 2, 3, 1],
  [[0, 0, 1], 4, 5, 7, 6],
];

/** @param finish - Single draw role.
 * @param shapes - Ordered feature patches of this finish.
 * @returns One transferable draw. Index ranges retain the original pick identities.
 * Sizing before allocation avoids JS number arrays and concatenated scratch buffers. */
function batch(finish: Finish, shapes: readonly Shape[]): GeometryBatch {
  let vertices = 0,
    indexCount = 0;
  for (const s of shapes) {
    const n = counts(s);
    vertices += n.vertices;
    indexCount += n.indices;
  }
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(positions.length);
  const indices = vertices > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
  const surfaces: SurfaceRange[] = [];
  let v = 0,
    i = 0;
  /** @param points - Ordered planar cycle in the asset frame.
   * @param normal - Unit outward direction.
   * @param reverse - Reverse triangles for a mirrored polygon without disturbing the fan anchor. */
  function patch(points: readonly V[], normal: V, reverse = false) {
    const base = v;
    for (const point of points) {
      positions.set(point, v * 3);
      normals.set(normal, v * 3);
      v++;
    }
    for (let j = base + 2; j < v; j++) {
      indices[i++] = base;
      indices[i++] = reverse ? j : j - 1;
      indices[i++] = reverse ? j - 1 : j;
    }
  }
  for (const shape of shapes) {
    const { points, outward, center, size } = shape;
    const firstIndex = i;
    if (points && outward) {
      const [a, b, c] = points;
      if (!a || !b || !c) throw Error("Incomplete patch " + shape.id);
      const [x, y, z] = sub(b, a),
        [u, w, t] = sub(c, a);
      const nx = y * t - z * w,
        ny = z * u - x * t,
        nz = x * w - y * u;
      // An outward hint need only be in the correct half-space. Use the actual
      // cross product for lighting sloped panels instead of shading them as horizontal.
      const sign = nx * outward[0] + ny * outward[1] + nz * outward[2] < 0 ? -1 : 1;
      const length = Math.hypot(nx, ny, nz) * sign;
      if (!length) throw Error("Degenerate patch " + shape.id);
      patch(points, [nx / length, ny / length, nz / length], sign < 0);
    } else {
      const pose = { position: center, rotation: rotation(shape.options) };
      const corners: V[] = [];
      for (let n = 0; n < 8; n++)
        corners.push(
          applyPose(
            [
              (n & 1 ? 0.5 : -0.5) * size[0],
              (n & 2 ? 0.5 : -0.5) * size[1],
              (n & 4 ? 0.5 : -0.5) * size[2],
            ],
            pose,
          ),
        );
      for (const [normal, ...cycle] of faces)
        patch(
          cycle.map((n) => corners[n] as V),
          rotateVector(normal, pose.rotation),
        );
    }
    const key = slot(shape),
      previous = surfaces.at(-1);
    // Adjacent rails or boards of one semantic occurrence share an interval.
    if (previous?.slot === key)
      surfaces[surfaces.length - 1] = { ...previous, indexCount: i - previous.firstIndex };
    else surfaces.push({ slot: key, firstIndex, indexCount: i - firstIndex });
  }
  return {
    id: local(finish),
    positions,
    normals,
    indices,
    surfaces,
    mapping: { kind: "triplanar", metresPerUnit: 1 },
  };
}

/** @param d - One level only. @param signal - Optional worker cancellation.
 * @returns At most one transferable draw per active finish, independent of feature count. */
export function mesh(d: Draft, signal?: AbortSignal): GeometryBatch[] {
  const groups = new Map<Finish, Shape[]>();
  for (const s of d.shapes) {
    const group = groups.get(s.finish);
    if (group) group.push(s);
    else groups.set(s.finish, [s]);
  }
  return Array.from(groups, ([finish, shapes]) => {
    signal?.throwIfAborted();
    return batch(finish, shapes);
  });
}

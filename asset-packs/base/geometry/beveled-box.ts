import { ContractFault } from "@scenurgy/contracts";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch, LocalPose } from "@scenurgy/asset-sdk";

/** Construction input for one rounded solid and one material slot. */
export interface BeveledBoxInput {
  /** Stable SDK geometry batch. */ readonly id: LocalId;
  /** Prepared slot consuming every emitted face. */ readonly slot: LocalId;
  /** Full positive local extents in metres. */ readonly size: Vec3;
  /** Bevel radius between zero and half the shortest side, inclusive. */ readonly radius: number;
  /** Samples per corner band, a positive integer from 1 through 32. */ readonly steps: number;
  /** Proper transform to the asset frame. Defaults to identity. */ readonly pose?: LocalPose;
  /** Metres per unit of the resolved triplanar material. */ readonly materialScale: number;
  /** Optional upper bound on measured emitted triangles. */ readonly maxTriangles?: number;
  /** Optional upper bound on unique CPU buffer allocations. */ readonly maxBytes?: number;
}

/** Exact pre-allocation cost, including every nonshared backing buffer. */
export interface BeveledBoxCost {
  /** Vertex count including attribute seam duplicates. */ readonly vertices: number;
  /** Indexed triangle count. */ readonly triangles: number;
  /** Packed position, normal and index storage in bytes. */ readonly bytes: number;
}

/** Active geometric formulas for the six axis planes. U × V points along the positive fixed axis. */
const planes = [
  { axis: 0, u: 1, v: 2 },
  { axis: 1, u: 2, v: 0 },
  { axis: 2, u: 0, v: 1 },
] as const;
const signs = [-1, 1] as const;

/** Reusable sampled coordinates and exact outgoing allocation plan. */
interface GridPlan {
  /** Half size in the unposed solid frame. */ readonly half: Vec3;
  /** Core half size after removing the bevel radius. */ readonly core: Vec3;
  /** Ordered metre stations for the three face grids. */ readonly grid: readonly [
    readonly number[],
    readonly number[],
    readonly number[],
  ];
  /** Checked cost before allocation. */ readonly cost: BeveledBoxCost;
}

/** @param value - Half side. @param radius - Bevel radius. @param steps - Samples per corner band. @returns Symmetric face stations. */
function stations(value: number, radius: number, steps: number): readonly number[] {
  if (radius === 0) return [-value, value];
  const core = value - radius;
  const low = [-value];
  // The endpoints are assigned from the exact shared bounds. Computing a
  // face endpoint by repeated additions could open a one-ULP seam.
  for (let index = 1; index < steps; index++) low.push(-value + (radius * index) / steps);
  low.push(core === 0 ? 0 : -core);
  const high = low.map((sample) => -sample).reverse();
  return core === 0 ? [...low, ...high.slice(1)] : [...low, ...high];
}

/** @param input - Shape and resource admission. @returns Shared grids and exact cost. */
function plan(input: BeveledBoxInput): GridPlan {
  const [x, y, z] = input.size;
  const { radius, steps, materialScale } = input;
  if (![x, y, z, materialScale].every((value) => Number.isFinite(value) && value > 0))
    throw new ContractFault(
      "InvalidRequirement",
      "/size",
      "Expected positive metre extents and mapping scale",
    );
  if (
    !Number.isFinite(radius) ||
    radius < 0 ||
    radius > Math.min(x, y, z) / 2 ||
    !Number.isSafeInteger(steps) ||
    steps < 1 ||
    steps > 32
  )
    throw new ContractFault(
      "InvalidRequirement",
      "/bevel",
      "Invalid bevel radius or segment count",
    );
  const half: Vec3 = [x / 2, y / 2, z / 2];
  const core: Vec3 = [half[0] - radius, half[1] - radius, half[2] - radius];
  const grid = [
    stations(half[0], radius, steps),
    stations(half[1], radius, steps),
    stations(half[2], radius, steps),
  ] as const;
  for (const coordinates of grid) {
    let previous = -Infinity;
    for (const coordinate of coordinates) {
      const packed = Math.fround(coordinate);
      if (!Number.isFinite(packed) || packed <= previous)
        throw new ContractFault(
          "InvalidRequirement",
          "/bevel",
          "Face stations collapse at Float32 precision",
        );
      previous = packed;
    }
  }
  let vertices = 0,
    triangles = 0;
  for (const { u, v } of planes) {
    vertices += 2 * grid[u].length * grid[v].length;
    triangles += 4 * (grid[u].length - 1) * (grid[v].length - 1);
  }
  const bytes =
    vertices * 6 * Float32Array.BYTES_PER_ELEMENT + triangles * 3 * (vertices <= 65536 ? 2 : 4);
  const caps = [input.maxTriangles, input.maxBytes];
  if (caps.some((cap) => cap !== undefined && (!Number.isSafeInteger(cap) || cap < 0)))
    throw new RangeError("Invalid beveled geometry budget");
  if (
    (input.maxTriangles !== undefined && triangles > input.maxTriangles) ||
    (input.maxBytes !== undefined && bytes > input.maxBytes)
  )
    throw new ContractFault("BudgetExceeded", "/geometry", "Beveled box exceeds resource budget");
  return { half, core, grid, cost: { vertices, triangles, bytes } };
}

/** @param input - Valid shape and allocation envelope. @returns Exact cost before any typed geometry buffer exists. */
export function measureBeveledBoxCost(input: BeveledBoxInput): BeveledBoxCost {
  return plan(input).cost;
}

/**
 * Exact volume of the rounded solid used by the geometry routine. The
 * rectangular core contributes a box, its six faces contribute slabs,
 * its edges form three cylinders and its eight corners form one sphere.
 * @param size - Full positive XYZ dimension, in metres.
 * @param radius - Validated bevel radius in metres, at most half the thinnest extent.
 * @returns Volume in cubic metres, independent of tessellation level.
 */
export function beveledBoxVolume(size: Vec3, radius: number): number {
  const [width, height, depth] = size;
  const a = width - 2 * radius,
    b = height - 2 * radius,
    c = depth - 2 * radius;
  return (
    a * b * c +
    2 * radius * (a * b + b * c + c * a) +
    Math.PI * radius * radius * (a + b + c) +
    (4 * Math.PI * radius ** 3) / 3
  );
}

/** @param value - Point coordinate. @param half - Core extent on its axis. @returns Closest core coordinate. */
function clamp(value: number, half: number): number {
  return Math.min(half, Math.max(-half, value));
}

/**
 * Write a rigidly transformed vector without creating a quaternion or matrix
 * per vertex. `q * v * conjugate(q)` expands to `v + 2w(q × v) + 2q × (q × v)`.
 * @param buffer - Packed output storage.
 * @param offset - First component of the vertex or normal.
 * @param x - Local X component. @param y - Local Y component. @param z - Local Z component.
 * @param pose - Rigid transform, or undefined for identity.
 * @param translate - Whether this vector is a point rather than a direction.
 */
function writeVector(
  buffer: Float32Array,
  offset: number,
  x: number,
  y: number,
  z: number,
  pose: LocalPose | undefined,
  translate: boolean,
): void {
  if (pose === undefined) {
    buffer[offset] = x;
    buffer[offset + 1] = y;
    buffer[offset + 2] = z;
    return;
  }
  const [qx, qy, qz, w] = pose.rotation;
  const tx = 2 * (qy * z - qz * y),
    ty = 2 * (qz * x - qx * z),
    tz = 2 * (qx * y - qy * x);
  buffer[offset] = x + w * tx + qy * tz - qz * ty + (translate ? pose.position[0] : 0);
  buffer[offset + 1] = y + w * ty + qz * tx - qx * tz + (translate ? pose.position[1] : 0);
  buffer[offset + 2] = z + w * tz + qx * ty - qy * tx + (translate ? pose.position[2] : 0);
}

/**
 * Build the sampled exterior of a core box dilated by a sphere. Curved faces
 * agree at seams because the face grids meet before projection and the
 * closest point on the core is unique at every sampled surface point.
 * @param input - Validated metre dimensions, pose, slot and budgets.
 * @returns Deterministic transferable geometry with a complete surface partition.
 */
export function makeBeveledBox(input: BeveledBoxInput): GeometryBatch {
  const { half, core, grid, cost } = plan(input);
  if (input.pose !== undefined) {
    const squared = input.pose.rotation.reduce((sum, value) => sum + value * value, 0);
    if (
      !input.pose.position.every(Number.isFinite) ||
      !Number.isFinite(squared) ||
      Math.abs(squared - 1) > 1e-6
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/pose",
        "Expected finite position and unit orientation",
      );
  }
  const positions = new Float32Array(cost.vertices * 3),
    normals = new Float32Array(cost.vertices * 3);
  const indices =
    cost.vertices <= 65536
      ? new Uint16Array(cost.triangles * 3)
      : new Uint32Array(cost.triangles * 3);
  let vertex = 0,
    index = 0;
  const p: [number, number, number] = [0, 0, 0];
  for (const { axis, u, v } of planes) {
    for (const sign of signs) {
      const face = vertex;
      p[axis] = sign * half[axis];
      const width = grid[u].length;
      for (const vs of grid[v]) {
        p[v] = vs;
        for (const us of grid[u]) {
          p[u] = us;
          if (input.radius === 0) {
            writeVector(positions, 3 * vertex, p[0], p[1], p[2], input.pose, true);
            writeVector(
              normals,
              3 * vertex,
              axis === 0 ? sign : 0,
              axis === 1 ? sign : 0,
              axis === 2 ? sign : 0,
              input.pose,
              false,
            );
          } else {
            const x = clamp(p[0], core[0]),
              y = clamp(p[1], core[1]),
              z = clamp(p[2], core[2]);
            const dx = p[0] - x,
              dy = p[1] - y,
              dz = p[2] - z;
            // The fixed face coordinate keeps this vector nonzero for any
            // positive bevel. Normalize once for both surface and normal.
            const length = Math.hypot(dx, dy, dz),
              nx = dx / length,
              ny = dy / length,
              nz = dz / length;
            writeVector(
              positions,
              3 * vertex,
              x + nx * input.radius,
              y + ny * input.radius,
              z + nz * input.radius,
              input.pose,
              true,
            );
            writeVector(normals, 3 * vertex, nx, ny, nz, input.pose, false);
          }
          vertex++;
        }
      }
      for (let row = 0; row < grid[v].length - 1; row++) {
        for (let column = 0; column < width - 1; column++) {
          const start = face + row * width + column;
          const right = start + 1,
            up = start + width,
            diagonal = up + 1;
          // Cyclic axes produce positive outward winding by construction.
          // Reversing only the negative side preserves outward normals.
          indices[index++] = start;
          indices[index++] = sign > 0 ? right : diagonal;
          indices[index++] = sign > 0 ? diagonal : right;
          indices[index++] = start;
          indices[index++] = sign > 0 ? diagonal : up;
          indices[index++] = sign > 0 ? up : diagonal;
        }
      }
    }
  }
  return {
    id: input.id,
    positions,
    normals,
    indices,
    mapping: { kind: "triplanar", metresPerUnit: input.materialScale },
    surfaces: [{ firstIndex: 0, indexCount: indices.length, slot: input.slot }],
  };
}

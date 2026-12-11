import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";

/** The renderer consumes geometry and one bounded availability code, not a
 * water right, a collision surface, discharge or a navigation certificate. */
export type LakeLayer =
  | {
      readonly kind: "WaterMesh";
      readonly positions: Float32Array;
      readonly normals: Float32Array;
      readonly indices: Uint32Array;
      readonly areaM2: number;
    }
  | { readonly kind: "NoLocalLake" | "Unknown" | "BudgetExceeded" };
const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null;

/** Validate the actual typed-array payload before allocating a GPU mesh. The
 * visual accepts only one closed positive-area horizontal lake per bank. */
export function decodeLakeLayer(v: unknown, cell: SurfaceCell): LakeLayer {
  if (!record(v)) throw new Error("Missing terrain water layer");
  if (v.kind === "NoLocalLake" || v.kind === "Unknown" || v.kind === "BudgetExceeded")
    return { kind: v.kind };
  if (
    v.kind !== "WaterMesh" ||
    v.touchesTileBoundary !== false ||
    !record(v.cell) ||
    v.cell.x !== cell.x ||
    v.cell.z !== cell.z ||
    !(v.positions instanceof Float32Array) ||
    !(v.normals instanceof Float32Array) ||
    !(v.indices instanceof Uint32Array) ||
    typeof v.areaM2 !== "number" ||
    !Number.isFinite(v.areaM2) ||
    v.areaM2 <= 0 ||
    v.areaM2 > 4096.01
  )
    throw new Error("Invalid or open terrain lake");
  const { positions: p, normals: n, indices: i } = v;
  if (
    ![p, n, i].every(
      (a) => a.buffer instanceof ArrayBuffer && a.byteLength === a.buffer.byteLength,
    ) ||
    p.byteLength + n.byteLength + i.byteLength > 192 * 1024 ||
    p.length < 9 ||
    p.length % 3 !== 0 ||
    n.length !== p.length ||
    i.length < 3 ||
    i.length % 3 !== 0 ||
    i.length > 3 * 2048
  )
    throw new Error("Invalid terrain lake allocation");
  for (let j = 0; j < p.length; j += 3) {
    const x = p[j] ?? NaN,
      y = p[j + 1] ?? NaN,
      z = p[j + 2] ?? NaN;
    if (
      !Number.isFinite(x + y + z) ||
      x < 0 ||
      z < 0 ||
      x > surfaceCellMetres ||
      z > surfaceCellMetres ||
      Math.abs(y) > 23 ||
      y !== p[1] ||
      n[j] !== 0 ||
      n[j + 1] !== 1 ||
      n[j + 2] !== 0
    )
      throw new Error("Invalid terrain lake vertex");
  }
  for (const k of i) if (k >= p.length / 3) throw new Error("Invalid terrain lake face");
  let area = 0;
  for (let j = 0; j < i.length; j += 3) {
    const a = (i[j] ?? NaN) * 3,
      b = (i[j + 1] ?? NaN) * 3,
      c = (i[j + 2] ?? NaN) * 3;
    const ax = p[a] ?? NaN,
      az = p[a + 2] ?? NaN;
    const twice =
      ((p[b + 2] ?? NaN) - az) * ((p[c] ?? NaN) - ax) -
      ((p[b] ?? NaN) - ax) * ((p[c + 2] ?? NaN) - az);
    if (!(twice > 0)) throw new Error("Degenerate or reversed terrain lake face");
    area += twice / 2;
  }
  if (Math.abs(area - v.areaM2) > Math.max(1e-5, area * 1e-5))
    throw new Error("Terrain lake area differs from rendered topology");
  return { kind: "WaterMesh", positions: p, normals: n, indices: i, areaM2: v.areaM2 };
}

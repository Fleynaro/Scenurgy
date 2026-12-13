import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Ray } from "@babylonjs/core/Culling/ray";
import type { SiteGeometry, SiteBatch, Cell } from "@scenurgy/settlement-pack";
import type { SiteContactSource } from "../../../apps/client/rendering/site/physical-surfaces";
import { projection } from "./slope-evidence";
import { matchingFaces } from "./contour-measure";

type Page = { mesh: SiteGeometry; offset: Cell };
type Face = { a: Vector3; b: Vector3; c: Vector3 };
const point = (b: SiteBatch, i: number) => Vector3.FromArray(b.positions, 3 * Number(b.indices[i]));

/** @param mesh - Unmodified delivered resident or distant page.
 * @param contacts - Optional physical input before cooking.
 * @returns Actual closed pieces, each keyed by its signed stable address.
 * Packet boundaries can split a shell, so merge by address, not material. */
export function minerals(mesh: SiteGeometry, contacts?: SiteContactSource) {
  const shells = new Map<string, Face[]>(),
    ordered: Face[] = [];
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (!p.part.startsWith("outcrop:") || p.owner) continue;
      if (b.material !== "stone") throw Error("Wrong mineral medium");
      let faces = shells.get(p.part);
      if (!faces) {
        faces = [];
        shells.set(p.part, faces);
      }
      for (let t = p.firstFace * 3; t < (p.firstFace + p.faceCount) * 3; t += 3) {
        const f = { a: point(b, t), b: point(b, t + 1), c: point(b, t + 2) };
        faces.push(f);
        ordered.push(f);
      }
    }
  if (contacts && matchingFaces({ facets: ordered }, contacts) !== ordered.length)
    throw Error("Visual-only shell");
  return shells;
}

/** @param faces - Actual disjoint draw triangles of one closed rock.
 * @returns Two independent Babylon ray hits and signed volume. The centre
 * uses distinct positions, not how often a page repeats indexed vertices. */
export function chord(faces: Face[]) {
  const edges = new Set<string>(),
    unique = new Map<string, Vector3>();
  const key = (p: Vector3) => p.asArray().join(",");
  for (const { a, b, c } of faces) {
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const i = key(p),
        j = key(q);
      unique.set(i, p);
      const id = i + "|" + j;
      if (i === j || edges.has(id)) throw Error("Invalid directed mineral edge");
      if (!edges.delete(j + "|" + i)) edges.add(id);
    }
  }
  if (edges.size) throw Error("Unsealed rock");
  const vertices = [...unique.values()];
  const centre = vertices.reduce((v, p) => v.add(p)).scale(1 / vertices.length);
  const { x, z } = centre;
  const beam = new Ray(new Vector3(x, 80, z), new Vector3(0, -1, 0), 100, 1e-10);
  let volume = 0,
    low = Infinity,
    high = -Infinity;
  for (const { a, b, c } of faces) {
    const cross = b.subtract(a).cross(c.subtract(a));
    volume += Vector3.Dot(cross, a.subtract(centre)) / 6;
    const hit = beam.intersectsTriangle(a, b, c);
    if (!hit) continue;
    low = Math.min(low, 80 - hit.distance);
    high = Math.max(high, 80 - hit.distance);
  }
  if (!(volume > 0 && high > low)) throw Error("Unmeasured mineral shell");
  return { x, z, low, high, span: high - low, volume, vertices };
}

/** @param a - Archive. @param b - Candidate with unchanged part geometry order.
 * @returns Geometrically identical authored or non-mineral bytes.
 * Require the same signed IDs, pigments, topology and near XZ throughout.
 * Changed shells are the only range allowed different Y and shading. */
export function compare(a: SiteGeometry, b: SiteGeometry) {
  const changed = new Set<string>();
  if (a.batches.length !== b.batches.length) throw Error("Draw count drift");
  for (const [n, t] of a.batches.entries()) {
    const v = b.batches[n];
    if (
      !v ||
      v.material !== t.material ||
      JSON.stringify(v.parts) !== JSON.stringify(t.parts) ||
      !Buffer.from(t.indices.buffer).equals(Buffer.from(v.indices.buffer)) ||
      !Buffer.from(t.colors.buffer).equals(Buffer.from(v.colors.buffer))
    )
      throw Error("Changed material, attribution or index");
    for (const p of t.parts) {
      const stone = !p.owner && p.part.startsWith("outcrop:");
      for (let j = 3 * p.firstFace; j < 3 * (p.firstFace + p.faceCount); ++j) {
        const k = Number(t.indices[j]) * 3;
        for (let i = k; i < k + 3; ++i) {
          if (t.positions[i] === v.positions[i] && t.normals[i] === v.normals[i]) continue;
          if (!stone) throw Error("Changed non-mineral geometry: " + p.part);
          if (a.detail === "near" && i !== k + 1 && t.positions[i] !== v.positions[i])
            throw Error("Moved outcrop");
          changed.add(p.part);
        }
      }
    }
  }
  return changed;
}

/** @param pages - Dereferenced land, including neighbouring owners.
 * @param pitch - Station interval. @param burial - Installed chord fraction.
 * @param bank - Also admit independently clipped earth adjacent to wet triangles.
 * @returns A bearing verifier reading real transferred earth, not the
 * sampler or the production fit. */
export function bearing(pages: Page[], pitch: number, burial: number, bank = false) {
  const land = projection(pages, pitch);
  const dry = (part: string) => part === "ground" || (bank && part === "bank");
  return (faces: Face[], offset: Cell = [0, 0], before?: ReturnType<typeof chord>) => {
    const v = chord(faces);
    const hit = land(v.x + offset[0], v.z + offset[1]);
    if (!hit || !dry(hit.part)) throw Error("No dry mineral bearing");
    const error = Math.abs(hit.y - v.low - v.span * burial);
    if (v.low >= hit.y || v.high <= hit.y || error > 0.00005)
      throw Error(
        "Mis-seated mineral: " +
          JSON.stringify({ x: v.x, z: v.z, low: v.low, high: v.high, hit, error }),
      );
    // Recover the applied shear by least squares from changed vertices.
    // The two measured slopes must agree in direction with independent
    // central-secants raycasts of the received substrate, even across
    // page boundaries. A centre-only translation would otherwise pass.
    const dx = v.vertices.map((p) => p.x - v.x),
      dz = v.vertices.map((p) => p.z - v.z);
    const span = (a: number[]) => Math.min(-Math.min(...a), Math.max(...a));
    const u = span(dx),
      w = span(dz);
    if (before) {
      const yAt = (x: number, z: number) => {
        const q = land(v.x + offset[0] + x, v.z + offset[1] + z);
        if (!q || !dry(q.part)) throw Error("Missing dry secant");
        return q.y;
      };
      const sx = (yAt(u, 0) - yAt(-u, 0)) / (2 * u),
        sz = (yAt(0, w) - yAt(0, -w)) / (2 * w);
      const dot = (a: number[], b: number[]) => a.reduce((sum, p, i) => sum + p * Number(b[i]), 0);
      const dy = v.vertices.map((p, i) => p.y - Number(before.vertices[i]?.y));
      const xx = dot(dx, dx),
        xz = dot(dx, dz),
        zz = dot(dz, dz),
        xy = dot(dx, dy),
        zy = dot(dz, dy);
      const det = xx * zz - xz * xz,
        gx = (xy * zz - zy * xz) / det,
        gz = (zy * xx - xy * xz) / det;
      const tilt = Math.hypot(gx, gz),
        slope = Math.hypot(sx, sz);
      if (
        !(
          tilt <= Math.min(0.85, slope) + 0.0003 &&
          tilt >= Math.min(0.01, slope) - 0.0003 &&
          gx * sx + gz * sz >= -1e-7 &&
          Math.abs(gx * sz - gz * sx) < 0.0003 * Math.max(1, slope)
        )
      )
        throw Error("Unmeasured shell tilt " + JSON.stringify({ sx, sz, gx, gz }));
      const shift = v.low - before.low;
      if (
        dy.some(
          (y, i) =>
            Math.abs(y - shift - gx * Number(dx[i]) - gz * Number(dz[i])) > 0.00005 ||
            Math.abs(y - shift) > 0.72 * v.span + 0.00005,
        )
      )
        throw Error("Non-affine mineral bed");
    }
    return { ...v, y: hit.y, error, u, w };
  };
}

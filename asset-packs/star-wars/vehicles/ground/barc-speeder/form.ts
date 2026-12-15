import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { Stock } from "../../../shared/deck-vehicle/controls";
import { side, type Skin } from "../../../shared/deck-vehicle/skin";
import type { BarcRecipe } from "./index";
import { describe, groups } from "./identity";

type Kit = Skin<BarcRecipe & Stock>;
type Piece = readonly [id: number, count: number, data: string];
const unit = 4.83 / (2.344086170196533 + 2.399970293045044);
const origin = (2.344086170196533 - 2.399970293045044) / 2;
const base = 0.19104871153831482;
export const size: Vec3 = [1.39082 * unit, (1.41401 - base) * unit, 4.83];

/** @param p - Admitted vehicle dimensions. @param at - Deck origin in metres.
 * @param yaw - Placement angle, radians. @returns Paired drawing and world
 * transforms. Artist axes are side, aft, up. Rotate into +Y up, +Z forward.
 * The minimum Z in the drawing is under the stirrups, not under the cowl. */
export function basis(p: BarcRecipe, at: Vec3, yaw: number) {
  const local = (x: number, aft: number, up: number): Vec3 => [
    x * unit,
    (up - base) * unit + p.lift / p.height,
    (origin - aft) * unit,
  ];
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const world = (x: number, aft: number, up: number): Vec3 => {
    const [r, h, z] = local(x, aft, up);
    return [
      at[0] + p.scale * (r * p.breadth * c + z * p.spine * s),
      at[1] + p.scale * h * p.height,
      at[2] + p.scale * (z * p.spine * c - r * p.breadth * s),
    ];
  };
  return { local, world };
}
type Local = ReturnType<typeof basis>["local"];

/** @param item - One immutable component of the requested optical tier.
 * @param point - Local transform. @returns Only the measured coordinates
 * and normals. No texture decoding, image URI or runtime GLB dependency. */
function unpack(item: Piece, point: Local) {
  const [, count, data] = item;
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const vertices: Vec3[] = [],
    normals: Vec3[] = [];
  for (let i = 0; i < count * 9; i += 9) {
    vertices.push(
      point(
        view.getInt16(i, true) / 12500,
        view.getInt16(i + 2, true) / 12500,
        view.getInt16(i + 4, true) / 12500,
      ),
    );
    normals.push([view.getInt8(i + 6), view.getInt8(i + 8), -view.getInt8(i + 7)]);
  }
  return { view, vertices, normals, start: count * 9 };
}

/** @param mesh - One seam-preserving optical component. @param m - Drawing writer.
 * @param paint - Substance slot. A decimated corner may have originally faced
 * across a sharp bend. Fall back to its actual facet if that normal now grazes
 * the face. The deck kit applies the inverse-transpose shape transform next. */
function write(
  mesh: ReturnType<typeof unpack>,
  m: Kit,
  paint: ReturnType<typeof describe>["paint"],
) {
  const { view, vertices, normals, start } = mesh;
  for (let j = start; j < view.byteLength; j += 6) {
    const i = view.getUint16(j, true),
      k = view.getUint16(j + 2, true),
      l = view.getUint16(j + 4, true);
    const a = vertices[i],
      b = vertices[k],
      c = vertices[l],
      na = normals[i],
      nb = normals[k],
      nc = normals[l];
    if (!a || !b || !c || !na || !nb || !nc) throw Error("Broken BARC face");
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2],
      u = c[0] - a[0],
      v = c[1] - a[1],
      w = c[2] - a[2];
    const n: Vec3 = [y * w - z * v, z * u - x * w, x * v - y * u];
    const threshold = 57 * Math.hypot(...n);
    const good = (p: Vec3) => n[0] * p[0] + n[1] * p[1] + n[2] * p[2] > threshold;
    m.face(
      paint,
      n,
      a,
      b,
      c,
      undefined,
      good(na) && good(nb) && good(nc) ? (p) => (p === a ? na : p === b ? nb : nc) : false,
    );
  }
}

/** @param m - Local writer. @param point - Source axes to local XYZ.
 * @param sign - Side of the steering stem. @param n - Number of rim samples.
 * The rubber profile rises just above the measured 30 mm handle. Keep the
 * ring roots inside the handle and each outer bead clear of its metal cap. */
function bands(m: Kit, point: Local, sign: number, n: number) {
  const f = side(point(sign * 0.2375, 0.307, 1.36), sign);
  for (let i = 0; i < m.p.ribs; i++) {
    const offset = 0.116 * unit * ((i + 0.5) / m.p.ribs - 0.5);
    const r = unit * 0.027,
      R = unit * 0.032,
      h = unit * 0.0032;
    m.ring("joint", f, [r, r, offset - h], [R, R, offset], n);
    m.ring("joint", f, [R, R, offset], [r, r, offset + h], n);
  }
}

/** @param m - Drawing writer. @param point - Source axes to local XYZ.
 * The static contact proxy follows the three stations of the hull, outer
 * pods and separate foot supports. It is not animated by the inspection lift. */
function proxy(m: Kit, point: Local) {
  if (m.contact.length) return;
  const box = (x: number, aft: number, h: number, w: number, d: number, l: number) => {
    m.box(point(x, aft, h), [unit * w, unit * d, unit * l], null, true);
  };
  box(0, -1.67, 0.656, 0.67, 0.283, 1.44);
  box(0, -0.465, 0.673, 0.38, 0.284, 1.36);
  box(0, 0.64, 0.684, 0.4, 0.32, 1.13);
  box(0, 0.075, 0.942, 0.27, 0.22, 0.54);
  box(0, 1.08, 1.1, 0.19, 0.57, 0.165);
  box(0, 1.686, 0.775, 0.48, 0.45, 1.2);
  for (const sign of [-1, 1]) {
    box(0.446 * sign, 1.58, 0.837, 0.239, 0.29, 0.97);
    box(0.22 * sign, 0.24, 0.238, 0.12, 0.072, 0.072);
    box(0.235 * sign, 0.307, 1.355, 0.162, 0.056, 0.06);
  }
}

/** @param p - Checked geometry parameters. @param quality - Local relief cap.
 * @param point - Drawing frame. @returns A deterministic two-pass drawing.
 * Boundaries of the source material islands were pinned while reducing the
 * stock offline. Skip only whole small fittings; preserve all logical names. */
export async function prepare(p: BarcRecipe, quality: GalleryGeometryQuality, point: Local) {
  const { stock } =
    p.lod === 2
      ? await import("./far.stock")
      : p.lod === 1
        ? await import("./medium.stock")
        : await import("./near.stock");
  const samples = p.lod !== 0 ? 0 : quality === "ultra" ? 10 : quality === "high" ? 6 : 0;
  const items = stock.map((item) => {
    const part = describe(item[0]);
    const visible = part.last >= p.lod && !(quality === "eco" && part.last === 0);
    return { part, mesh: visible ? unpack(item, point) : undefined };
  });
  return (m: Kit) => {
    for (const [key, role] of Object.entries(groups)) m.partId(key, role);
    for (const { part, mesh } of items) {
      m.partId(part.path, part.role);
      if (mesh) write(mesh, m, part.paint);
      if (samples && part.role === "grip")
        bands(m, point, part.path.endsWith("Right") ? 1 : -1, samples);
    }
    proxy(m, point);
  };
}

import { mask } from "./surface-mask";
import { lampDetail } from "./lens";
import type { V, Paint, Pen } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";

// Ignore the author's texture seams: positions, shading normals and indices
// are sufficient. The shader still projects Scenurgy's own paint in metres.
type Vertex = { position: V; normal: V };
type Mesh = { vertices: Vertex[]; index: Uint16Array };
const cache = new Map<string, Mesh>();

/** @param encoded - One surface, one distance level, little-endian.
 * @returns A shared immutable rest shape. No meshes are decoded when the
 * provider builds its semantic inventory or enumerates gallery settings. */
function read(encoded: string): Mesh {
  const cached = cache.get(encoded);
  if (cached) return cached;
  const buffer = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const data = new DataView(buffer.buffer);
  const count = data.getUint16(0, true);
  const vertices: Vertex[] = [];
  let offset = 2;
  for (let i = 0; i < count; i++, offset += 9) {
    const coord = (n: number) => data.getInt16(offset + 2 * n, true) / 10000;
    // Transform a normal by the inverse transpose of the diagonal scale.
    // Pen normalises again on output; preserve split normals at shut lines.
    const normal = (n: number) => data.getInt8(offset + 6 + n) / 127;
    vertices.push({
      position: [coord(0), coord(1), coord(2)],
      normal: [normal(0) / 0.85, normal(1) / 0.95, normal(2) / 0.83],
    });
  }
  const index = new Uint16Array((data.byteLength - offset) / 2);
  for (let i = 0; i < index.length; i++) index[i] = data.getUint16(offset + 2 * i, true);
  const mesh = { vertices, index };
  cache.set(encoded, mesh);
  return mesh;
}

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** @param m - Live geometry writer. @param paint - Native editable finish.
 * @param encoded - Requested rigid island. @param station - Car-frame morph.
 * @returns Nothing. Keep the indexed donor triangles on the native semantic
 * owners, including sharp normals. Welding at distance can flip a sliver:
 * orient it towards the mean original normal before reusing a split normal. */
function emit(
  m: Pen,
  paint: Paint,
  encoded: string,
  station: (point: V) => V,
  id: string,
  kind: string,
  p: TenParameters,
) {
  const { vertices, index } = read(encoded);
  const points = vertices.map(({ position }) => station(position));

  if (kind === "head") lampDetail(m, points, index, p);
  const cut =
    (kind === "door" && ["spear", "rally", "track"].includes(p.livery)) ||
    kind === "roof" ||
    kind === "skin" ||
    (id === "boot" && kind === "body")
      ? mask(m, paint, id, p)
      : undefined;
  for (let t = 0; t < index.length; t += 3) {
    const i = Number(index[t]),
      j = Number(index[t + 1]),
      k = Number(index[t + 2]);
    const a = points[i],
      b = points[j],
      c = points[k];
    const A = vertices[i]?.normal,
      B = vertices[j]?.normal,
      C = vertices[k]?.normal;
    if (!a || !b || !c || !A || !B || !C) throw new Error("Corrupt VAZ-2110 panel");
    // The donor separates the GL and 16V dies with a 3 mm gap. Hide the
    // latter on the ordinary eight-valve car, including its dark backing.
    if (
      id === "boot.rightBadge" &&
      !p.valveBadge &&
      Math.abs(a[0] + b[0] + c[0]) > 3 * 0.4395 * 0.85
    )
      continue;
    // The tow loop is the sole outboard island in the left fog well. Do
    // not leave it hanging over the factory blank on unmodified cars.
    if (id === "front.leftDuct" && kind === "gunmetal" && !p.towLoop && a[0] > 0.46) continue;
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      ex = c[0] - a[0],
      ey = c[1] - a[1],
      ez = c[2] - a[2];
    const n: V = [dy * ez - dz * ey, dz * ex - dx * ez, dx * ey - dy * ex];
    const size = dot(n, n);
    if (size < 1e-16) continue;
    const sign = dot(n, A) + dot(n, B) + dot(n, C) < 0 ? -1 : 1;
    const exterior: V = [n[0] * sign, n[1] * sign, n[2] * sign];
    const threshold = Math.sqrt(size) * 0.18;
    const safe = (v: V) => (dot(exterior, v) > threshold ? v : exterior);
    if (cut)
      cut(exterior, [
        { point: a, normal: safe(A) },
        { point: b, normal: safe(B) },
        { point: c, normal: safe(C) },
      ]);
    else m.face(paint, exterior, a, b, c, undefined, (q) => safe(q === a ? A : q === b ? B : C));
  }
}

/** @param kind - Paint island. @param p - Independent controls.
 * @returns A surface finishing operation. Enamel and chip damage remain
 * attached to the correct owner, not to a single imported material. */
export function coating(kind: string, p: TenParameters): Paint {
  const beam = p.bumperTrim === "painted" ? "body" : p.bumperTrim === "black" ? "black" : "accent";
  switch (kind) {
    case "skin":
      return p.contrastBonnet ? "accent" : "body";
    case "roof":
      return p.livery === "roof" || p.livery === "blackout" ? "accent" : "body";
    case "door":
    case "quarter":
    case "sill":
      return "body";
    case "post":
      return p.windowTrim === "body" ? "body" : p.windowTrim;
    case "beam":
      return beam;
    case "chin":
      return p.apron === "matching"
        ? beam
        : p.apron === "painted"
          ? "body"
          : p.apron === "contrast"
            ? "accent"
            : "carbon";
    case "skirt":
      return p.livery === "lower"
        ? "accent"
        : p.livery === "blackout"
          ? "black"
          : p.sideSkirts === "contrast"
            ? "accent"
            : p.sideSkirts === "carbon"
              ? "carbon"
              : "body";
    case "corner":
      return p.indicators === "amber" ? "amber" : "reflector";
    case "reflex":
      return p.tailStrip === "ruby" ? "red" : p.tailStrip === "smoked" ? "lens" : "body";
    default:
      return kind as Paint;
  }
}
const datums = [0, 0.0305, 0.0781] as const;
const snap = (v: number, step: number) => (step ? Math.round(v / step) * step : v);

/** @param m - Active representation.
 * @param encoded - Donor geometry for one paintable region.
 * @param id - Stable damage and interaction key.
 * @param kind - Finish name before substitution.
 * @param p - All effective options.
 * @returns Nothing. Projection is continuous at both axles: rescale front
 * and rear overhangs independently, never stretch the wheelbase for tuning.
 * Snapped LODs retain exact end planes and the same tyre contact stations. */
export function form(m: Pen, encoded: string, id: string, kind: string, p: TenParameters) {
  const step = datums[m.level] ?? 0;
  const head = snap(2.5613, step);
  const tail = snap(2.5464, step);
  const axle = 2.492 / (1.591 + 1.411);
  const fore = 0.829 / (head - 1.591),
    aft = 0.944 / (tail - 1.411);
  const coat = coating(kind, p);
  const station = ([u, v, w]: V): V => {
    const z =
      w > 1.591
        ? 1.3035 + (w - 1.591) * fore
        : w < -1.411
          ? -1.1885 + (w + 1.411) * aft
          : -1.1885 + (w + 1.411) * axle;
    // Preserve the crown of the roof, raise the lower stock valance relative
    // to the tuned shell, and keep the instrument pack below the glass foot.
    let y = 0.666 + 0.948 * v + 0.063 * smooth((-v - 0.31) / 0.245);
    const sill = id.endsWith("Sill") || (kind === "skirt" && !id.endsWith("Door"));
    if (kind === "chin" || (kind === "void" && id.startsWith("front")))
      y -= (p.apronDrop / 1000) * smooth((-0.324 - v) / 0.137);
    if (sill) y -= (p.rockerDepth / 1000) * smooth((-0.335 - v) / 0.103);
    let x = u * 0.85;
    if (Math.abs(x) > 0.62 && Math.abs(z + 1.1885) < 0.39) {
      const lip = smooth(1 - Math.abs(z + 1.1885) / 0.39) * smooth(1 - Math.abs(y - 0.55) / 0.24);
      y += (0.102 - p.rearArchDrop / 1000) * lip;
    }
    // Plate cove presses into the beam rather than moving its end point.
    if (kind === "white" && id.endsWith("Reverse") && !step) {
      // The donor lens was a broad rectangle with its pattern in a UV map.
      // Shape the bright inset itself and leave a red border on the housing.
      const t = clamp((v + 0.0225) / 0.1759);
      x = Math.sign(x) * (0.373 + 0.016 * t + (Math.abs(x) - 0.363) * (0.94 - 0.29 * t));
      y = 0.674 + 0.121 * t;
      return [x, y + p.ride / 1000, z - 0.01 - 0.012 * t];
    }
    const cove = kind === "beam" && Math.abs(u) < 0.345 ? smooth((0.345 - Math.abs(u)) / 0.065) : 0;
    const depth =
      0.016 *
      (1 - p.plateCove) *
      cove *
      smooth((Math.abs(w) - 2.3) / 0.12) *
      smooth(((z > 0 ? head : tail) - Math.abs(w)) / 0.022);
    // Keep the visible edge of the rear cove outside its undertray.
    const backing =
      id === "body" && kind === "void" && z < -1.995 ? 0.034 * smooth((-z - 1.995) / 0.081) : 0;
    return [x, y + p.ride / 1000, z + backing - Math.sign(z) * depth];
  };
  emit(m, coat, encoded, station, id, kind, p);
}

/** @param data - One side skin, independent of the trim drawing.
 * @param vertical - Solve bonnet height instead of the side skin width.
 * @returns Section interpolator for bonded mouldings. Work in rest space
 * so changing the spring seats does not change the adhesion surface. The
 * queried strips are above the rolled sill and outside the arch morph. */
export function stripSeat(data: string, vertical = false) {
  const { vertices, index } = read(data);
  return (z: number, y: number, fallback: number) => {
    const u = vertical ? y / 0.85 : (y - 0.666) / 0.948;
    const col = vertical ? 0 : 1;
    const v =
      z > 1.3035
        ? 1.591 + ((z - 1.3035) * (2.5613 - 1.591)) / 0.829
        : z < -1.1885
          ? -1.411 + ((z + 1.1885) * (2.5464 - 1.411)) / 0.944
          : ((z + 1.1885) * 3.002) / 2.492 - 1.411;
    let width = 0;
    for (let i = 0; i < index.length; i += 3) {
      const a = vertices[Number(index[i])]?.position,
        b = vertices[Number(index[i + 1])]?.position,
        c = vertices[Number(index[i + 2])]?.position;
      if (
        !a ||
        !b ||
        !c ||
        Math.max(a[col], b[col], c[col]) < u ||
        Math.min(a[col], b[col], c[col]) > u
      )
        continue;
      const ax = b[2] - a[2],
        ay = b[col] - a[col],
        bx = c[2] - a[2],
        by = c[col] - a[col];
      const det = ax * by - ay * bx;
      if (Math.abs(det) < 1e-10) continue;
      const s = ((v - a[2]) * by - (u - a[col]) * bx) / det;
      const t = ((u - a[col]) * ax - (v - a[2]) * ay) / det;
      if (Math.min(s, t, 1 - s - t) < -0.00001) continue;
      const station = vertical
        ? 0.666 + 0.948 * (a[1] + s * (b[1] - a[1]) + t * (c[1] - a[1]))
        : 0.85 * Math.abs(a[0] + s * (b[0] - a[0]) + t * (c[0] - a[0]));
      width = Math.max(width, station);
    }
    return width > (vertical ? 0.568 : 0.688) ? width : fallback;
  };
}

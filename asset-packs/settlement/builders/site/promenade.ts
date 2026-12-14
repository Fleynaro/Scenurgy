import { issuedPromenade, promenadeLandings } from "../../site/regions/materialization";
import type { SiteFrontier } from "../../site/frontier";
import { promenadeCuts, type PromenadeBand } from "../../site/regions/promenade";
import { roadSection } from "../../site/road-profile";
import type { Cell } from "../../site/model";
import type { SitePoint } from "./stream";
import { pavingTint } from "./street-section";

type Kind = keyof typeof pavingTint;
interface Panel {
  readonly part: string;
  readonly tint: number;
  readonly points: readonly SitePoint[];
}

// The four (occasionally five) corners of a physical offset band are cut
// in station-local metres. Outside coordinates never enter the packet.
// Split a segment in one canonical direction, including on another page.
function clip(shape: readonly Cell[], edge: number, sign: number): Cell[] {
  const out: Cell[] = [];
  let last = shape.at(-1);
  if (!last) return out;
  for (const p of shape) {
    const a = (last[1] - edge) * sign,
      b = (p[1] - edge) * sign;
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) {
      const [l, r] = last[0] < p[0] ? [last, p] : [p, last];
      out.push([l[0] + (r[0] - l[0]) * ((edge - l[1]) / (r[1] - l[1])), edge]);
    }
    if (b >= 0) out.push(p);
    last = p;
  }
  return out;
}

/** @param band - Reopened rational alignment and two tangent scales.
 * @param pitch - Metres per station. @param x - Signed X. @param z - Signed Z.
 * @param y - Physical road surface elevation. @param landing - Door arm mask.
 * @param emit - Upward, disjoint native faces. No old hub is left underneath.
 *
 * Clip the six real bands rather than rotating a stripe on top of an
 * orthogonal path. The centre and both kerb lines can move across a
 * side boundary or through a corner. Exact return headings match existing
 * public paving. Edition 1.1 paves remaining whole station setbacks;
 * measured walks in 1.2 leave the real ground visible outside the offset.
 * Measured landings have an explicit width, so both halves agree with the
 * provider even when its owner is not resident in this page. */
export function promenadePanels(
  band: PromenadeBand,
  pitch: number,
  x: number,
  z: number,
  y: number,
  landing: number,
  emit: (p: Panel) => void,
): void {
  const positive = band.axis === 0 ? 1 : 2,
    negative = positive << 2;
  if (landing !== 0 && landing !== positive && landing !== negative)
    throw Error("Invalid promenade landing");
  const c = band.axis === 0 ? z : x;
  const [a, b] = promenadeCuts(band, c, pitch);
  const r = pitch / 2,
    half = roadSection(pitch).pathHalf;
  const low = landing === negative ? -half : -r,
    high = landing === positive ? half : r;
  const projected = ({ centre, edge, half, outer }: typeof a) => [
    outer === undefined ? -3 * pitch : centre - outer,
    centre - edge,
    centre - half,
    centre,
    centre + half,
    centre + edge,
    outer === undefined ? 3 * pitch : centre + outer,
  ];
  const left = projected(a),
    right = projected(b);
  const id = ["street", "promenade", x, z].join(".");
  const add = (key: string, tint: number, polygon: readonly Cell[]) => {
    const points = polygon.map(([u, v]): SitePoint => (band.axis === 0 ? [u, y, v] : [v, y, u]));
    if (band.axis === 1) points.reverse();
    if (points.length < 3) return;
    if (points.length <= 4) {
      emit({ part: id + "." + key, tint, points });
      return;
    }
    // The independent indexed reader admits triangles and quads only.
    const origin = points[0];
    if (!origin) throw Error("Missing promenade corner");
    for (let k = 2; k < points.length; k++) {
      const one = points[k - 1],
        two = points[k];
      if (!one || !two) throw Error("Torn promenade cell");
      emit({ part: [id, key, k].join("."), tint, points: [origin, one, two] });
    }
  };
  const bands: readonly Kind[] = ["walk", "kerb", "lane", "lane", "kerb", "walk"];
  for (const [j, kind] of bands.entries()) {
    if (
      band.walkWidth !== undefined &&
      ((landing === positive && j === 5) || (landing === negative && j === 0))
    ) {
      // Crossing this station's landing side in longitudinal order:
      // outer edge on the left cut, full dropped lip on the two centre
      // quarters and outer edge on the right cut. The flare never enters
      // the kerb or narrows the requested walk: each endpoint is at least
      // the required width away, and all intermediate boundaries are affine.
      // Only the original two exact rectangular landing panels are reserved.
      const sign = j === 0 ? -1 : 1;
      const inner = (u: number) => {
        const t = (u + r) / pitch;
        return (1 - t) * (a.centre + sign * a.edge) + t * (b.centre + sign * b.edge);
      };
      const strip = (name: string, u: number, v: number, l: number, m: number) => {
        const poly: Cell[] = [
          [u, inner(u)],
          [u, l],
          [v, m],
          [v, inner(v)],
        ];
        if (sign < 0) poly.reverse();
        add(name, pavingTint.walk, poly);
      };
      strip("flare.start", -r, -half, Number(left[j === 0 ? 0 : 6]), sign * r);
      strip("walk." + String(j), -half, half, sign * half, sign * half);
      strip("flare.end", half, r, sign * r, Number(right[j === 0 ? 0 : 6]));
      continue;
    }
    const shape: Cell[] = [
      [-r, Number(left[j])],
      [-r, Number(left[j + 1])],
      [r, Number(right[j + 1])],
      [r, Number(right[j])],
    ];
    // A clipped outer station may carry no stone at all. Its dry ground
    // remains reserved and physically present, but it is not a road fill.
    add(kind + "." + String(j), pavingTint[kind], clip(clip(shape, low, 1), high, -1));
  }
  if (!landing) return;
  const near = landing === positive ? half : -r,
    far = landing === positive ? r : -half;
  const cuts = [-r, -half, 0, half, r];
  for (let j = 0; j < 4; j++) {
    if (band.walkWidth !== undefined && (j === 0 || j === 3)) continue;
    const u = Number(cuts[j]),
      v = Number(cuts[j + 1]),
      door = j === 1 || j === 2;
    add((door ? "landing." : "apron.") + String(j), pavingTint.walk, [
      [u, near],
      [u, far],
      [v, far],
      [v, near],
    ]);
  }
}

/** @param field - Independently reopened street field; not a mesh claim.
 * @param x - Signed column. @param z - Signed row.
 * @returns A local XZ probe in an actual issued panel (or null for entirely
 * unpaved reserve) and intervals across positive page edges, in transverse
 * metres relative to this station. Undefined leaves the historical square
 * hub probe unchanged. This does not replace full contact/mesh readback. */
export function measuredStreetCuts(field: SiteFrontier, x: number, z: number) {
  const band = issuedPromenade(field, x, z);
  if (band?.walkWidth === undefined) return;
  const pitch = field.plan.cellSize,
    edge = pitch / 2;
  const east = [Infinity, -Infinity] as [number, number],
    south = [Infinity, -Infinity] as [number, number];
  let best = 0;
  // The station is a conservative raster grant, not a claim that its centre
  // is paved. Use a barycentre strictly inside its largest real triangle.
  const witness: { station: Cell | null } = { station: null };
  const landing = promenadeLandings(field, x, z);
  promenadePanels(band, pitch, x, z, 0, landing, ({ points }) => {
    const a = points[0];
    if (!a) throw Error("Empty issued promenade panel");
    for (let i = 2; i < points.length; i++) {
      const b = points[i - 1],
        c = points[i];
      if (!b || !c) throw Error("Truncated issued promenade panel");
      const size = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      if (size > best) {
        best = size;
        witness.station = [(a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3];
      }
    }
    // Each cut intersects a contiguous strip. Landing wings with no
    // neighbouring road are never used as an inter-page connection.
    for (const p of points) {
      if (p[0] === edge) {
        east[0] = Math.min(east[0], p[2]);
        east[1] = Math.max(east[1], p[2]);
      }
      if (p[2] === edge) {
        south[0] = Math.min(south[0], p[0]);
        south[1] = Math.max(south[1], p[0]);
      }
    }
  });
  return {
    station: witness.station,
    east: east[1] > east[0] ? east : null,
    south: south[1] > south[0] ? south : null,
  };
}

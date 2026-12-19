import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol, type Vec3 } from "@scenurgy/contracts";
import {
  bridgeFittingType,
  symbol as fittingSymbol,
  type BridgeFittingKind,
} from "../../../props/invisible-hand/command-bridge-fittings/identity";
import { grievousReferencePoint, grievousSourceUnitsPerMetre } from "./reference-frame";
import { fittingDies, fittingPatterns, fittingLayout, fittingSlots } from "./fittings-profiles";
import { instrumentArt } from "./fittings-instruments";

type Lod = 0 | 1 | 2;
type V2 = readonly [number, number];
type MutableV = [number, number, number];
type Stock =
  | "graphite"
  | "panel"
  | "alloy"
  | "keys"
  | "lcd"
  | "chart"
  | "scope"
  | "pad"
  | "tread"
  | "canopy"
  | "amber"
  | "phosphor"
  | "warmPhosphor"
  | "darkKey"
  | "lampWell";
export interface GrievousFittingStyle {
  /** Independent, object-space sRGB finishes. No illumination is baked into the pigment. */
  readonly alloy?: number;
  readonly graphite?: number;
  readonly display?: number;
  readonly displayTrace?: number;
  readonly amber?: number;
  /** A zero setting keeps every screen and lens installed but turns off its glow. */
  readonly emission?: number;
}
interface Paint {
  color: Vec3;
  metallic: number;
  roughness: number;
  emission?: number;
  opacity?: number;
  stock?: NonNullable<GalleryMesh["stock"]>;
  stockStrength?: number;
}
const stockType: Record<Stock, string> = {
  graphite: "enamel",
  panel: "enamel",
  alloy: "alloy",
  keys: "enamel",
  lcd: "diffuser",
  chart: "diffuser",
  scope: "diffuser",
  pad: "vinyl",
  tread: "alloy",
  canopy: "enamel",
  amber: "diffuser",
  phosphor: "diffuser",
  warmPhosphor: "diffuser",
  darkKey: "enamel",
  lampWell: "enamel",
};
const integerColour = (hex: number): Vec3 => [
  ((hex >>> 16) & 255) / 255,
  ((hex >>> 8) & 255) / 255,
  (hex & 255) / 255,
];
const need = <T>(v: T | undefined): T => {
  if (v === undefined) throw RangeError("Incomplete bridge fitting profile");
  return v;
};
const diff = (a: Vec3, b: Vec3): MutableV => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const shift = (a: Vec3, b: Vec3, k: number): MutableV => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
const cross = (a: Vec3, b: Vec3): MutableV => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3): MutableV => {
  const s = Math.hypot(...a);
  return s > 1e-12 ? [a[0] / s, a[1] / s, a[2] / s] : [0, 0, 0];
};
const clamped = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
function coating(s: GrievousFittingStyle): Record<Stock, Paint> {
  const g = clamped(s.emission ?? 1, 0, 3);
  const finish = (
    hex: number,
    metallic: number,
    roughness: number,
    stock: NonNullable<GalleryMesh["stock"]>,
    emission = 0,
  ): Paint => ({
    color: integerColour(hex),
    metallic,
    roughness,
    stock,
    stockStrength: 0.19,
    emission: g * emission,
  });
  return {
    graphite: finish(s.graphite ?? 0x343e45, 0.36, 0.48, "enamel"),
    panel: finish(0x697074, 0.38, 0.48, "metal"),
    alloy: finish(s.alloy ?? 0x818682, 0.53, 0.42, "metal"),
    keys: finish(0x55595a, 0.28, 0.52, "panel"),
    lcd: finish(s.display ?? 0x758620, 0.04, 0.3, "glass", 0.25),
    chart: finish(s.display ?? 0x829622, 0.04, 0.32, "glass", 0.29),
    scope: finish(s.display ?? 0x617627, 0.07, 0.29, "glass", 0.39),
    pad: finish(0x353b40, 0.03, 0.77, "rubber"),
    tread: finish(0x4f5656, 0.39, 0.66, "metal"),
    // The exported canopy has no transparent shader. Dark, glossy smoked
    // stock keeps the curved cap readable without turning it into an open void.
    canopy: finish(0x43575c, 0.31, 0.23, "glass"),
    amber: finish(s.amber ?? 0xf6b743, 0.02, 0.28, "glass", 0.85),
    phosphor: finish(s.displayTrace ?? 0xc9dc52, 0.02, 0.29, "glass", 0.77),
    warmPhosphor: finish(0xdba046, 0.03, 0.32, "glass", 0.64),
    darkKey: finish(0x242c30, 0.14, 0.53, "polymer"),
    lampWell: finish(0x535b5c, 0.43, 0.52, "metal"),
  };
}
function classify(id: number): BridgeFittingKind {
  if (id === 100) return "command-chair";
  if (id >= 93) return "bridge-seat";
  if (id >= 86) return "bridge-terminal";
  if (id >= 79) return "bridge-pendant";
  return "bridge-console";
}
/** The names distinguish inner and outer banks and original physical occurrences;
 * a user can select any one of the repeated items without using render-mesh order. */
export const grievousFittingInventory = fittingLayout.map(
  ([source, pattern, yaw, reflection, datum, screen]) => {
    const kind = classify(source),
      family =
        source === 100
          ? "throne"
          : source >= 93
            ? "seat"
            : source >= 86
              ? "small-display"
              : source >= 83
                ? "front-array"
                : source >= 79
                  ? "radar"
                  : "console";
    return {
      source,
      pattern,
      kind,
      family,
      part: "grievous.fitting." + family + ".n" + source,
      yaw,
      reflection,
      origin: grievousReferencePoint(datum),
      screen,
    };
  },
);
type Range = NonNullable<GalleryMesh["surfaces"]>[number];
type Bucket = { p: number[]; n: number[]; i: number[]; ranges: Range[] };
type Region = {
  part: string;
  kind: BridgeFittingKind;
  stock: Stock;
  ownerType: ReturnType<typeof fittingSymbol>;
};
interface Screen {
  name: string;
  finish: Stock;
  contours: Vec3[][];
  normal: Vec3;
  plane: number;
}
/** The point chain is a *convex perimeter*, not a pre-triangulated GPU buffer.
 * Each requested representation is built from here, in the chosen occurrence
 * orientation. Collapsed corner triples are never emitted. */
function polygon(bucket: Bucket, v: readonly Vec3[], r: Region): void {
  if (v.length < 3) return;
  const orig = need(v[0]);
  let area: MutableV = [0, 0, 0];
  for (let j = 1; j + 1 < v.length; j++) {
    const c = cross(diff(need(v[j]), orig), diff(need(v[j + 1]), orig));
    area = [area[0] + c[0], area[1] + c[1], area[2] + c[2]];
  }
  if (Math.hypot(...area) < 1e-11) return;
  const n = norm(area),
    base = bucket.p.length / 3,
    first = bucket.i.length;
  for (const p of v) {
    bucket.p.push(...p);
    bucket.n.push(...n);
  }
  for (let j = 1; j + 1 < v.length; j++)
    if (dot(cross(diff(need(v[j]), orig), diff(need(v[j + 1]), orig)), n) > 1e-12)
      bucket.i.push(base, base + j, base + j + 1);
  const count = bucket.i.length - first;
  if (!count) return;
  const last = bucket.ranges[bucket.ranges.length - 1];
  if (last?.part === r.part) {
    bucket.ranges[bucket.ranges.length - 1] = { ...last, indexCount: last.indexCount + count };
    return;
  }
  bucket.ranges.push({
    part: r.part,
    slot: parseLocalId(r.part + "." + r.stock, "/grievous/fittings"),
    partType: r.ownerType,
    substance:
      r.stock === "canopy"
        ? parseSymbol("star-wars:glass", "/grievous/fittings")
        : fittingSymbol(stockType[r.stock]),
    firstIndex: first,
    indexCount: count,
  });
}
function shapeNormal(v: readonly Vec3[]): Vec3 {
  const a = need(v[0]);
  let total: Vec3 = [0, 0, 0];
  for (let j = 1; j + 1 < v.length; j++)
    total = shift(total, cross(diff(need(v[j]), a), diff(need(v[j + 1]), a)), 1);
  return norm(total);
}
/** Clip a convex stroke against the actual cut lens, not its bounding box. A
 * sculpted or split window must retain its notches and substantial bezel. */
function clipLens(points: V2[], lens: V2[]): V2[] {
  let poly = points;
  const area = lens.reduce((s, p, i) => {
      const q = need(lens[(i + 1) % lens.length]);
      return s + p[0] * q[1] - p[1] * q[0];
    }, 0),
    sign = Math.sign(area);
  if (!sign) return [];
  for (let j = 0; j < lens.length && poly.length; j++) {
    const a = need(lens[j]),
      b = need(lens[(j + 1) % lens.length]),
      side = (p: V2) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const out: V2[] = [];
    let last = need(poly[poly.length - 1]),
      ls = side(last);
    for (const now of poly) {
      const ns = side(now);
      if (ns >= -1e-9 !== ls >= -1e-9) {
        const t = ls / (ls - ns);
        out.push([last[0] + (now[0] - last[0]) * t, last[1] + (now[1] - last[1]) * t]);
      }
      if (ns >= -1e-9) out.push(now);
      last = now;
      ls = ns;
    }
    poly = out;
  }
  return poly;
}
/** Procedural vector graphics are inset in the measured display plane. Its
 * local X axis is horizontal and its other axis rises up the face, so readings
 * remain upright on inward-canted or mirror-mounted terminals. */
function panelMarks(
  sc: Screen,
  source: number,
  variant: number,
  lod: Lod,
  emit: (name: string, stock: Stock, q: readonly Vec3[]) => void,
) {
  if (lod === 2 && sc.finish !== "lampWell") return;
  const n = sc.normal,
    x = norm(Math.abs(n[1]) > 0.98 ? [1, 0, 0] : cross([0, 1, 0], n)),
    y = norm(cross(n, x));
  const p0 = need(need(sc.contours[0])[0]);
  const xy = (p: Vec3): V2 => {
    const d = diff(p, p0);
    return [dot(d, x), dot(d, y)];
  };
  const polys = sc.contours.map((q) => q.map(xy));
  const all = polys.flat();
  let xl = Infinity,
    xh = -Infinity,
    yl = Infinity,
    yh = -Infinity;
  for (const [a, b] of all) {
    xl = Math.min(xl, a);
    xh = Math.max(xh, a);
    yl = Math.min(yl, b);
    yh = Math.max(yh, b);
  }
  const w = xh - xl,
    h = yh - yl;
  if (w < 0.012 || h < 0.012) return;
  const normalized = polys.map((q) => q.map(([a, b]): V2 => [(a - xl) / w, (b - yl) / h]));
  const pt = (q: V2) => shift(shift(shift(p0, x, xl + w * q[0]), y, yl + h * q[1]), n, 0.00065);
  const art = instrumentArt(sc.name, sc.finish, source, variant, lod, w / h);
  for (const mark of art)
    for (const lens of normalized) {
      const cut = clipLens(mark.shape.slice(), lens);
      if (cut.length >= 3) emit(sc.name + "." + mark.id, mark.stock, cut.map(pt));
    }
}
/** Fabricate the 35 real, independently addressable stations. Near adds the
 * drawn scopes, inlaid keys, dial rings and graduations. Mid keeps primary
 * readouts; Far retains the original furniture silhouette, not invisible boxes.
 * @param lod - Existing Levels near/mid/far selector.
 * @param style - Optional finish overrides; placement and fit never depend on lighting.
 * @returns Material-batched room-space meshes; every hit range keeps its physical owner. */
export function buildGrievousFittings(
  lod: Lod = 0,
  style: GrievousFittingStyle = {},
): readonly GalleryMesh[] {
  if (lod !== 0 && lod !== 1 && lod !== 2) throw RangeError("Invalid Grievous fitting LOD");
  const paint = coating(style),
    batches = new Map<Stock, Bucket>();
  const bucket = (f: Stock): Bucket => {
    let b = batches.get(f);
    if (!b) {
      b = { p: [], n: [], i: [], ranges: [] };
      batches.set(f, b);
    }
    return b;
  };
  for (const occ of grievousFittingInventory) {
    const screens: Screen[] = [],
      rad = (Math.PI * occ.yaw) / 180,
      c = Math.cos(rad),
      s = Math.sin(rad);
    const scale = 1 / (100 * grievousSourceUnitsPerMetre);
    const at = (a: number, b: number, d: number): Vec3 => [
      occ.origin[0] + (occ.reflection * c * a + s * d) * scale,
      occ.origin[1] + b * scale,
      occ.origin[2] + (-occ.reflection * s * a + c * d) * scale,
    ];
    const emit = (name: string, stock: Stock, q: readonly Vec3[]) => {
      const part = occ.part + "." + name;
      const ownerType =
        name.includes("lamp") || name.includes("indicator")
          ? fittingSymbol("part.light")
          : stock === "phosphor" ||
              stock === "warmPhosphor" ||
              stock === "lcd" ||
              stock === "chart" ||
              stock === "scope"
            ? fittingSymbol("part.display")
            : name.startsWith("pedestal") || name.startsWith("support")
              ? fittingSymbol("part.support")
              : name === "seat-upholstery"
                ? fittingSymbol("part.pad")
                : name.includes("arm")
                  ? fittingSymbol("part.arm")
                  : name.includes("case") || name.includes("housing")
                    ? fittingSymbol("part.housing")
                    : bridgeFittingType(occ.kind);
      polygon(bucket(stock), q, { part, kind: occ.kind, stock, ownerType });
    };
    for (const row of need(fittingPatterns[occ.pattern])) {
      const [semantic, shape, baseX, baseY, baseZ, sx, sz] = row as readonly [
        number,
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      const die = need(fittingDies[shape]),
        [role, f] = need(fittingSlots[semantic]),
        stock = (f === "amber" ? "lampWell" : f) as Stock;
      const points: Vec3[] = [at(baseX, baseY, baseZ)];
      for (let j = 0; j < die.length; j += 3)
        points.push(
          at(baseX + sx * need(die[j]), baseY + need(die[j + 1]), baseZ + sz * need(die[j + 2])),
        );
      if (sx * sz * occ.reflection < 0) points.reverse();
      emit(role, stock, points);
      if (
        stock === "lcd" ||
        stock === "chart" ||
        stock === "scope" ||
        stock === "keys" ||
        stock === "lampWell"
      ) {
        const normal = shapeNormal(points),
          plane = dot(normal, need(points[0]));
        if (Math.hypot(...normal) < 0.5) continue;
        let sc = screens.find(
          (t) =>
            t.name === role &&
            dot(t.normal, normal) > 0.99997 &&
            Math.abs(t.plane - plane) < 0.0017,
        );
        if (!sc) {
          sc = { name: role, finish: stock, normal, plane, contours: [] };
          screens.push(sc);
        }
        sc.contours.push(points);
      }
    }
    for (const sc of screens) {
      if (sc.finish !== "lampWell") {
        panelMarks(sc, occ.source, occ.screen, lod, emit);
        continue;
      }
      // Paired louvres may occupy a *single* geometric plane with an empty
      // physical gap between them. Place the inlay on each connected plaque.
      const sets: Vec3[][][] = [];
      for (const q of sc.contours) {
        const peers = sets.filter((group) =>
          group.some((r) => r.some((a) => q.some((b) => Math.hypot(...diff(a, b)) < 0.0017))),
        );
        if (!peers.length) {
          sets.push([q]);
          continue;
        }
        const first = need(peers[0]);
        first.push(q);
        for (const extra of peers.slice(1)) {
          first.push(...extra);
          sets.splice(sets.indexOf(extra), 1);
        }
      }
      for (const contours of sets)
        panelMarks({ ...sc, contours }, occ.source, occ.screen, lod, emit);
    }
  }
  return [...batches].map(([stock, b]) => ({
    part: "grievous.fitting.stock." + stock,
    material: "star-wars:grievous.fittings." + stock.toLowerCase(),
    ...paint[stock],
    positions: new Float32Array(b.p),
    normals: new Float32Array(b.n),
    indices: b.p.length / 3 < 65536 ? new Uint16Array(b.i) : new Uint32Array(b.i),
    surfaces: b.ranges,
  }));
}

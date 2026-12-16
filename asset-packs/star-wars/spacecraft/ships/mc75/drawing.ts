import type { Vec3 } from "@scenurgy/contracts";
import { cross, Metal, sub } from "../../shared/sheet-metal";
import { cruises, type HullStyle } from "./profiles";
import {
  elementAt,
  monCalBay,
  monCalHull,
  skinPoint,
  type CruiseProfile,
  type Detail,
  type Surface,
} from "./surface";

export type ExteriorFinish =
  | "paint"
  | "bay-floor"
  | "hangar-field"
  | "panel"
  | "collar"
  | "rim"
  | "drive"
  | "shade"
  | "mist"
  | "badge"
  | "primer"
  | "port";
export type DrawingControls = {
  style: HullStyle;
  lengthMetres: number;
  width: number;
  field: boolean;
  keel: number;
  mast: number;
  quality: number;
  windows: number;
};

function smoothNormals(mesh: Surface): Vec3[] {
  const sums = mesh.vertices.map(() => [0, 0, 0] as [number, number, number]);
  for (const [a, b, c] of mesh.triangles) {
    const normal = cross(
      sub(elementAt(mesh.vertices, b), elementAt(mesh.vertices, a)),
      sub(elementAt(mesh.vertices, c), elementAt(mesh.vertices, a)),
    );
    for (const id of [a, b, c]) {
      const total = elementAt(sums, id);
      total[0] += normal[0];
      total[1] += normal[1];
      total[2] += normal[2];
    }
  }
  return sums.map(([x, y, z]): Vec3 => {
    const length = Math.hypot(x, y, z);
    return length ? [x / length, y / length, z / length] : [0, 0, 1];
  });
}

export class MonCalMetal extends Metal<DrawingControls, ExteriorFinish> {
  constructor(p: DrawingControls, lod: Detail) {
    super("main", p, lod, p.lengthMetres * 0.01, p.lengthMetres * 0.01 * p.width);
  }
  private mesh(owner: string, finish: ExteriorFinish, mesh: Surface, smooth = false) {
    this.owner = owner;
    const normals = smooth ? smoothNormals(mesh) : null;
    for (const [index, [a, b, c]] of mesh.triangles.entries()) {
      // Paint decisions are made once per whole quad. The two triangles
      // always agree, and the shared normal field crosses their boundaries.
      const cell = mesh.plates?.[index >> 1];
      this.owner = owner;
      const material = cell ? this.finishAt(cell[0], cell[1]) : finish;
      const pa = elementAt(mesh.vertices, a),
        pb = elementAt(mesh.vertices, b),
        pc = elementAt(mesh.vertices, c);
      const outward = cross(sub(pb, pa), sub(pc, pa));
      const soft = normals
        ? (p: Vec3) =>
            p === pa ? elementAt(normals, a) : p === pb ? elementAt(normals, b) : elementAt(normals, c)
        : false;
      this.face(material, outward, pa, pb, pc, undefined, soft);
    }
  }

  /** Tapered box girder with chamfered edges, not a circular cone. Each row
   * is [deck height, longitudinal centre, half-beam, half-length]. Decks
   * run from top to bottom. The closed bevelled cap takes the same footprint
   * as the end row, so no gap is visible in views underneath the cruiser. */
  private girder(
    owner: string,
    rows: readonly (readonly [number, number, number, number])[],
    finish: ExteriorFinish,
  ) {
    this.owner = owner;
    const corners = [
      [-1, -0.68],
      [-0.62, -1],
      [0.62, -1],
      [1, -0.68],
      [1, 0.68],
      [0.62, 1],
      [-0.62, 1],
      [-1, 0.68],
    ] as const;
    const sections = rows.map(([y, z, w, d]) =>
      corners.map(([u, v]): Vec3 => [u * w, y, z + v * d]),
    );
    const last = sections.length - 1;
    for (const [i, [x, z]] of corners.entries()) {
      const j = (i + 1) % corners.length;
      const [u, v] = elementAt(corners, j);
      this.coat = finish;
      for (const index of [0, last]) {
        const row = elementAt(rows, index),
          loop = elementAt(sections, index);
        this.sheet([0, index ? -1 : 1, 0], [0, row[0], row[1]], elementAt(loop, i), elementAt(loop, j));
      }
      this.coat = i === 3 || i === 7 ? finish : i % 2 === 0 ? "shade" : "collar";
      for (let k = 1; k <= last; k++) {
        const a = elementAt(sections, k - 1),
          b = elementAt(sections, k);
        this.sheet([x + u, 0, z + v], elementAt(a, i), elementAt(a, j), elementAt(b, j), elementAt(b, i));
      }
    }
  }

  /** Two independent superstructures share an axial line but use distinct
   * scale pivots. A slider only stretches the exposed shaft: it never pulls
   * the root away from the underside or scales the entire ship. */
  private towers() {
    const { mast, keel, windows } = this.params;
    const upper = (y: number) => 7.1 + (y - 7.1) * mast;
    const lower = (y: number) => -10 + (y + 10) * keel;
    const n = this.n(36, 20, 9);
    // The three flared discs follow the dorsal saddle and support the
    // cantilevered bridge. The last step becomes the crane's bearing.
    const decks = [
      [6.5, 8.08, 5.3, 4.15],
      [8.08, 8.5, 4.15, 2.59],
      [8.5, 9.2, 2.59, 2.18],
      [9.2, 9.55, 2.18, 3.04],
      [9.55, 9.79, 3.04, 2.83],
    ] as const;
    for (const [i, [a, b, r, s]] of decks.entries()) {
      this.owner = `bridge-tier-${String(i)}`;
      this.coat = i === 2 || i === 4 ? "collar" : i === 1 ? "mist" : "shade";
      this.tube([0, upper(a), -2.55], [0, upper(b), -2.55], r, s, n, false);
    }
    this.ring([0, upper(9.79), -2.55], [0, 0, 1], [1, 0, 0], 2.83, 0, n);
    this.girder(
      "dorsal-mast",
      [
        [upper(15.55), -4.27, 0.82, 1.04],
        [upper(10.25), -2.74, 1.02, 1.45],
        [upper(9.52), -2.52, 1.31, 1.72],
      ],
      "paint",
    );
    this.owner = "mast-arm";
    this.coat = "panel";
    this.tube([0, upper(15.36), -3.34], [0, upper(15.08), -10.86], 0.4, 0.14, this.n(14, 9, 5));
    this.coat = "shade";
    this.tube([0, upper(13.78), -3.74], [0, upper(13.57), -1.22], 0.32, 0.19, this.n(14, 9, 5));

    // On the 700 px orbital reference the shaft accounts for approximately
    // 200 px below the belly (600 px in length). It emerges from a broad
    // socket, steps in around service balconies, then flares into a shoe.
    this.girder(
      "keel-saddle",
      [
        [-8.4, 3.68, 6.65, 12.9],
        [lower(-11.06), 4.36, 5.83, 10.8],
        [lower(-12.08), 4.57, 3.22, 6.2],
        [lower(-12.49), 4.68, 2.58, 5.37],
      ],
      "shade",
    );
    const legs = [
      [-12.13, 4.68, 2.54, 4.98],
      [-13.4, 4.95, 2.25, 4.06],
      [-14.8, 5.31, 2.05, 3.53],
      [-22.18, 7.43, 1.82, 3.01],
      [-22.64, 7.52, 1.66, 2.84],
      [-33.7, 10.04, 1.38, 2.07],
      [-35.9, 10.46, 1.35, 1.96],
      [-37.23, 10.54, 1.76, 2.47],
      [-38.6, 10.21, 2.02, 3.54],
    ] as const;
    this.girder(
      "ventral-pylon",
      legs.map(([y, z, w, d]) => [lower(y), z, w, d]),
      "paint",
    );
    // A trailing point and deeper forward end give the foot its sloped sole.
    this.girder(
      "keel-shoe",
      [
        [lower(-37.63), 8.42, 1.67, 4.38],
        [lower(-38.17), 8.91, 2.28, 5.66],
        [lower(-39.25), 10.55, 2.46, 5.19],
        [lower(-40.09), 12.86, 1.74, 3.15],
        [lower(-40.43), 14.11, 1.14, 1.61],
      ],
      "panel",
    );
    this.owner = "shoe-beacon";
    this.coat = "shade";
    this.tube([0, lower(-40.15), 14.56], [0, lower(-41.05), 14.56], 0.18, 0.12, this.n(12, 7, 5));
    this.tube([0, lower(-41.05), 14.56], [0, lower(-41.17), 14.56], 0.56, 0.54, this.n(14, 9, 6));
    // Two short lateral ledges are visible on the leading edge even in
    // silhouette. They are attached through the forward web of the girder.
    for (const [i, [y, z]] of (
      [
        [-14.49, 8.2],
        [-22.88, 9.89],
        [-36.36, 12.14],
      ] as const
    ).entries()) {
      this.owner = `keel-balcony-${String(i)}`;
      this.coat = "shade";
      this.tube([0, lower(y), z], [0, lower(y), z + 2.07], 0.42, 0.33, this.n(16, 8, 5));
      if (this.level !== 2) {
        this.coat = "panel";
        this.box([0, lower(y + 0.15), z + 0.54], [3.8, 0.24, 1.87]);
      }
    }
    if (this.level === 2) return;
    // An inset channel with a narrow plated strip follows every shaft row.
    // All layers are sampled at identical break points to keep supports on
    // the face for both slider extremes, not just at the reference scale.
    for (const s of [-1, 1]) {
      const side = s < 0 ? "port" : "starboard";
      const at = (i: number, t: number, offset: number): Vec3 => {
        const [y, z, w, d] = elementAt(legs, i);
        return [s * (w + offset), lower(y), z + t * d];
      };
      for (const [index, [lo, hi, h, paint]] of (
        [
          [-0.61, -0.39, 0.027, "shade"],
          [-0.1, 0.23, 0.036, "collar"],
          [0.49, 0.6, 0.036, "mist"],
          [0.24, 0.44, 0.05, "shade"],
          [-0.06, 0.04, 0.08, "panel"],
        ] as const
      ).entries()) {
        this.owner = `${side}-keel-flute-${String(index)}`;
        this.coat = paint;
        for (let i = 1; i < legs.length; i++)
          this.sheet([s, 0, 0], at(i - 1, lo, h), at(i, lo, h), at(i, hi, h), at(i - 1, hi, h));
      }
      this.owner = side + "-mast-raceway";
      this.coat = "collar";
      this.tube(
        [s * 1.04, upper(9.77), -2.93],
        [s * 0.78, upper(15.5), -4.54],
        0.26,
        0.15,
        this.n(10, 6, 5),
      );
      this.coat = "mist";
      this.tube(
        [s * 1.04, upper(9.77), -1.94],
        [s * 0.78, upper(15.5), -3.73],
        0.15,
        0.09,
        this.n(9, 6, 5),
      );
      this.owner = side + "-shoe-rail";
      this.tube(
        [s * 2.04, lower(-38.07), 5.92],
        [s * 2.09, lower(-39.79), 14.37],
        0.27,
        0.34,
        this.n(13, 8, 5),
      );
      if (this.level !== 0) continue;
      for (let i = 1; i < legs.length; i++) {
        const [y, z, w, d] = elementAt(legs, i);
        this.owner = `${side}-keel-patch-${String(i)}`;
        this.coat = i === 3 ? "primer" : i === 5 ? "badge" : "mist";
        this.sheet(
          [s, 0, 0],
          at(i - 1, -0.37, 0.046),
          at(i, -0.37, 0.046),
          at(i, -0.13, 0.046),
          at(i - 1, -0.13, 0.046),
        );
        // The dark web remains exposed between the covers. Short ribs and
        // inspection caps are solid features, not a ladder texture.
        if (i === 3 || i === 5) {
          const p = at(i - 1, 0.32, 0.078),
            q = at(i, 0.32, 0.078);
          for (let j = 0; j < 5; j++) {
            const t = 0.11 + j * 0.17;
            this.owner = `${side}-keel-lock-${String(i)}-${String(j)}`;
            this.coat = j % 3 ? "paint" : "mist";
            this.box(
              [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])],
              [0.19, 0.51 * keel, 0.45],
            );
          }
        }
        this.owner = `${side}-keel-coupler-${String(i)}`;
        this.coat = "shade";
        this.box([s * (w + 0.065), lower(y), z + 0.08 * d], [0.2, 0.16, 0.96 * d]);
        // Tiny groups of warm windows sit on the dark web and do not
        // illuminate the surrounding hull or depend on scene lights.
        const a = at(i - 1, 0.13, 0.102),
          b = at(i, 0.13, 0.102);
        const count = Math.floor(Math.abs(a[1] - b[1]) * 0.99 * windows);
        for (let j = 0; j < count; j++) {
          if (j % 5 === 3) continue;
          this.owner = `${side}-keel-port-${String(i)}-${String(j)}`;
          this.coat = "port";
          const t = (j + 1) / (count + 1);
          this.box(
            [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])],
            [0.046, 0.17, 0.12],
          );
        }
      }
      // Ladder of bridge panels tapering with the antenna, plus a glass
      // observation strip. The cap, shoulders and axle stay on this girder
      // throughout the height range rather than an exterior fixed position.
      for (let j = 0; j < 6; j++) {
        const q = (j + 0.5) / 6,
          x = s * (1.02 - 0.2 * q);
        const y = 10.25 + q * 5.3,
          z = -2.74 - q * 1.53;
        this.owner = `${side}-mast-socket-${String(j)}`;
        this.coat = j % 2 ? "mist" : "shade";
        this.box([x, upper(y), z + 0.047], [0.178, 0.335 * mast, 0.87]);
        if (j < 6 * windows) {
          this.coat = "port";
          this.box([x + s * 0.095, upper(y), z - 0.18], [0.032, 0.091, 0.127]);
        }
      }
      this.coat = "port";
      for (let j = 1; j <= Math.floor(12 * windows); j++) {
        if (j % 4 === 1) continue;
        const a = j * 0.24;
        this.owner = `${side}-bridge-window-${String(j)}`;
        this.box(
          [s * 2.45 * Math.sin(a), upper(8.73), -2.55 + 2.45 * Math.cos(a)],
          [0.154, 0.136, 0.17],
        );
      }
    }
  }

  /** Coat directly on the indexed skin. Group complete plate courses instead
   * of scattering one colour per triangle. All tints retain the same shared
   * normal so the physical recessed collar, not flat shading, defines edges. */
  private finishAt(u: number, a: number): ExteriorFinish {
    const front = u > 8;
    if ((u >= -9.06 && u < -8.14) || (u >= 10.01 && u < 11.17)) {
      this.owner = front ? "forward-channel" : "aft-channel";
      return "collar";
    }
    const middle = u >= -8.14 && u < 10.01;
    this.owner = middle ? "waist-cuirass" : front ? "prow" : "stern";
    if (this.level === 2 || u > 44 || u < -43) return middle ? "shade" : "paint";
    const j = Math.floor(a * 10);
    const i = Math.floor(u * 0.3 + j * 0.51);
    // A deterministic sparse mix of neighbouring enamel lots. Sharing
    // appearance batches keeps all of the differently labelled tiles cheap.
    const h = Math.abs(((i * 727 + j * 167) ^ ((j + 17) * (i + 29))) % 23);
    if (middle) return h < 1 ? "paint" : "shade";
    return h < 3 ? "mist" : h < 5 ? "panel" : "paint";
  }

  /** A longitudinal blister, a shallow repair panel and a tiny porthole all
   * use the same surface chart. Fractional corners taper towards the ends;
   * the dome has zero extra height at the perimeter, not a floating plate.
   * Positive radians climb from the chine; side -1 reflects about X=0. */
  private patch(
    owner: string,
    coat: ExteriorFinish,
    side: number,
    start: number,
    end: number,
    angle: number,
    arc: number,
    lift: number,
    dome = 0,
    taper = 0.14,
  ) {
    const profile = cruises[this.params.style];
    this.owner = owner;
    this.coat = coat;
    const n = this.level === 0 ? this.params.quality : this.level === 1 ? 0.61 : 0.28;
    const m = Math.max(1, Math.ceil((n * (end - start)) / 1.9), dome ? Math.ceil(n * 7) : 1);
    const h = Math.max(1, Math.ceil(n * arc * 13), dome ? Math.ceil(n * 6) : 1);
    const sample = (i: number, j: number): Vec3 => {
      const t = i / m,
        v = j / h;
      const x = start + t * (end - start);
      const pinch = 1 - taper * (1 - Math.sin(t * Math.PI));
      const a = angle + arc * pinch * (v - 0.5);
      // Return relief into the skin at all four edges. Thin emissive
      // panels remain proud of the solid stock by their authored offset.
      const height = Math.sin(Math.PI * t) * Math.sin(Math.PI * v);
      const radius = dome ? lift * (2 * height - 1) + dome * height : lift;
      return skinPoint(profile, x, side === 1 ? a : Math.PI - a, radius);
    };
    let prev = Array.from({ length: h + 1 }, (_, j) => sample(0, j));
    for (let i = 1; i <= m; i++) {
      const next = prev.map((_, j) => sample(i, j));
      for (let j = 0; j < h; j++) {
        const a = angle + arc * ((j + 0.5) / h - 0.5);
        this.sheet(
          [side * Math.cos(a), Math.sin(a), 0],
          elementAt(prev, j),
          elementAt(prev, j + 1),
          elementAt(next, j + 1),
          elementAt(next, j),
        );
      }
      prev = next;
    }
  }

  /** Relief is wrapped about both sides. The central slotted band is stopped
   * at the chine and has its own rows of scalloped, ribbed covers. It is
   * not another chamber: only the marked port-side opening is cut out. */
  private plating() {
    const { windows } = this.params;
    for (const s of [-1, 1]) {
      const side = s < 0 ? "port" : "starboard";
      const panel = (
        name: string,
        coat: ExteriorFinish,
        u: number,
        v: number,
        a: number,
        w: number,
        rise: number,
        dome = 0,
        taper = 0.14,
      ) => {
        this.patch(`${side}-${name}`, coat, s, u, v, a, w, rise, dome, taper);
      };
      // The identification panel follows the curvature of the cuirass and
      // stops short of the dark lip. It remains visible as a colour block
      // after the fine joints and inspection covers are culled.
      panel("crest", "badge", 1.29, 7.63, 0.363, 0.42, this.level === 2 ? 0.58 : 0.09, 0, 0.28);
      if (this.level === 2) continue;
      panel("crest-divider", "shade", 4.18, 4.29, 0.345, 0.398, 0.14);
      panel("crest-tab", "badge", 2.02, 6.81, 0.6, 0.052, 0.09);
      panel("vent-recess", "collar", 1.05, 8.2, -0.455, 0.79, 0.065, 0, 0.16);
      panel("vent-crown", "collar", 1.04, 8.21, 0.067, 0.153, 0.06);
      for (let i = 0; i < 6; i++) {
        const z = 1.13 + i * 1.17;
        panel(`rib-${String(i)}`, "shade", z, z + 0.65, -0.465, 0.794, 0.026, 0.283, 0.05);
        panel(`clasp-${String(i)}`, "paint", z, z + 0.86, 0.063, 0.141, 0.026, 0.244, 0.02);
      }
      const blisters = [
        [11.96, 16.3, 0.157, 0.103, 0.32],
        [11.83, 16.41, -0.21, 0.109, 0.33],
        [14.11, 26.62, 0.038, 0.114, 0.46],
        [22.54, 36.96, 0.328, 0.145, 0.49],
        [37.41, 44.89, 0.406, 0.104, 0.33],
        [14.52, 23.82, -0.58, 0.213, 0.55],
        [20.25, 28.77, -0.86, 0.17, 0.4],
        [32.06, 42.45, -0.47, 0.29, 0.61],
        [-39.7, -20.52, 0.22, 0.145, 0.45],
        [-34.18, -24.67, 0.63, 0.16, 0.29],
        [-21.6, -12.53, -0.66, 0.13, 0.36],
        [22.17, 38.08, 1.05, 0.25, 0.41],
        [14.14, 27.86, -1.065, 0.15, 0.52],
        [28.55, 41.84, -0.94, 0.29, 0.66],
        [15.78, 19.74, 0.771, 0.164, 0.307],
        [31.16, 36.19, -0.068, 0.065, 0.153],
        [38.94, 43.31, 0.79, 0.25, 0.245],
        [-27, -14, 0.93, 0.137, 0.47],
      ] as const;
      for (const [i, [a, b, c, w, r]] of blisters.entries()) {
        if (this.level === 1 && i % 3 === 1) continue;
        panel(`blister-${String(i)}`, i % 3 === 2 ? "mist" : "paint", a, b, c, w, 0.041, r, 0.8);
      }
      const slots = [
        [-42.5, -34.27, -0.051, 0.095],
        [-31.4, -15.61, 0.36, 0.049],
        [-18.5, -13.6, 0.843, 0.052],
        [-7.16, -1.92, 0.411, 0.05],
        [-6.53, 0.68, 0.73, 0.022],
        [-4.9, 1.21, -0.12, 0.065],
        [12.2, 17.41, 0.29, 0.039],
        [13.2, 18.45, -0.067, 0.046],
        [18.46, 22.82, -0.349, 0.09],
        [22.43, 33.96, 0.186, 0.052],
        [24.44, 32.29, -0.259, 0.067],
        [34.05, 40.86, 0.196, 0.051],
        [36.62, 39.71, -0.735, 0.094],
        [41.38, 46.44, -0.254, 0.05],
        [18.5, 27.73, -1.25, 0.077],
        [15.12, 18.18, -0.854, 0.096],
        [25.67, 28.3, 0.58, 0.05],
        [27.15, 29.35, -0.093, 0.102],
        [39.98, 42.22, -0.586, 0.086],
        [43.1, 46.56, 0.53, 0.039],
      ] as const;
      const { opening }: CruiseProfile = cruises[this.params.style];
      const coversOpening = (u: number, v: number, lo: number, hi: number) => {
        const elevation = opening.elevation ?? 0;
        return (
          side === opening.side &&
          u < opening.fore + 0.18 &&
          v > opening.aft - 0.18 &&
          lo < elevation + opening.halfAngle + 0.035 &&
          hi > elevation - opening.halfAngle - 0.035
        );
      };
      for (const [i, [u, v, a, w]] of slots.entries()) {
        // The floor line otherwise drawn here is now an actual room, not a
        // line of windows placed across an opening.
        if (coversOpening(u, v, a - w / 2, a + w / 2)) continue;
        panel(`deck-slot-${String(i)}`, "collar", u, v, a, w, 0.118, 0, 0.59);
        const lights = Math.floor(Math.min(6, v - u) * windows);
        for (let j = 0; j < lights; j++) {
          if ((i * 7 + j) % 5 === 1) continue;
          const p = u + ((v - u) * (j + 0.62)) / (lights + 0.7);
          panel(
            `porthole-${String(i)}-${String(j)}`,
            "port",
            p,
            p + ((j + i) % 4 ? 0.19 : 0.28),
            a,
            0.016,
            0.157,
          );
        }
      }
      if (this.level !== 0) continue;
      // Stepped counterplates and dark backs on the shoulder, and a
      // smaller dorsal rib at the stern. Breaks interrupt each channel just
      // where the leading brow projects above its sill in the study.
      for (const [i, a] of [0.14, 0.43, 0.87, 1.135, 1.34].entries()) {
        panel(`shoulder-turn-${String(i)}`, "mist", 8.56, 9.975, a, 0.045, 0.02, 0.115, 0.18);
        panel(`shoulder-catch-${String(i)}`, "panel", 9.68, 10.116, a, 0.036, 0.094);
      }
      panel("brow-ridge", "shade", 5.33, 9.94, 1.043, 0.165, 0.035, 0.34, 0.34);
      panel("brow-sill", "panel", 7.41, 9.98, 0.932, 0.043, 0.129);
      panel("brow-step", "paint", 7.35, 10.05, 1.156, 0.117, 0.017, 0.32, 0.43);
      panel("aft-ridge", "shade", -21.7, -9.47, 0.73, 0.157, 0.016, 0.34, 0.19);
      panel("saddle-ridge", "mist", -26.6, -11.36, 1.25, 0.23, 0.025, 0.37, 0.66);
      panel("aft-sill", "panel", -17.04, -9.39, 0.565, 0.027, 0.093);
      panel("stern-line", "collar", -49.01, -39.35, -0.245, 0.054, 0.089);
      panel("stern-strake", "shade", -44.93, -35.35, -0.661, 0.182, 0.024, 0.32, 0.26);
      // The old line of slots read as one black ribbon. Replace it with
      // individual oblong, stepped panel bosses and a thin unlit rim.
      for (const [i, [u, v, a]] of (
        [
          [18.53, 21.51, -0.284],
          [24.23, 28.21, 0.126],
          [34.27, 38.61, 0.138],
          [40.4, 43.65, 0.142],
          [-36.19, -32.93, 0.468],
          [-28.65, -22.14, 0.417],
        ] as const
      ).entries()) {
        panel(`hatch-${String(i)}`, "mist", u, v, a, 0.064, 0.021, 0.143, 0.43);
        panel(`hatch-seam-${String(i)}`, "shade", u + 0.1, v - 0.14, a - 0.044, 0.012, 0.09);
      }
      // Thin lines on the outer lip, with warm, unevenly spaced windows.
      for (const [i, u] of [-8.59, 10.6].entries()) {
        for (let j = 0; j < 64; j++) {
          if (j % 7 === 1 || j % 11 === 4 || (j * 31) % 64 >= windows * 64) continue;
          const angle = -1.47 + j * 0.046;
          panel(
            `channel-light-${String(i)}-${String(j)}`,
            "port",
            u - 0.089,
            u + 0.089,
            angle,
            j % 3 ? 0.012 : 0.023,
            0.19,
          );
        }
      }
      for (const [i, [u, v, lo, w]] of (
        [
          [19.84, 20.05, 0.601, 0.44],
          [20.27, 20.83, 0.542, 0.253],
          [21.17, 21.31, 0.485, 0.41],
          [12.95, 13.24, -0.16, 0.193],
          [33.28, 33.84, -0.247, 0.294],
          [-17.42, -16.86, 0.19, 0.25],
          [28.31, 28.61, 0.91, 0.47],
          [-38.98, -38.33, -0.135, 0.21],
        ] as const
      ).entries())
        panel(`primer-${String(i)}`, "primer", u, v, lo, w, 0.073);
      // Staggered fine seams and short repair lots nest between the broad
      // longitudinal features. Never populate the room's angular sector.
      for (let i = 0; i < 8; i++) {
        const a = -1.29 + i * 0.355;
        const from = i % 2 ? -43 : -40;
        for (let j = 0; j < 9; j++) {
          const u = from + j * 9.64 + 1.3 * Math.sin(i * 11 + j * 42);
          const v = u + 3.3 + 3.1 * Math.abs(Math.sin(i * 2.5 + j * 7));
          if (
            (u < -9.4 && v > -11) ||
            (u < 13.4 && v > 8.65) ||
            (u < -6.9 && v > -9.4) ||
            coversOpening(u, v, a - 0.01, a + 0.24)
          )
            continue;
          const id = `${String(i)}-${String(j)}`;
          panel("joint-" + id, "shade", u, v, a, 0.009, 0.056);
          if ((i + j) % 3 === 0)
            panel(
              "repair-" + id,
              (i + j) % 2 ? "mist" : "panel",
              u + 0.13,
              v - 1,
              a + 0.064,
              0.105,
              0.058,
            );
          if ((i + j) % 4 === 0)
            panel("bulkhead-" + id, "shade", u, u + 0.081, a + 0.122, 0.225, 0.067);
        }
      }
    }
  }

  /** The stern is a shallow wedge; the four inset nozzles are constrained
   * to its end profile, not a cluster of large cylinders on a narrow tail. */
  private bodywork(bay: ReturnType<typeof monCalBay>) {
    this.towers();
    this.plating();
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 1.14;
      this.owner = `stern-drive-${String(i)}`;
      this.coat = "collar";
      const r = 0.486;
      this.tube([x, 0, -47.34], [x, 0, -50.13], r * 1.2, r, this.n(19, 10, 6), false);
      this.coat = "panel";
      this.ring([x, 0, -50.13], [0, 1, 0], [1, 0, 0], r, r * 0.76, this.n(19, 10, 6));
      this.coat = "drive";
      this.ring([x, 0, -50.074], [0, 1, 0], [1, 0, 0], r * 0.762, 0, this.n(19, 10, 6));
    }
    // Narrow trim sits at the mouth only; deck walls and ceiling remain
    // unoccupied. The field is a separate transparent presentation surface.
    for (let i = 0; i < bay.field.vertices.length; i += 4) {
      const a = bay.field.vertices[i],
        b = bay.field.vertices[i + 1],
        c = bay.field.vertices[i + 2],
        e = bay.field.vertices[i + 3];
      if (!a || !b || !c || !e) throw Error("Missing MC75 aperture perimeter");
      const edges: [Vec3, Vec3][] = [
        [a, e],
        [b, c],
      ];
      if (i === 0) edges.push([a, b]);
      if (i + 4 === bay.field.vertices.length) edges.push([c, e]);
      for (const [l, r] of edges) {
        this.owner = "bay-lip";
        this.coat = "collar";
        this.tube(l, r, 0.11, 0.11, this.n(9, 6, 5));
        if (this.params.field) {
          const outward = bay.mouth.outward[0] * 0.126;
          this.owner = "bay-rim";
          this.coat = "rim";
          this.tube(
            [l[0] + outward, l[1], l[2]],
            [r[0] + outward, r[1], r[2]],
            0.041,
            0.041,
            this.n(8, 6, 5),
          );
        }
      }
    }
  }
  public skin() {
    const profile = cruises[this.params.style];
    const lod = this.level;
    if (lod !== 0 && lod !== 1 && lod !== 2) throw Error("Invalid MC75 drawing detail");
    const shell = monCalHull(profile, lod, this.params.quality);
    const bay = monCalBay(profile);
    return this.build((writer) => {
      writer.mesh("main", "paint", shell, true);
      writer.mesh("bay", "bay-floor", bay.chamber);
      if (this.params.field) writer.mesh("bay-field", "hangar-field", bay.field);
      writer.bodywork(bay);
    });
  }
}

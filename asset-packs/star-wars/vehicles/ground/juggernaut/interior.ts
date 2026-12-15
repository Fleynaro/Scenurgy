import type { MotionVec as V } from "@scenurgy/asset-sdk";
import { Facets } from "../../../shared/facets";
import type { Controls } from "./index";
import { deck, leaf, sill, wheel, axleZ, rotating, tyreRadius, type layout } from "./layout";
import type { Finish } from "./skin";

/** Drawings use survey metres. A single transverse transform also moves
 * the jambs, console labels and deck lights when the beam is adjusted. */
export class Fittings extends Facets<Controls, Finish> {
  private visit: ((part: string, paint: Finish) => void) | undefined;
  protected override finish(paint: Finish): Finish {
    this.visit?.(this.owner, paint);
    return paint;
  }
  /** Construction-only, with no vertex/index allocations. A wheel profile
   * binds its three finishes once, without traversing all angular samples. */
  describe(visit: (part: string, paint: Finish) => void, rig: ReturnType<typeof layout>) {
    this.visit = visit;
    this.entry();
    this.corridor();
    this.saloon();
    this.cab(rig);
    this.trim();
    if (this.level > 0)
      for (const station of rig.stations) {
        for (const f of ["hub", "trim", "rubber"] as const) visit(station.station + ".wheel", f);
      }
    this.visit = undefined;
  }
  box(part: string, coat: Finish, center: V, span: V, pitch = 0, yaw = 0) {
    if (this.visit) {
      this.visit(part, coat);
      return;
    }
    this.owner = part;
    const c = Math.cos(pitch),
      s = Math.sin(pitch),
      a = Math.cos(yaw),
      b = Math.sin(yaw);
    const vertex = (i: number): V => {
      const x = span[0] * ((i & 1) - 0.5),
        y = span[1] * (((i >> 1) & 1) - 0.5),
        z = span[2] * (((i >> 2) & 1) - 0.5);
      const depth = y * s + z * c;
      return [
        center[0] + x * a + depth * b,
        center[1] + y * c - z * s,
        center[2] + depth * a - x * b,
      ];
    };
    const vs = [
      vertex(0),
      vertex(1),
      vertex(2),
      vertex(3),
      vertex(4),
      vertex(5),
      vertex(6),
      vertex(7),
    ] as const;
    for (const [i, j, k, l] of [
      [0, 1, 3, 2],
      [4, 5, 7, 6],
      [0, 2, 6, 4],
      [1, 3, 7, 5],
      [0, 1, 5, 4],
      [2, 3, 7, 6],
    ] as const) {
      const u = vs[i],
        v = vs[k];
      this.face(
        coat,
        [u[0] + v[0] - 2 * center[0], u[1] + v[1] - 2 * center[1], u[2] + v[2] - 2 * center[2]],
        u,
        vs[j],
        v,
        vs[l],
      );
    }
  }

  /** Chamfered rectangular upholstery. The two silhouette planes are
   * connected by a narrow bevel, with all normals pointing outwards.
   * No added soft subdivisions on very distant seats. */
  cushion(part: string, coat: Finish, center: V, span: V, pitch: number) {
    if (this.level > 0 || this.visit) {
      this.box(part, coat, center, span, pitch);
      return;
    }
    this.owner = part;
    const [w, h, d] = span.map((x) => x / 2) as [number, number, number];
    const corner = Math.min(w, h) * 0.33;
    const ring = (inset: number, z: number): V[] => {
      const a = w - inset,
        b = h - inset,
        c = corner - inset * 0.47;
      return [
        [a, b - c],
        [a - c, b],
        [-a + c, b],
        [-a, b - c],
        [-a, -b + c],
        [-a + c, -b],
        [a - c, -b],
        [a, -b + c],
      ].map(
        ([x = 0, y = 0]) =>
          [
            center[0] + x,
            center[1] + y * Math.cos(pitch) - z * Math.sin(pitch),
            center[2] + z * Math.cos(pitch) + y * Math.sin(pitch),
          ] as V,
      );
    };
    const bevel = Math.min(0.024, corner * 0.4);
    const rings = [ring(bevel, -d), ring(0, -d + bevel), ring(0, d - bevel), ring(bevel, d)];
    const quad = (a: V, b: V, c: V, d?: V) => {
      const x = b[0] - a[0],
        y = b[1] - a[1],
        z = b[2] - a[2];
      const X = c[0] - a[0],
        Y = c[1] - a[1],
        Z = c[2] - a[2];
      this.face(coat, [y * Z - z * Y, z * X - x * Z, x * Y - y * X], a, b, c, d);
    };
    function vertex(k: number, i: number) {
      const point = rings[k]?.[i % 8];
      if (!point) throw Error("Invalid cushion ring");
      return point;
    }
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 8; i++)
        quad(vertex(k, i), vertex(k, i + 1), vertex(k + 1, i + 1), vertex(k + 1, i));
    for (let i = 1; i < 7; i++) {
      quad(vertex(0, 0), vertex(0, i + 1), vertex(0, i));
      quad(vertex(3, 0), vertex(3, i), vertex(3, i + 1));
    }
  }

  /** The intermediate and distant drums share the donor axial section,
   * with fewer angular samples and thin tread channels collapsed. */
  drums() {
    if (this.level === 0) return;
    const segments = this.level === 1 ? 28 : 12;
    for (const [i, z] of axleZ.entries())
      for (const side of [-1, 1]) {
        this.owner = rotating(i, side);
        // Cut through the wheel centre. Each pair is [absolute X, radius].
        const contour =
          this.level === 1
            ? ([
                [6.8, 0],
                [6.8, 2],
                [6.66, 2.48],
                [6.66, 3.55],
                [7.21, tyreRadius],
                [8.28, tyreRadius],
                [8.35, 3.9],
                [8.6, 3.9],
                [8.68, tyreRadius],
                [9.48, tyreRadius],
                [9.56, 3.9],
                [9.81, 3.9],
                [9.89, tyreRadius],
                [10.69, tyreRadius],
                [10.77, 3.9],
                [11.02, 3.9],
                [11.1, tyreRadius],
                [12.15, tyreRadius],
                [12.711, 3.55],
                [12.711, 2.48],
                [12.3, 2.05],
                [12.57, 1.63],
                [12.57, 0],
              ] as const)
            : ([
                [6.8, 0],
                [6.8, 3.5],
                [7.21, tyreRadius],
                [12.15, tyreRadius],
                [12.711, 3.5],
                [12.711, 1.8],
                [12.57, 0],
              ] as const);
        function v(x: number, r: number, t: number): V {
          const angle = (2 * Math.PI * t) / segments;
          return [side * x, tyreRadius + r * Math.cos(angle), z + r * Math.sin(angle)];
        }
        for (let j = 1; j < contour.length; j++) {
          const before = contour[j - 1],
            after = contour[j];
          if (!before || !after) throw RangeError("Drum profile");
          const [x, r] = before,
            [u, h] = after;
          const coat =
            r + h < 4 ? "hub" : r + h < 4.85 || Math.abs(r - 3.9) < 0.02 ? "trim" : "rubber";
          for (let k = 0; k < segments; k++) {
            const d = (2 * Math.PI * (k + 0.5)) / segments;
            const out: V = [side * (r - h), (u - x) * Math.cos(d), (u - x) * Math.sin(d)];
            if (r === 0) this.face(coat, out, v(x, r, k), v(u, h, k), v(u, h, k + 1));
            else this.face(coat, out, v(x, r, k), v(u, h, k), v(x, r, k + 1), undefined);
            if (h > 0 && r > 0) this.face(coat, out, v(x, r, k + 1), v(u, h, k), v(u, h, k + 1));
          }
        }
      }
  }

  /** Real cut + overlapping returns. The inner face becomes the tread when
   * lowered. Hinge Y accounts for leaf thickness and X stretch. */
  entry() {
    const frame = "a6.port.frame",
      x = sill;
    this.box(leaf, "hull", [x + 0.09, deck + 1.365, -3], [0.18, 2.73, 3.76]);
    this.box(leaf, "stripe", [x + 0.186, 14.86, -3], [0.018, 0.13, 3.76]);
    this.box(leaf, "floor", [x - 0.014, deck + 1.365, -3], [0.028, 2.65, 3.61]);
    for (const s of [-1, 1]) {
      this.box(frame, "trim", [5.94, 14.18, -3 + s * 1.97], [0.54, 3.02, 0.16]);
      this.box(leaf, "amber", [x - 0.032, 14.165, -3 + s * 1.69], [0.012, 2.57, 0.072]);
      this.box(frame, "steel", [4.54, 14.14, -3 + s * 1.91], [2.77, 2.72, 0.115]);
      if (this.level === 0) {
        this.box(frame, "bulb", [5.93, 15.39, -3 + s * 1.63], [0.17, 0.07, 0.21]);
        this.box(leaf, "trim", [x + 0.19, 14.06, -3 + s * 1.45], [0.13, 0.49, 0.135]);
      }
    }
    for (const y of [12.71, 15.64]) this.box(frame, "trim", [5.88, y, -3], [0.69, 0.18, 4.09]);
    this.box(frame, "floor", [4.45, 12.7, -3], [2.91, 0.2, 3.78]);
    this.box(frame, "lining", [4.47, 15.58, -3], [2.9, 0.13, 3.86]);
    if (this.level === 0)
      for (let i = 0; i < 14; i++)
        this.box(leaf, "steel", [x - 0.036, 12.96 + i * 0.18, -3], [0.016, 0.032, 3.15]);
  }

  /** A continuous floor through the former bulkheads. Prevent a double
   * surface at the threshold; saloon walls stop on either side of the port. */
  corridor() {
    const aft = "a6.saloon.deck",
      tunnel = "a6.joint.aisle",
      fore = "a6.cab.deck";
    this.box(aft, "floor", [0, deck - 0.13, -5], [6.12, 0.26, 22]);
    this.box(tunnel, "floor", [0, deck - 0.13, 10.5], [2.54, 0.26, 9]);
    this.box(fore, "floor", [0, deck - 0.13, 19.29], [6.22, 0.26, 8.58]);
    this.box(aft, "lining", [0, deck + 1.44, -16], [6.12, 2.88, 0.17]);
    this.box(aft, "lining", [0, deck + 2.83, -5], [6.18, 0.16, 22]);
    this.box(tunnel, "lining", [0, 15.12, 10.5], [2.62, 0.13, 9]);
    this.box(fore, "trim", [0, 15.81, 18.31], [6.48, 0.2, 6.62]);
    for (const s of [-1, 1]) {
      this.box(tunnel, "trim", [1.25 * s, 13.95, 10.5], [0.115, 2.35, 9]);
      for (const z of [6, 15]) this.box(tunnel, "lining", [s * 2.21, 14.11, z], [1.99, 2.84, 0.16]);
      this.box(tunnel, "lining", [0, 15.39, 6], [2.63, 0.58, 0.16]);
      this.box(tunnel, "lining", [0, 15.51, 15], [2.63, 0.89, 0.16]);
      this.box(aft, "lining", [s * 3.09, 14.14, -10.45], [0.15, 2.75, 11.1]);
      this.box(aft, "lining", [s * 3.09, 14.14, 2.45], [0.15, 2.75, 7.1]);
      this.box(fore, "trim", [s * 3.11, 14.13, 18.5], [0.14, 2.88, 7]);
      this.box(fore, "lining", [s * 3.11, 13.17, 22.79], [0.14, 0.74, 1.58]);
      this.box(fore, "lining", [s * 3.11, 15.05, 22.16], [0.14, 0.97, 1.32]);
      // Split the panes between the seats. A post at X=1.1 sat directly
      // on both forward occupants' sight lines despite looking fine from outside.
      if (s > 0) this.box(fore, "trim", [0, 14.07, 23.47], [0.1, 1.15, 0.1], -0.34);
      if (this.level < 2) {
        this.box(aft, "amber", [s * 1.27, 12.806, -5], [0.048, 0.012, 22]);
        this.box(tunnel, "bulb", [s * 0.95, 15.035, 10.5], [0.07, 0.05, 8.9]);
        this.box(aft, "bulb", [s * 1.28, 15.53, -5], [0.14, 0.06, 21.88]);
        this.box(fore, "red", [s * 1.8, 15.65, 18.32], [0.08, 0.09, 6.1]);
        this.box(fore, "amber", [s * 1.99, 12.806, 19.3], [0.043, 0.012, 8.5]);
        for (let k = 0; k < 7; k++) {
          const z = 6.37 + 1.37 * k;
          this.box(tunnel, "steel", [s * 1.17, 13.92, z], [0.1, 2.25, 0.21]);
          this.box(tunnel, "amber", [s * 1.1, 13.02, z], [0.06, 0.085, 0.17]);
        }
      }
    }
    // A portable cabinet and a status panel face the entrance, rather
    // than a blank bulkhead. They stay behind the passage clearance.
    if (this.level < 2) {
      for (const z of [-3.77, -2.23]) {
        this.box(aft, "trim", [-2.976, 14.06, z], [0.137, 2.29, 1.4]);
        this.box(aft, "steel", [-2.89, 14.04, z], [0.062, 2.17, 1.3]);
        this.box(aft, "amber", [-2.851, 14.88, z], [0.026, 0.052, 1.27]);
        this.box(aft, "floor", [-2.866, 14.12, z], [0.063, 0.518, 0.839]);
        this.box(aft, "display", [-2.823, 14.13, z], [0.033, 0.435, 0.744]);
        for (let i = 0; i < (this.level === 0 ? 4 : 2); i++) {
          this.box(
            aft,
            "instrument",
            [-2.798, 14.265 - i * 0.079, z - 0.08],
            [0.024, 0.027, 0.397 - (i % 3) * 0.094],
          );
          this.box(
            aft,
            i === 2 ? "amber" : "green",
            [-2.798, 14.265 - i * 0.079, z + 0.264],
            [0.024, 0.035, 0.081],
          );
          this.box(aft, "floor", [-2.85, 13.14 + i * 0.068, z], [0.04, 0.034, 0.927]);
        }
      }
    }
    if (this.level === 0) {
      this.box(aft, "trim", [0, 14.14, -15.84], [3.56, 2.68, 0.172]);
      for (const dir of [-1, 1]) {
        this.box(aft, "steel", [dir * 0.787, 14.03, -15.71], [1.54, 2.332, 0.11]);
        this.box(aft, "floor", [dir * 0.969, 14.09, -15.63], [0.78, 1.807, 0.086]);
        this.box(aft, "amber", [dir * 0.789, 13.245, -15.58], [1.527, 0.079, 0.062]);
        this.box(aft, "bulb", [dir * 0.759, 15.302, -15.681], [1.14, 0.084, 0.14]);
      }
    }
    this.box(aft, "lining", [-3.09, 14.14, -3], [0.15, 2.75, 3.8]);
    this.box(fore, "lining", [0, 13.16, 23.5], [6.3, 0.72, 0.16]);
    this.box(fore, "trim", [0, 15.16, 22.05], [6.3, 0.15, 1.95], 0.68);
    if (this.level === 0) {
      for (const sign of [-1, 1]) {
        // Solid returns under the sloping visor fill the wedge up to
        // the roof. Short ribs and inset work lamps, no baked lighting.
        this.box(fore, "steel", [sign * 2.986, 15.083, 21.94], [0.251, 1.19, 2.264]);
        this.box(fore, "trim", [sign * 2.83, 14.036, 22.81], [0.108, 1.19, 0.237], -0.27);
        this.box(fore, "red", [sign * 0.842, 15.035, 21.953], [0.843, 0.108, 0.215], 0.68);
        for (let i = 0; i < 5; i++) {
          const x = sign * (0.126 + i * 0.58);
          this.box(fore, "steel", [x, 15.062, 21.994], [0.052, 0.089, 1.805], 0.68);
          this.box(fore, "floor", [x + 0.194 * sign, 14.867, 22.206], [0.227, 0.077, 0.407], 0.68);
          this.box(fore, "amber", [x + 0.194 * sign, 14.843, 22.146], [0.143, 0.031, 0.052], 0.68);
        }
      }
    }
    if (this.level === 0)
      for (let i = 0; i < 42; i++) {
        const z = -15.67 + i * 0.51;
        this.box(aft, "trim", [0, 12.806, z], [2.28, 0.013, 0.056]);
        if (i % 4 === 0) this.box(aft, "steel", [0, 15.49, z], [6, 0.095, 0.21]);
      }
    if (this.level === 2) {
      for (const sign of [-1, 1])
        this.box("a6.frame.gaiter", "trim", [sign * 3.13, 12.49, 10.51], [3.72, 6.4, 5.34]);
      for (const y of [10.4, 15.46])
        this.box("a6.frame.gaiter", "trim", [0, y, 10.51], [2.54, y > 13 ? 0.81 : 4.01, 5.34]);
    }
  }

  saloon() {
    if (this.level === 2) return;
    for (const side of [-1, 1]) {
      for (let i = 0; i < this.params.rows; i++) {
        const z = -14.43 + i * 1.18,
          id = "a6.saloon." + (side > 0 ? "left" : "right") + String(i);
        this.box(id, "trim", [2.42 * side, 13.04, z], [0.76, 0.46, 0.82]);
        this.box(id, "seat", [2.26 * side, 13.3, z], [0.83, 0.16, 0.75]);
        this.box(id, "seat", [2.66 * side, 13.77, z], [0.18, 0.89, 0.77], 0, -side * 0.11);
        this.box(id, "lining", [2.79 * side, 13.89, z], [0.15, 1.13, 0.86]);
        this.box(id, "seat", [2.63 * side, 14.36, z], [0.18, 0.26, 0.52]);
        const locker = id + ".locker",
          depth = 0.35 + this.params.rack * 0.45;
        this.box(locker, "trim", [(3.02 - depth * 0.5) * side, 15.08, z], [depth, 0.75, 1.07]);
        this.box(locker, "lining", [(3 - depth) * side, 15.08, z], [0.08, 0.61, 0.96]);
        this.box(locker, "amber", [(2.947 - depth) * side, 14.85, z], [0.034, 0.048, 0.95]);
        this.box(locker, "green", [(2.94 - depth) * side, 15.17, z - 0.28], [0.04, 0.066, 0.105]);
        if (this.level === 0) {
          for (const dir of [-1, 1]) {
            this.box(id, "trim", [side * 2.31, 13.56, z + 0.405 * dir], [0.69, 0.093, 0.079]);
            this.box(id, "steel", [side * 2.57, 13.75, z + 0.253 * dir], [0.07, 0.71, 0.046]);
          }
          for (let k = 0; k < 4; k++)
            this.box(id, "floor", [side * 2.57, 13.55 + k * 0.127, z], [0.026, 0.043, 0.431]);
          this.box(locker, "floor", [(2.945 - depth) * side, 15.08, z], [0.055, 0.08, 0.32]);
        }
      }
      for (let i = 0; i < 4; i++) {
        const z = 3.92 - i * 1.14;
        const id = "a6.saloon.cabinet" + (side > 0 ? "L" : "R") + String(i);
        this.box(id, "trim", [side * 2.44, 13.98, z], [1.1, 2.3, 1.03]);
        this.box(id, "steel", [side * 1.881, 13.98, z], [0.052, 2.17, 0.9]);
        this.box(id, "amber", [side * 1.84, 14.84, z], [0.04, 0.058, 0.8]);
        this.box(id, "green", [side * 1.84, 14.18, z], [0.04, 0.16, 0.08]);
      }
    }
  }

  /** Operator furniture is keyed by the same cushion contact the game seats.
   * Keep the steering rim at real scale when the outer platework is wider. */
  cab({ seats }: ReturnType<typeof layout>) {
    for (const {
      part,
      floor,
      support: [across, y, z],
      steering,
    } of seats) {
      const x = across / this.params.width;
      if (floor > deck) this.box(part, "trim", [x, deck + 0.09, z], [1.27, 0.18, 1.25]);
      this.box(part, "steel", [x, floor + 0.178, z], [0.48, 0.356, 0.48]);
      this.box(part, "seat", [x, y - 0.064, z + 0.104], [0.606, 0.128, 0.526]);
      this.cushion(part, "seat", [x, y + 0.321, z - 0.191], [0.572, 0.727, 0.113], -0.115);
      if (this.level !== 2) {
        this.cushion(part, "lining", [x, y + 0.32, z - 0.303], [0.67, 0.798, 0.145], -0.115);
        this.cushion(part, "seat", [x, y + 0.795, z - 0.265], [0.459, 0.266, 0.149], -0.115);
        if (this.level === 0) {
          this.cushion(part, "trim", [x, y + 0.345, z - 0.382], [0.49, 0.548, 0.062], -0.115);
          this.cushion(part, "stripe", [x, y + 0.49, z - 0.418], [0.368, 0.107, 0.031], -0.115);
          for (let n = 0; n < 4; n++)
            this.box(
              part,
              "steel",
              [x, y + 0.134 + n * 0.059, z - 0.398 - n * 0.007],
              [0.321, 0.019, 0.017],
              -0.115,
            );
          for (const sign of [-1, 1]) {
            this.box(
              part,
              "steel",
              [x + 0.147 * sign, y + 0.686, z - 0.32],
              [0.033, 0.24, 0.042],
              -0.115,
            );
            this.cushion(
              part,
              "stripe",
              [x + 0.222 * sign, y + 0.798, z - 0.271],
              [0.051, 0.234, 0.164],
              -0.115,
            );
            this.cushion(
              part,
              "trim",
              [x + 0.292 * sign, y + 0.349, z - 0.351],
              [0.065, 0.552, 0.068],
              -0.115,
            );
          }
        }
        for (const dir of [-1, 1]) {
          this.box(
            part,
            "stripe",
            [x + 0.272 * dir, y + 0.32, z - 0.148],
            [0.085, 0.683, 0.12],
            -0.115,
          );
          this.box(part, "trim", [x + 0.346 * dir, y + 0.144, z + 0.045], [0.077, 0.216, 0.49]);
          this.box(part, "steel", [x + 0.346 * dir, y + 0.243, z + 0.065], [0.104, 0.066, 0.449]);
          this.box(
            part,
            "instrument",
            [x + 0.346 * dir, y + 0.28, z + 0.199],
            [0.069, 0.012, 0.088],
          );
        }
      }
      if (steering) {
        const [ax, ay, az] = steering.hub,
          cx = ax / this.params.width;
        this.owner = wheel;
        const n = this.level === 0 ? 32 : 14;
        const point = (i: number, j: number): V => {
          const a = (i * Math.PI * 2) / n,
            b = (j * Math.PI) / 3,
            r = steering.radius + 0.018 * Math.cos(b),
            u = r * Math.sin(a),
            v = 0.018 * Math.sin(b);
          return [
            cx + (r * Math.cos(a)) / this.params.width,
            ay + 0.8 * u - 0.6 * v,
            az + 0.6 * u + 0.8 * v,
          ];
        };
        for (let k = 0; k < n; k++)
          for (let j = 0; j < 6; j++) {
            const a = ((k + 0.5) * 2 * Math.PI) / n,
              b = ((j + 0.5) * Math.PI) / 3,
              u = Math.sin(a) * Math.cos(b),
              v = Math.sin(b);
            this.face(
              "rubber",
              [Math.cos(a) * Math.cos(b), 0.8 * u - 0.6 * v, 0.6 * u + 0.8 * v],
              point(k, j),
              point(k + 1, j),
              point(k + 1, j + 1),
              point(k, j + 1),
            );
          }
        this.box(wheel, "steel", [cx, ay, az], [0.36 / this.params.width, 0.034, 0.03], 0.6435);
        this.box(wheel, "steel", [cx, ay - 0.075, az - 0.056], [0.036, 0.19, 0.031], 0.6435);
        this.box(wheel, "trim", [cx, ay, az], [0.131, 0.094, 0.071], 0.6435);
        this.box(wheel, "stripe", [cx, ay + 0.025, az - 0.034], [0.059, 0.035, 0.013], 0.6435);
        this.box(
          "a6.cab.shaft",
          "trim",
          [cx, ay - 0.163, az + 0.217],
          [0.076, 0.081, 0.53],
          0.6435,
        );
      }
    }
    if (this.level === 2) return;
    // Windshield sill below the pilot's eye. Every screen on the instrument
    // rail has a luminous glass opening, data marks and stationary bezel.
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 0.66,
        name = "a6.cab.console" + String(i);
      this.box(name, "trim", [x, deck + 0.35, 22.97], [0.65, 0.7, 0.56]);
      this.box(name, "steel", [x, deck + 0.736, 22.78], [0.646, 0.389, 0.208], 0.32);
      this.box(name, "display", [x, deck + 0.78, 22.658], [0.518, 0.285, 0.022], 0.32);
      this.box(name, "floor", [x, deck + 0.56, 22.51], [0.642, 0.086, 0.48], 0.24);
      // Keep the high-contrast readouts in the cockpit even on Eco.
      // Secondary dark switches are useful only at inspection distance.
      for (let r = 0; r < 4; r += this.level === 0 ? 1 : 2) {
        const h = 0.087 - 0.052 * r,
          w = 0.052 + ((i * 31 + 17 * r) % 9) * 0.028;
        this.box(
          name,
          r === 0 && i % 2 ? "amber" : "instrument",
          [x - 0.214 + w / 2, deck + 0.787 + 0.949 * h, 22.639 + 0.315 * h],
          [w, 0.014, 0.01],
          0.32,
        );
        const y = (r - 1.5) * 0.041;
        this.box(
          name,
          "instrument",
          [x + 0.163, deck + 0.787 + 0.949 * y, 22.639 + 0.315 * y],
          [0.076, 0.014, 0.011],
          0.32,
        );
      }
      if (this.level === 0 || (i >= 2 && i <= 6)) {
        for (let r = 0; r < 7; r += this.level === 0 ? 1 : 3) {
          this.box(
            name,
            r % 3 ? "steel" : r === 3 ? "red" : "green",
            [x - 0.24 + 0.08 * r, deck + 0.635, 22.436],
            [0.045, 0.033, 0.071],
            0.24,
          );
        }
      }
    }
    for (const s of [-1, 1]) {
      this.box("a6.cab.side", "steel", [s * 2.68, deck + 0.34, 20.2], [0.79, 0.65, 4.54]);
      this.box("a6.cab.side", "trim", [s * 2.68, deck + 0.705, 20.2], [0.83, 0.115, 4.54]);
      if (this.level === 0)
        for (let i = 0; i < 5; i++) {
          this.box(
            "a6.cab.side",
            "display",
            [s * 2.6, deck + 0.77, 18.49 + i * 0.76],
            [0.36, 0.028, 0.524],
          );
          for (let k = 0; k < 6; k++)
            this.box(
              "a6.cab.side",
              k % 3 ? "instrument" : "green",
              [s * 2.62, deck + 0.79, 18.33 + i * 0.76 + k * 0.062],
              [0.08 + 0.02 * k, 0.012, 0.024],
            );
        }
    }
    for (let i = 0; i < 5; i++) {
      const z = 15.46 + i * 1.29;
      this.box("a6.cab.roof", "steel", [0, 15.627, z], [6.23, 0.16, 0.22]);
      this.box("a6.cab.roof", "red", [0, 15.532, z], [0.53, 0.046, 0.126]);
    }
  }

  /** Broken paint stripes, access skirting and front running lights, carried
   * by existing surveyed flats. Never paint a window onto an opaque wall. */
  trim() {
    if (this.level === 2) return;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const side = s < 0 ? (i < 3 ? -6.349 : -6.146) : 5.994;
        const z = -12.4 + i * 1.78,
          id = "a6.saloon.rail" + (s > 0 ? "L" : "R") + String(i);
        const backing = s < 0 && i < 3 ? 0.33 : 0.125;
        this.box(id, "trim", [side + s * (0.1065 - backing / 2), 16.44, z], [backing, 1.99, 1.57]);
        this.box(id, "hull", [side + s * 0.114, 16.47, z], [0.065, 1.86, 1.456]);
        if (i % 3 === 0)
          this.box(id, "stripe", [side + s * 0.151, 16.47, z - 0.48], [0.022, 1.86, 0.19]);
        if (this.level === 0)
          for (let k = 0; k < 3; k++)
            this.box(
              id,
              "steel",
              [side + s * 0.156, 15.81 + 0.145 * k, z + 0.26],
              [0.023, 0.043, 0.446],
            );
      }
      this.box("a6.cab.running", "trim", [s * 2.72, 11.64, 24.44], [0.702, 0.26, 0.142], -0.32);
      this.box("a6.cab.running", "bulb", [s * 2.72, 11.64, 24.52], [0.52, 0.146, 0.066], -0.32);
      for (let i = 0; i < 6; i++) {
        this.box(
          "a6.saloon.service",
          "trim",
          [s * 3.2, 18.045, -11.82 + i * 1.9],
          [3, 0.067, 1.64],
        );
        this.box(
          "a6.saloon.service",
          "hub",
          [s * 3.2, 18.125, -11.82 + i * 1.9],
          [2.84, 0.095, 1.53],
        );
      }
    }
  }
}

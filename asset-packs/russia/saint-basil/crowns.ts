import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import { orbit, turn, type Site } from "../church/stonework";
import type { SaintBasil } from "./parameters";
export interface Cathedral extends Site {
  readonly controls: SaintBasil;
  readonly bearings: BuildingSurvey["bearings"][number][];
}

/** Ornament vocabulary. Sweep, folds and quilting can coexist; a different
 * coat is a change of intrinsic pigment, never a baked reflection. */
export interface Enamel {
  readonly layers: readonly [Finish, Finish, Finish?];
  readonly twist?: number;
  readonly quilt?: boolean;
  readonly zig?: boolean;
}

/** @param c - Socket on the last metal seam.
 * @param size - Total height including a ball, stem and oblique foot rail. */
function cross({ d, q }: Cathedral, parent: string, c: V, size: number) {
  const id = parent + ".cross",
    t = size * 0.042;
  d.box(id, "Cross", "metal", orbit(c, 0, 0, size / 2), [t, size, t], { parent });
  for (const f of [0.64, ...(q ? [0.84, 0.39] : [])])
    d.box(
      id,
      "Cross",
      "metal",
      orbit(c, 0, 0, size * f),
      [size * (f === 0.64 ? 0.51 : 0.29), t, t],
      { parent, rotateZ: f === 0.39 ? -0.28 : 0 },
    );
  if (q >= 2)
    turn(
      d,
      parent,
      parent + ".orb",
      "Finial",
      "metal",
      c,
      [
        [0, t],
        [t, t * 2],
        [3 * t, 2.2 * t],
        [4 * t, t],
      ],
      q >= 4 ? 12 : 8,
    );
}

/** @param c - Base of a single spun cap.
 * @param r - Maximum radial envelope before fluting.
 * @param pattern - Local independent fabrication. Generate the real meridian
 * seams: alternating enamel follows the helix, not bands painted on a sphere.
 * Triangulate the warped cells explicitly to preserve lighting and closure. */
export function onion(s: Cathedral, id: string, c: V, r: number, pattern: Enamel, ratio = 1) {
  const { q, d, controls: p } = s;
  const fluteCount = p.lobes * 2;
  // Quilt stations share the same pitch in both directions. Alternating
  // which diagonal the cell uses allows actual rhombi at every quality.
  const factor = pattern.quilt
    ? q < 2
      ? 1
      : q >= 4
        ? 4
        : 2
    : q <= 1
      ? 1
      : q <= 2
        ? 2
        : q <= 3
          ? 3
          : q <= 4
            ? 4
            : 6;
  const n = fluteCount * factor;
  const count = pattern.quilt || pattern.zig ? p.diamonds : 7;
  const steps = q >= 4 ? count * 2 : q >= 2 ? count : Math.max(5, count - 2);
  const height = r * 2 * p.capRise * ratio;
  const ribSteps = n / fluteCount;
  const wave = pattern.zig ? p.ridges * (q >= 4 ? 2 : 1) : 0;
  const twist = (pattern.twist ?? 0) * p.twist;
  const bands = pattern.layers;
  function point(i: number, k: number): V {
    const f = k / steps;
    // The diagonal zig-zag displaced rings must coincide at their first and
    // last stations, even when the seam is halfway between two metal ribs.
    const t =
      f + (wave * (Math.abs(((i / ribSteps) % 2) - 1) - 0.5) * Math.sin(Math.PI * f)) / steps;
    const bulb =
      0.66 * (1 - t) ** 2 +
      p.swelling * 1.17 * Math.sin(Math.PI * t ** 0.73) ** 1.23 * (1 - t * 0.57) +
      0.037 * t;
    const rib = pattern.quilt
      ? Math.abs(Math.sin((i * Math.PI) / ribSteps) * Math.cos((Math.PI * f * count) / 2)) +
        Math.abs(Math.cos((i * Math.PI) / ribSteps) * Math.sin((Math.PI * f * count) / 2))
      : Math.sin((Math.PI * i) / ribSteps) ** 2;
    const fold = 1 + (q < 2 ? 0 : p.flute * Math.sin(Math.PI * t) * rib);
    return orbit(c, (i * Math.PI * 2) / n + t * twist, r * bulb * fold, t * height);
  }
  let low = Array.from({ length: n }, (_, i) => point(i, 0));
  const disc = (ring: V[], sign: number) => {
    d.face(id + ".closure", "DomeGore", bands[0], [0, sign, 0], ring, { parent: id });
  };
  disc(low, -1);
  for (let k = 0; k < steps; k++) {
    const high = Array.from({ length: n }, (_, i) => point(i, k + 1));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        a = low[i],
        b = low[j],
        u = high[j],
        v = high[i];
      if (!a || !b || !u || !v) throw Error("Incomplete onion cell");
      const x = a[0] + u[0] - 2 * c[0],
        z = a[2] + u[2] - 2 * c[2];
      const out: V = [x, 0, z],
        layer = Math.floor(i / ribSteps);
      const color = (index: number): Finish => bands[index % bands.length] ?? bands[0];
      const role = color(
        pattern.zig ? Math.min(count - 1, Math.floor(((k + 0.5) * count) / steps)) : layer,
      );
      const triangle = (points: V[], paint: Finish) => {
        d.face(id + ".sheet." + paint, "DomeGore", paint, out, points, { parent: id });
      };
      if (!pattern.quilt || q < 2) {
        triangle([a, b, u], role);
        triangle([a, u, v], role);
        continue;
      }
      const tile = (di: number, dk: number) => {
        const x = (i + di) / ribSteps,
          y = (k + dk) / ribSteps;
        return color((Math.floor(x + y) + Math.floor(x - y) + 4) % 2);
      };
      if ((i + k) % ribSteps === ribSteps - 1) {
        triangle([a, b, v], tile(1 / 3, 1 / 3));
        triangle([b, u, v], tile(2 / 3, 2 / 3));
      } else {
        triangle([a, b, u], tile(2 / 3, 1 / 3));
        triangle([a, u, v], tile(1 / 3, 2 / 3));
      }
    }
    low = high;
  }
  disc(low, 1);
  cross(s, id, orbit(c, 0, 0, height), Math.min(3.6, r * 0.89 + 1.03) * p.cross);
}

/** @param c - Spring of an eight-facet tent. Actual enamel diamonds and
 * raised ribs follow the same taper. Bell tower and stair caps share the
 * fabrication but not the central sanctuary's warm brick/clay colours. */
export function tent(
  s: Cathedral,
  id: string,
  c: V,
  r: number,
  h: number,
  role: Finish,
  faces = 8,
) {
  const { d, q, controls: p } = s;
  const central = role === "wall";
  const tip = r * (central ? 0.235 : faces === 4 ? 0.055 : 0.145);
  turn(
    d,
    id,
    id + ".tent",
    "RoofPlane",
    role,
    c,
    [
      [0, r],
      [h, tip],
    ],
    faces,
  );
  for (let i = 0; i < faces; i++) {
    const yaw = (2 * Math.PI * i) / faces;
    const a = yaw - Math.PI / faces;
    const seam = central ? "light" : "metal";
    if (q)
      d.beam(
        id + ".edge",
        "Fillet",
        seam,
        orbit(c, a, r, 0),
        orbit(c, a, tip, h),
        r * 0.025,
        r * 0.025,
        { parent: id },
      );
    if (faces === 4 && q >= 2) {
      for (const u of [-0.36, 0, 0.36]) {
        const line = (y: number, w: number): V =>
          orbit(orbit(c, yaw, w * Math.SQRT1_2, y), yaw + Math.PI / 2, w * u, 0);
        d.beam(id + ".seam", "Fillet", "roof", line(0, r), line(h, tip), 0.052, 0.057, {
          parent: id,
        });
      }
    }
    if (!q || faces === 4) continue;
    const station = (t: number, u: number): V => {
      const spoke = (r + (tip - r) * t) * 1.005;
      const origin = orbit(c, yaw, spoke * Math.cos(Math.PI / faces), h * t);
      return orbit(origin, yaw + Math.PI / 2, u * spoke * Math.sin(Math.PI / faces), 0);
    };
    const n = q === 1 ? 4 : p.tiles;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n,
        step = 0.46 / n;
      const color = central ? (k % 2 ? "roof" : "metal") : "light";
      for (const x of q >= 3 ? [-0.53, 0, 0.53] : [0]) {
        const size = q >= 3 ? 0.23 : 0.52;
        d.face(
          id + ".lozenge." + color,
          "Mosaic",
          color,
          [0, 1, 0],
          [station(t - step, x), station(t, x + size), station(t + step, x), station(t, x - size)],
          { parent: id },
        );
      }
    }
  }
  const top = orbit(c, 0, 0, h);
  const height = tip * (central ? 2.6 : 1.8);
  turn(
    d,
    id,
    id + ".lantern",
    "Lantern",
    central ? "wall" : "light",
    top,
    [
      [0, tip * 1.28],
      [0.27, tip * 1.28],
      [0.27, tip],
      [height, tip],
    ],
    8,
  );
  if (central) {
    for (const f of [0.07, 0.45, 0.69, 0.91]) {
      const y = height * f;
      turn(
        d,
        id,
        id + ".girdle",
        "Cornice",
        f < 0.5 ? "light" : "metal",
        top,
        [
          [y, tip * 1.11],
          [y + 0.15, tip * 1.11],
        ],
        8,
      );
    }
    if (q >= 2)
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        d.box(
          id + ".lanternpanel",
          "Mosaic",
          "accent",
          orbit(top, a, tip * 0.934, height * 0.29),
          [tip * 0.44, height * 0.235, 0.052],
          { parent: id, rotateY: a },
        );
        d.box(
          id + ".lanternpost",
          "Column",
          "light",
          orbit(top, a + Math.PI / 8, tip, height * 0.27),
          [0.119, height * 0.31, 0.126],
          { parent: id, rotateY: a },
        );
      }
  }
  const foot = orbit(top, 0, 0, height);
  if (faces === 4) cross(s, id, foot, p.cross * 1.38);
  else onion(s, id, foot, tip * 1.48, { layers: ["metal", "metal"] }, 0.91);
}

import { studioStock } from "./stock";

// Offline authoring only. The runtime reads the fixed-point edition below.

/** Retopologize into the editable character's own seam grid. A scan
 * intersects the actual triangles, not a point-cloud envelope. It keeps
 * concavities such as the waist and the philtrum and never projects a
 * detached hand onto the hip. Coordinates below are reference mm. */
/** @param values - A validated indexed cage or station array.
 * @param i - An integral row/column address.
 * @returns An existing indexed value. Reject corrupt tables instead of
 * substituting origin for missing samples. */
function read<T>(values: ArrayLike<T>, i: number): T {
  const value = values[i];
  if (value === undefined) throw Error("Missing Studio cage sample");
  return value;
}

type Edge = readonly [x0: number, z0: number, x1: number, z1: number];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const bound = (x: number) => Math.max(0, Math.min(1, x));
const ramp = (a: number, b: number, x: number) => {
  const t = bound((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Bucket the triangle indices in 10 mm slabs. A triangle crossing a plane
 * contributes exactly one segment (half-open rule at an indexed edge).
 * @param female - Which independently authored reference to register.
 * @returns Cross-section sampler. Released after the two tables are built. */
function planes(female: boolean) {
  const { indices, positions } = studioStock(female ? "female" : "male", 0);
  const bins = Array.from({ length: 177 }, (): number[] => []);
  for (let i = 0; i < indices.length; i += 3) {
    const a = read(positions, 3 * read(indices, i) + 1) * 1000,
      b = read(positions, 3 * read(indices, i + 1) + 1) * 1000,
      c = read(positions, 3 * read(indices, i + 2) + 1) * 1000;
    for (let j = Math.floor(Math.min(a, b, c) / 10); j <= Math.floor(Math.max(a, b, c) / 10); j++)
      read(bins, j).push(i);
  }
  return (y: number) => {
    const edges: Edge[] = [];
    for (const index of read(bins, Math.floor(y / 10))) {
      let x0 = NaN,
        z0 = 0;
      for (let j = 0; j < 3; j++) {
        const a = 3 * read(indices, index + j),
          b = 3 * read(indices, index + ((j + 1) % 3));
        const ay = read(positions, a + 1) * 1000,
          by = read(positions, b + 1) * 1000;
        if (ay > y === by > y) continue;
        const t = (y - ay) / (by - ay);
        const x = mix(read(positions, a), read(positions, b), t) * 1000,
          z = mix(read(positions, a + 2), read(positions, b + 2), t) * 1000;
        if (Number.isNaN(x0)) {
          x0 = x;
          z0 = z;
        } else {
          edges.push([x0, z0, x, z]);
          break;
        }
      }
    }
    return edges;
  };
}

/** @param points - Ordered [native station,source height] pairs.
 * @param x - Output chart coordinate. @returns Source height in mm. */
function station(points: readonly (readonly [number, number])[], x: number) {
  for (let i = 1; i < points.length; i++) {
    const [b, top] = read(points, i),
      [a, bottom] = read(points, i - 1);
    if (x <= b) return mix(bottom, top, bound((x - a) / (b - a)));
  }
  return read(points, points.length - 1)[1];
}

/** @param cuts - Plane trace. @param x - Signed horizontal offset.
 * @returns First skin depth looking along -Z. Excludes any internal
 * mouth faces, while the eyelid hole is filled in a separate step. */
function front(cuts: Edge[], x: number) {
  let z = -Infinity;
  for (const [a, b, c, d] of cuts)
    if (a > x !== c > x) z = Math.max(z, mix(b, d, (x - a) / (c - a)));
  return z;
}

/** A modest symmetric filter removes line-to-line changes caused by the
 * unsubdivided quads. Never sample across a cap or into the next row.
 * @param rows - Uniform vertical stations. @param cols - Number of samples per row.
 * @param sample - Registered value, in mm. @returns Private immutable-by-use field. */
function grid(rows: number, cols: number, sample: (i: number) => number[]) {
  const data = new Float32Array(rows * cols);
  for (let i = 0; i < rows; i++) {
    const row = sample(i);
    if (row.length !== cols || !row.every(Number.isFinite))
      throw Error("Invalid Studio projection at " + String(i));
    data.set(row, i * cols);
  }
  const out = data.slice();
  for (let i = 1; i < rows - 1; i++)
    for (let j = 0; j < cols; j++) {
      const n = i * cols + j;
      out[n] = (read(data, n - cols) + 2 * read(data, n) + read(data, n + cols)) * 0.25;
    }
  return out;
}

/** Register the actual chin, lip seam, nose apex, globe centre and crown
 * to the existing 230 mm portrait. The rear of the lower head merges
 * into the source neck; only the forward mandible is transferable there.
 * Keep the moving eyelid and vermilion inserts rather than resampling a
 * second, static aperture from the neutral model.
 * @param cut - Reference plane scanner. @param female - Source endpoint.
 * @returns A table of breadth, occiput, temple datum and 36 anterior depths. */
function portrait(cut: ReturnType<typeof planes>, female: boolean) {
  const anchors: readonly [number, number][] = [
    [0, 1521],
    [14, 1539],
    [45, female ? 1571 : 1569],
    [76, female ? 1612 : 1608],
    [110, 1645],
    [230, 1760],
  ];
  // Registration displaces the eye plane from Studio's forward-leaning
  // neck to our upright neck, retaining its distance to forehead and nose.
  const offset = female ? 62 : 57;
  const scale = 230 / (1760 - 1521);
  const lower = cut(station(anchors, 33)),
    upper = cut(station(anchors, 59));
  return grid(116, 39, (i) => {
    const y = i * 2,
      h = station(anchors, Math.max(2, Math.min(229.5, y))),
      edges = cut(h);
    // Stop at the first temple before the pinna folds behind it. The lower
    // envelope follows the chin rather than the wider neck directly behind.
    const side =
      station(
        [
          [0, 115],
          [14, 87],
          [35, 77],
          [58, 66],
          [110, 58],
          [132, 47],
          [230, 39],
        ],
        y,
      ) + (female ? 6 : 0);
    let width = 0,
      back = Infinity;
    for (const [x, z, w, t] of edges) {
      back = Math.min(back, z, t);
      if (z >= side) width = Math.max(width, Math.abs(x));
      if (z > side !== t > side) width = Math.max(width, Math.abs(mix(x, w, (side - z) / (t - z))));
    }
    const depths = Array.from({ length: 36 }, (_, j) => {
      const x = (width * j) / 35;
      // Prism at the centre of the two open eye sockets, fitted against
      // Studio's separate 12.4 mm eye spheres. A seven mm return is added
      // by cornea(), so this is the supporting face, not the cornea itself.
      const eye = female ? 35.3 : 34.25;
      const baseline = (female ? 130.9 : 127.23) + 12.4 - 7 - 0.36 * (x - eye);
      const opening = ramp(23, 12, Math.abs(x - eye)) * ramp(15, 6, Math.abs(y - 110));
      let z = 0.5 * (front(edges, x) + front(edges, -x));
      if (!Number.isFinite(z)) z = side;
      if (Math.abs(y - 110) < 8 && Math.abs(x - eye) < 17) z = Math.max(z, baseline - 1.5);
      z = mix(z, baseline, opening);
      // Replace static lip vermilion by the interpolated tissue behind
      // the native two-part animated insert. Keep both mouth corners.
      const mouth = ramp(30, 12, x) * ramp(15, 7, Math.abs(y - 45));
      if (mouth > 0) {
        const bridge = mix(front(lower, x), front(upper, x), bound((y - 33) / 26));
        // The mobile lower roll adds depth of its own. Recede that
        // bed by 1 mm, keeping the overhang of the upper vermilion.
        z = mix(z, bridge + mix(-1, 1.2, ramp(42, 49, y)), mouth);
      }
      return (mix(z, side, ramp(32, 35, j)) - offset) * scale;
    });
    // Three symmetric taps remove quantisation at the nostril undercut.
    return [
      width * scale,
      (back - offset) * scale,
      (side - offset) * scale,
      ...depths.map((v, i) =>
        i && i < 35 ? 0.2 * read(depths, i - 1) + 0.6 * v + 0.2 * read(depths, i + 1) : v,
      ),
    ];
  });
}

/** @param edges - Horizontal trace. @param x - Centre of a limb or trunk.
 * @param z - Centre depth. @param angle - Clockwise from +Z toward +X.
 * @returns First *positive* radial crossing, never the body behind a limb. */
function ray(edges: Edge[], x: number, z: number, angle: number) {
  const sn = Math.sin(angle),
    cs = Math.cos(angle);
  let hit = Infinity;
  for (const [a, b, c, d] of edges) {
    const l = (a - x) * cs - (b - z) * sn,
      r = (c - x) * cs - (d - z) * sn;
    if (l > 0 === r > 0) continue;
    const t = l / (l - r),
      dist = (mix(a, c, t) - x) * sn + (mix(b, d, t) - z) * cs;
    if (dist > 0 && dist < hit) hit = dist;
  }
  return hit;
}

/** @param cut - Plane scanner. @param female - Source endpoint.
 * @returns 25 half-turn samples on 35 torso latitudes. The trunk centre
 * follows the measured pelvic shift, lumbar curve and shoulder drop. */
function trunk(cut: ReturnType<typeof planes>, female: boolean) {
  return grid(35, 25, (i) => {
    const t = i * 20,
      y = station(
        [
          [0, 850],
          [104, 930],
          [253, 1095],
          [440, 1268],
          [600, 1400],
          [680, 1508],
        ],
        t,
      );
    const edges = cut(y);
    const z = station(
      [
        [0, female ? -3 : 12],
        [104, female ? 0 : 16],
        [253, female ? 34 : 19],
        [440, female ? 21 : 9],
        [600, 0],
        [680, 25],
      ],
      t,
    );
    return Array.from({ length: 25 }, (_, j) => ray(edges, 0, z, (Math.PI * j) / 24));
  });
}

/** @param cut - Plane scanner. @param female - Source endpoint.
 * @param arm - Upper limbs or lower. @returns Radius about the local axis,
 * measured separately from the source stance so its wider stance and
 * raised wrists are never mistaken for thicker hands or legs. */
function limb(cut: ReturnType<typeof planes>, female: boolean, arm: boolean) {
  return grid(41, 33, (i) => {
    const t = i / 20;
    // Stop short of the welded armpit/pelvis and the first thumb web.
    const y = arm
      ? station(
          [
            [0, 1397],
            [1, 1120],
            [2, 927],
          ],
          Math.max(0.64, t),
        )
      : station(
          [
            [0, 808],
            [1, 515],
            [2, 82],
          ],
          Math.max(0.16, t),
        );
    const edges = cut(y);
    let l = Infinity,
      r = -Infinity,
      f = -Infinity,
      b = Infinity;
    for (const [x, z] of edges)
      if (arm ? x > (female ? 168 : 199) + (1220 - y) * 0.3 : x > 0 && x < 270) {
        l = Math.min(l, x);
        r = Math.max(r, x);
        b = Math.min(b, z);
        f = Math.max(f, z);
      }
    return Array.from({ length: 33 }, (_, j) =>
      ray(edges, (l + r) * 0.5, (f + b) * 0.5, (Math.PI * j) / 16),
    );
  });
}

/** Register one source cage in the offline authoring tool, never in a game worker.
 * @param female - Which cage. @returns Compact station tables only. */
function register(female: boolean) {
  const cut = planes(female);
  return [
    portrait(cut, female),
    trunk(cut, female),
    limb(cut, female, true),
    limb(cut, female, false),
  ];
}

/** @param female - One of the two independently sourced Studio meshes.
 * @returns The chart record in fixed-point hundredths of a millimetre.
 * The largest shoulder chord fits a signed short. Fail on overflow instead
 * of clipping the source. Never concatenate bins from unrelated editions. */
export function projectStudio(female: boolean) {
  const tables = register(female);
  const length = tables.reduce((n, table) => n + table.length, 0);
  const bytes = new DataView(new ArrayBuffer(length * 2));
  let n = 0;
  for (const table of tables)
    for (const value of table) {
      const sample = Math.round(value * 100);
      if (sample < -32768 || sample > 32767) throw Error("Studio chart outside signed storage");
      bytes.setInt16(n, sample, true);
      n += 2;
    }
  let output = "";
  for (const byte of new Uint8Array(bytes.buffer)) output += String.fromCharCode(byte);
  return btoa(output);
}

/** Tools inspect the same cage and tables as their regeneration check;
 * no gallery, wardrobe or game needs this authoring-only entry point. */
export { studioStock };

/** @returns Defer the generated artifact so first-time generation works
 * even after manually deleting the previous copy of sections.ts. */
export async function compiledSections() {
  return (await import("./sections")).projection;
}

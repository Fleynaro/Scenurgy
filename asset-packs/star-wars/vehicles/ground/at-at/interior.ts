import type { Level, Mesh, V } from "@scenurgy/asset-sdk/skinned-mesh";
import type { Paint } from "./paint";
import type { Controls } from "./parameters";
import type { Island } from "./atlas";

interface Slab {
  center: V;
  size: V;
  /** Rolled edge, reserved for the near upholstery pass. */
  cushion: boolean;
  /** Radians about the lateral axis. */
  pitch: number;
}
interface Furniture {
  entry: Island;
  blocks: Slab[];
}
const axes = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
] as const;
const signs = [-1, 1] as const;

/** @param m - Shared SDK skin stream. @param bone - Cabin or chassis owner.
 * @param station - Scale from the de-posed reference axes. @param blocks -
 * Oriented members. Face splits retain crisp manufactured edge normals. */
export function fit(m: Mesh, bone: string, station: (v: V) => V, blocks: Slab[], level: Level) {
  for (const {
    center: [a, b, c],
    size,
    pitch,
    cushion,
  } of blocks) {
    const co = Math.cos(pitch),
      si = Math.sin(pitch);
    const emit = ([x, y, z]: V) =>
      m.vertex(station([a + x, b + co * y - si * z, c + si * y + co * z]), bone);
    if (level === 0 && cushion) {
      const axis =
        size[0] <= Math.min(size[1], size[2]) ? axes[0] : size[1] <= size[2] ? axes[1] : axes[2];
      padded(m, emit, size, axis);
      continue;
    }
    for (const [n, u, v] of axes)
      for (const side of signs) {
        const corner = (du: number, dv: number) => {
          const point: [number, number, number] = [0, 0, 0];
          point[n] = (side * size[n]) / 2;
          point[u] = (du * side * size[u]) / 2;
          point[v] = (dv * size[v]) / 2;
          return emit(point);
        };
        m.quad(corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1));
      }
  }
}

/** @param p - Number of seats and section request.
 * @returns Physically separate fittings. Head and chassis only meet at
 * the articulated collar, so there is no rigid bridge across that joint.
 * Drawing units are local survey marks, roughly 15 cm at nominal height. */
export function furniture(p: Controls): Furniture[] {
  const groups = new Map<string, Furniture>();
  let bone = "head";
  function add(name: string, paint: Paint, center: V, size: V, pitch = 0, last: Level = 1) {
    const id = bone + "." + name + "." + paint;
    let group = groups.get(id);
    if (!group) {
      group = { entry: [id, bone, paint, last, 0, 0], blocks: [] };
      groups.set(id, group);
    }
    group.blocks.push({ center, size, pitch, cushion: paint === "cushion" });
  }
  // Two independent stools, laid-back cushions, side bolsters, footrests
  // and a third, higher observer position looking over the console sill.
  function chair(name: string, x: number, y: number, z: number) {
    // Independent lower runners make it clear where the seat carries
    // load. A narrow pedestal leaves room underneath for the rear vents.
    add(name, "console", [x, y + 1.29, z], [1.7, 2.58, 1.8]);
    add(name, "lining", [x, y + 0.32, z], [2.93, 0.34, 3.25]);
    add(name, "lining", [x, y + 2.47, z], [3.38, 0.27, 3.41]);
    add(name, "cushion", [x, y + 3, z], [3.54, 0.84, 3.57]);
    add(name, "cushion", [x, y + 5.27, z - 1.64], [3.5, 4.72, 0.75], -0.14);
    add(name, "cushion", [x, y + 7.96, z - 2], [2.55, 1.43, 0.82], -0.08);
    for (const s of signs) {
      add(name, "lining", [x + s * 1.64, y + 3.72, z - 0.57], [0.3, 1.38, 0.46]);
      add(name, "lining", [x + s * 1.7, y + 5.86, z - 1.7], [0.27, 4.03, 0.66], -0.14);
      add(name, "cushion", [x + s * 1.8, y + 4.72, z - 0.11], [0.47, 0.29, 2.34]);
      add(name, "console", [x + s * 1.34, y + 6.05, z - 2.06], [0.33, 2.94, 0.47], -0.14);
      add(name, "console", [x + s * 1.78, y + 4.4, z - 0.18], [0.38, 0.44, 3.1]);
      add(name, "lining", [x + s * 1.37, y + 5.39, z - 1.28], [0.38, 4.51, 0.34], -0.14);
    }
  }
  const cutHead = p.inspection >= 1,
    cutBody = p.inspection >= 2;
  add("bridge", "console", [0, 104, 93], [17.6, 0.68, 28]);
  // Inlaid floor strips, grating and bridge equipment are attached to
  // the head; the observation seat never moves relative to the consoles.
  for (const s of signs) {
    add("floor", "lining", [s * 2.08, 104.38, 92.6], [0.24, 0.12, 24.7]);
    add("floor", "strip", [s * 6.99, 104.36, 90.7], [0.11, 0.11, 20.4]);
    for (let j = 0; j < 11; j++)
      add("grating", "lining", [s * 4.62, 104.39, 82.84 + j * 1.07], [3.11, 0.12, 0.17], 0, 0);
  }
  add("aftBulkhead", "lining", [0, 110.3, 79.6], [17.6, 12, 0.65]);
  add("hatch", "console", [0, 110.3, 80.05], [7.9, 11.68, 0.52]);
  for (const s of signs) {
    add("hatch", "lining", [s * 1.63, 110.1, 80.45], [3.12, 10.77, 0.22]);
    add("hatch", "strip", [s * 3.58, 110.25, 80.37], [0.23, 7.51, 0.13]);
    const name = s > 0 ? "pilot" : "copilot";
    chair(name, 4.6 * s, 104.33, 96.94);
    add(name, "console", [4.6 * s, 105.15, 101], [3.42, 0.36, 2.45], -0.22);
    add(name + "Panel", "console", [4.6 * s, 106.11, 103.12], [4.86, 3.72, 1.81]);
    add(name + "Panel", "lining", [4.6 * s, 107.89, 101.45], [6.56, 0.31, 2.64], -0.27);
    add(name + "Panel", "lining", [4.6 * s, 108.61, 100.26], [6.62, 0.23, 0.36], -0.27);
    for (let j = 0; j < 3; j++) {
      add(name + "Panel", "lining", [4.6 * s, 105.57 + j * 0.43, 102.14], [3.64, 0.18, 0.25]);
      add(
        name + "Console",
        "display",
        [4.6 * s + (j - 1) * 1.69, 109.98, 102.18],
        [1.37, 0.19, 0.68],
        -0.27,
        0,
      );
    }
    add(name + "Panel", "console", [4.6 * s, 108.82, 102.1], [6.75, 1.9, 4.06], -0.27);
    add(name + "Panel", "console", [4.6 * s, 110.93, 103.8], [5.95, 3.27, 0.6], 0.17);
    add(name + "Panel", "cushion", [4.6 * s, 111.08, 103.46], [5.46, 2.65, 0.25], 0.17);
    for (let i = 0; i < 4; i++) {
      add(
        name + "Panel",
        "display",
        [4.6 * s + (i - 1.5) * 1.19, 111.44, 103.32],
        [0.91, 0.62 + 0.12 * i, 0.13],
        0.17,
      );
      // Separately milled small screen lines interrupt the luminous
      // fields. They follow the inclination of the dash, not world Y.
      for (let j = 0; j < 3; j++) {
        add(
          name + "Gauge",
          "console",
          [4.6 * s + (i - 1.5) * 1.19, 111.29 + 0.15 * j, 103.22 + 0.026 * j],
          [0.76 - 0.12 * ((i + j) % 3), 0.055, 0.07],
          0.17,
          0,
        );
      }
      add(
        name + "Panel",
        i === 0 ? "lens" : "strip",
        [4.6 * s + (i - 1.5) * 1.19, 110.23, 103.06],
        [0.58, 0.19, 0.11],
        0.17,
      );
    }
    for (let i = 0; i < 8; i++) {
      add(
        name + "Console",
        i % 4 === 0 ? "lens" : "lining",
        [4.6 * s + (i - 3.5) * 0.69, 109.64, 101.17],
        [0.35, 0.29, 0.58],
        -0.27,
        0,
      );
    }
    if (cutHead && s === 1) continue;
    add("bridgeWall", "lining", [s * 8.95, 110.41, 92.8], [0.35, 11.92, 25.72]);
    for (let j = 0; j < 3; j++)
      add("serviceLine", "console", [s * 8.57, 114.5 + 0.42 * j, 92.8], [0.38, 0.24, 25.5]);
    for (let j = 0; j < 4; j++) {
      const z = 86.84 + 6.26 * j;
      add("service", "console", [s * 8.56, 111.59, z], [0.74, 3.78, 5.48]);
      add("service", "lining", [s * 8.13, 111.59, z], [0.19, 3.31, 5.04]);
      for (let h = 0; h < 4; h++)
        add("serviceSlot", "console", [s * 8.01, 110.61 + h * 0.47, z], [0.11, 0.16, 3.25], 0, 0);
      add("serviceLamp", "strip", [s * 7.99, 112.73, z], [0.16, 0.13, 3.24]);
    }
    add("bridgeRail", "lining", [s * 8.54, 106.71, 92.8], [0.5, 5.11, 25.72]);
    add("bridgeRail", "strip", [s * 8.18, 108.76, 92.75], [0.24, 0.23, 22.61]);
    for (let i = 0; i < 4; i++) {
      add("bridgeRib", "console", [s * 8.49, 110.6, 83.7 + i * 6.3], [0.62, 12.24, 0.72]);
    }
  }
  chair("observer", 0, 104.84, 88.4);
  add("dais", "lining", [0, 104.54, 88.4], [4.3, 0.56, 4.73]);
  add("spine", "console", [0, 106.74, 99.72], [1.75, 4.72, 11.21]);
  add("spine", "display", [0, 109.18, 98.35], [1.34, 0.18, 2.11]);
  if (!cutHead) {
    add("canopy", "lining", [0, 116.86, 92.27], [17.39, 0.51, 22.82]);
    add("canopy", "strip", [0, 116.54, 92.45], [0.91, 0.22, 20.43]);
  }
  bone = "torso";
  // Two decks, a gap in the upper deck for a ladder, recessed berth under
  // the forward gallery. The inspection cut opens the viewer-facing wall.
  for (let level = 0; level < 2; level++) {
    const key = level ? "upper" : "lower",
      y = 105.9 + level * 15.22;
    const from = level ? -27 : -38,
      to = 39;
    add(key + "Deck", "console", [0, y, (from + to) / 2], [29.55, 0.91, to - from]);
    // Preserve the upper landing over the full width. Only the actual
    // ladder well, not the whole end of the deck, needs to be open.
    if (level) {
      for (const s of signs) {
        add("landing", "console", [s * 8.93, y, -32.5], [11.68, 0.91, 11]);
        add("ladder", "lining", [s * 3.17, y + 2.98, -29.15], [0.34, 5.24, 0.34]);
        add("ladder", "lining", [s * 3.17, y + 5.51, -31.35], [0.38, 0.38, 5.07]);
        add("ladder", "lining", [s * 3.17, y + 2.98, -33.72], [0.34, 5.24, 0.34]);
      }
      add("landing", "console", [0, y, -36.01], [6.2, 0.91, 3.98]);
    }
    // Slender bulkhead frames, floor lips and an exposed cut edge visually
    // connect the deck to the pressure shell instead of two floating slabs.
    for (const s of signs) {
      add(key + "Sill", "lining", [s * 14.57, y - 0.13, (from + to) / 2], [0.5, 0.94, to - from]);
      add(key + "Sill", "console", [s * 15.23, y - 0.48, (from + to) / 2], [1.22, 0.44, to - from]);
    }
    add(key + "Aisle", "lining", [0, y + 0.54, (from + to) / 2], [8.25, 0.21, to - from - 0.52]);
    for (let i = 0; i < 11; i++) {
      add(
        key + "Aisle",
        "console",
        [0, y + 0.67, from + 3 + (i * (to - from - 6)) / 10],
        [8.13, 0.09, 0.19],
      );
    }
    for (const end of [-38, 39]) {
      add(key + "Wall", "lining", [0, y + 7.6, end], [29.37, 14.58, 0.62]);
      const z = end > 0 ? end - 0.65 : end + 0.65;
      add(key + "Hatch", "console", [0, y + 6.59, z], [8.33, 12, 0.8]);
      for (const s of signs) {
        add(
          key + "Hatch",
          "strip",
          [s * 3.58, y + 6.6, z - Math.sign(end) * 0.45],
          [0.19, 9.4, 0.17],
        );
        add(key + "Hatch", "console", [s * 9.3, y + 7.6, z], [0.79, 14.6, 0.81]);
        add(
          key + "Hatch",
          "lining",
          [s * 1.62, y + 6.38, z - Math.sign(end) * 0.49],
          [3, 10.37, 0.25],
        );
      }
    }
    for (const s of signs) {
      add(
        key + "Aisle",
        "strip",
        [s * 4.24, y + 0.58, (from + to) / 2],
        [0.22, 0.2, to - from - 0.83],
      );
      for (let i = 0; i < p.benches; i++) {
        const z = -20.6 + (i * 50.9) / (p.benches - 1),
          id = key + (s < 0 ? "Right" : "Left") + String(i);
        add(id, "console", [s * 10.4, y + 1.73, z], [4.08, 2.57, 6.24]);
        // Tubular frame, head pad, lower foot rail and four recessed
        // back slats read clearly on the exposed side of the section.
        add(id, "lining", [s * 10.4, y + 2.92, z], [4.24, 0.25, 6.61]);
        add(id, "console", [s * 12.32, y + 6.03, z], [0.46, 6.3, 6.08]);
        add(id, "cushion", [s * 11.84, y + 8.83, z], [1.17, 1.61, 4.78]);
        add(id, "lining", [s * 7.8, y + 0.91, z], [1.35, 0.37, 5.95]);
        for (const edge of signs) {
          add(id, "lining", [s * 12.61, y + 5.58, z + edge * 2.71], [0.42, 6.67, 0.39]);
          add(id, "lining", [s * 9.04, y + 3.91, z + edge * 3.08], [0.34, 1.97, 0.39]);
        }
        for (let groove = 0; groove < 4; groove++)
          add(
            id + "Fins",
            "lining",
            [s * 12.63, y + 4.8 + 0.62 * groove, z],
            [0.22, 0.23, 4.42],
            0,
            0,
          );
        add(id, "cushion", [s * 10.03, y + 3.28, z], [4.28, 0.75, 6.82]);
        add(id, "cushion", [s * 11.99, y + 5.73, z], [0.69, 5.68, 6.8]);
        add(id, "lining", [s * 11.49, y + 5.9, z], [0.3, 5.22, 0.36]);
        add(id, "lining", [s * 10.13, y + 4.45, z - 3.36], [4.07, 0.61, 0.44]);
        add(id, "display", [s * 8.3, y + 1.87, z - 2.12], [0.24, 0.28, 1.43]);
      }
      if (cutBody && s === 1) continue;
      add(key + "Wall", "lining", [s * 14.49, y + 7.63, 0.44], [0.59, 14.3, 76.48]);
      add(key + "Canal", "strip", [s * 13.34, y + 11.36, 0.46], [0.64, 0.45, 74.93]);
      for (let i = 0; i < 8; i++) {
        add(key + "Ribs", "console", [s * 13.91, y + 7.59, -34 + i * 9.8], [0.91, 14.2, 0.78]);
      }
      for (let i = 0; i < 3; i++) {
        add(key + "Conduit", "console", [s * 13.41, y + 9.1 + i * 0.61, 0.32], [0.61, 0.39, 75.77]);
      }
    }
  }
  // Three separate support ribs bridge the narrowing upper void; a half
  // ceiling gives the inspection cut a lintel without masking the interior.
  if (cutBody) {
    add("ceiling", "console", [-7.32, 136.17, 0.48], [14.7, 0.56, 77.26]);
    add("ceiling", "strip", [-6.71, 135.76, 0.4], [0.95, 0.33, 75]);
  }
  for (const s of signs) {
    if (cutBody && s > 0) continue;
    for (let i = 0; i < 3; i++) {
      const z = -17 + i * 17;
      add("attic", "console", [s * 7.75, 137.23, z], [14.8, 1.64, 1.76]);
      add("attic", "lining", [s * 8.51, 141.68, z], [1.41, 8.59, 1.51]);
    }
  }
  for (const s of signs) add("ladder", "console", [s * 2.46, 116.61, -28], [0.45, 20.93, 0.53]);
  for (let i = 0; i < 10; i++)
    add("ladder", "lining", [0, 107.25 + 1.53 * i, -28.13], [4.72, 0.4, 0.41]);
  if (!cutBody) {
    add("ceiling", "console", [0, 136.17, 0.48], [29.42, 0.56, 77.26]);
    for (const s of signs) add("ceiling", "strip", [s * 6.71, 135.76, 0.4], [0.95, 0.33, 75]);
  }
  return [...groups.values()].map(({ entry: [id, owner, paint, last], blocks }) => ({
    entry: [
      id,
      owner,
      paint,
      last,
      blocks.length * (paint === "cushion" ? 32 : 24),
      blocks.length * (paint === "cushion" ? 180 : 36),
    ],
    blocks,
  }));
}
/** @param m - Accumulator in which pads share their parent's skin.
 * @param emit - Rigid transform from furniture space to its attachment.
 * @param size - Width, height, depth in local survey marks.
 * @param axis - Shortest upholstery axis. Eight bevels across the long face
 * round the silhouette; inset end rings soften its return to the frame.
 * Winding uses the cyclic (n,u,v) convention used for the square members. */
function padded(m: Mesh, emit: (p: V) => number, size: V, axis: (typeof axes)[number]) {
  const [n, u, v] = axis;
  const U = size[u] * 0.5,
    V0 = size[v] * 0.5,
    W = size[n] * 0.5;
  const r = Math.min(U * 0.35, V0 * 0.35, 0.53); // never round across a narrow armrest
  const shape = [
    [-U + r, -V0],
    [U - r, -V0],
    [U, -V0 + r],
    [U, V0 - r],
    [U - r, V0],
    [-U + r, V0],
    [-U, V0 - r],
    [-U, -V0 + r],
  ] as const;
  const roll = Math.min(0.31 * W, 0.65 * r);
  const point = (x: number, y: number, z: number) => {
    const p: [number, number, number] = [0, 0, 0];
    p[n] = z;
    p[u] = x;
    p[v] = y;
    return emit(p);
  };
  const loop = (z: number, inset: number) =>
    shape.map(([a, b]) => point(a - Math.sign(a) * inset, b - Math.sign(b) * inset, z));
  const at = (row: number[], i: number) => {
    const k = row[i];
    if (k === undefined) throw Error("Open upholstery ring");
    return k;
  };
  const connect = (lower: number[], upper: number[]) => {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      m.quad(at(lower, i), at(lower, j), at(upper, j), at(upper, i));
    }
  };
  const a = loop(-W, roll),
    b = loop(-W + roll, 0),
    c = loop(W - roll, 0),
    d = loop(W, roll);
  connect(a, b);
  connect(b, c);
  connect(c, d);
  for (let i = 1; i < 7; i++) {
    m.tri(at(a, 0), at(a, i + 1), at(a, i));
    m.tri(at(d, 0), at(d, i), at(d, i + 1));
  }
}

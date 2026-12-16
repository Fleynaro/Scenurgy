import type { Mesh, Skin, V } from "../mesh";
import { pair, prefix, smooth, along, panel, type Frame, type Side } from "../body/frame";
import { encoded } from "./distal";

type Patch = "hand" | "foot";
type Bind = (u: number) => readonly [V, Skin];
type Landmark = {
  readonly male: V;
  readonly female: V;
  readonly digit: string;
  readonly joint: number;
};
type Region = { readonly points: Map<number, Landmark>; readonly faces: Map<string, number[]> };

/** Ordered edge loops in the two *matching* source charts, starting on
 * the anterior meridian and turning toward lateral. The opening has 22 or
 * 24 vertices rather than the wardrobe's 32, hence the bridge below. */
const aperture = {
  hand: [
    10179, 10171, 10192, 10069, 10073, 10368, 10367, 10078, 10203, 10084, 10090, 10103, 10108,
    10111, 10114, 10121, 10332, 10333, 10029, 10019, 10018, 10061,
  ],
  foot: [
    6125, 6053, 6123, 6012, 5979, 5981, 6121, 6119, 6117, 6115, 6113, 6111, 6262, 6261, 6109, 6107,
    5998, 5997, 6000, 6105, 5942, 5760, 5762, 5818,
  ],
} as const;
const fingers = ["Little", "Ring", "Middle", "Index", "Thumb"] as const;
const toes = ["hallux", "second", "third", "fourth", "fifth"] as const;

/** @param a - Packed stock. @param i - Source index. @returns Checked lane. */
function read(a: ArrayLike<number>, i: number): number {
  const value = a[i];
  if (value === undefined) throw Error("Missing Studio limb sample");
  return value;
}

/** Unpose a source limb before fitting the animated rest socket. The origin
 * is the mean of the boundary loop; axis 1 follows the wrist to the four
 * MCP centroids and axis 2 points from little to index, orthogonalized.
 * For feet, remove the horizontal ankle-to-toes angle. Coefficients are
 * frozen for bundle 1.4.1. Right limbs deliberately mirror the left.
 * @param a - Compact stream. @param i - Record offset. @param female - Endpoint.
 * @param limb - Local chart. @returns Local reference millimetres. */
function chart(a: DataView, i: number, female: boolean, limb: Patch): V {
  // Match the authoring cage's Float32 projection before fitting the rig.
  const x = 1000 * Math.fround(a.getInt16(i, true) / 64000),
    y = 1000 * Math.fround(a.getUint16(i + 2, true) / 36000),
    z = 1000 * Math.fround(a.getInt16(i + 4, true) / 150000);
  if (limb === "foot") {
    const u = x - (female ? 129.301 : 179.151),
      v = z + (female ? 46.147 : 61.392);
    const c = female ? 0.950278 : 0.893182,
      s = female ? 0.311404 : 0.449695;
    return [c * u - s * v, y, s * u + c * v];
  }
  const u = x - (female ? 368.266 : 391.509),
    v = y - (female ? 926.481 : 923.906),
    w = z - (female ? 26.715 : 66.123);
  const [width, reach, depth]: V = female
    ? [
        0.896026 * u + 0.42115 * v - 0.140609 * w,
        0.443718 * u - 0.83803 * v + 0.317523 * w,
        -0.01589 * u + 0.346899 * v + 0.937768 * w,
      ]
    : [
        0.924595 * u + 0.370123 * v - 0.090189 * w,
        0.377804 * u - 0.860511 * v + 0.341738 * w,
        -0.048877 * u + 0.350043 * v + 0.935458 * w,
      ];
  // Keep the palm inclined in the caller's rig, not in the archive pose.
  // Reserve a short strip between the source cut and the sleeve seam.
  return [
    0.84 * width + 0.11 * depth + 0.015 * reach,
    9 + reach * (female ? 0.805 : 0.86),
    0.81 * depth,
  ];
}

/** The neutral palm is more open than the grip rig. Register the terminal
 * pads to the existing animated tip sockets (incl. species claw roots). The
 * measured source endpoints are in local chart millimetres. Fade each
 * translation smoothly to zero at the web, keeping nail relief intact.
 * @param v - Local sample. @param digit - Finger label. @param female - Endpoint.
 * @returns A fitted point. */
function curl(v: V, digit: string, female: boolean): V {
  const pad = fingers.findIndex((finger) => finger === digit);
  const tip: readonly [number, V, V, V] | undefined = padFit[pad];
  if (!tip) return v;
  const [start, m, f, target] = tip;
  const [x, y, z] = female ? f : m;
  const gain = smooth(start, y - 5, v[1]);
  return [
    v[0] + (target[0] - x) * gain,
    v[1] + (target[1] - y) * gain,
    v[2] + (target[2] - z) * gain,
  ];
}
const padFit: readonly (readonly [number, V, V, V])[] = [
  [92, [-14, 149, -49], [-13, 147, -46], [-26.22, 153, -32.48]],
  [99, [-15, 172, -12], [-12, 170, -12], [-22.98, 173, -12.32]],
  [101, [-7, 179, 13], [-6, 180, 15], [-19.38, 181, 10.08]],
  [96, [-9, 164, 39], [-5, 167, 44], [-15.78, 170, 32.48]],
  [48, [-26, 100, 68], [-20, 99, 74], [-19, 105, 54]],
];

/** A lazy, immutable-by-use sample of the two extremities. Source face sets
 * distinguish each phalanx and even the nail bed. Preserve those triangles,
 * but let neighbouring parts share the vertex and its joint blend.
 * @returns Only the small distal charts, not a second whole-body cache. */
function extract() {
  const bytes = atob(encoded);
  const raw = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) raw[i] = bytes.charCodeAt(i);
  const data = new DataView(raw.buffer);
  // u16 source vertex + two signed/unsigned/signed xyz tuples. The IDs
  // retain anatomical meaning even though rows are now densely packed.
  const vertices = data.getUint16(0, true),
    facesStart = 4 + 14 * vertices;
  if (data.byteLength !== facesStart + 7 * data.getUint16(2, true))
    throw Error("Truncated Studio limbs");
  const offsets = new Map<number, number>();
  for (let p = 4; p < facesStart; p += 14) offsets.set(data.getUint16(p, true), p + 2);
  const section = (): Region => ({ points: new Map(), faces: new Map() });
  const regions = { hand: section(), foot: section() };
  for (let i = facesStart; i < data.byteLength; i += 7) {
    const group = data.getUint8(i);
    const hand = group === 9 || (group >= 64 && group <= 83);
    if (!hand && group !== 14 && group !== 25 && (group < 46 || group > 63))
      throw Error("Unclassified Studio limb");
    const limb = hand ? "hand" : "foot",
      region = regions[limb];
    const digit = hand
      ? group === 9
        ? ""
        : fingers[(group - 64) >> 2]
      : group < 46
        ? ""
        : toes[(group - 44) >> 2];
    if (digit === undefined) throw Error("Unclassified Studio digit");
    const joint = hand && digit ? 1 + Math.min(2, (group - 64) % 4) : 0;
    const faces = region.faces.get(digit) ?? [];
    region.faces.set(digit, faces);
    for (let j = 0; j < 3; j++) {
      const vertex = data.getUint16(i + 1 + 2 * j, true);
      faces.push(vertex);
      const previous = region.points.get(vertex);
      if (!previous) {
        const p = offsets.get(vertex);
        if (p === undefined) throw Error("Missing limb vertex");
        region.points.set(vertex, {
          male: chart(data, p, false, limb),
          female: chart(data, p + 6, true, limb),
          digit,
          joint,
        });
      } else if (hand && joint !== previous.joint) {
        // At the webbing and creases the two incident patches own a single
        // half-weight pole. Repeated triangles cannot keep averaging it.
        region.points.set(vertex, {
          ...previous,
          digit: digit || previous.digit,
          joint: Math.floor(Math.min(joint, previous.joint)) + 0.5,
        });
      }
    }
  }
  for (const [i, p] of regions.hand.points) {
    regions.hand.points.set(i, {
      ...p,
      male: curl(p.male, p.digit, false),
      female: curl(p.female, p.digit, true),
    });
  }
  return regions;
}
let tables: ReturnType<typeof extract> | undefined;

/** @param r - Admitted recipe. @param s - Side. @param limb - Distal chart.
 * @param at - Existing socket transform (hand or foot).
 * @param bind - The rig's exact sleeve or shin boundary, including weights.
 * @returns A deferred per-part emitter. It never runs in distant LODs. */
export function extremity(r: Frame, s: Side, limb: Patch, at: (xyz: V) => V, bind: Bind) {
  const hand = limb === "hand";
  const side = prefix(s),
    root = side + (hand ? "Hand" : "Foot");
  return (m: Mesh, name: string) => {
    const region = (tables ??= extract())[limb];
    const source = (i: number) => {
      const entry = region.points.get(i);
      if (!entry) throw Error("Open Studio limb boundary");
      return { entry, v: along(entry.male, entry.female, r.p.femininity) };
    };
    // The sole port is fixed directly beneath the ankle, not at an arbitrary
    // lowest vertex of the artist's pitched foot. Fade the shift before the
    // instep and toe hinge. Vertex 6291 lies on the plantar heel in both cages.
    const [heelX, heelY, heelZ] = hand ? ([0, 0, 0] as const) : source(6291).v;
    const emit = (index: number) => {
      const { entry, v } = source(index);
      const [x, y, z] = v;
      if (hand) {
        const key = side + entry.digit;
        const joint = entry.joint,
          low = Math.floor(joint);
        const skin =
          joint === 0
            ? pair(side + "Forearm", root, 0.5 + 0.5 * smooth(0, 36, y))
            : pair(low === 0 ? root : key + String(low), key + String(low + 1), joint - low);
        return m.weld(at(v), skin);
      }
      const heel = smooth(76, 18, z) * smooth(48, 10, y);
      const lift = Math.max(0, y - 0.28 * y * smooth(26, 97, y) - heelY * heel);
      return m.weld(
        // Include only the distal offset of the toe anchors; the heel and
        // ankle are fixed joints shared by the other two LODs.
        at([
          x - heel * heelX + (2 + 6 * smooth(0, 31, x)) * smooth(78, 165, z),
          lift,
          0.95 * (z - heel * heelZ),
        ]),
        pair(root, side + "Toes", smooth(99, 155, z)),
      );
    };
    const tri = (a: number, b: number, c: number) => {
      if (s === 1) m.tri(a, b, c);
      else m.tri(a, c, b);
    };
    if (!name) {
      // Merge two circular sample sequences in increasing azimuth, emitting
      // each boundary edge exactly once. No duplicate seam or hidden cap.
      const loop = aperture[limb],
        n = 4 * panel(0),
        count = loop.length;
      const rim = (i: number) => m.weld(...bind((i % n) / n));
      const inner = (j: number) => emit(read(loop, j % count));
      let i = 0,
        j = 0;
      while (i < n || j < count) {
        if ((i + 1) * count <= (j + 1) * n) {
          tri(rim(i), inner(j), rim(i + 1));
          i++;
        } else {
          tri(rim(i), inner(j), inner(j + 1));
          j++;
        }
      }
    }
    const faces = region.faces.get(name);
    if (!faces) throw Error("Missing Studio limb faces");
    const indices = new Map<number, number>();
    const vertex = (i: number) => {
      const id = read(faces, i);
      let v = indices.get(id);
      if (v === undefined) {
        v = emit(id);
        indices.set(id, v);
      }
      return v;
    };
    for (let i = 0; i < faces.length; i += 3) tri(vertex(i), vertex(i + 1), vertex(i + 2));
  };
}

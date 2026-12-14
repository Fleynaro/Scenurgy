import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

type Vector = readonly [number, number, number];
type Colour = readonly [number, number, number, number];

/** Hand-positioned octagonal section in its containing part's local frame. */
interface Section {
  /** Longitudinal metre station. */ readonly z: number;
  /** Minimum and maximum X at this station. */ readonly x: readonly [number, number];
  /** Minimum and maximum Y at this station. */ readonly y: readonly [number, number];
  /** Metre cut at each corner, smaller than half either extent. */ readonly corner: number;
}

/** Authored solid, independently identifiable in both detail levels. */
interface Part {
  /** Node name and stable surface prefix. */ readonly key: string;
  /** Translation in its parent before asset-frame composition. */ readonly origin: Vector;
  /** Authored flat-section loft, ordered along increasing Z. */ readonly stations: readonly Section[];
  /** Material class shown when inspecting the original file in a compatible viewer. */ readonly finish: keyof typeof colours;
  /** Internal station ordinals that the coarse artist representation may omit. */ readonly omit?: readonly number[];
}

/** Original model viewer palette. The pack declares equivalent runtime slots separately. */
const colours = {
  enamel: [0.43, 0.52, 0.59, 1],
  cabin: [0.045, 0.18, 0.21, 1],
  cargo: [0.81, 0.21, 0.064, 1],
  plate: [0.13, 0.17, 0.21, 1],
  lamp: [0.21, 0.67, 0.69, 1],
} as const satisfies Readonly<Record<string, Colour>>;

/**
 * @param z - Station along the craft axis.
 * @param x - Half width of this section.
 * @param low - Lowest Y at the station.
 * @param high - Highest Y at the station.
 * @param corner - Amount removed from each rectangular corner.
 * @returns Symmetric octagonal loft station in the part frame.
 */
function section(z: number, x: number, low: number, high: number, corner: number): Section {
  return { z, x: [-x, x], y: [low, high], corner };
}

/**
 * @param width - Full local X extent in metres.
 * @param height - Full local Y extent.
 * @param length - Full local Z extent.
 * @param corner - Clipped corner distance in the XY section.
 * @returns A closed chamfered stock shape centered in its local frame.
 */
function bar(width: number, height: number, length: number, corner: number): readonly Section[] {
  return [-length / 2, length / 2].map((z) =>
    section(z, width / 2, -height / 2, height / 2, corner),
  );
}

/** Artist-approved fixed sections, with no seed or runtime deformation. */
const atlas: readonly Part[] = [
  {
    key: "hull",
    origin: [0, 0, 0],
    finish: "enamel",
    omit: [2],
    stations: [
      section(-4.25, 1.05, 0.9, 1.97, 0.18),
      section(-3.35, 1.28, 0.69, 2.28, 0.26),
      section(-1.15, 1.38, 0.61, 2.29, 0.27),
      section(1.22, 1.27, 0.62, 2.19, 0.29),
      section(3.48, 0.81, 0.83, 1.84, 0.18),
      section(5, 0.24, 1.08, 1.48, 0.09),
    ],
  },
  {
    key: "canopy",
    origin: [0.29, 2.03, 2.03],
    finish: "cabin",
    omit: [2],
    stations: [
      section(-1.43, 0.61, 0.01, 0.37, 0.15),
      section(-0.9, 0.62, 0.1, 0.93, 0.21),
      section(-0.2, 0.58, 0.09, 0.97, 0.19),
      section(0.53, 0.54, 0.04, 0.97, 0.18),
      section(1.56, 0.32, -0.1, 0.32, 0.12),
    ],
  },
  {
    key: "freight",
    origin: [-1.54, 1.46, -0.92],
    finish: "cargo",
    omit: [2],
    stations: [
      section(-2.24, 0.25, -0.31, 0.38, 0.09),
      section(-1.84, 0.46, -0.44, 0.54, 0.12),
      section(-0.45, 0.46, -0.44, 0.54, 0.12),
      section(1.41, 0.46, -0.44, 0.45, 0.14),
      section(2.27, 0.26, -0.26, 0.24, 0.1),
    ],
  },
  {
    key: "servicePod",
    origin: [1.59, 1.38, -1.55],
    finish: "plate",
    omit: [1],
    stations: [
      section(-1.55, 0.34, -0.38, 0.32, 0.11),
      section(-0.67, 0.41, -0.39, 0.38, 0.13),
      section(0.94, 0.41, -0.39, 0.37, 0.14),
      section(1.54, 0.22, -0.24, 0.2, 0.08),
    ],
  },
  {
    key: "portDrive",
    origin: [-0.81, 1.4, -3.75],
    finish: "plate",
    omit: [2],
    stations: [
      section(-1.25, 0.39, -0.37, 0.47, 0.17),
      section(-0.83, 0.48, -0.48, 0.52, 0.16),
      section(0.15, 0.46, -0.48, 0.56, 0.17),
      section(1.25, 0.29, -0.31, 0.36, 0.12),
    ],
  },
  {
    key: "starDrive",
    origin: [0.8, 1.42, -3.77],
    finish: "plate",
    omit: [2],
    stations: [
      section(-1.23, 0.35, -0.35, 0.43, 0.15),
      section(-0.74, 0.45, -0.42, 0.51, 0.16),
      section(0.23, 0.44, -0.43, 0.53, 0.16),
      section(1.07, 0.25, -0.3, 0.31, 0.1),
    ],
  },
  {
    key: "portEmitter",
    origin: [-0.81, 1.44, -4.94],
    finish: "lamp",
    stations: bar(0.51, 0.5, 0.1, 0.1),
  },
  {
    key: "starEmitter",
    origin: [0.8, 1.46, -4.94],
    finish: "lamp",
    stations: bar(0.46, 0.46, 0.1, 0.1),
  },
  {
    key: "portFoot",
    origin: [-1.3, 0.38, -2.49],
    finish: "plate",
    stations: [section(-0.54, 0.24, -0.38, 0.36, 0.11), section(0.54, 0.24, -0.38, 0.32, 0.1)],
  },
  {
    key: "starFoot",
    origin: [1.23, 0.38, -2.39],
    finish: "plate",
    stations: [section(-0.52, 0.23, -0.38, 0.36, 0.11), section(0.53, 0.23, -0.38, 0.32, 0.1)],
  },
  {
    key: "noseFoot",
    origin: [0.08, 0.41, 2.58],
    finish: "plate",
    stations: [section(-0.36, 0.19, -0.41, 0.5, 0.09), section(0.62, 0.21, -0.41, 0.49, 0.09)],
  },
  {
    key: "collar",
    origin: [1.22, 1.64, 0.47],
    finish: "cargo",
    stations: bar(0.31, 0.64, 1.22, 0.12),
  },
  {
    key: "dorsal",
    origin: [-0.29, 2.27, -1.58],
    finish: "enamel",
    omit: [1],
    stations: [
      section(-1.74, 0.33, -0.26, 0.19, 0.12),
      section(-1.05, 0.39, -0.23, 0.37, 0.14),
      section(0.54, 0.39, -0.24, 0.37, 0.14),
      section(1.49, 0.15, -0.3, 0.14, 0.07),
    ],
  },
];

/** Meridian's tidal mail skiff: two long grounded runners carry a short,
 * transverse bridge deck. The side windows and aft sorting trunk are
 * separate parts; this is deliberately not an Atlas hull with new paint. */
const meridian: readonly Part[] = [
  {
    key: "bridge",
    origin: [0, 0, 0],
    finish: "enamel",
    stations: [
      section(-1.5, 1.65, 0.8, 1.36, 0.14),
      section(-0.45, 1.8, 0.75, 1.45, 0.18),
      section(1.5, 1.55, 0.88, 1.3, 0.14),
    ],
  },
  ...([-1.65, 1.65] as const).map(
    (x): Part => ({
      key: x < 0 ? "portRunner" : "starRunner",
      origin: [x, 0, 0],
      finish: "plate",
      stations: [
        section(-3.5, 0.29, 0.22, 0.95, 0.12),
        section(-1.8, 0.6, 0, 1.18, 0.15),
        section(1.8, 0.6, 0, 1.18, 0.15),
        section(3.12, 0.33, 0.3, 0.99, 0.12),
        section(3.5, 0.2, 0.55, 0.88, 0.08),
      ],
    }),
  ),
  {
    key: "wheelhouse",
    origin: [0, 1.32, 0.42],
    finish: "cabin",
    stations: [
      section(-0.82, 1.18, -0.11, 0.72, 0.16),
      section(0.35, 1.2, -0.12, 0.88, 0.17),
      section(1.0, 0.8, -0.06, 0.35, 0.1),
    ],
  },
  {
    key: "mailChest",
    origin: [0, 1.43, -1.1],
    finish: "cargo",
    stations: bar(1.6, 0.56, 0.72, 0.1),
  },
];

/**
 * @param item - Artist section, including the exact outer limits and radius.
 * @param steps - Samples per quarter circle. The coarse file replaces each arc with its chord.
 * @returns CCW loop as viewed from positive Z.
 */
function ring(item: Section, steps: number): readonly Vector[] {
  const [l, r] = item.x,
    [b, t] = item.y,
    d = item.corner,
    z = item.z;
  const centers = [
    [r - d, b + d],
    [r - d, t - d],
    [l + d, t - d],
    [l + d, b + d],
  ] as const;
  // Every station shares the same sample ordering, so loft strips remain
  // watertight across changes of width, height and curvature.
  return centers.flatMap(([cx, cy], corner) =>
    Array.from({ length: steps + 1 }, (_, sample): Vector => {
      const angle = ((corner - 1 + sample / steps) * Math.PI) / 2;
      return [cx + d * Math.cos(angle), cy + d * Math.sin(angle), z];
    }),
  );
}

/** @param part - One independently authored solid. @param far - Use the approved coarser station list. @returns Indexed flat-faced geometry. */
function mesh(
  part: Part,
  far: boolean,
): { positions: number[]; normals: number[]; indices: number[] } {
  const positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [];
  const loops = part.stations
    .filter((_, i) => !far || part.omit?.includes(i) !== true)
    .map((item) => ring(item, far ? 1 : 3));
  /** @param a - First vertex. @param b - Second vertex. @param c - Third vertex. */
  const triangle = (a: Vector, b: Vector, c: Vector) => {
    const ab: Vector = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac: Vector = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n: Vector = [
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0],
    ];
    const length = Math.hypot(...n);
    if (length <= 1e-7) throw new Error("Degenerate authored face on " + part.key);
    const first = positions.length / 3;
    positions.push(...a, ...b, ...c);
    for (let v = 0; v < 3; v++) normals.push(n[0] / length, n[1] / length, n[2] / length);
    indices.push(first, first + 1, first + 2);
  };
  /** @param loop - Stable ring. @param index - Vertex ordinal. @returns An authored point padded by wraparound. */
  const at = (loop: readonly Vector[], index: number): Vector => {
    const vertex = loop[index % loop.length];
    if (vertex === undefined) throw new Error("Incomplete authored ring on " + part.key);
    return vertex;
  };
  const rear = loops[0],
    front = loops.at(-1);
  if (rear === undefined || front === undefined) throw new Error("Missing authored end stations");
  for (let i = 1; i < rear.length - 1; i++) {
    triangle(at(rear, 0), at(rear, i + 1), at(rear, i));
    triangle(at(front, 0), at(front, i), at(front, i + 1));
  }
  for (let k = 1; k < loops.length; k++) {
    const rearLoop = loops[k - 1],
      frontLoop = loops[k];
    if (rearLoop === undefined || frontLoop === undefined)
      throw new Error("Missing adjacent stations");
    for (let i = 0; i < rearLoop.length; i++) {
      triangle(at(rearLoop, i), at(rearLoop, i + 1), at(frontLoop, i + 1));
      triangle(at(rearLoop, i), at(frontLoop, i + 1), at(frontLoop, i));
    }
  }
  return { positions, normals, indices };
}

/** @param parts - Artist-approved scene with its root first. @param author - Source generator attribution. @param far - Chosen artist representation. @returns Original embedded single-scene GLB bytes. */
function glb(parts: readonly Part[], author: string, far: boolean): Buffer {
  const payload: Buffer[] = [];
  const bufferViews: object[] = [];
  const accessors: object[] = [];
  let cursor = 0;
  /** @param values - Values for one accessor. @param scalar - Whether these are unsigned triangle indices. @returns Accessor ordinal. */
  const accessor = (values: readonly number[], scalar: boolean): number => {
    const gap = (4 - (cursor % 4)) % 4;
    payload.push(Buffer.alloc(gap));
    cursor += gap;
    const buffer = Buffer.alloc(values.length * (scalar ? 2 : 4));
    for (const [index, value] of values.entries()) {
      if (scalar) buffer.writeUInt16LE(value, index * 2);
      else buffer.writeFloatLE(value, index * 4);
    }
    payload.push(buffer);
    const bufferView = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset: cursor,
      byteLength: buffer.length,
      target: scalar ? 34963 : 34962,
    });
    cursor += buffer.length;
    const key = accessors.length;
    const min = scalar
      ? []
      : [0, 1, 2].map((axis) => Math.min(...values.filter((_, i) => i % 3 === axis)));
    const max = scalar
      ? []
      : [0, 1, 2].map((axis) => Math.max(...values.filter((_, i) => i % 3 === axis)));
    accessors.push({
      bufferView,
      componentType: scalar ? 5123 : 5126,
      count: values.length / (scalar ? 1 : 3),
      type: scalar ? "SCALAR" : "VEC3",
      ...(scalar ? {} : { min, max }),
    });
    return key;
  };
  const meshes = parts.map((part, material) => {
    const result = mesh(part, far);
    return {
      name: part.key,
      primitives: [
        {
          mode: 4,
          attributes: {
            POSITION: accessor(result.positions, false),
            NORMAL: accessor(result.normals, false),
          },
          indices: accessor(result.indices, true),
          material,
        },
      ],
    };
  });
  const metadata = {
    asset: { version: "2.0", generator: author },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: parts.map((part, index) => ({
      name: part.key,
      translation: part.origin,
      mesh: index,
      ...(index === 0 ? { children: parts.slice(1).map((_, i) => i + 1) } : {}),
    })),
    meshes,
    accessors,
    bufferViews,
    buffers: [{ byteLength: cursor }],
    materials: parts.map((part) => ({
      name: part.key + ".finish",
      pbrMetallicRoughness: {
        baseColorFactor: colours[part.finish],
        metallicFactor: part.finish === "cabin" ? 0.2 : 0.55,
        roughnessFactor: 0.45,
      },
      ...(part.finish === "lamp" ? { emissiveFactor: [0.11, 0.29, 0.34] } : {}),
    })),
  };
  const json = Buffer.from(JSON.stringify(metadata));
  const text = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20);
  json.copy(text);
  const bin = Buffer.concat([...payload, Buffer.alloc((4 - (cursor % 4)) % 4)]);
  const header = Buffer.alloc(20),
    binHeader = Buffer.alloc(8);
  header.write("glTF");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(header.length + text.length + binHeader.length + bin.length, 8);
  header.writeUInt32LE(text.length, 12);
  header.write("JSON", 16);
  binHeader.writeUInt32LE(bin.length);
  binHeader.write("BIN\0", 4);
  return Buffer.concat([header, text, binHeader, bin]);
}

const check = process.argv.includes("--check");
// Keep the established file check byte-for-byte reproducible and allow
// artists to rebuild or verify only the additional setting when selected.
const otherSetting = process.argv.includes("--meridian");
const pack = otherSetting ? "meridian/courier/tidemark" : "atlas/courier/kestrel";
for (const level of ["near", "far"] as const) {
  const url = new URL("../asset-packs/" + pack + "-" + level + ".glb", import.meta.url);
  const output = glb(
    otherSetting ? meridian : atlas,
    otherSetting ? "Scenurgy original Meridian authoring" : "Scenurgy original Atlas authoring",
    level === "far",
  );
  if (check) {
    const existing = await readFile(url);
    if (!existing.equals(output))
      throw new Error("Authored " + pack + " differs at level " + level);
  } else {
    await writeFile(url, output);
  }
  process.stdout.write(level + " " + createHash("sha256").update(output).digest("hex") + "\n");
}

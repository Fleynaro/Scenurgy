import { surfaceCellMetres } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { TerrainTile } from "../../builders/tile";
import { signedNoise } from "../../terrain/relief";
import { caveVersion, footprint, inMouth, surveyCave } from "./survey";
import type { CaveSurvey, CaveField, CaveSite } from "./survey";
import { StoneMesh } from "./stone";
import type { CaveGeometry } from "./stone";

/** Streaming patch: replace a specific set of faces, do not merely draw over the original bank. */
export interface TerrainCave {
  /** Geometry and placement contract. */ readonly version: typeof caveVersion;
  /** Distinct passage proposal in the current tile's metre frame. */ readonly site: CaveSite;
  /** Strictly increasing source face numbers (not byte offsets). */ readonly removed: Uint16Array;
  /** Terrain collar, vault, floor and closure. */ readonly geometry: CaveGeometry;
}
/** Source stream pins and caller permissions must be checked before this worker operation. */
export interface CaveOptions {
  /** Optional authoritative bank albedo to continue across the excavation rim. */ readonly bankColors?: Float32Array;
  /** Cooperative cancellation between proposed locations. */ readonly signal?: AbortSignal;
  /** A single bounded operation, not one span per triangle. */
  readonly observe?: (phase: "nature.cave.excavate") => Pick<OperationObservation, "finish">;
}
type Row = readonly Vec3[];
/** @param row - One monotone polyline. @param i - Zero-based slot.
 * @returns Required sample. Never fill in a missing aperture point. */
function at(row: Row, i: number): Vec3 {
  const p = row[i];
  if (!p) throw Error("Incomplete cave profile");
  return p;
}

/** @param mesh - Bounded slot writer. @param a - Front (nearer) profile.
 * @param b - Farther profile. @param inside - Reverse for inward-facing vault.
 * Joins both polylines in normalized sample order. Each row is monotonic in transverse
 * distance and all triangles have positive projected width; no unmatched T-junctions. */
function strip(mesh: StoneMesh, a: Row, b: Row, inside = false): void {
  let i = 0,
    j = 0;
  while (i < a.length - 1 || j < b.length - 1) {
    const p = at(a, i),
      q = at(b, j);
    const r =
      j === b.length - 1 ||
      (i < a.length - 1 && (i + 1) * (b.length - 1) <= (j + 1) * (a.length - 1))
        ? at(a, ++i)
        : at(b, ++j);
    if (inside) mesh.triangle(p, r, q);
    else mesh.triangle(p, q, r);
  }
}

/** Triangulate only the concave exposed rock between the upper rim and the open arch.
 * @param mesh - Slot writer. @param site - Right-handed orientation.
 * @param face - Simple polygon in (transverse,vertical) order, clockwise toward the exterior.
 * Ears with another rim sample even ON a diagonal are forbidden: otherwise we could bridge
 * over the exact collar edge required by a coarser tile. The largest polygon has 31 vertices. */
function lintel(mesh: StoneMesh, site: CaveSite, face: Vec3[]): void {
  const u = (p: Vec3) => p[0] * site.dz - p[2] * site.dx;
  const area = (a: Vec3, b: Vec3, c: Vec3) =>
    (b[1] - a[1]) * (u(c) - u(a)) - (u(b) - u(a)) * (c[1] - a[1]);
  while (face.length > 2) {
    const n = face.length;
    let cut = false;
    for (let i = 0; i < n; i++) {
      const a = at(face, (i + n - 1) % n),
        b = at(face, i),
        c = at(face, (i + 1) % n);
      if (area(a, b, c) <= 1e-6) continue;
      if (
        face.some(
          (p) =>
            p !== a &&
            p !== b &&
            p !== c &&
            area(a, b, p) >= -1e-7 &&
            area(b, c, p) >= -1e-7 &&
            area(c, a, p) >= -1e-7,
        )
      )
        continue;
      mesh.triangle(a, b, c);
      face.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) throw Error("Unresolved cave rim");
  }
}

/** A sampled cross-section enclosing a clear floor strip. */
function profile(site: CaveSite, v: number, sides: number, descent?: number): Row {
  const t = (v - 16) / 24,
    bulge = 4 * t * (1 - t);
  const centre = bulge * signedNoise(site.seed, 23, 0, v, 10);
  const width = 3.2 + bulge * (1.6 + 0.5 * signedNoise(site.seed, 24, 0, v, 6));
  const floor = site.floor - (descent === undefined ? (v - 16) * 0.01 : t * descent);
  return Array.from({ length: sides + 1 }, (_, i): Vec3 => {
    // A half ellipse narrows toward the crown. Keep the end points exactly
    // at floor level. Erosion affects the upper stone, not the usable strip.
    const a = (i * Math.PI) / sides,
      across = i === 0 ? -1 : i === sides ? 1 : -Math.cos(a);
    // Bound arch erosion to keep each half-section monotone. The aperture
    // is recessed irregularly rather than a half ellipse pasted onto a wall.
    const ripple = (1 - across * across) * signedNoise(site.seed, 27, across * 5, v, 3);
    const u = centre + across * width + 0.34 * ripple;
    const [x, z] = footprint(site, u, v === 16 ? v - 1.35 * Math.abs(ripple) : v);
    const rise =
      i === 0 || i === sides
        ? 0
        : Math.sin(a) * (3.2 + 0.32 * bulge + 0.38 * signedNoise(site.seed, 25, u, v, 1.8));
    return [x, floor + rise, z];
  });
}

/** @param tile - Owned immutable source. @param site - Dry proposal with measured cover.
 * @param colors - Optional matching albedo from the original bank.
 * @returns Original vertices outside the cut are never moved. Only internal square faces
 * are retired, so all four cell boundaries and all surrounding LODs remain independent. */
function carve(tile: TerrainTile, site: CaveSite, colors?: Float32Array): TerrainCave {
  const { indices, positions } = tile.geometry;
  const step = surfaceCellMetres / tile.detail;
  if (
    colors &&
    (colors.length !== (positions.length / 3) * 4 || !colors.every((c) => c >= 0 && c <= 1))
  )
    throw Error("Invalid bank albedo");
  const swatch = new Map<Vec3, Vec3>();
  const rim = new Map<number, Vec3>(),
    removed: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    let inside = true;
    for (let j = i; j < i + 3; j++) {
      const k = 3 * Number(indices[j]),
        x = Number(positions[k]),
        z = Number(positions[k + 2]);
      if (!inMouth(site, x, z)) {
        inside = false;
        break;
      }
      const key = x + 65 * z;
      if (rim.has(key)) continue;
      const p: Vec3 = [x, Number(positions[k + 1]), z];
      rim.set(key, p);
      if (colors) {
        const t = (k / 3) * 4;
        swatch.set(p, [Number(colors[t]), Number(colors[t + 1]), Number(colors[t + 2])]);
      }
    }
    if (inside) removed.push(i / 3);
  }
  if (removed.length !== 2 * (16 / step) ** 2) throw Error("Incomplete cave approach");
  /** @param u - Local transverse metres. @param v - Station. @returns Actual bank sample. */
  const edge = (u: number, v: number): Vec3 => {
    const [x, z] = footprint(site, u, v);
    const p = rim.get(x + 65 * z);
    if (!p) throw Error("Missing terrain rim");
    return p;
  };
  const geometry = gallery(site, tile.detail, edge, swatch);
  return { version: caveVersion, site, removed: new Uint16Array(removed), geometry };
}

/** A graded pad has measured breakpoints, not an existing 64 m terrain mesh.
 * This entry produces the very same gallery without inventing a bank, emitting a
 * speculative terrain tile or authorising removal of arbitrary surveyed faces.
 * @param seed - Stable provider subseed. @param detail - Requested representation only.
 * @param lip - Top of the rock at the throat by canonical transverse metres (-8..8).
 * Must meet the zero-elevation pad at both outer edges.
 * @param slope - Optional threshold drop and continued decline in canonical
 * metres. An owner changing either must check roof cover in its final frame.
 * @returns Canonical local X across, +Z into the hill; 16 m approach + 24 m of
 * chamber. A host scaling the frame must independently verify the final grade,
 * clearances, roof, boundary and extent in actual metres. */
export function gradedGallery(
  seed: number,
  detail: 8 | 16 | 32,
  lip: (metres: number) => number,
  slope?: { readonly drop: number; readonly descent: number },
): CaveGeometry {
  if (
    slope &&
    (!(slope.drop >= 2 && slope.drop <= 4.7) || !(slope.descent >= 0 && slope.descent <= 3))
  )
    throw Error("Invalid graded decline");
  const aperture = { x: 0, z: 0, dx: 0, dz: 1, top: 0, floor: -(slope?.drop ?? 4.7), seed };
  if (!Number.isSafeInteger(seed) || ![8, 16, 32].includes(detail))
    throw Error("Invalid graded gallery");
  return gallery(
    aperture,
    detail,
    (u, v) => {
      const y = v === 16 ? lip(u) : 0;
      if (!Number.isFinite(y) || y < 0 || y > 8 || (Math.abs(u) === 8 && y !== 0))
        throw Error("Invalid portal joint");
      return [u, y, v];
    },
    new Map(),
    // A flat launch rim can split exactly on both sides of the walking lane.
    // A coarse three-point lip would interpolate a shoulder across the first
    // occupied strip on short graded pads, making the next span too steep.
    [-8, -5.4, -3.2, 3.2, 5.4, 8],
    slope?.descent,
  );
}

/** @param site - Canonical or surveyed station. @param detail - Owned LOD.
 * @param edge - Actual adjacent bank or declared cut rim. @param swatch - Prior albedo by corner.
 * @param landing - Optional explicit breakpoints in a prepared level rim.
 * @param descent - Optional final floor drop inside the chamber in canonical metres.
 * @returns One indexed approach, rock cut, chamber, floor and terminal wall. */
function gallery(
  site: CaveSite,
  detail: number,
  edge: (u: number, v: number) => Vec3,
  swatch: ReadonlyMap<Vec3, Vec3>,
  landing?: readonly number[],
  descent?: number,
): CaveGeometry {
  const step = surfaceCellMetres / detail;
  /** @param u - Local transverse metres. @param y - Frame elevation. @param v - Station.
   * @returns Tile local XYZ in metres. */
  const point = (u: number, y: number, v: number): Vec3 => {
    const [x, z] = footprint(site, u, v);
    return [x, y, z];
  };
  const mesh = new StoneMesh(site.seed, swatch);
  // The same outer rim is joined to progressively finer internal rings, not
  // an unrelated visual shell. All levels retain both supports at the gate.
  const sides = detail === 8 ? 6 : detail === 16 ? 10 : 16;
  const rings = Array.from({ length: 48 / step + 1 }, (_, i) =>
    profile(site, 16 + (i * step) / 2, sides, descent),
  );
  const throat = rings[0],
    end = rings.at(-1);
  if (!throat || !end) throw Error("Empty gallery");
  const front =
    landing?.map((u) => edge(u, 0)) ??
    Array.from({ length: 16 / step + 1 }, (_, i) => edge(-8 + i * step, 0));
  const far = Array.from({ length: 16 / step + 1 }, (_, i) => edge(-8 + i * step, 16));
  // Erode the shoulders independently. Keep the central 4.8 m launch
  // strip planar and the two outer rows fixed at the exact bank samples.
  const shoulder = (sign: number, y: number, v: number) => {
    const toe = signedNoise(site.seed, 35, sign * 11, v, 3);
    return point(
      sign * (5.4 + 0.72 * toe),
      y + 1.24 + 0.73 * signedNoise(site.seed, 36, sign * 11, v, 4),
      v,
    );
  };
  const gate = [
    at(far, 0),
    shoulder(-1, site.floor, 16),
    at(throat, 0),
    at(throat, sides),
    shoulder(1, site.floor, 16),
    at(far, far.length - 1),
  ];
  mesh.section("approach", () => {
    let last: Row = front;
    for (let v = step; v < 16; v += step) {
      const y = site.top + (site.floor - site.top) * (v / 16);
      const row = [
        edge(-8, v),
        shoulder(-1, y, v),
        point(-3.2 + 0.7 * signedNoise(site.seed, 37, 7, v, 3), y, v),
        point(3.2 + 0.7 * signedNoise(site.seed, 37, -7, v, 3), y, v),
        shoulder(1, y, v),
        edge(8, v),
      ];
      strip(mesh, last, row);
      last = row;
    }
    strip(mesh, last, gate);
  });
  mesh.section("arch", () => {
    lintel(mesh, site, [...far, at(gate, 4), ...[...throat].reverse(), at(gate, 1)]);
  });
  mesh.section("vault", () => {
    for (let i = 1; i < rings.length; i++) strip(mesh, rings[i - 1] ?? [], rings[i] ?? [], true);
  });
  mesh.section("floor", () => {
    const base = (row: Row) => [at(row, 0), at(row, sides)];
    for (let i = 1; i < rings.length; i++)
      strip(mesh, base(rings[i - 1] ?? []), base(rings[i] ?? []));
  });
  mesh.section("endwall", () => {
    const centre = point(0, site.floor + (descent === undefined ? 1.2 : 1.44 - descent), 40);
    for (let i = 0; i <= sides; i++)
      mesh.triangle(centre, at(end, i), at(end, (i + 1) % (sides + 1)));
  });
  return mesh.finish();
}

/** Stateless surface patch materializer. The caller still owns whether to accept it. */
export class TerrainCaveBuilder {
  /** @param field - Pinned worker-local elevation and water potential. */
  public constructor(private readonly field: CaveField) {}
  /** @param tile - Trusted source batch in the field's stamped frame.
   * @param grant - Explicit complete protected footprint survey.
   * @param options - Cancellation and observations.
   * @returns An actual replacement patch, or undefined if no proposal survived. */
  public build(
    tile: TerrainTile,
    grant: CaveSurvey,
    options: CaveOptions = {},
  ): TerrainCave | undefined {
    let span: ReturnType<NonNullable<CaveOptions["observe"]>> | undefined;
    try {
      span = options.observe?.("nature.cave.excavate");
    } catch {
      /* Diagnostics do not gate excavation. */
    }
    let result = "Error";
    try {
      if (
        tile.frame !== this.field.frame ||
        tile.samplerDigest !== this.field.digest ||
        ![8, 16, 32].includes(tile.detail)
      )
        throw Error("Unpinned or unsupported cave terrain");
      const site = surveyCave(this.field, tile.cell, grant, options.signal);
      if (!site) {
        result = "NoWitness";
        return;
      }
      const patch = carve(tile, site, options.bankColors);
      result = "Built";
      return patch;
    } finally {
      try {
        span?.finish(
          options.signal?.aborted ? "cancelled" : result === "Error" ? "error" : "ok",
          result,
        );
      } catch {
        /* A retired observer owns no geometry. */
      }
    }
  }
}

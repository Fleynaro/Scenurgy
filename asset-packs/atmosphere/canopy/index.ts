import type { AssetConstruction, EnvironmentProjection, GeometryBatch } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol, parseWorldSeed } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import { fragmentSource, vertexSource } from "./radiance";

/** Geometry and constant-memory cloud/star pattern for one view lease. */
export interface Canopy {
  /** Nonphysical unit screen in a camera-local metre frame. */
  readonly geometry: GeometryBatch;
  /** Periodic RGBA8 lattice; four independent noise channels, no colour conversion. */
  readonly noise: Uint8Array;
  /** Square texture side in texels, power of two for mipmapping and wrap. */
  readonly size: number;
  /** Number of cloud noise bands in this representation. */
  readonly octaves: number;
  /** Trusted pack shaders only. No request input or user code is interpolated. */
  readonly shader: { readonly vertexSource: string; readonly fragmentSource: string };
}

// Coarser grids amortize the curvature and air-column integration over a
// larger angular footprint. Cloud bands are removed independently in GLSL.
const profiles = [
  { columns: 32, rows: 18, octaves: 6 },
  { columns: 16, rows: 9, octaves: 4 },
  { columns: 8, rows: 4, octaves: 3 },
] as const;
const size = 64;
const screen = parseLocalId("sky", "/carrier");
const slot = parseLocalId("radiance", "/slot");
const ignored = parseSymbol("atmosphere:Projection", "/effect");
const pose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;

/** @returns Descriptor for the one physical draw, not a collision surface
 * floating in front of the player. Celestial components live in the
 * directional field, not in a triangle-ID table claiming pickable stars. */
function describe(): AssetConstruction {
  return {
    schemaVersion: 1,
    bounds: { min: [-1, -1, 0], max: [1, 1, 0] },
    accuracy: "exact",
    parts: [{ id: screen, type: parseSymbol("atmosphere:RadianceSheet", "/type"), pose }],
    slots: [
      {
        id: slot,
        part: screen,
        substance: parseSymbol("atmosphere:Air", "/substance"),
        appearance: parseSymbol("atmosphere:SkyRadiance", "/appearance"),
        optical: { kind: "ignored", reason: ignored },
      },
    ],
    attachments: [],
    supports: [],
    colliders: [{ id: screen, part: screen, response: "none", reason: ignored }],
    body: { kind: "static" },
    fracture: { kind: "none", reason: ignored },
    lods: profiles.map(({ columns, rows }, level) => ({
      level,
      // All levels cover exactly the same plane; only the interpolation of
      // directional irradiance changes, not the bounds or visible openings.
      deviation: 0,
      maxTriangles: 2 * columns * rows,
      // Six float32 position/normal components per vertex; 6 uint16 indices per cell.
      maxBytes: 24 * (columns + 1) * (rows + 1) + 12 * columns * rows,
      exactParts: [screen],
      ports: [],
    })),
  };
}

/** @param seed - World seed including every decimal digit (no Number narrowing).
 * @returns A 16 KiB, periodic, four-channel lattice. FNV-1a folds the
 * versioned visual namespace and seed into xorshift32's state. This is
 * texture noise, not an authoritative identity or a collision-resistant digest. */
function pattern(seed: WorldSeed): Uint8Array {
  let state = 2166136261;
  for (const digit of "atmosphere/lattice/v1/" + parseWorldSeed(seed)) {
    state = Math.imul(state ^ digit.charCodeAt(0), 16777619);
  }
  // Zero is the sole absorbing xorshift state. Its nonzero substitution is fixed.
  if (!state) state = 1;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < data.length; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    data[i] = state >>> 24;
  }
  return data;
}

/** A bounded, camera-local interpolation surface and a seed-stable optical program.
 * No scene state is retained; different renderers own their own buffers. */
export class CanopyBuilder implements EnvironmentProjection<Canopy> {
  /** Permanent carrier contract, not a source of actual atmospheric observations. */
  public readonly construction = describe();

  /** @param seed - Appearance-only seed. @param level - Exact requested fidelity.
   * @returns Transferable plain data for one indexed draw and its optical sampling. */
  public build(seed: WorldSeed, level: number): Canopy {
    const profile = profiles[level];
    if (!Number.isInteger(level) || !profile) throw new RangeError("Unknown canopy level");
    const { columns, rows, octaves } = profile;
    const stride = columns + 1;
    const positions = new Float32Array(3 * stride * (rows + 1));
    const normals = new Float32Array(positions.length);
    const indices = new Uint16Array(6 * columns * rows);
    let index = 0;
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= columns; col++) {
        const v = row * stride + col;
        // Unit screen occupies [-1,1] on each axis, +Z faces the observer.
        // Shared edges eliminate both T-junctions and duplicated corner streams.
        positions[3 * v] = (2 * col) / columns - 1;
        positions[3 * v + 1] = (2 * row) / rows - 1;
        normals[3 * v + 2] = 1;
        if (row === rows || col === columns) continue;
        const top = v + stride;
        indices[index++] = v;
        indices[index++] = v + 1;
        indices[index++] = top;
        indices[index++] = top;
        indices[index++] = v + 1;
        indices[index++] = top + 1;
      }
    }
    return {
      size,
      noise: pattern(seed),
      octaves,
      shader: { vertexSource, fragmentSource: fragmentSource(octaves) },
      geometry: {
        id: screen,
        positions,
        normals,
        indices,
        mapping: { kind: "triplanar", metresPerUnit: 1 },
        surfaces: [{ firstIndex: 0, indexCount: indices.length, slot }],
      },
    };
  }
}

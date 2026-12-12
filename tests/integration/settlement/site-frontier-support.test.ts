import { expect, it } from "vitest";
import { solveSite, type SiteRequest, type SiteSample } from "@scenurgy/settlement-pack";
import {
  planSiteFrontier,
  buildFrontierBlock,
  supportsFrontierArms,
} from "@scenurgy/settlement-pack/frontier";

const cell = [1, 1] as const;
/** Two perpendicular positive rims cross the centre of a partial block. Seven
 * painted stations imply eight distinct outlets: the corner has both directions. */
function crossing(cellSize: number, period = 0.24) {
  const samples: SiteSample[] = [];
  for (let i = 8; i <= 11; i++) {
    samples.push({ at: [i, 11], layer: "road", value: 1 });
    if (i < 11) samples.push({ at: [11, i], layer: "road", value: 1 });
  }
  const request: SiteRequest = {
    cellSize,
    size: 12,
    seed: 970033,
    style: { period, hue: 79, richness: 0.43 },
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples,
    items: [],
    links: [],
  };
  const result = solveSite(request);
  if (result.kind !== "Witness") throw Error(result.detail);
  const field = planSiteFrontier(request, result.plan);
  if (field.kind !== "Planned") throw Error(field.detail);
  expect(field.ports).toHaveLength(8);
  const { geometry } = buildFrontierBlock(field, cell);
  if (!geometry) throw Error("Missing corner stock");
  expect(supportsFrontierArms(field, cell, geometry)).toBe(true);
  return { field, geometry };
}

it.each([1, 1.21, 3.8, 7.23451, 10])(
  "accepts either lane diagonal on both signed axes, pitch %d",
  (pitch) => {
    const { field, geometry } = crossing(pitch, pitch > 5 ? 0.92 : 0.24);
    // Retriangulate all path faces on the other diagonal, cyclically permute
    // each triangle and reverse the triangle order. Indices need not be adjacent.
    for (const b of geometry.batches)
      for (const p of b.parts) {
        if (p.part !== "path") continue;
        expect(p.faceCount % 2).toBe(0);
        for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i += 6) {
          const a = Number(b.indices[i]),
            k = Number(b.indices[i + 1]),
            c = Number(b.indices[i + 2]),
            d = Number(b.indices[i + 5]);
          b.indices.set([c, d, k, d, a, k], i);
        }
      }
    expect(
      supportsFrontierArms(field, cell, { ...geometry, batches: [...geometry.batches].reverse() }),
    ).toBe(true);
  },
);

/** Find a panel at the outer corner of a cut. A positive nonzero remainder
 * distinguishes the actual half-turn projection from a synthetic all-zero mesh. */
function panel() {
  const { field, geometry } = crossing(3.8);
  for (const batch of geometry.batches) {
    for (const part of batch.parts) {
      if (part.part !== "path") continue;
      for (let i = 3 * part.firstFace; i < 3 * (part.firstFace + part.faceCount); i += 6) {
        for (let j = i; j < i + 6; j++) {
          const point = 3 * Number(batch.indices[j]);
          const z = Number(batch.positions[point + 2]);
          if (z > 0 && z < 1e-14) {
            return {
              batch,
              part,
              i,
              point,
              test: () => supportsFrontierArms(field, cell, geometry),
              relabel: (owner: string | null, name: string) =>
                supportsFrontierArms(field, cell, {
                  ...geometry,
                  batches: geometry.batches.map((b) =>
                    b !== batch
                      ? b
                      : {
                          ...b,
                          parts: b.parts.map((p) => (p !== part ? p : { ...p, owner, part: name })),
                        },
                  ),
                }),
            };
          }
        }
      }
    }
  }
  throw Error("Missing V1 cardinal projection residue");
}
it("admits the unchanged cardinal remainder but not a changed cut or a single Float32 height step", () => {
  const {
    batch: { positions },
    point,
    test,
  } = panel();
  const old = Number(positions[point + 2]);
  expect(old).toBe(Number.EPSILON);
  positions[point + 2] = 1e-13;
  expect(test()).toBe(false);
  positions[point + 2] = old;
  expect(test()).toBe(true);
  const height = new Uint32Array(positions.buffer, positions.byteOffset + 4 * (point + 1), 1);
  height[0] = Number(height[0]) + 1;
  expect(test()).toBe(false);
});
it("refuses same-count overlapping halves, rewinding, rigid relabels and foreign ownership", () => {
  const {
    batch: { indices },
    i,
    test,
    relabel,
  } = panel();
  const a = Number(indices[i]),
    b = Number(indices[i + 1]),
    c = Number(indices[i + 2]),
    d = Number(indices[i + 5]);
  expect(relabel("borrowed", "path")).toBe(false);
  expect(relabel(null, "paving")).toBe(false);
  // ABC + BCD has the full scalar area, four corners and positive winding,
  // but intersects itself and leaves a wedge of the claimed panel unsupported.
  indices.set([a, b, c, b, c, d], i);
  expect(test()).toBe(false);
  indices.set([a, b, c, a, b, c], i);
  expect(test()).toBe(false);
  indices.set([a, b, c, a, d, c], i);
  expect(test()).toBe(false);
  indices.set([a, b, c, a, c, d], i);
  expect(test()).toBe(true);
});

it("reads an intact half-turn whose lateral rim straddles a Float32 midpoint", () => {
  const cellSize = (1 + 2 ** -24) / (0.5 - 0.247);
  const request: SiteRequest = {
    size: 13,
    seed: 970033,
    cellSize,
    style: { period: 0.58, hue: 51, richness: 0.14 },
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    links: [],
    items: [],
    samples: [{ at: [12, 12], layer: "road", value: 1 }],
  };
  const result = solveSite(request);
  if (result.kind !== "Witness") throw Error(result.detail);
  const field = planSiteFrontier(request, result.plan);
  if (field.kind !== "Planned") throw Error(field.detail);
  expect(field.ports).toHaveLength(2);
  const { geometry } = buildFrontierBlock(field, cell);
  if (!geometry) throw Error("No stock");
  const rimX = new Set<number>();
  let lower: { positions: Float32Array; point: number } | undefined;
  for (const b of geometry.batches)
    for (const p of b.parts) {
      if (p.part !== "path") continue;
      for (let j = 3 * p.firstFace; j < 3 * (p.firstFace + p.faceCount); j++) {
        const point = Number(b.indices[j]) * 3;
        if (b.positions[point + 2] !== Math.fround(cellSize)) continue;
        rimX.add(Number(b.positions[point]));
        if (b.positions[point] === 1) lower = { positions: b.positions, point };
      }
    }
  expect(rimX.has(1)).toBe(true);
  expect(rimX.has(1 + 2 ** -23)).toBe(true);
  expect(supportsFrontierArms(field, cell, geometry)).toBe(true);
  // Replacing one panel's outer knot with its neighbour's legal value
  // would shave one ULP. A uniform tolerance would silently accept this.
  if (!lower) throw Error("Missing lower rim");
  lower.positions[lower.point] = 1 + 2 ** -23;
  expect(supportsFrontierArms(field, cell, geometry)).toBe(false);
});

import { expect, it } from "vitest";
import { inMouth } from "@scenurgy/nature-pack/landscape";
import type { SurfaceCell } from "@scenurgy/contracts";
import { landscapeFixture } from "./landscape-fixture";
import { runLandscapeWork } from "../../../apps/client/terrain/generation/landscape-work";
import {
  decodeLandscapeTile,
  landscapeJobKey,
  isLandscapeWork,
} from "../../../apps/client/terrain/generation/landscape-wire";
import { flightCellBytes } from "../../../apps/client/terrain/generation/flight-window";

type Fixture = Awaited<ReturnType<typeof landscapeFixture>>;
/** @param f - Issuing World. @param cell - Signed camera owner.
 * @returns One real worker response after transfer, without copying any bytes into the host. */
async function read(f: Fixture, cell: SurfaceCell) {
  const input = {
    ...f.source,
    kind: "terrain.landscape",
    recipe: f.land.coverRecipe,
    cell,
    soilVersion: 1,
  } as const;
  const { output, transfer } = await runLandscapeWork(input, f.telemetry, f.signal);
  expect(transfer.reduce((n, b) => n + b.byteLength, 0)).toBeLessThanOrEqual(flightCellBytes);
  const payload = structuredClone(output, { transfer });
  expect(transfer.every((b) => !b.byteLength)).toBe(true);
  const tile = decodeLandscapeTile(payload, input, f.land.coverRecipe, f.land);
  const soil = tile.soil;
  if (!soil) throw Error("Missing requested climate");
  expect(soil.byteLength).toBe(2164);
  return { input, payload, tile, soil };
}

it.each([
  { seed: 50203, cell: { x: 0, z: -1 }, x: 26, z: -25, kind: "desert" },
  { seed: 52977, cell: { x: 0, z: -2 }, x: 21, z: -78, kind: "tundra" },
  { seed: 110747, cell: { x: 0, z: -2 }, x: 38, z: -98, kind: "snow" },
])(
  "checks signed $kind climate against an independent old v4 job ($seed)",
  async ({ seed, cell, x, z, kind }) => {
    const f = await landscapeFixture(seed);
    try {
      const before = await f.tile(cell, f.land.coverRecipe);
      const { tile, soil } = await read(f, cell);
      expect({ ...tile, soil: undefined }).toEqual({ ...before, soil: undefined });
      const source = f.land.landscape;
      const named = source.sample(x, z);
      expect(named.biome).toBe(kind);
      if (kind === "tundra") {
        expect(named.saturation).toBeGreaterThan(0.65);
        expect(tile.water?.areaM2).toBeGreaterThan(300);
      }
      const p = tile.positions;
      let protectedEdge = 0;
      for (let i = 0, k = 0; i < p.length; i += 3, k += 4) {
        const east = cell.x * 64 + Number(p[i]),
          south = cell.z * 64 + Number(p[i + 2]);
        const s = source.sample(east, south);
        if (
          [s.temperature, s.moisture, s.saturation].some(
            (v, j) => Math.abs(v - Number(soil[k + j]) / 255) > 0.5 / 255 + 1e-9,
          )
        )
          throw Error("Unmatched climate at bank vertex");
        if (source.distanceToPreserved(east, south) === 0) {
          if (soil[k + 3] !== 0) throw Error("Changed protected edge");
          protectedEdge++;
        }
      }
      expect(protectedEdge).toBe(cell.z === -1 ? 65 : 0);
    } finally {
      await f.close();
    }
  },
);

it("welds every signed fan station, even at opposite 32-bit bounds", async () => {
  const f = await landscapeFixture();
  try {
    for (const x of [2147483640, -2147483640, 0]) {
      const z = x === 0 ? -2 : -x;
      const a = await read(f, { x, z }),
        b = await read(f, { x: x + 1, z });
      const seam = (q: typeof a, side: number) => {
        const p = q.tile.positions;
        const edge = new Map<number, number[]>();
        for (let i = 0; i < p.length; i += 3)
          if (p[i] === side)
            edge.set(Number(p[i + 2]), [...q.soil.slice((i * 4) / 3, (i * 4) / 3 + 4)]);
        expect(edge.size).toBe(65);
        return edge;
      };
      expect(seam(a, 64)).toEqual(seam(b, 0));
    }
  } finally {
    await f.close();
  }
});

it("refuses lost, injected, padded, rebound, misversioned and forged climate before display", async () => {
  const f = await landscapeFixture();
  try {
    const { input, payload, tile, soil } = await read(f, { x: 3, z: -1 });
    if (!tile.cave) throw Error("Missing cut");
    let rim = 0;
    for (let i = 0; i < tile.positions.length; i += 3) {
      if (!inMouth(tile.cave.site, Number(tile.positions[i]), Number(tile.positions[i + 2])))
        continue;
      expect(soil[(i * 4) / 3 + 3]).toBe(0);
      rim++;
    }
    expect(rim).toBeGreaterThan(8);
    const bad = { ...input, soilVersion: 2 };
    expect(isLandscapeWork(bad)).toBe(false);
    expect(isLandscapeWork(input)).toBe(true);
    for (const change of [
      { soilVersion: 2 },
      { soilVersion: undefined },
      { soil: undefined },
      { soil: soil.subarray(1) },
      { soil: new Uint8Array(soil.length + 1).subarray(1) },
      { soil: new Uint16Array(soil.length / 2) },
    ]) {
      expect(() =>
        decodeLandscapeTile({ ...payload, ...change }, input, f.land.coverRecipe, f.land),
      ).toThrow(/soil/);
    }
    const old = {
      ...f.source,
      kind: "terrain.landscape",
      recipe: f.land.coverRecipe,
      cell: input.cell,
    } as const;
    expect(() => decodeLandscapeTile(payload, old, f.land.coverRecipe)).toThrow(/soil/);
    expect(landscapeJobKey(input)).not.toBe(landscapeJobKey(old));
    expect(landscapeJobKey(old)).toBe(["flight", old.recipe, 3, -1].join("/"));
    expect(() => decodeLandscapeTile(payload, input, f.land.coverRecipe)).toThrow(/authority/);
    expect(() =>
      decodeLandscapeTile(payload, input, f.land.coverRecipe, {
        ...f.land,
        coverRecipe: f.land.recipe,
      }),
    ).toThrow(/authority/);
    for (const change of [
      { recipe: f.land.canopyRecipe },
      { recipe: f.land.recipe },
      { cell: { x: 1, z: 0 } },
    ]) {
      await expect(
        runLandscapeWork({ ...input, ...change }, f.telemetry, f.signal),
      ).rejects.toThrow(/soil/);
    }
    for (const i of [0, 29, 82, soil.length - 1]) {
      const fake = soil.slice();
      fake[i] = Number(fake[i]) ^ 1;
      expect(() =>
        decodeLandscapeTile({ ...payload, soil: fake }, input, f.land.coverRecipe, f.land),
      ).toThrow(/Foreign soil/);
    }
    const other = await read(f, { x: 3, z: -2 });
    expect(() =>
      decodeLandscapeTile({ ...payload, soil: other.soil }, input, f.land.coverRecipe, f.land),
    ).toThrow(/Foreign soil/);
  } finally {
    await f.close();
  }
});

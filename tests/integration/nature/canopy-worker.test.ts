import { expect, it } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { prepareCanopy, canopyGeometry, treeSpecies } from "@scenurgy/nature-pack/landscape";
import type { TreeSpecies, TreeDetail } from "@scenurgy/nature-pack/landscape";
import {
  createTerrainRegion,
  readTerrainRegion,
} from "../../../apps/client/terrain/terrain-region";
import {
  prepareFlightLandscape,
  runLandscapeWork,
} from "../../../apps/client/terrain/generation/landscape-work";
import { decodeLandscapeTile } from "../../../apps/client/terrain/generation/landscape-wire";
import { decodeTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";
import { readGrowth } from "../../../apps/client/terrain/generation/canopy-climate";
import {
  groupCanopy,
  treeMatrices,
  maturity,
  fullCanopyTriangles,
  compactCanopyTriangles,
} from "../../../apps/client/terrain/rendering/canopy-plan";
import { isCanopyWork } from "../../../apps/client/terrain/generation/canopy-wire";
import {
  decodeCanopy,
  runCanopyWork,
  stockBudget,
} from "../../../apps/client/terrain/generation/canopy-work";

/** @param seed - Parent seed. @returns Worker operations backed by actual
 * admitted World authorities; no test-only sampler, recipe or DTO. */
async function fixture(seed = 41017) {
  const { journal } = await createTerrainRegion(parseWorldSeed(seed));
  const authority = await readTerrainRegion(journal);
  const { catalog, pin } = authority,
    land = await prepareFlightLandscape(authority);
  const telemetry = new Telemetry("test.forest", false),
    span = telemetry.start("test.worker");
  const source = {
    version: 1,
    catalog,
    pin,
    seed: authority.seed,
    trace: telemetry.inject(span),
  } as const;
  const signal = new AbortController().signal;
  const job = async (species: TreeSpecies, finest: TreeDetail) => {
    const recipe = await prepareCanopy(species, catalog);
    const input = {
      ...source,
      kind: "terrain.canopy",
      species,
      stock: recipe.digest,
      finest,
      recipe: land.canopyRecipe,
    } as const;
    return { recipe, input };
  };
  const tile = async (cell: SurfaceCell, recipe = land.canopyRecipe) => {
    const input = { ...source, kind: "terrain.landscape", cell, recipe } as const;
    const { output, transfer } = await runLandscapeWork(input, telemetry, signal);
    const reply = structuredClone(output, { transfer });
    expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
    return decodeLandscapeTile(reply, input);
  };
  return {
    journal,
    authority,
    land,
    telemetry,
    signal,
    job,
    tile,
    async close() {
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    },
  };
}

it("preserves v2 bytes, old root grants and real cut gaps while transporting each surviving site's climate", async () => {
  const a = await fixture();
  try {
    expect(a.land.recipe).toBe("dd7194c24a86a30684514a377af8f9a5fa0c78190cc2e978b7ef41cbd9d9523d");
    expect(a.land.canopyRecipe).not.toBe(a.land.recipe);
    const forms = new Set<TreeSpecies>();
    const points = [
      { x: -1, z: 0 },
      { x: 0, z: 0 },
      { x: 1, z: 0 },
      { x: 3, z: -1 },
      { x: -126, z: 57 },
      { x: -178345672, z: 1267188 },
    ];
    for (const cell of points) {
      const prior = await a.tile(cell, a.land.recipe);
      const { growth, ...actual } = await a.tile(cell);
      expect(actual).toEqual(prior);
      expect(prior).not.toHaveProperty("growth");
      if (a.land.retained(cell)) {
        expect(growth).toBeUndefined();
        continue;
      }
      const expected = a.land.forest(cell)?.expected(cell);
      if (!expected || !growth) throw Error("Missing climate");
      const forest = decodeTreeTile(actual.forest, expected);
      const sites = readGrowth(growth, a.land.landscape, forest);
      expect(growth.byteLength).toBe(3 * forest.candidates.length);
      expect(sites.map((s) => s.site.key)).toEqual(forest.candidates.map((s) => s.key));
      sites.forEach((s) => forms.add(s.species));
      if (cell.x === 3) {
        expect(actual.cave).toBeDefined();
        expect(sites).toHaveLength(17);
        const old = a.land.forest(cell)?.build(cell);
        expect(old?.candidates).toHaveLength(19);
        if (!old) throw Error("Expected a pre-cut population");
        expect(() => readGrowth(growth, a.land.landscape, old)).toThrow();
      }
      for (const offset of [0, 1, 2]) {
        const changed = growth.slice();
        changed[offset] = Number(changed[offset]) ^ 1;
        expect(() => readGrowth(changed, a.land.landscape, forest)).toThrow();
      }
      expect(() =>
        readGrowth(new Uint8Array(growth.length + 1).subarray(1), a.land.landscape, forest),
      ).toThrow();
    }
    expect(forms).toEqual(new Set(treeSpecies));
    const far = { x: -178345672, z: 1267188 };
    const before = await a.tile(far);
    const alternate = await fixture(39141);
    try {
      await alternate.tile(far);
      expect(await a.tile(far)).toEqual(before);
    } finally {
      await alternate.close();
    }
    expect(a.journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
  } finally {
    await a.close();
  }
}, 30000);

it("cooks one shared batch per requested species and level; the real low budget never pays for a high tier", async () => {
  const a = await fixture();
  try {
    for (const species of treeSpecies)
      for (const finest of [0, 1, 2] as const) {
        const { recipe, input } = await a.job(species, finest);
        expect(isCanopyWork(input)).toBe(true);
        const { output, transfer } = await runCanopyWork(input, a.telemetry, a.signal);
        expect(transfer).toHaveLength(4 * (3 - finest));
        const bytes = transfer.reduce((n, b) => n + b.byteLength, 0);
        expect(bytes).toBeLessThanOrEqual(stockBudget(finest));
        const decoded = decodeCanopy(structuredClone(output, { transfer }), input, recipe);
        expect(decoded.bytes).toBe(bytes);
        expect(decoded.batches).toHaveLength(3 - finest);
        expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
        for (const { level, g } of decoded.batches) {
          expect(level).toBeGreaterThanOrEqual(finest);
          // Compare every host-derived range with the actual stock's own
          // topology and verify the slot assignment for all tip ordinals.
          expect(g).toEqual(canopyGeometry(species, level));
          expect(g.surfaces.every((s) => decoded.parts.get(s.slot)?.part === s.slot)).toBe(true);
        }
      }
  } finally {
    await a.close();
  }
}, 20000);

it("refuses stale, foreign, cross-part, inflated and aliased canopy payloads", async () => {
  const a = await fixture(9751);
  try {
    const { recipe, input } = await a.job("oak", 0);
    expect(isCanopyWork({ ...input, finest: -1 })).toBe(false);
    expect(isCanopyWork({ ...input, species: "foreign" })).toBe(false);
    await expect(
      runCanopyWork({ ...input, recipe: a.land.recipe }, a.telemetry, a.signal),
    ).rejects.toThrow();
    await expect(
      runCanopyWork({ ...input, stock: "0".repeat(64) }, a.telemetry, a.signal),
    ).rejects.toThrow();
    const c = new AbortController();
    c.abort();
    await expect(runCanopyWork(input, a.telemetry, c.signal)).rejects.toThrow();
    const { output } = await runCanopyWork(input, a.telemetry, a.signal);
    const read = (v: unknown) => decodeCanopy(v, input, recipe);
    expect(() => read({ ...output, species: "palm" })).toThrow();
    expect(() => read({ ...output, stock: input.catalog })).toThrow();
    expect(() => read({ ...output, batches: output.batches.slice(1) })).toThrow();
    const first = output.batches[0];
    if (!first) throw Error("Expected reference");
    const [p, n, col, index] = first;
    if (!p || !n || !col || !index) throw Error("Missing attributes");
    const foreign = index.slice();
    foreign[0] = p.length / 3 - 1;
    const large = new Float32Array(p.length + 1).subarray(1);
    large.set(p);
    const escaped = p.slice();
    escaped[0] = 2;
    const flip = index.slice();
    flip[0] = Number(index[1]);
    flip[1] = Number(index[0]);
    for (const bad of [
      [large, n, col, index],
      [p, p, col, index],
      [p, n, col, foreign],
      [p, n, col, flip],
      [escaped, n, col, index],
    ])
      expect(() => read({ ...output, batches: [bad, ...output.batches.slice(1)] })).toThrow();
  } finally {
    await a.close();
  }
}, 20000);

it("steps whole cells down at the measured cap without losing any root or signed precision", async () => {
  const a = await fixture(81739);
  try {
    const centre = { x: -178345672, z: 1267188 };
    // Intentionally synthetic saturation, independent of the natural thinning
    // distribution. Every triangle count comes from the real worker response.
    const stands = Array.from({ length: 25 }, (_, i) => {
      const x = centre.x + (i % 5) - 2,
        z = centre.z + Math.floor(i / 5) - 2;
      const growth = Array.from({ length: 48 }, (_, ordinal) => ({
        species: "spruce" as const,
        vigour: ordinal ? 255 : 0,
        site: {
          key: [x, z, ordinal].join("/"),
          ordinal,
          xM: x * 64 + 1.125 + (ordinal % 8) * 8,
          zM: z * 64 + 3.375 + Math.floor(ordinal / 8) * 8,
          heightMm: -301,
          priority: ordinal,
          radiusMm: ordinal ? 655 : 290,
        },
      }));
      return { cell: { x, z }, growth };
    });
    const stand = stands[12],
      bud = stand?.growth[0],
      adult = stand?.growth[1];
    if (!stand || !bud || !adult) throw Error("Missing saturation witness");
    const { matrices, tints } = treeMatrices(centre, [bud, adult, { ...adult, vigour: 0 }]);
    expect(maturity(bud)).toBeLessThan(maturity(adult));
    expect(matrices[12]).toBe(1.125);
    expect(matrices[14]).toBe(3.375);
    expect(matrices[21]).toBeGreaterThan(Number(matrices[37]));
    expect(tints[4]).toBeLessThan(Number(tints[8]));
    expect(tints[5]).toBeGreaterThan(Number(tints[9]));
    for (const finest of [0, 2] as const) {
      const { recipe, input } = await a.job("spruce", finest);
      const { output, transfer } = await runCanopyWork(input, a.telemetry, a.signal);
      const stock = decodeCanopy(structuredClone(output, { transfer }), input, recipe);
      const stocks = new Map([[stock.species, stock]]);
      const groups = (cells: typeof stands) =>
        groupCanopy(centre, [bud.site.xM, bud.site.zM], cells, stocks, finest);
      const total = (cells: typeof stands) =>
        groups(cells).reduce((n, g) => n + g.sites.length * g.level.triangles, 0);
      expect(groups(stands).flatMap((g) => g.sites)).toHaveLength(1200);
      expect(total(stands)).toBe(finest ? compactCanopyTriangles : 48 * (336 + 24 * 160));
      // Exactly 21 near spruces and 32 medium ones per inner neighbour
      // leave just two triangles unused. One more triggers demotion.
      const tight = stands.map(({ cell, growth }) => {
        const ring = Math.max(Math.abs(cell.x - centre.x), Math.abs(cell.z - centre.z));
        return { cell, growth: growth.slice(0, ring === 0 ? 21 : ring === 1 ? 32 : 48) };
      });
      if (!finest) expect(total(tight)).toBe(fullCanopyTriangles - 2);
      expect(() => groups([stand, ...stands.slice(1)])).toThrow();
      expect(() =>
        groups([{ ...stand, cell: stands[0]?.cell ?? centre }, ...stands.slice(1)]),
      ).toThrow();
      expect(() => groups(stands.slice(1))).toThrow();
      stocks.set(stock.species, { ...stock, batches: [] });
      expect(() => groups(stands)).toThrow();
    }
  } finally {
    await a.close();
  }
}, 20000);

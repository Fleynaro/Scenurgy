import { expect, it } from "vitest";
import type { SurfaceCell } from "@scenurgy/contracts";
import { coverRadius, coverForms, isCoverLedger, readCover } from "@scenurgy/nature-pack/landscape";
import type { CoverBank, CoverSite } from "@scenurgy/nature-pack/landscape";
import { decodeTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";
import { decodeLandscapeTile } from "../../../apps/client/terrain/generation/landscape-wire";
import { runLandscapeWork } from "../../../apps/client/terrain/generation/landscape-work";
import { landscapeFixture } from "./landscape-fixture";

type Fixture = Awaited<ReturnType<typeof landscapeFixture>>;
type Mesh = Pick<CoverBank, "positions" | "indices">;
const radius = (s: CoverSite) => (coverRadius * s.scale) / 224;

/** @param mesh - Actual decoded source, with the cut faces gone.
 * @param s - Verified station. @param face - Real bank or water triangle.
 * @returns The plane intersection and squared minimum edge distance.
 * This test uses a full 3D plane normal and nearest points on finite
 * segments, not the production quad lookup or expanded half-planes. */
function measure(mesh: Mesh, s: CoverSite, face: number) {
  const { positions: p, indices: t } = mesh;
  const a = 3 * Number(t[face * 3]),
    b = 3 * Number(t[face * 3 + 1]),
    c = 3 * Number(t[face * 3 + 2]);
  const diff = (k: number, axis: number) => Number(p[k + axis]) - Number(p[a + axis]);
  const nx = diff(b, 1) * diff(c, 2) - diff(b, 2) * diff(c, 1);
  const ny = diff(b, 2) * diff(c, 0) - diff(b, 0) * diff(c, 2);
  const nz = diff(b, 0) * diff(c, 1) - diff(b, 1) * diff(c, 0);
  const hit = Number(p[a + 1]) - (nx * (s.x - Number(p[a])) + nz * (s.z - Number(p[a + 2]))) / ny;
  let distance = Infinity,
    inside = true;
  for (const [i, j] of [
    [a, b],
    [b, c],
    [c, a],
  ] as const) {
    const ox = Number(p[i]) - s.x,
      oz = Number(p[i + 2]) - s.z;
    const dx = Number(p[j]) - Number(p[i]),
      dz = Number(p[j + 2]) - Number(p[i + 2]);
    const along = Math.max(0, Math.min(1, -(ox * dx + oz * dz) / (dx * dx + dz * dz)));
    distance = Math.min(distance, (ox + along * dx) ** 2 + (oz + along * dz) ** 2);
    if (ox * dz - oz * dx > 0) inside = false;
  }
  return { hit, inside, distance };
}

/** @param bank - One measured owner. @param sites - Every accepted
 * station. Check all roots, not just an example plant away from water. */
function physical(bank: CoverBank, sites: readonly CoverSite[]) {
  const { cell, water, cave } = bank;
  const unique = new Set<number>();
  for (const s of sites) {
    if (unique.has(s.ordinal)) throw Error("Shared station");
    unique.add(s.ordinal);
    const { inside, hit } = measure(bank, s, s.face);
    if (!inside || !(Math.abs(hit - s.heightMm / 1000) <= 0.000501)) throw Error("Unseated cover");
    const r = radius(s);
    if (Math.min(s.x, s.z, 64 - s.x, 64 - s.z) <= r) throw Error("Foreign owner footprint");
    if (water)
      for (let i = 0; i < water.indices.length / 3; i++) {
        const test = measure(water, s, i);
        if (test.inside || test.distance <= r * r) throw Error("Wet root disc");
      }
    if (cave) {
      const { x, z, dx, dz } = cave.site;
      const u = Math.max(0, Math.abs((s.x - x) * dz - (s.z - z) * dx) - 8);
      const v = Math.max(0, Math.abs((s.x - x) * dx + (s.z - z) * dz - 8) - 8);
      if (Math.hypot(u, v) <= r) throw Error("Blocked gallery");
    }
    for (const tree of bank.forest.candidates)
      if (
        Math.hypot(tree.xM - cell.x * 64 - s.x, tree.zM - cell.z * 64 - s.z) <=
        r + tree.radiusMm / 1000
      )
        throw Error("Under trunk");
    for (const o of sites)
      if (o !== s && Math.hypot(o.x - s.x, o.z - s.z) <= r + radius(o))
        throw Error("Crowded roots");
  }
}

/** @param f - Real World and worker binding. @param cell - Signed address.
 * @returns Four-generation source and independently rechecked display sites. */
async function actual(f: Fixture, cell: SurfaceCell) {
  const { land } = f;
  const tile = await f.tile(cell, land.coverRecipe);
  const c = land.forest(cell)?.expected(cell);
  if (!c || !tile.cover) throw Error("No source");
  const bank: CoverBank = {
    cell,
    positions: tile.positions,
    indices: tile.indices,
    forest: decodeTreeTile(tile.forest, c),
    ...(tile.cave && { cave: tile.cave }),
    ...(tile.water && { water: tile.water }),
  };
  const sites = readCover(tile.cover, land.landscape, bank);
  return { bank, sites, ledger: tile.cover };
}

it("respects real water, protected owners, cave exclusions and climate transitions without altering v2 or v3", async () => {
  const a = await landscapeFixture();
  const { land } = a;
  try {
    expect(land.coverRecipe).toBe(
      "053295d072b379d71c3319fbb93218a350260747282dec9993e4f0f294881a78",
    );
    for (const cell of [
      { x: -1, z: 0 },
      { x: 0, z: 0 },
      { x: 1, z: 0 },
      { x: 3, z: -1 },
      { x: -754, z: -247 },
    ]) {
      const prior = await a.tile(cell);
      const { cover, ...next } = await a.tile(cell, land.coverRecipe);
      expect(next).toEqual(prior);
      expect(prior).not.toHaveProperty("cover");
      expect(prior).not.toHaveProperty("soil");
      expect(next).not.toHaveProperty("soil");
      if (land.retained(cell)) expect(cover).toBeUndefined();
      else expect(cover?.byteLength).toBe(1552);
    }
    const roots = new Set<string>(),
      forms = new Set<string>();
    const rows = await Promise.all(
      [
        [3, -1],
        [-15, 3],
        [-87, 52],
        [-406, -91],
        [-10, 3],
        [-754, -247],
        [-725, -234],
        [-319, -52],
        [-174, 13],
        [-9, 3],
        [-14, 3],
      ].map(async ([x, z]) => {
        const r = await actual(a, { x: Number(x), z: Number(z) });
        physical(r.bank, r.sites);
        expect(r.sites.length).toBeLessThanOrEqual(128);
        for (const s of r.sites) {
          if (roots.has(s.key)) throw Error("Aliased signed root");
          roots.add(s.key);
          forms.add(s.form);
        }
        return r;
      }),
    );
    const [gallery, lake, estuary, snow, forest] = rows;
    expect(gallery?.bank.cave).toBeDefined();
    expect(gallery?.sites.length).toBeGreaterThan(12);
    expect(lake?.bank.water).toBeDefined();
    expect(lake?.sites).toHaveLength(0);
    expect(estuary?.sites.some((s) => s.form === "sedge")).toBe(true);
    expect(snow?.sites.length).toBeGreaterThan(0);
    expect(snow?.sites.every((s) => s.form === "outcrop")).toBe(true);
    expect(forest?.sites.length).toBeGreaterThan(2 * Number(snow?.sites.length));
    expect(forest?.sites.some((s) => s.form === "heath")).toBe(true);
    expect(forms).toEqual(new Set(coverForms));
    expect(roots.size).toBeGreaterThan(310);
    expect(a.journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
  } finally {
    await a.close();
  }
}, 30000);

it.each([27413, 517753])(
  "replays far signed roots over cold out-of-order terrain at seed %i",
  async (seed) => {
    const a = await landscapeFixture(seed),
      b = await landscapeFixture(seed);
    const ring = [
      { x: -178345672, z: 1267188 },
      { x: -178345671, z: 1267188 },
      { x: 506, z: -2573 },
      { x: 506, z: -2572 },
      { x: 2147483644, z: -2147483644 },
    ];
    try {
      const saved = new Map<string, Int32Array>();
      let population = 0;
      for (const cell of ring) {
        const { sites, ledger, bank } = await actual(a, cell);
        physical(bank, sites);
        population += sites.length;
        saved.set([cell.x, cell.z].join("/"), ledger);
      }
      expect(population).toBeGreaterThan(16);
      for (const cell of ring.reverse()) {
        const replay = await actual(b, cell);
        expect(replay.ledger).toEqual(saved.get([cell.x, cell.z].join("/")));
      }
    } finally {
      await a.close();
      await b.close();
    }
  },
  30000,
);

it("refuses a detached ledger, discarded or injected slots, wrong generations and foreign support", async () => {
  const a = await landscapeFixture();
  try {
    const { land } = a,
      cell = { x: -10, z: 3 };
    const { ledger, bank, sites } = await actual(a, cell);
    const verify = (value: unknown, source = bank) => readCover(value, land.landscape, source);
    const next = ledger.findIndex((v, i) => i >= 4 && v !== 0);
    if (!sites.length || next < 4) throw Error("Missing negative-control root");
    for (const index of [0, 1, 2, 3, next, next + 1, next + 2]) {
      const bad = ledger.slice();
      bad[index] = Number(bad[index]) ^ 1;
      expect(() => verify(bad)).toThrow();
    }
    const missing = ledger.slice();
    missing.fill(0, next, next + 3);
    expect(() => verify(missing)).toThrow();
    const padded = new Int32Array(ledger.length + 1);
    padded.set(ledger);
    expect(() => verify(padded.subarray(0, ledger.length))).toThrow();
    expect(isCoverLedger(new Uint32Array(ledger.buffer))).toBe(false);
    const s = sites[0];
    if (!s) throw Error("Expected root");
    const first = bank.indices[s.face * 3];
    if (first === undefined) throw Error("Missing reference face");
    const positions = bank.positions.slice();
    positions[first * 3 + 1] = Number(positions[first * 3 + 1]) + 50;
    expect(() => verify(ledger, { ...bank, positions })).toThrow();
    const water = {
      positions: Float32Array.of(
        s.x - 0.1,
        0,
        s.z - 0.1,
        s.x,
        0,
        s.z + 0.1,
        s.x + 0.1,
        0,
        s.z - 0.1,
      ),
      indices: Uint16Array.of(0, 1, 2),
    };
    expect(() => verify(ledger, { ...bank, water })).toThrow();
    const input = {
      ...a.source,
      kind: "terrain.landscape",
      recipe: land.coverRecipe,
      cell,
    } as const;
    const { output } = await runLandscapeWork(input, a.telemetry, a.signal);
    expect(() => decodeLandscapeTile(output, input)).toThrow();
    expect(() =>
      decodeLandscapeTile({ ...output, cover: undefined }, input, land.coverRecipe),
    ).toThrow();
    const old = { ...input, recipe: land.canopyRecipe };
    expect(() =>
      decodeLandscapeTile({ ...output, recipe: old.recipe }, old, land.coverRecipe),
    ).toThrow();
  } finally {
    await a.close();
  }
}, 30000);

it("keeps a held-out reedbed on dry support between signed trees and water", async () => {
  // Independent Landscape cover, not a claim that the Site grass projection
  // has reed heads. This seed was not used in the first estuary controls.
  const a = await landscapeFixture(733391);
  try {
    const cells = [
      { x: -68, z: 378 },
      { x: -207, z: 753 },
      { x: -772, z: 897 },
    ];
    const counts: number[] = [];
    for (const cell of cells) {
      const { bank, sites } = await actual(a, cell);
      expect(bank.water).toBeDefined();
      expect(bank.forest.candidates.length).toBeGreaterThan(0);
      physical(bank, sites);
      counts.push(sites.filter((s) => s.form === "sedge").length);
    }
    expect(counts).toEqual([8, 13, 5]);
  } finally {
    await a.close();
  }
}, 15000);

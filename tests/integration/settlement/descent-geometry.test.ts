import { expect, it } from "vitest";
import {
  materializeDescent,
  inspectDescent,
  stockExtents,
  parcelCells,
  siteSurfaceBehavior,
  type DescentDemand,
  type SiteGeometry,
  type SiteItem,
} from "@scenurgy/settlement-pack";
import {
  descentSitePack,
  installSiteProviders,
  karstSitePack,
  cavernSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { preservedRamps } from "./descent-pressure";

const compact: DescentDemand = { fallMm: 4050, gradePermille: 225, bank: "either" };
const deep: DescentDemand = { fallMm: 4900, gradePermille: 195, bank: "west" };

/** @param q - Datum, grade and bank demand. @param step - Survey pitch in metres.
 * @returns A dry owner with only its installed physical minima, no
 * underground station, grade, turn, number of triangles or fitted plan. */
function reserve(q: DescentDemand, step: number): SiteItem {
  const recipe = descentSitePack(q).recipes[0];
  if (!recipe) throw Error("Missing dry route");
  return {
    id: "deep",
    form: recipe.form,
    ...parcelCells(recipe, step),
    floors: 1,
    style: { period: 0.21, richness: 0.57, hue: 92 },
    support: "land",
    entrance: true,
  };
}

/** @param g - Real owner geometry. @param z - Exact joint station.
 * @returns Sorted *directed* matching ring segments. Reversing a loop
 * while leaving the same cap in place cannot pass the geometry reader. */
function seam(g: SiteGeometry, z: number) {
  const edges = new Set<string>();
  for (const batch of g.batches) {
    const { indices, positions: p } = batch;
    for (let i = 0; i < indices.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = 3 * Number(indices[i + j]),
          b = 3 * Number(indices[i + ((j + 1) % 3)]);
        if (p[a + 2] === z && p[b + 2] === z) edges.add([p[a], p[a + 1], p[b], p[b + 1]].join("/"));
      }
  }
  for (const edge of edges) {
    const [x, y, a, b] = edge.split("/");
    expect(edges.has([a, b, x, y].join("/"))).toBe(true);
  }
  expect(edges.size).toBeGreaterThan(8);
  return [...edges].sort();
}

it("selects bounded turns and proves separate actual shelves and both exact rings across the three levels", () => {
  const signs = new Set<number>(),
    lengths = new Set<number>();
  let reopened = 0;
  for (const [q, step, seeds] of [
    [compact, 3, [95485182, 1015996319, 3400957021]],
    [deep, 4, [95485182, 1015996319, 3400957021]],
    [{ fallMm: 4450, gradePermille: 207, bank: "east" }, 2.5, [775021]],
  ] as const) {
    const item = reserve(q, step);
    for (const seed of seeds) {
      let cost = 0,
        last: string | undefined;
      const expected = new Set<string>();
      for (const detail of [8, 16, 32] as const) {
        const g = materializeDescent(q, item, step, seed, detail);
        const read = inspectDescent(item, g, q);
        reopened += preservedRamps(g, q.fallMm, seed, detail);
        if (read.kind !== "Measured") throw Error([seed, detail, read.reason, read.leg].join("/"));
        signs.add(read.side);
        expect(read.slab).toBeGreaterThan(0.45);
        if (q.bank !== "either") expect(read.side).toBe(q.bank === "west" ? -1 : 1);
        const path = JSON.stringify(read.route.slice(3));
        if (last) expect(path).toBe(last);
        last = path;
        lengths.add(Math.abs(Number(read.route.at(-1)?.[1])));
        for (const z of [-1.5, -3]) seam(g, z);
        const bytes = g.batches.reduce(
          (n, b) =>
            n +
            b.positions.byteLength +
            b.normals.byteLength +
            b.indices.byteLength +
            b.colors.byteLength,
          0,
        );
        const faces = g.batches.reduce((n, b) => n + b.indices.length / 3, 0);
        expect(faces).toBeGreaterThan(cost);
        cost = faces;
        expect(faces).toBeLessThan(35000);
        expect(bytes).toBeLessThan(detail === 32 ? 4500000 : 2600000);
        expect(g.batches.length).toBe(2);
        const slots = g.batches.flatMap((b) => b.parts.map((p) => p.part)).sort();
        if (!expected.size) for (const slot of slots) expected.add(slot);
        for (const b of g.batches) {
          expect(
            b.parts.every(
              (p) =>
                p.owner === item.id &&
                siteSurfaceBehavior(b.material, p.part).solid &&
                siteSurfaceBehavior(b.material, p.part).opaque,
            ),
          ).toBe(true);
          expect(b.normals.every(Number.isFinite)).toBe(true);
        }
        expect(new Set(slots)).toEqual(expected);
      }
    }
  }
  expect(signs.size).toBe(2);
  expect(lengths.size).toBe(3);
  expect(reopened).toBe(17);
}, 30000);

/** @param g - Clean build. @param shift - Offset the entire sealed
 * obstruction; all four corners are outside the approved walking strip.
 * @returns A closed throat obstruction, not a missing-vertex shortcut. */
function wedge(g: SiteGeometry, shift: number): SiteGeometry {
  const stone = g.batches.find((b) => b.material === "stone");
  if (!stone) throw Error("No rock");
  const blocker = {
    ...stone,
    positions: Float32Array.of(
      shift - 0.72,
      -3.85,
      -2.101,
      shift + 0.72,
      -3.85,
      -2.101,
      shift - 0.72,
      -3.14,
      -2.101,
      shift + 0.72,
      -3.14,
      -2.102,
    ),
    indices: Uint16Array.of(0, 1, 2, 2, 1, 3, 0, 2, 3, 0, 3, 1),
    normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1),
    colors: new Float32Array(16).fill(1),
    parts: [{ owner: "deep", part: "lip:vault", firstFace: 0, faceCount: 4 }],
  };
  return { ...g, batches: [...g.batches, blocker] };
}

it("refuses a sealed throat, intermediate sink and thin intervening rock independently of endpoint claims", () => {
  const item = reserve(compact, 3),
    seed = 95485182;
  const g = materializeDescent(compact, item, 3, seed, 16);
  const original = inspectDescent(item, g, compact);
  if (original.kind !== "Measured") throw Error("No initial route");
  expect(inspectDescent(item, wedge(g, 0), compact)).toMatchObject({
    kind: "Refused",
    reason: "Passage",
  });
  expect(inspectDescent(item, wedge(g, 1.7), compact)).toEqual(original);
  const broken = structuredClone(g);
  // Deform the whole intermediate floor, including repeated occurrences
  // of each boundary vertex. A closed edge-pair test alone cannot detect it.
  let edited = 0;
  for (const b of broken.batches)
    for (let k = 0; k < b.positions.length; k += 3) {
      const p = b.positions;
      if (
        Math.abs(Number(p[k]) - 3.75 * original.side) < 0.6 &&
        Math.abs(Number(p[k + 2]) + 13.5) < 0.65 &&
        Number(p[k + 1]) < -5
      ) {
        p[k + 1] = Number(p[k + 1]) - 0.34;
        edited++;
      }
    }
  expect(edited).toBeGreaterThan(3);
  expect(inspectDescent(item, broken, compact)).toMatchObject({ kind: "Refused", reason: "Floor" });
  const slab = structuredClone(g);
  for (const b of slab.batches)
    for (let k = 0; k < b.positions.length; k += 3) {
      const p = b.positions;
      if (
        Math.abs(Number(p[k])) < 0.8 &&
        Math.abs(Number(p[k + 2]) + 6) < 0.8 &&
        Number(p[k + 1]) < -4.9 &&
        Number(p[k + 1]) > -6.6
      )
        p[k + 1] = -4.5;
    }
  expect(inspectDescent(item, slab, compact)).toMatchObject({ kind: "Refused", reason: "Rock" });
  expect(inspectDescent(item, g, compact)).toEqual(original);
});

it("pins the mechanical profile even when a grade change leaves the nominal footprint unchanged", async () => {
  const original = await installSiteProviders([cavernSitePack, karstSitePack]);
  const first = descentSitePack(compact);
  const second = descentSitePack({ ...compact, gradePermille: 226 });
  expect(first.recipes[0]?.parcel).toEqual(second.recipes[0]?.parcel);
  expect(original.stock.form("fold:Sink")).toBeUndefined();
  const a = await installSiteProviders([cavernSitePack, first, karstSitePack]);
  const b = await installSiteProviders([karstSitePack, cavernSitePack, second]);
  expect(a.metadata.lock).not.toBe(b.metadata.lock);
  for (const ns of ["karst", "hollow"])
    expect(a.metadata.packPin(ns)).toEqual(original.metadata.packPin(ns));
  expect(stockExtents(reserve(compact, 3), 3, 95485182, undefined, a.stock)).toBeDefined();
  expect(
    stockExtents({ ...reserve(compact, 3), width: 7 }, 3, 95485182, undefined, a.stock),
  ).toBeUndefined();
  expect(() => descentSitePack({ ...compact, gradePermille: 260 })).toThrow();
  expect(() => descentSitePack({ ...compact, fallMm: 3000 })).toThrow();
});

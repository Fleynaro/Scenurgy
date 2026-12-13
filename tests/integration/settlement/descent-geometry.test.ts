import { createHash } from "node:crypto";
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
import { apertureSheets, foldedMantle, throatWidth } from "./descent-aperture";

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
  // ecb2b46, independently captured without the throat extension linked.
  // Freeze original draw order, ownership and attributes as well as shape.
  const hash = createHash("sha256");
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
        hash.update(JSON.stringify([g.bounds, g.owners, g.detail, g.coverage]));
        for (const b of g.batches) {
          hash.update(JSON.stringify([b.material, b.parts]));
          for (const data of [b.positions, b.normals, b.indices, b.colors]) hash.update(data);
        }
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
  expect(hash.digest("hex")).toBe(
    "a6278c4f592130e6f0f0cc4faa0d8c58f5bab051c2e41fa7bb289758f31d13e5",
  );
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

it("measures a constrained limestone eye opening, retains the old packet without that grant and refuses a closed neck", async () => {
  const digests = [];
  let baselineRays = 0;
  for (const [base, step, throatMm, seeds] of [
    [compact, 3, 5500, [95485182, 1015996319, 3400957021]],
    [deep, 4, 4850, [95485182, 1015996319, 3400957021]],
    [{ fallMm: 4450, gradePermille: 207, bank: "east" }, 2.5, 6250, [775021]],
  ] as const) {
    const q = { ...base, throatMm },
      item = reserve(q, step);
    const legacy = await installSiteProviders([descentSitePack(base)]);
    const current = await installSiteProviders([descentSitePack(q)]);
    digests.push(legacy.metadata.packPin("fold")?.digest);
    expect(current.metadata.lock).not.toBe(legacy.metadata.lock);
    for (const seed of seeds)
      for (const detail of [8, 16, 32] as const) {
        const g = materializeDescent(q, item, step, seed, detail);
        const read = inspectDescent(item, g, q);
        if (read.kind !== "Measured") throw Error([seed, detail, read.reason, read.leg].join("/"));
        baselineRays += preservedRamps(g, q.fallMm, seed, detail);
        expect(throatWidth(g)).toBeLessThanOrEqual(throatMm / 1000);
        // With greedy local ears the same east survey left a 26 micrometre needle at 8.
        // Retain a 20x margin independently from the 0.5 mm wire guard.
        expect(apertureSheets(g)).toBeGreaterThan(0.01);
        expect(g.batches).toHaveLength(2);
        expect(g.batches.reduce((n, b) => n + b.indices.length / 3, 0)).toBeLessThan(35000);
        const bytes = g.batches.reduce(
          (sum, b) =>
            sum +
            b.positions.byteLength +
            b.normals.byteLength +
            b.indices.byteLength +
            b.colors.byteLength,
          0,
        );
        expect(bytes).toBeLessThan(detail === 32 ? 4500000 : 2600000);
        for (const z of [-1.5, -3]) seam(g, z);
      }
    const wide = materializeDescent(base, item, step, seeds[0], 16);
    expect(throatWidth(wide)).toBeGreaterThan(throatMm / 1000);
    expect(inspectDescent(item, wide, q)).toEqual({ kind: "Refused", reason: "Aperture" });
    const clear = materializeDescent(q, item, step, seeds[0], 16);
    const folded = foldedMantle(clear);
    expect(() => apertureSheets(folded)).toThrow("Folded mantle");
    expect(inspectDescent(item, folded, q)).toEqual({ kind: "Refused", reason: "Rim" });
    expect(inspectDescent(item, wedge(clear, 0), q)).toMatchObject({
      kind: "Refused",
      reason: "Passage",
    });
    expect(inspectDescent(item, wedge(clear, 1.7), q)).toEqual(inspectDescent(item, clear, q));
  }
  expect(digests).toEqual([
    "2df072398061adb71fbee5f83ee86d465f3daada5cfec80828c13b5f987ecb07",
    "e624cd466214561100f06e86c3d9eba4cecb81167dde51874af088b28953c8d4",
    "3834d7bb67db25c79a8ee042a5bcfde5f0721f4b8cd5fc9b2308522c322abe1e",
  ]);
  expect(baselineRays).toBe(17);
  for (const throatMm of [4599, 6501, 4850.1, Infinity])
    expect(() => descentSitePack({ ...compact, throatMm })).toThrow();
}, 30000);

it("retains positive projected width and independent lateral hits at both authored endpoints", () => {
  for (const [base, step, throatMm, seed] of [
    [compact, 3, 4600, 2471309],
    [deep, 4, 6500, 1314159],
  ] as const) {
    const q = { ...base, throatMm },
      item = reserve(q, step);
    let cost = 0;
    for (const detail of [8, 16, 32] as const) {
      const g = materializeDescent(q, item, step, seed, detail);
      expect(inspectDescent(item, g, q)).toMatchObject({ kind: "Measured" });
      expect(apertureSheets(g)).toBeGreaterThan(0.01);
      expect(throatWidth(g)).toBeLessThanOrEqual(throatMm / 1000);
      const bytes = g.batches.reduce(
        (sum, b) =>
          sum +
          b.positions.byteLength +
          b.normals.byteLength +
          b.indices.byteLength +
          b.colors.byteLength,
        0,
      );
      expect(bytes).toBeGreaterThan(cost);
      expect(bytes).toBeLessThan(detail === 32 ? 4500000 : 2600000);
      cost = bytes;
    }
  }
}, 15000);

it("retains a certified narrow throat with bounded solid talus across independent pitches, depths, banks and detail tiers", () => {
  for (const [base, step, throatMm, talus, seed] of [
    [compact, 2.3, 4600, 0, 731],
    [deep, 3.8, 5000, 48, 4125],
    [{ fallMm: 4200, gradePermille: 198, bank: "east" }, 5.75, 6250, 19, 987193],
  ] as const) {
    const q = { ...base, throatMm, talus };
    const item = reserve(q, step);
    expect(item.form).toBe("rift:Sink");
    let previous = 0;
    for (const detail of [8, 16, 32] as const) {
      const mesh = materializeDescent(q, item, step, seed, detail);
      const read = inspectDescent(item, mesh, q);
      if (read.kind !== "Measured") throw Error([seed, detail, read.reason, read.leg].join("/"));
      expect(throatWidth(mesh)).toBeLessThanOrEqual(throatMm / 1000);
      let chips = 0,
        triangles = 0;
      for (const { parts, positions, indices, material } of mesh.batches) {
        triangles += indices.length / 3;
        for (const slot of parts) {
          if (!slot.part.startsWith("talus:")) continue;
          expect(slot.part).toMatch(/^talus:\d+:boulder$/);
          expect(material).toBe("stone");
          ++chips;
          let min = Infinity,
            max = -Infinity;
          for (let j = slot.firstFace * 3; j < (slot.firstFace + slot.faceCount) * 3; ++j) {
            const x = Number(positions[3 * Number(indices[j])]);
            min = Math.min(min, x);
            max = Math.max(max, x);
          }
          // A whole solid lies on one side. Checking the absolute offsets
          // of individual vertices alone could miss a spanning triangle.
          expect(min > 1.18 || max < -1.18).toBe(true);
        }
      }
      expect(chips).toBeLessThanOrEqual(talus);
      if (talus) expect(chips).toBeGreaterThan(3);
      expect(triangles).toBeGreaterThan(previous);
      previous = triangles;
    }
  }
  for (const talus of [-1, 49, 4.5, Infinity])
    expect(() => descentSitePack({ ...compact, throatMm: 5000, talus })).toThrow();
  expect(() => descentSitePack({ ...compact, talus: 5 })).toThrow();
}, 20000);

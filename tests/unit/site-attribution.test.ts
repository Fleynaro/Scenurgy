import { expect, it } from "vitest";
import type { SiteMaterial } from "@scenurgy/settlement-pack";
import {
  siteOrdinals,
  siteOwnerLimit,
  type OrdinalDelivery as Delivered,
  type OrdinalSource,
} from "@scenurgy/settlement-pack";

const a = { id: "a", row: 1, provider: "external:one", digest: "1".repeat(64) };
const b = { id: "b", row: 3, provider: "another:two", digest: "2".repeat(64) };
const c = { ...b, id: "c", digest: "3".repeat(64) };
const scope: OrdinalSource = {
  size: 5,
  detail: "near",
  cellSize: 3,
  catalog: "f".repeat(64),
  placed: [b, a, c],
};
const r = (owner: string | null, part: string, faceCount: number) => ({ owner, part, faceCount });
const first = r("a", "opening", 2);
const second = r("a", "plate", 1);
const third = r("b", "bearing", 3);
const fourth = r("c", "bearing", 3);
const batch = (material: SiteMaterial, ...runs: ReturnType<typeof r>[]) => {
  let ordinal = 0;
  const parts = runs.map((row) => {
    const firstFace = ordinal;
    ordinal += row.faceCount;
    return { ...row, firstFace };
  });
  return { material, parts, indices: new Uint16Array(ordinal * 3) };
};
function strip(firstRow: number, endRow: number, ...batches: Delivered["batches"]): Delivered {
  const owners = new Set(
    batches.flatMap((draw) => draw.parts.flatMap((p) => (p.owner ? [p.owner] : []))),
  );
  return {
    batches,
    owners: Array.from(owners, (id) => ({ id })),
    detail: scope.detail,
    coverage: { size: scope.size, cellSize: scope.cellSize, firstRow, endRow },
  };
}
function proof(limit = 2048) {
  const p = siteOrdinals(scope, limit);
  p.record(a, "near", "stone", first);
  p.record(c, "near", "stone", fourth);
  p.record(b, "near", "stone", third);
  p.record(a, "near", "metal", second);
  return p.seal();
}
const plate = batch("metal", second);
const standard = strip(0, 5, plate, batch("stone", third, first, fourth));

it("preserves filtered placement order and an owner interrupted across two packets", () => {
  const q = proof();
  q.accept(scope, 0, strip(0, 3, plate, batch("stone", r(null, "ground", 10), first)));
  q.accept(scope, 0, {
    ...strip(3, 4, batch("stone", { ...third, faceCount: 1 })),
    nextSurface: 12,
  });
  q.accept(scope, 12, strip(3, 4, batch("stone", { ...third, faceCount: 2 }, fourth)));
  q.accept(scope, 0, strip(4, 5, batch("earth", r(null, "soil", 8))));
  q.finish(scope);
  expect(() => {
    q.finish(scope);
  }).toThrow();
});

it("charges by measured run rather than triangle, enforces budget and supports one complete band", () => {
  const q = proof(proof().bytes);
  expect(() => proof(q.bytes - 1)).toThrow("budget");
  q.accept(scope, 0, standard);
  q.finish(scope);
  const cost = (faceCount: number) => {
    const p = siteOrdinals({ ...scope, placed: [a] }, 1024);
    p.record(a, "near", "stone", { ...first, faceCount });
    return p.seal().bytes;
  };
  expect(cost(65_536)).toBe(cost(1));
});

it("declines wrong evidence even before a result is decoded", () => {
  expect(() => {
    siteOrdinals(scope, 2048).record({ ...a }, "near", "stone", first);
  }).toThrow("source");
  expect(() => {
    siteOrdinals(scope, 2048).record(a, "far", "stone", first);
  }).toThrow("source");
  expect(() => siteOrdinals(scope, 2048).seal()).toThrow("incomplete");
  expect(() => siteOrdinals({ ...scope, placed: [a, a] }, 2048)).toThrow("binding");
});

it("rejects wrong detail, foreign source, stale continuation and incomplete delivery", () => {
  expect(() => {
    proof().accept({ ...scope }, 0, standard);
  }).toThrow("strip");
  expect(() => {
    proof().accept(scope, 0, { ...standard, detail: "far" });
  }).toThrow("strip");
  const q = proof();
  q.accept(scope, 0, { ...strip(0, 1, batch("stone", r(null, "cut", 4))), nextSurface: 5 });
  expect(() => {
    q.accept(scope, 4, strip(0, 1));
  }).toThrow("strip");
  const short = proof();
  short.accept(scope, 0, strip(0, 1, batch("earth", r(null, "ground", 8))));
  expect(() => {
    short.finish(scope);
  }).toThrow("unfinished");
});

it.each([
  [
    "same face count, renamed part",
    strip(0, 5, plate, batch("stone", third, { ...first, part: "joint" }, fourth)),
  ],
  [
    "equal counts exchanged between owners",
    strip(0, 5, plate, batch("stone", fourth, first, third)),
  ],
  ["misbound finish", strip(0, 5, batch("wood", second), batch("stone", third, first, fourth))],
  ["one owner absent", strip(0, 5, plate, batch("stone", third, first))],
  [
    "interleaved ground",
    strip(0, 5, plate, batch("stone", third, r(null, "wet", 1), first, fourth)),
  ],
  ["hidden duplicate", strip(0, 5, plate, batch("stone", third, first, fourth, fourth))],
  ["stale metadata", { ...standard, owners: [{ id: "a" }, { id: "b" }, { id: "b" }] }],
  [
    "invalid partition",
    strip(
      0,
      5,
      { ...plate, parts: [{ ...second, firstFace: 1 }] },
      batch("stone", third, first, fourth),
    ),
  ],
] as const)("rejects %s and closes the cursor", (_why, fragment) => {
  const q = proof();
  expect(() => {
    q.accept(scope, 0, fragment);
  }).toThrow("attribution");
  expect(() => {
    q.accept(scope, 0, standard);
  }).toThrow();
});

it("accepts land-only coverage, but neither unissued stock nor evidence above the site owner limit", () => {
  const empty = { ...scope, placed: [] };
  const ground = siteOrdinals(empty, 0).seal();
  ground.accept(empty, 0, strip(0, 5, batch("stone", r(null, "path", 8))));
  ground.finish(empty);
  const extra = siteOrdinals(empty, 0).seal();
  expect(() => {
    extra.accept(empty, 0, standard);
  }).toThrow();
  const placed = Array.from({ length: siteOwnerLimit + 1 }, (_, i) => ({
    ...a,
    id: "unit" + String(i),
  }));
  expect(() => siteOrdinals({ ...scope, placed }, 1024 * 1024)).toThrow("scope");
});

it("coalesces consecutive measured polygons and consumes them across draw splits", () => {
  const source = { ...scope, placed: [a] };
  const p = siteOrdinals(source, 1024);
  p.record(a, "near", "stone", first);
  p.record(a, "near", "stone", first);
  const q = p.seal();
  const once = siteOrdinals(source, 1024);
  once.record(a, "near", "stone", { ...first, faceCount: 4 });
  expect(q.bytes).toBe(once.seal().bytes);
  q.accept(
    source,
    0,
    strip(0, 5, batch("stone", { ...first, faceCount: 1 }, { ...first, faceCount: 3 })),
  );
  q.finish(source);
});

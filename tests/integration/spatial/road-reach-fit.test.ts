import { parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import { expect, it } from "vitest";
import { inspectRoadPageFit } from "../../../apps/client/rendering/site/transport/page-fit";
import { inspectRoadReachFit } from "../../../apps/client/rendering/site/transport/reach-fit";

// Independent geometric surveys, not World receipts or invented grants. Explicit
// centres, signs, cut heights and overpass height precede any builder readback.
// Coordinates are Site mm except basis metres. The salt works lane descends
// north at 40 per mille. Its two end pages use only half the available run.
// The elevated east-west street touches EXACTLY the allowed head at z=-12.5 m;
// the far shoulder is clear, the cut itself is not a turn or a new terminal.
const id = (name: string) => parseDurableId("works:" + name, "");
const frame = id("coast");
const north = {
  frame,
  size: 24,
  cellSize: 3.125,
  fromPort: id("yard"),
  toPort: id("wharf"),
  fromMm: [-99875, 9375, 50000],
  toMm: [-99875, 4375, -75000],
  widthMm: 3250,
  thicknessMm: 375,
  headroomMm: 3625,
  gradePermille: 50,
} as const;
const northCuts = [
  north.fromMm,
  [-99875, 8875, 37500],
  [-99875, 7875, 12500],
  [-99875, 6875, -12500],
  [-99875, 5875, -37500],
  [-99875, 4875, -62500],
  north.toMm,
] as const;
const northRows = [
  // home Z, basis Z (m), inbound and outbound local Z, Y (mm)
  [3, 50, 0, 9375, -12500, 8875],
  [2, 25, 12500, 8875, -12500, 7875],
  [1, 0, 12500, 7875, -12500, 6875],
  [0, -25, 12500, 6875, -12500, 5875],
  [-1, -50, 12500, 5875, -12500, 4875],
  [-2, -75, 12500, 4875, 0, 4375],
] as const;
const above = {
  owner: id("flyover"),
  fromMm: [-12000, 10750, 10875],
  toMm: [12000, 10750, 10875],
  thicknessMm: 250,
  widthMm: 3250,
} as const;

// Independent 100 m floodplain control, not an enlarged 100 m page.
// Size 16 makes the nominal grid start at -60 m; this is only an
// affine assay, not permission to build across the retained survey.
const east = {
  frame,
  size: 16,
  cellSize: 7.5,
  fromPort: id("bend"),
  toPort: id("merge"),
  fromMm: [-90000, 2500, -30000],
  toMm: [10000, 7500, -30000],
  widthMm: 3500,
  thicknessMm: 500,
  headroomMm: 4000,
  gradePermille: 50,
} as const;
const eastCuts = [east.fromMm, [-60000, 4000, -30000], [0, 7000, -30000], east.toMm] as const;
const eastRows = [
  [-1, -90, 0, 2500, 30000, 4000],
  [0, -30, -30000, 4000, 30000, 7000],
  [1, 30, -30000, 7000, -20000, 7500],
] as const;
const expectedNorth = {
  kind: "FitsReachGeometry",
  runMm: 125000,
  riseMm: -5000,
  cutsMm: northCuts,
  arc: { from: north.fromPort, to: north.toPort },
} as const;
const nicks = {
  axis: 2,
  upstream: 2,
  downstream: 3,
  // Shared elevation jump preserves coincident rims and still meets
  // the local limit: adjacent grades become 35 and 45, not 40.
  kink: 7000,
  gapEnd: -12375,
  lift: 125,
  cap: [-1.375, 10.375, 12.5, 1.625, 10.375, 12.5, 0.125, 10.5, 12.5],
} as const;
type Request = Parameters<typeof inspectRoadReachFit>;
type Page = NonNullable<NonNullable<Request[1]>[number]>;
type Sheet = Request[2][number];
type Row = readonly [number, number, number, number, number, number];

/** Reuse the actual, differently indexed stock. No procedural route finder,
 * recorded truth table or endpoint heights from the system under inspection. */
function snapshot(demand: typeof north | typeof east, rows: readonly Row[]) {
  const alongX = demand === east;
  const pages: Page[] = [],
    observed: Sheet[] = [];
  const { size, cellSize, widthMm, thicknessMm } = demand;
  for (const [i, [home, centre, a, h, b, k]] of rows.entries()) {
    const owner = id("span" + String(i));
    const cell = alongX ? ([home, 0] as const) : ([-3, home] as const);
    const origin = alongX ? ([centre, -30] as const) : ([-100, centre] as const);
    const basis = { origin, shift: [0, 0] } as const;
    const members: DurableId[] = [owner];
    const slab = buildPlanarRoadDeck({
      frame,
      fromMm: alongX ? [a, h, 0] : [125, h, a],
      toMm: alongX ? [b, k, 0] : [125, k, b],
      widthMm,
      thicknessMm,
    });
    observed.push({ owner, frame, cell, basis, opaque: slab.geometry, native: slab.collision });
    if (!alongX && home === 0) {
      members.unshift(above.owner);
      const crossing = buildPlanarRoadDeck({ ...above, frame });
      observed.push({
        owner: above.owner,
        frame,
        cell,
        basis,
        opaque: crossing.geometry,
        native: crossing.collision,
      });
    }
    pages.push({ frame, cell, owner, size, cellSize, members });
  }
  return { pages, observed };
}

it("reassembles 30/60/10 m at the exact original +50 per mille floodplain grade", () => {
  const { pages, observed } = snapshot(east, eastRows);
  expect(inspectRoadReachFit(east, pages, observed)).toEqual({
    kind: "FitsReachGeometry",
    runMm: 100000,
    riseMm: 5000,
    cutsMm: eastCuts,
    arc: { from: east.fromPort, to: east.toPort },
  });
});

it("keeps one northbound arc across six homes and a stacked crossing, without a reverse or turn", () => {
  const { pages, observed } = snapshot(north, northRows);
  const held = structuredClone({ pages, observed });
  const result = inspectRoadReachFit(north, pages, observed);
  // Exactly one directed endpoint pair. Neither the flyover nor any
  // child owner is an extra port; there is no arc out of the wharf.
  expect(result).toEqual(expectedNorth);
  expect(inspectRoadReachFit(north, [...pages].reverse(), [...observed].reverse())).toEqual(result);
  expect({ pages, observed }).toEqual(held);
});

it("does not allocate spurious zero-length pages at either exact descending cut", () => {
  const { pages, observed } = snapshot(north, northRows.slice(1, -1));
  const reach = { ...north, fromMm: northCuts[1], toMm: northCuts[5] };
  expect(inspectRoadReachFit(reach, pages, observed)).toEqual({
    ...expectedNorth,
    runMm: 100000,
    riseMm: -4000,
    cutsMm: northCuts.slice(1, -1),
  });
});

it("does not collapse the signed height or page phase at distant addresses", () => {
  const { pages, observed } = snapshot(north, northRows);
  const jumps = 2 ** 31 - 5,
    mm = jumps * 25000;
  const move = ([x, y, z]: Vec3): Vec3 => [x + mm, y, z - mm];
  const shift = ([x, z]: readonly [number, number]) => [x + jumps, z - jumps] as const;
  const remote = { ...north, fromMm: move(north.fromMm), toMm: move(north.toMm) };
  expect(
    inspectRoadReachFit(
      remote,
      pages.map((p) => ({ ...p, cell: shift(p.cell) })),
      observed.map((row) => ({
        ...row,
        cell: shift(row.cell),
        basis: {
          ...row.basis,
          origin: [row.basis.origin[0] + mm / 1000, row.basis.origin[1] - mm / 1000],
        },
      })),
    ),
  ).toEqual({ ...expectedNorth, cutsMm: northCuts.map(move) });
});

it("does not treat six complete looking slabs as six page rights or a complete obstacle census", () => {
  const { pages, observed } = snapshot(north, northRows);
  const incomplete = { kind: "Unknown", reason: "Incomplete" };
  expect(inspectRoadReachFit(north, undefined, observed)).toEqual(incomplete);
  expect(inspectRoadReachFit(north, pages.slice(1), observed)).toEqual(incomplete);
  expect(
    inspectRoadReachFit(
      north,
      pages.map((p, i) => (i === 1 ? undefined : p)),
      observed,
    ),
  ).toEqual(incomplete);
  expect(
    inspectRoadReachFit(
      north,
      pages.map((p, i) => (i === 3 ? { ...p, members: undefined } : p)),
      observed,
    ),
  ).toEqual(incomplete);
  expect(
    inspectRoadReachFit(
      north,
      pages,
      observed.filter((s) => s.owner !== above.owner),
    ),
  ).toEqual(incomplete);
  expect(
    inspectRoadReachFit(
      north,
      pages,
      observed.map((s) => (s.owner === above.owner ? { ...s, native: undefined } : s)),
    ),
  ).toEqual(incomplete);
  expect(inspectRoadReachFit(north, pages, observed, 5)).toEqual({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
  expect(
    inspectRoadReachFit({ ...north, toMm: [-99875, 4375.5, -75000] }, pages, observed),
  ).toEqual({ kind: "Unknown", reason: "Unsupported" });
  expect(inspectRoadReachFit({ ...north, gradePermille: 39 }, pages, observed)).toMatchObject({
    kind: "Rejected",
    reason: "Grade",
  });
});

it("will not substitute an equal deck for the declared home or borrow another owner's phase", () => {
  const { pages, observed } = snapshot(north, northRows);
  const first = observed[0];
  if (!first) throw Error("Missing first road section");
  for (const extra of [first, { ...first, owner: id("unexpected") }])
    expect(inspectRoadReachFit(north, pages, [...observed, extra])).toMatchObject({
      kind: "Rejected",
      reason: "Identity",
    });
  const wrong = observed.map((s) =>
    s.owner === above.owner ? { ...s, basis: { ...s.basis, origin: [-100, 0] as const } } : s,
  );
  expect(inspectRoadReachFit(north, pages, wrong)).toMatchObject({
    kind: "Rejected",
    reason: "Basis",
  });
  const swapped = observed.map((s) =>
    s.owner === id("span2")
      ? { ...s, owner: id("span3") }
      : s.owner === id("span3")
        ? { ...s, owner: id("span2") }
        : s,
  );
  expect(inspectRoadReachFit(north, pages, swapped)).toMatchObject({
    kind: "Rejected",
    reason: "Basis",
  });
});

it("rejects a pitch kink even with two valid local slabs and an exactly shared raised rim", () => {
  const wrong = northRows.map(
    ([home, m, a, y, b, h], i): Row => [
      home,
      m,
      a,
      i === nicks.downstream ? nicks.kink : y,
      b,
      i === nicks.upstream ? nicks.kink : h,
    ],
  );
  const { pages, observed } = snapshot(north, wrong);
  const point: Vec3 = [-99875, nicks.kink, -12500];
  for (const [i, fromMm, toMm] of [
    [2, northCuts[2], point],
    [3, point, northCuts[4]],
  ] as const) {
    const page = pages[i];
    const row = observed.find((p) => p.owner === page?.owner);
    if (!page || !row) throw Error("Missing adjoining section");
    expect(inspectRoadPageFit(page, { ...north, fromMm, toMm }, row)).toMatchObject({
      kind: "FitsGeometry",
    });
  }
  expect(inspectRoadReachFit(north, pages, observed)).toMatchObject({
    kind: "Rejected",
    reason: "Section",
  });
});

it.each(["opaque", "native"] as const)("refuses a 125 mm %s gap at a shared cut", (stream) => {
  const { pages, observed } = snapshot(north, northRows);
  const changed = observed.map((s) => {
    const before = s[stream];
    if (s.owner !== id("span2") || !before) return s;
    const positions = before.positions.map((v, i) =>
      i % 3 === nicks.axis && v === -12.5 ? nicks.gapEnd / 1000 : v,
    );
    return { ...s, [stream]: { positions, indices: before.indices } };
  });
  expect(inspectRoadReachFit(north, pages, changed)).toMatchObject({
    kind: "Rejected",
    reason: "Section",
    stream,
  });
});

it.each(["opaque", "native"] as const)(
  "carries the %s ceiling through a closed cut and into the previous page",
  (stream) => {
    const { pages, observed } = snapshot(north, northRows);
    // The same independently nominated foreign owner touches the air volume
    // *only* on the middle cut, or protrudes 125 mm entirely into the other
    // page. A test local to its own page misses the latter obstruction.
    for (const extra of [0, nicks.lift]) {
      const cap: RouteMesh = {
        positions: Float32Array.from(nicks.cap, (v, i) =>
          i % 3 === nicks.axis ? v + extra / 1000 : v,
        ),
        indices: Uint16Array.of(0, 1, 2),
      };
      const changed = observed.map((s) => (s.owner === above.owner ? { ...s, [stream]: cap } : s));
      expect(inspectRoadReachFit(north, pages, changed)).toMatchObject({
        kind: "Rejected",
        reason: "Obstruction",
        stream,
        owner: above.owner,
      });
    }
  },
);

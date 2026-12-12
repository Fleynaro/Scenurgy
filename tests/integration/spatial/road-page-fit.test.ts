import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import { verifyPlanarRoadRamp } from "@scenurgy/generation/routes/ramp";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import { expect, it } from "vitest";
import { inspectRoadPageFit } from "../../../apps/client/rendering/site/transport/page-fit";

// Independent of regional-ramp-preflight and of any catalog, fixture solver,
// projection or source. 23 stations × 7.5 m: retained NW = (-86.25,-86.25).
// Signed page (-3,2) occupies [-266.25,-206.25] × [33.75,93.75] m.
// These are assay coordinates, NOT an issued World, space right or permit.
const page = {
  frame: parseDurableId("harbour:terrace", ""),
  owner: parseDurableId("harbour:rise", ""),
  cell: [-3, 2],
  size: 23,
  cellSize: 7.5,
} as const;
const basis = { origin: [-236.25, 63.75], shift: [0, 0] } as const;
const profile = { widthMm: 3750, thicknessMm: 375, gradePermille: 50 };
const spans = [
  // The first leg fills the longitudinal extent and touches a third edge
  // along the full shoulder. The second descends along negative Z.
  {
    fromMm: [-266250, 3750, 91875],
    toMm: [-206250, 6750, 91875],
    a: [-30000, 3750, 28125],
    b: [30000, 6750, 28125],
    rise: 3000,
  },
  {
    fromMm: [-253750, 8000, 93750],
    toMm: [-253750, 6500, 33750],
    a: [-17500, 8000, 30000],
    b: [-17500, 6500, -30000],
    rise: -1500,
  },
] as const;

function assay(a: Vec3, b: Vec3) {
  const { frame, owner, cell } = page;
  const stock = buildPlanarRoadDeck({ frame, fromMm: a, toMm: b, ...profile });
  // Only certified opaque sheets belong here. Normals, slot labels and a
  // material's claim to be opaque are not this geometric verifier's input.
  return { frame, owner, cell, basis, opaque: stock.geometry, native: stock.collision };
}

it.each(spans)(
  "allows exact four-sided limits and signed slope $rise on two different triangulations",
  (span) => {
    const layer = assay(span.a, span.b);
    const before = structuredClone(layer);
    const demand = { ...profile, ...span };
    expect(inspectRoadPageFit(page, demand, layer)).toEqual({
      kind: "FitsGeometry",
      runMm: 60000,
      riseMm: span.rise,
    });
    expect(
      inspectRoadPageFit(page, { ...demand, gradePermille: Math.abs(span.rise) / 60 - 1 }, layer),
    ).toMatchObject({ kind: "Rejected", reason: "Grade" });
    expect(layer).toEqual(before);
  },
);

const testSpan = spans[0],
  demand = { ...profile, ...testSpan };
const layer = assay(testSpan.a, testSpan.b);
it("does not use a 100 m stock verification as evidence of a 60 m page", () => {
  const a: Vec3 = [-50000, 2500, 0],
    b: Vec3 = [50000, 7500, 0];
  const wide = assay(a, b);
  expect(
    verifyPlanarRoadRamp({ frame: wide.frame, geometry: wide.opaque, collision: wide.native }, [], {
      frame: page.frame,
      fromMm: a,
      toMm: b,
      ...profile,
      headroomMm: 4000,
    }),
  ).toMatchObject({ kind: "Verified", runMm: 100000 });
  expect(
    inspectRoadPageFit(
      page,
      { ...profile, fromMm: [-286250, 2500, 63750], toMm: [-186250, 7500, 63750] },
      wide,
    ),
  ).toMatchObject({ kind: "Rejected", reason: "OutsidePage" });
});

it.each(["opaque", "native"] as const)(
  "detects a one-ULP %s intrusion before any world-space addition",
  (stream) => {
    const source = layer[stream],
      positions = source.positions.slice();
    const i = positions.findIndex((value, index) => index % 3 === 0 && value === -30);
    expect(i).toBeGreaterThanOrEqual(0);
    positions[i] = -30 - 2 ** -19;
    expect(positions[i]).toBeLessThan(-30);
    expect(
      inspectRoadPageFit(page, demand, { ...layer, [stream]: { ...source, positions } }),
    ).toMatchObject({ kind: "Rejected", reason: "OutsidePage", stream });
  },
);

it("requires the independently expected owner, cell and exact basis, with no inferred phase", () => {
  for (const foreign of [
    { ...layer, owner: parseDurableId("harbour:adjacent", "") },
    { ...layer, frame: parseDurableId("harbour:foreign", "") },
    { ...layer, cell: [-2, 2] as const },
    { ...layer, basis: { ...basis, origin: [-236.125, 63.75] as const } },
    { ...layer, basis: { ...basis, shift: [0, 0.125] as const } },
  ])
    expect(inspectRoadPageFit(page, demand, foreign)).toMatchObject({
      kind: "Rejected",
      reason: "Basis",
    });
  // This is also a valid origin for the SAME page under integral-metre
  // feeder cooking. Without both displaced native transforms, abstain.
  expect(
    inspectRoadPageFit(page, demand, {
      ...layer,
      basis: { origin: [-236, 64], shift: [-0.25, -0.25] },
    }),
  ).toMatchObject({ kind: "Unknown", reason: "Phase" });
});

it("does not turn absent or partial observations into an empty, authorized sheet", () => {
  expect(inspectRoadPageFit(undefined, demand, layer)).toEqual({
    kind: "Unknown",
    reason: "Incomplete",
  });
  for (const partial of [
    { ...layer, opaque: undefined },
    { ...layer, native: undefined },
  ])
    expect(inspectRoadPageFit(page, demand, partial)).toEqual({
      kind: "Unknown",
      reason: "Incomplete",
    });
  expect(inspectRoadPageFit({ ...page, cellSize: 4.3 }, demand, layer)).toMatchObject({
    kind: "Unknown",
    reason: "Phase",
  });
  const excessive = { ...layer.native, indices: new Uint16Array(4097 * 3) };
  expect(inspectRoadPageFit(page, demand, { ...layer, native: excessive })).toMatchObject({
    kind: "Unknown",
    reason: "BudgetExceeded",
  });
});

// Lose half an end face but preserve all vertices, upper triangles and the
// number of submitted indices. The two nominal end rims still look correct.
function damagedEnd(mesh: RouteMesh): RouteMesh {
  const indices = mesh.indices.slice();
  const ends: number[] = [];
  for (let i = 0; i < indices.length; i += 3)
    if ([0, 1, 2].every((k) => mesh.positions[3 * Number(indices[i + k])] === 30)) ends.push(i);
  const [a, b] = ends;
  if (a === undefined || b === undefined) throw Error("Expected two physical end triangles");
  indices.copyWithin(a, b, b + 3);
  return { positions: mesh.positions, indices };
}

it.each(["opaque", "native"] as const)(
  "tests the whole indexed %s rim, not just its corners",
  (stream) => {
    const faulty = { ...layer, [stream]: damagedEnd(layer[stream]) };
    expect(inspectRoadPageFit(page, demand, faulty)).toMatchObject({
      kind: "Rejected",
      reason: "Section",
      stream,
    });
  },
);

it("rejects a shared but wrong 125 mm elevation and a locally folded native top", () => {
  expect(
    inspectRoadPageFit(page, { ...demand, toMm: [-206250, 6625, 91875] }, layer),
  ).toMatchObject({ kind: "Rejected", reason: "Section" });
  // Bend only the interior: joining the two half spans retains perfectly
  // matched exterior end rims. A planar verifier may not average their grade.
  const crest: Vec3 = [0, 5375, 28125];
  const left = assay(testSpan.a, crest).native,
    right = assay(crest, testSpan.b).native;
  const native = {
    positions: Float32Array.from([...left.positions, ...right.positions]),
    indices: Uint16Array.from([
      ...left.indices,
      ...right.indices.map((i) => i + left.positions.length / 3),
    ]),
  };
  expect(inspectRoadPageFit(page, demand, { ...layer, native })).toMatchObject({
    kind: "Rejected",
    reason: "Section",
    stream: "native",
  });
});

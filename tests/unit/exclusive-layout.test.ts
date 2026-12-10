import fc from "fast-check";
import { expect, it, vi } from "vitest";
import { parseDurableId, parseLocalId } from "@scenurgy/contracts";
import { verifyExclusiveLayout } from "@scenurgy/generation";
import type { AreaPlacement, ExclusiveLayoutScope, PlanarBounds } from "@scenurgy/generation";

const frame = parseDurableId("building:floor", "");
const east = parseLocalId("east", "");
const north = parseLocalId("north", "");
const south = parseLocalId("south", "");

it("proves an impossible area sum independently of the proposed packing", () => {
  const scope: ExclusiveLayoutScope = {
    frame,
    usable: { min: [-5, -2], max: [5, 2] },
    requires: [
      { id: east, minSquareMillimetres: 20_000_000 },
      { id: north, minSquareMillimetres: 12_000_000 },
      { id: south, minSquareMillimetres: 10_000_000 },
    ],
  };
  // Disjoint rooms can never consume more area than the enclosing 40 m².
  // The bound does not depend on which arrangement the planner attempted.
  expect(verifyExclusiveLayout(scope, { frame, placements: [] })).toEqual({
    kind: "Unsatisfiable",
    reason: "AreaCapacity",
    available: "40000000",
    required: "42000000",
  });
  const wide = {
    ...scope,
    usable: { min: [-9_007_199_254_740, 0], max: [9_007_199_254_740, 0.001] } as const,
    requires: [
      { id: east, minSquareMillimetres: Number.MAX_SAFE_INTEGER },
      { id: north, minSquareMillimetres: Number.MAX_SAFE_INTEGER },
    ],
  };
  // Each endpoint fits a signed safe tick, but their span and the sum of
  // both minima exceed safe integers. The proof must still be exact.
  expect(verifyExclusiveLayout(wide, { frame, placements: [] })).toEqual({
    kind: "Unsatisfiable",
    reason: "AreaCapacity",
    available: "18014398509480000",
    required: "18014398509481982",
  });
});

it("checks and detaches a concrete 42 m² layout with shared boundaries", () => {
  const scope: ExclusiveLayoutScope = {
    frame,
    usable: { min: [-5, 0], max: [2, 6] },
    requires: [
      { id: east, minSquareMillimetres: 20_000_000 },
      { id: north, minSquareMillimetres: 12_000_000 },
      { id: south, minSquareMillimetres: 10_000_000 },
    ],
  };
  const eastMin: [number, number] = [-3, 0];
  const placements: readonly AreaPlacement[] = [
    { id: south, bounds: { min: [-3, 4], max: [2, 6] } },
    { id: east, bounds: { min: eastMin, max: [2, 4] } },
    { id: north, bounds: { min: [-5, 0], max: [-3, 6] } },
  ];
  const finish = vi.fn();
  const verified = verifyExclusiveLayout(
    scope,
    { frame, placements },
    { observe: () => ({ finish }) },
  );
  expect(verified).toMatchObject({
    kind: "Witnessed",
    layout: { placements: [{ id: east }, { id: north }, { id: south }] },
  });
  expect(finish).toHaveBeenCalledWith("ok", "Witnessed", {
    "scenurgy.layout.allocations": 3,
    "scenurgy.layout.pair_visits": 1,
  });
  expect(verifyExclusiveLayout(scope, { frame, placements: [...placements].reverse() })).toEqual(
    verified,
  );
  // Advance the shared boundary into the east room by one tick. All rooms
  // still meet their minima, but the claimed disjoint construction is false.
  const overlap = placements.map<AreaPlacement>((item) =>
    item.id === north ? { ...item, bounds: { ...item.bounds, max: [-2.999, 6] } } : item,
  );
  expect(verifyExclusiveLayout(scope, { frame, placements: overlap })).toMatchObject({
    kind: "RejectedCandidate",
    reason: "Overlap",
    first: north,
    second: east,
  });
  expect(verifyExclusiveLayout(scope, { frame, placements }, { maxPairVisits: 0 })).toMatchObject({
    kind: "BudgetExceeded",
    reason: "PairVisits",
  });
  eastMin[0] = -2;
  expect(verified).toMatchObject({
    kind: "Witnessed",
    layout: { placements: [{ bounds: { min: [-3, 0] } }, {}, {}] },
  });
  expect(verifyExclusiveLayout(scope, { frame, placements })).toMatchObject({
    kind: "RejectedCandidate",
    reason: "InsufficientArea",
    id: east,
  });
});

it("classifies invalid declarations, wrong frames and incomplete or off-grid constructions", () => {
  const scope: ExclusiveLayoutScope = {
    frame,
    usable: { min: [0, 0], max: [3, 3] },
    requires: [{ id: east, minSquareMillimetres: 1_000_000 }],
  };
  const full = { frame, placements: [{ id: east, bounds: { min: [0, 0], max: [1, 1] } }] } as const;
  expect(
    verifyExclusiveLayout(scope, { ...full, frame: parseDurableId("other:plane", "") }),
  ).toMatchObject({ reason: "FrameMismatch" });
  expect(verifyExclusiveLayout(scope, { frame, placements: [] })).toMatchObject({
    reason: "MissingPlacement",
  });
  expect(
    verifyExclusiveLayout(scope, { frame, placements: [...full.placements, ...full.placements] }),
  ).toMatchObject({ reason: "UnexpectedPlacement" });
  expect(
    verifyExclusiveLayout({ ...scope, requires: [...scope.requires, ...scope.requires] }, full),
  ).toMatchObject({ reason: "DuplicateRequirement" });
  expect(
    verifyExclusiveLayout({ ...scope, requires: [{ id: east, minSquareMillimetres: -1 }] }, full),
  ).toMatchObject({ reason: "InvalidMinimum" });
  expect(verifyExclusiveLayout(scope, full, { maxAllocations: 0 })).toMatchObject({
    reason: "Allocations",
  });
  expect(
    verifyExclusiveLayout(scope, {
      frame,
      placements: [{ id: east, bounds: { min: [-1, 0], max: [1, 1] } }],
    }),
  ).toMatchObject({ reason: "Outside" });
  expect(
    verifyExclusiveLayout(scope, {
      frame,
      placements: [{ id: east, bounds: { min: [0.0001, 0], max: [2, 2] } }],
    }),
  ).toMatchObject({ reason: "InvalidBounds" });
});

it("agrees with an independent finite cell-occupancy oracle on small aligned rectangles", () => {
  const extent = fc.integer({ min: -3, max: 2 });
  const place = fc.tuple(
    extent,
    extent,
    fc.integer({ min: 1, max: 3 }),
    fc.integer({ min: 1, max: 3 }),
  );
  fc.assert(
    fc.property(fc.array(place, { maxLength: 10 }), (rectangles) => {
      const cells = new Set<string>();
      const placements = rectangles.map(([x, z, width, depth], index) => {
        // This oracle enumerates whole one-metre squares instead of repeating
        // the production interval comparisons or sweep ordering.
        for (let i = x; i < x + width; i++) {
          for (let j = z; j < z + depth; j++) {
            cells.add(`${String(i)}/${String(j)}`);
          }
        }
        const bounds: PlanarBounds = { min: [x, z], max: [x + width, z + depth] };
        return { id: parseLocalId(`r${String(index)}`, ""), bounds };
      });
      const scope: ExclusiveLayoutScope = {
        frame,
        usable: { min: [-3, -3], max: [5, 5] },
        requires: placements.map(({ id }) => ({ id, minSquareMillimetres: 1_000_000 })),
      };
      const allocatedCells = rectangles.reduce((total, [, , width, depth]) => total + width * depth, 0);
      expect(verifyExclusiveLayout(scope, { frame, placements }).kind).toBe(
        allocatedCells > cells.size ? "RejectedCandidate" : "Witnessed",
      );
    }),
    { seed: 912, numRuns: 150 },
  );
});

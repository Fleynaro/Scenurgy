import { describe, expect, it } from "vitest";
import {
  ContractFault,
  parseLocalId,
  type BoundedGraph,
  type SparseField,
  type Vec2,
} from "@scenurgy/contracts";
import {
  above,
  below,
  cellCoverage,
  cellDistances,
  clearance,
  connected,
  coverage,
  distance,
  faces,
  fieldFootprint,
  gridComponents,
  inside,
  latticePath,
  near,
  overlaps,
  propagateBounds,
  searchPlacements,
  type PlacementSearch,
  SpatialBudget,
} from "@scenurgy/spatial-solver";

const metres = { metric: "euclidean", unit: "m" } as const;
const steps = { metric: "manhattan", unit: "cell" } as const;
const point = (x: number, z: number) => ({ kind: "point", position: [x, z] }) as const;
const region = (...vertices: Vec2[]) => ({ kind: "region", vertices }) as const;
const line = (...vertices: Vec2[]) => ({ kind: "path", vertices }) as const;
const rect = (x: number, z: number, w: number, d: number) =>
  ({ min: [x, z], max: [x + w, z + d] }) as const;
const allowance = (limit = 1_000_000) => new SpatialBudget(limit);

describe("same-frame geometry, independent of the owners of both shapes", () => {
  it("measures the closest segment or footprint point in a declared norm", () => {
    const channel = line([0, 0], [4, 4], [8, 4]);
    const source = point(0, 4);
    const planar = distance(channel, source, metres);
    expect(planar.value).toBeCloseTo(Math.sqrt(8), 12);
    expect(planar).toMatchObject(metres);
    expect(distance(source, channel, steps)).toEqual({ ...steps, value: 4 });
    expect(distance(point(3, 0), line([0, 0], [10, 5]), steps).value).toBe(1.5);
    expect(distance(point(-2, -1), channel, metres).value).toBeCloseTo(Math.sqrt(5));
    expect(distance(line([2, 0], [2, 8]), channel, metres).value).toBe(0);
    expect(distance(line([6, 4], [10, 4]), channel, metres).value).toBe(0);
    const stock = rect(6, 5, 8, 1);
    const gap = distance(stock, channel, metres);
    expect(gap.value).toBe(1);
    expect(near(gap, 1)).toBe(true);
    expect(clearance(gap, 1)).toBe(true);
    expect(near(gap, 1 - Number.EPSILON)).toBe(false);
    expect(clearance(gap, 1 + Number.EPSILON)).toBe(false);
    expect(near(gap, 1 - Number.EPSILON, Number.EPSILON)).toBe(true);
    expect(distance(point(8, 5.5), stock, metres).value).toBe(0);
    expect(inside(point(8, 5.5), stock)).toBe(true);
    expect(distance(point(4, 3), rect(0, 0, 1, 1), steps).value).toBe(5);
  });

  it("splits a chord spanning a concavity even when all four corners lie inside", () => {
    const land = region([0, 0], [6, 0], [6, 6], [4, 6], [4, 2], [2, 2], [2, 6], [0, 6]);
    const chord = rect(1, 3, 4, 2);
    for (const x of [1, 5]) for (const z of [3, 5]) expect(inside(point(x, z), land)).toBe(true);
    expect(inside(chord, land)).toBe(false);
    expect(overlaps(chord, land)).toBe(true);
    expect(inside(line([1, 3], [5, 3]), land)).toBe(false);
    expect(inside(line([1, 2], [5, 2]), land)).toBe(true);
    expect(inside(rect(0, 2, 2, 4), land)).toBe(true);
    expect(overlaps(rect(2, 2, 2, 4), land)).toBe(false);
    expect(distance(rect(2.5, 4, 1, 1), land, metres).value).toBe(0.5);
    expect(distance(point(1, 1), land, steps).value).toBe(0);
    expect(inside(land, region(...[...land.vertices].reverse()))).toBe(true);
    expect(overlaps(land, region(...[...land.vertices].reverse()))).toBe(true);
    // Adjacent binary64 endpoints have no representable interior midpoint.
    const hairline = region(
      [0, 0],
      [2, 0],
      [2, 2],
      [1 + Number.EPSILON, 2],
      [1 + Number.EPSILON, 1],
      [1, 1],
      [1, 2],
      [0, 2],
    );
    expect(inside(line([0.25, 1.25], [1.75, 1.25]), hairline)).toBe(false);
    expect(inside(line([0.25, 1], [1.75, 1]), hairline)).toBe(true);
  });

  it("agrees with the interval oracle across 128 changes of scale, handedness and offsets", () => {
    for (let k = 0; k < 128; k++) {
      const sign = k % 2 ? -1 : 1,
        pitch = 2 ** ((k % 6) - 3);
      const x = (k % 9) - 6,
        z = (k % 13) - 7;
      const p = (u: number, v: number): Vec2 => [x + sign * pitch * u, z + pitch * v];
      const polygon = region(p(0, 0), p(4, 0), p(4, 3), p(0, 3));
      const a = (k % 11) - 4,
        b = ((k * 3) % 9) - 3,
        w = 1 + (k % 3),
        h = 1 + (k % 2);
      const target = rect(p(sign > 0 ? a : a + w, b)[0], p(a, b)[1], w * pitch, h * pitch);
      const dx = Math.max(0, a - 4, -a - w),
        dz = Math.max(0, b - 3, -b - h);
      const touched = a < 4 && a + w > 0 && b < 3 && b + h > 0;
      expect(overlaps(target, polygon)).toBe(touched);
      expect(overlaps(polygon, target)).toBe(touched);
      expect(inside(target, polygon)).toBe(a >= 0 && a + w <= 4 && b >= 0 && b + h <= 3);
      expect(distance(target, polygon, metres).value).toBeCloseTo(
        pitch * Math.sqrt(dx * dx + dz * dz),
        12,
      );
      expect(distance(polygon, target, steps).value).toBe(pitch * (dx + dz));
    }
  });

  it("separates volume gaps from footprint overlap and signed facing from collinearity", () => {
    const pad = { kind: "volume", min: [-4, -1, -4], max: [2, 0, 2] } as const;
    const upper = { kind: "volume", min: [-1, 2, -1], max: [1, 4, 1] } as const;
    expect(above(upper, pad, 2)).toBe(true);
    expect(below(pad, upper, 2)).toBe(true);
    expect(above(pad, upper, 0)).toBe(false);
    expect(overlaps(pad, upper)).toBe(false);
    expect(overlaps(upper, upper)).toBe(true);
    expect(inside({ kind: "point", position: [0, 2, 1] }, upper)).toBe(true);
    expect(distance(pad, upper, metres).value).toBe(2);
    expect(distance(pad, { kind: "point", position: [5, 4, 2] }, metres).value).toBe(5);
    expect(distance(pad, { kind: "point", position: [5, 4, 2] }, steps).value).toBe(7);
    expect(faces([0, -3], [0, -1], 0)).toBe(true);
    expect(faces([0, -1], [0, 1], 0)).toBe(false);
    expect(faces([1, 0], [1, 1], Math.PI / 4)).toBe(true);
    expect(faces([1, 0], [1, -1], Math.PI / 4 - 0.01)).toBe(false);
    expect(() => faces([0, 0], [0, 1], 0)).toThrow(RangeError);
    expect(() => distance(pad, point(0, 0), metres)).toThrow(ContractFault);
    expect(() =>
      distance({ ...pad, frame: "deck-A" }, { ...pad, frame: "deck-B" }, metres),
    ).toThrow(ContractFault);
    expect(() => inside({ ...pad, frame: "deck-A" }, pad)).toThrow(ContractFault);
    expect(() => overlaps(rect(0, 0, -1, 1), rect(0, 0, 1, 1))).toThrow(RangeError);
    expect(() => inside(point(0, 1), line([0, 0], [0, 2]))).toThrow(ContractFault);
    expect(() => overlaps(point(0, 1), rect(0, 0, 2, 2))).toThrow(ContractFault);
    expect(() => distance(point(0, NaN), pad, metres)).toThrow(RangeError);
    expect(() => near(distance(upper, pad, metres), -1)).toThrow(RangeError);
    expect(() => clearance(distance(upper, pad, metres), 0, Infinity)).toThrow(RangeError);
  });

  it("stops exact work before the edge product or local quota can be exceeded", () => {
    const path = line(...Array.from({ length: 257 }, (_, i): Vec2 => [i, Math.sin(i)]));
    expect(() => distance(path, path, metres)).toThrow("Exact edge budget exhausted");
    expect(() => distance(path, point(4, 5), metres, allowance(2))).toThrow(
      "Spatial probe allowance exhausted",
    );
    expect(() => distance(line([0, 0], [0, 0]), point(0, 0), metres)).toThrow(RangeError);
    expect(() => inside(region([0, 0], [1, 1], [2, 2]), rect(0, 0, 2, 2))).toThrow(RangeError);
  });
});

describe("observed fields, survey cells and connectivity", () => {
  it("retains missing samples, exact decimal faces and value units", () => {
    const paint: SparseField = {
      kind: "field",
      channel: "test:height",
      unit: "m",
      cellSize: 0.1,
      origin: [-0.3, 0],
      interpolation: "cellConstant",
      bounds: [0, 0, 4, 1],
      samples: [
        [0, 0, 2],
        [1, 0, -3],
        [2, 0, 5],
      ],
    };
    const area = fieldFootprint(region([-0.3, 0], [0, 0], [0, 0.1], [-0.3, 0.1]));
    if (!area) throw Error("Rectangle rejected");
    expect(distance(area, point(0.5, 0), metres).value).toBe(0.5);
    expect(coverage(paint, area)).toEqual({
      kind: "Complete",
      cells: 3,
      channel: paint.channel,
      unit: "m",
      min: -3,
      max: 5,
    });
    expect(coverage(paint, area, { maxCells: 2 })).toEqual({ kind: "BudgetExceeded" });
    expect(coverage(paint, { kind: "point", position: [0, 0] })).toEqual({
      kind: "Unknown",
      reason: "MissingSample",
    });
    expect(fieldFootprint(region([0, 0], [1, 0], [1, 1], [0.5, 0.9]))).toBeUndefined();
  });

  it("matches exhaustive nearest pairs for 144 rectangular, single-row and single-column grids", () => {
    for (let k = 0; k < 144; k++) {
      const grid = { width: 1 + (k % 16), height: 1 + Math.floor(k / 16) };
      const n = grid.width * grid.height;
      const addresses = Array.from({ length: n }, (_, i) => i);
      const seeds = addresses.filter((i) => (i * 7 + k) % 11 === 0 || i === k % n);
      const work = allowance(2 * n + seeds.length + n);
      const map = cellDistances(grid, seeds, work);
      const oracle = addresses.map((i) =>
        Math.min(
          ...seeds.map(
            (j) =>
              Math.abs((i % grid.width) - (j % grid.width)) +
              Math.abs(Math.floor(i / grid.width) - Math.floor(j / grid.width)),
          ),
        ),
      );
      expect([...map]).toEqual(oracle);
      expect(cellCoverage(map, addresses, work)).toEqual({
        ...steps,
        value: 0,
        max: Math.max(...oracle),
      });
      expect(near(cellCoverage(map, [n - 1], allowance()), 0)).toBe(seeds.includes(n - 1));
      expect(cellCoverage(map, seeds, allowance()).max).toBe(0);
      expect(() => {
        work.spend(1);
      }).toThrow("Spatial probe allowance exhausted");
    }
    expect(() => cellDistances({ width: 300, height: 300 }, [0], allowance())).toThrow(
      ContractFault,
    );
    expect(() => cellDistances({ width: 1, height: 1 }, [], allowance())).toThrow(RangeError);
    expect(() => cellCoverage(new Uint16Array([1]), [1], allowance())).toThrow(RangeError);
  });

  it("restores deterministic grid paths under 120 obstacle patterns and reversed enumeration", () => {
    // Independent unweighted flood fill. Compare reachability and exact shortest length,
    // never the heap's tie-break order, then force the heap to use both enumeration orders.
    for (let k = 0; k < 120; k++) {
      const width = 2 + (k % 7),
        height = 3 + (k % 5),
        count = width * height;
      const allowed = Array.from(
        { length: count },
        (_, i) => i === 0 || i === count - 1 || (i * 19 + k * 23) % 13 >= 3,
      );
      const next = (index: number) => {
        const x = index % width,
          y = Math.floor(index / width);
        return [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ].flatMap(([a = 0, b = 0]) =>
          a >= 0 && b >= 0 && a < width && b < height && allowed[b * width + a]
            ? [b * width + a]
            : [],
        );
      };
      const stepsFrom = new Map([[0, 0]]);
      for (const [i, length] of stepsFrom)
        for (const j of next(i)) if (!stepsFrom.has(j)) stepsFrom.set(j, length + 1);
      const run = (reverse: boolean) =>
        latticePath(
          { width, height },
          [0, 0],
          (i) => i === count - 1,
          (i, visit) => {
            const neighbours = next(i);
            for (const j of reverse ? neighbours.reverse() : neighbours) visit(j, 1);
          },
          allowance(count + 2),
        );
      const proposal = run(false),
        length = stepsFrom.get(count - 1);
      expect(run(true)).toEqual(proposal);
      expect(proposal?.length).toBe(length === undefined ? undefined : length + 1);
      if (proposal) {
        let previous = 0;
        for (const cell of proposal.slice(1)) {
          expect(allowed[cell]).toBe(true);
          expect(
            Math.abs((cell % width) - (previous % width)) +
              Math.abs(Math.floor(cell / width) - Math.floor(previous / width)),
          ).toBe(1);
          previous = cell;
        }
        expect(previous).toBe(count - 1);
      }
    }
  });

  it("bounds expanded routes and shares failed work without refund", () => {
    const work = allowance(3);
    const grid = { width: 5, height: 1 };
    expect(() =>
      latticePath(
        grid,
        [0],
        (i) => i === 4,
        (_, visit) => {
          visit(4, 1);
        },
        work,
      ),
    ).toThrow(work.exhausted);
    expect(work.used).toBe(3);
    expect(() => {
      work.spend(-1);
    }).toThrow(RangeError);
    expect(() => new SpatialBudget(-1)).toThrow(RangeError);
    const cancelled = new SpatialBudget(10, AbortSignal.abort(Error("Stop survey")));
    expect(() => {
      cancelled.spend(1);
    }).toThrow("Stop survey");
    expect(() =>
      latticePath(
        { width: 40000, height: 1 },
        [0],
        (i) => i === 1,
        (i, visit) => {
          visit(i === 0 ? 39999 : 1, 1);
        },
        allowance(),
      ),
    ).toThrow(ContractFault);
    expect(() =>
      latticePath(
        grid,
        [5],
        () => false,
        () => {},
        allowance(),
      ),
    ).toThrow(RangeError);
    expect(() => gridComponents(grid, [true], allowance())).toThrow(RangeError);
  });

  it("keeps blocked cells, directed edges and Dijkstra travel separate from geographic proximity", () => {
    const grid = { width: 3, height: 2 };
    const components = gridComponents(grid, [true, false, true, true, false, true], allowance());
    expect([...components]).toEqual([1, 0, 2, 1, 0, 2]);
    const a = parseLocalId("start", ""),
      b = parseLocalId("end", ""),
      c = parseLocalId("mid", "");
    const graph: BoundedGraph = {
      kind: "graph",
      nodes: [c, b, a],
      directed: true,
      edges: [
        { id: a, from: a, to: c },
        { id: b, from: c, to: b },
      ],
    };
    expect(connected(graph, a, b, allowance())).toBe(true);
    expect(connected(graph, b, a, allowance())).toBe(false);
    expect(connected({ ...graph, directed: false }, b, a, allowance())).toBe(true);
    expect(() => connected(graph, b, parseLocalId("missing", ""), allowance())).toThrow(RangeError);
    const route = latticePath(
      grid,
      [0],
      (i) => i === 2,
      (i, visit) => {
        if (i === 0) {
          visit(2, 20);
          visit(3, 1);
        }
        if (i === 3) visit(5, 2);
        if (i === 5) visit(2, 1);
      },
      allowance(),
    );
    expect(route).toEqual([0, 3, 4, 5, 2]);
    expect(
      latticePath(
        grid,
        [0],
        (i) => i === 2,
        () => {},
        allowance(),
      ),
    ).toBeUndefined();
    expect(() =>
      latticePath(
        grid,
        [0],
        (i) => i === 2,
        (_, visit) => {
          visit(4, 1);
        },
        allowance(),
      ),
    ).toThrow(RangeError);
    expect(() =>
      latticePath(
        grid,
        [0],
        (i) => i === 2,
        (_, visit) => {
          visit(1, 0);
        },
        allowance(),
      ),
    ).toThrow(RangeError);
  });
});

describe("bounded domain propagation and reversible specialist search", () => {
  it("tightens both ends of a chain and rejects a positive cycle before a leaf", () => {
    const left = { lo: 2, hi: 9 },
      middle = { lo: 0, hi: 10 },
      right = { lo: -2, hi: 11 };
    const bounds = [
      { source: middle, target: right, step: 3 },
      { source: left, target: middle, step: 1 },
    ];
    expect(propagateBounds(bounds, 0, allowance())).toBe(true);
    expect([left, middle, right]).toEqual([
      { lo: 2, hi: 7 },
      { lo: 3, hi: 8 },
      { lo: 6, hi: 11 },
    ]);
    expect(
      propagateBounds([...bounds, { source: right, target: left, step: -3 }], 0, allowance()),
    ).toBe(false);
    expect(() => propagateBounds(bounds, 0, allowance(1))).toThrow(
      "Spatial probe allowance exhausted",
    );
    expect(() => propagateBounds(bounds, -1, allowance())).toThrow(RangeError);
  });

  it("rolls back rejection, success, thrown checks, cancellation and budget stops without over-pulling", () => {
    const stack: number[] = [];
    let pulls = 0;
    const search: PlacementSearch<number, number, readonly number[]> = {
      count: 2,
      limit: 4,
      select: (i) => i,
      *candidates(index) {
        for (const val of index === 0 ? [2, 3] : [5]) {
          pulls++;
          yield val;
        }
      },
      reserve(index, value) {
        expect(stack.length).toBe(index);
        stack.push(value);
        return () => {
          expect(stack.pop()).toBe(value);
        };
      },
      finish: () => (stack[0] === 3 ? [...stack] : undefined),
    };
    expect(searchPlacements(search)).toEqual({
      kind: "Proposed",
      value: [3, 5],
      attempts: 4,
      backtracks: 2,
    });
    expect(stack).toEqual([]);
    pulls = 0;
    expect(searchPlacements({ ...search, limit: 2 })).toEqual({
      kind: "Unknown",
      reason: "BudgetExceeded",
      attempts: 2,
      backtracks: 2,
    });
    expect(pulls).toBe(2);
    expect(stack).toEqual([]);
    expect(searchPlacements({ ...search, candidates: () => [undefined] })).toMatchObject({
      kind: "Unknown",
      reason: "SearchExhausted",
    });
    expect(searchPlacements({ ...search, depleted: () => true })).toMatchObject({
      kind: "Unknown",
      reason: "BudgetExceeded",
      attempts: 0,
    });
    expect(searchPlacements({ ...search, count: 300, limit: 300 })).toMatchObject({
      kind: "Unknown",
      reason: "BudgetExceeded",
      attempts: 0,
    });
    expect(() => searchPlacements({ ...search, limit: -1 })).toThrow(RangeError);
    expect(() =>
      searchPlacements({
        ...search,
        finish: () => {
          throw Error("Leaf rejected");
        },
      }),
    ).toThrow("Leaf rejected");
    const controller = new AbortController();
    expect(() =>
      searchPlacements({
        ...search,
        signal: controller.signal,
        reserve(i, v) {
          controller.abort(new Error("Aborted attempt"));
          return search.reserve(i, v);
        },
      }),
    ).toThrow("Aborted attempt");
    expect(stack).toEqual([]);
  });
});

import { expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import { traceVoidBoundary, voidBoundaryVersion, voidWindowLimits } from "@scenurgy/nature-pack";
import type { VoidWindow, VoidContour } from "@scenurgy/nature-pack";

/** @param source - One complete bounded field. @param cap - Actual output limit.
 * @returns Transfer-ready mesh, not a declaration of navigability. */
function contour(source: VoidWindow, cap: number) {
  const result = traceVoidBoundary(source, { maxFaces: cap });
  if (result.kind !== "Built") throw Error("No contour: " + result.kind);
  expect(result.version).toBe(voidBoundaryVersion);
  expect(result.samples).toBe(source.cells.reduce((n, v) => n * (v + 3), 1));
  return result.contour;
}

/** @param a - First position. @param b - Second. @param c - Third.
 * @returns Oriented double-area vector reconstructed from actual bytes. */
function normal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2];
  const u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  return [y * w - z * v, z * u - x * w, x * v - y * u];
}
/** @param b - Exact packed triples. @param i - Vertex ordinal.
 * @returns Metres or unit vector, never a welded approximation. */
function point(b: Float32Array, i: number): Vec3 {
  return [Number(b[3 * i]), Number(b[3 * i + 1]), Number(b[3 * i + 2])];
}

/** @param g - Actual producer output. @param source - Frame and grid.
 * @returns Directed, normal-bearing edges left on the six outer planes.
 * A hole, double side, zero face or coincident but unwelded vertex is a
 * failure even when the field has no declared target topology. */
function rim(g: VoidContour, source: VoidWindow) {
  const { positions: p, indices: t, normals: n } = g;
  const distinct = new Set<string>(),
    used = new Set<number>(),
    edges = new Map<number, number>();
  if (n.length !== p.length || p.length % 3 || t.length % 3) throw Error("Bad length");
  for (const view of [p, n, t])
    if (view.byteOffset || view.byteLength !== view.buffer.byteLength)
      throw Error("Uncharged storage");
  for (let i = 0; i < p.length / 3; i++) {
    const v = point(p, i),
      length = Math.hypot(...point(n, i));
    if (!v.every(Number.isFinite) || !(Math.abs(length - 1) < 1e-6) || distinct.has(v.join("/")))
      throw Error("Invalid or duplicate crossing");
    distinct.add(v.join("/"));
  }
  for (let i = 0; i < t.length; i += 3) {
    const a = Number(t[i]),
      b = Number(t[i + 1]),
      c = Number(t[i + 2]);
    const n = normal(point(p, a), point(p, b), point(p, c));
    if (!(Math.hypot(...n) > 1e-9)) throw Error("Degenerate face");
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      used.add(u);
      const key = u * 65536 + v,
        opposite = v * 65536 + u;
      if (edges.has(key)) throw Error("Duplicated direction");
      if (edges.has(opposite)) {
        edges.set(opposite, 0);
        edges.set(key, 0);
      } else edges.set(key, 1);
    }
  }
  if (used.size !== distinct.size) throw Error("Unreferenced vertex");
  const boundary: string[] = [];
  const endpoint = (u: number) => [...point(p, u), ...point(n, u)].join("/");
  for (const [key, present] of edges)
    if (present) {
      const u = Math.floor(key / 65536),
        v = key % 65536,
        a = point(p, u),
        b = point(p, v);
      const axis = ([0, 1, 2] as const).find(
        (i) =>
          a[i] === b[i] &&
          (a[i] === source.origin[i] ||
            a[i] === source.origin[i] + source.cells[i] * source.spacing[i]),
      );
      if (axis === undefined) throw Error("Open inner edge");
      boundary.push([axis, a[axis], endpoint(u), endpoint(v)].join(":"));
    }
  return boundary.sort();
}

it("welds all 256 corner classifications at the signed frame limit, including exact ties", () => {
  const counts = new Set<number>();
  for (let mask = 0; mask < 256; mask++) {
    const field: VoidWindow = {
      origin: [-128, 127.75, -0.375],
      spacing: [0.125, 0.25, 0.375],
      cells: [1, 1, 1],
      sample: (x, y, z) => {
        // Clamp outside the cell: no hidden new surface in the halo.
        const corner = Number(x > -128) + 2 * Number(y > 127.75) + 4 * Number(z > -0.375);
        return mask & (1 << corner) ? -1 - corner : 0;
      },
    };
    const out = contour(field, 12);
    const edges = rim(out, field);
    counts.add(out.indices.length / 3);
    expect(edges.length > 0).toBe(mask !== 0 && mask !== 255);
  }
  expect(counts.has(12)).toBe(true);
});

const cavity: VoidWindow = {
  origin: [-4, -4, -4],
  spacing: [0.5, 0.5, 0.5],
  cells: [16, 16, 16],
  sample: (x, y, z) => Math.hypot(x - 0.17, y + 0.19, z - 0.21) - 2.375,
};

it("points into a real spherical void, and meets a second crop with the exact edge and normal stream", () => {
  const whole = contour(cavity, 4000);
  expect(rim(whole, cavity)).toEqual([]);
  expect(whole.positions.length).toBeGreaterThan(400);
  for (let i = 0; i < whole.positions.length / 3; i++) {
    const p = point(whole.positions, i),
      n = point(whole.normals, i);
    const x = 0.17 - p[0],
      y = -0.19 - p[1],
      z = 0.21 - p[2];
    if (Math.abs(Math.hypot(x, y, z) - 2.375) > 0.045 || n[0] * x + n[1] * y + n[2] * z < 2.32)
      throw Error("Incorrect halo gradient");
  }
  for (let i = 0; i < whole.indices.length; i += 3) {
    const corner = (k: number) => point(whole.positions, Number(whole.indices[i + k]));
    const a = corner(0),
      v = normal(a, corner(1), corner(2));
    if (!(v[0] * (0.17 - a[0]) + v[1] * (-0.19 - a[1]) + v[2] * (0.21 - a[2]) > 0))
      throw Error("Outward facing void");
  }
  for (const axis of [0, 1, 2] as const) {
    const count: [number, number, number] = [16, 16, 16],
      origin: [number, number, number] = [-4, -4, -4];
    count[axis] = 8;
    origin[axis] = 0;
    const left = { ...cavity, cells: count },
      right = { ...left, origin };
    const a = contour(left, 4000),
      b = contour(right, 4000);
    const first = rim(a, left),
      second = rim(b, right);
    expect(first.length).toBeGreaterThan(20);
    expect(
      first
        .map((s) => {
          const [d, x, u, v] = s.split(":");
          return [d, x, v, u].join(":");
        })
        .sort(),
    ).toEqual(second);
    expect(a.indices.length + b.indices.length).toBe(whole.indices.length);
  }
  const copy = structuredClone(whole, {
    transfer: [whole.positions.buffer, whole.normals.buffer, whole.indices.buffer],
  });
  expect(whole.indices.byteLength).toBe(0);
  expect(contour(cavity, copy.indices.length / 3)).toEqual(copy);
  expect(traceVoidBoundary(cavity, { maxFaces: copy.indices.length / 3 - 1 }).kind).toBe(
    "BudgetExceeded",
  );
});

it("uses the same rock tie and fallback winding at a subnormal crossing", () => {
  const grid: VoidWindow = {
    origin: [-1, -1, -1],
    spacing: [0.5, 0.5, 0.5],
    cells: [4, 4, 4],
    sample: (x) => (x < 0 ? -Number.MIN_VALUE : -0),
  };
  const tiny = contour(grid, 256);
  const usual = contour({ ...grid, sample: (x) => (x < 0 ? -1 : 0) }, 256);
  expect(tiny.positions).toEqual(usual.positions);
  expect(tiny.indices).toEqual(usual.indices);
  expect(rim(tiny, grid).length).toBeGreaterThan(0);
  for (let i = 0; i < tiny.positions.length; i += 3) {
    expect(tiny.positions[i]).toBe(-0.5 / 512);
    expect(tiny.normals[i]).toBeLessThan(0);
  }
});

it("samples a full 65,536-cell request exactly once per signed halo point", () => {
  let count = 0;
  const largest: VoidWindow = {
    origin: [-128, -128, -128],
    cells: [64, 32, 32],
    spacing: [4, 2, 1],
    sample(x, y, z) {
      // The reader may need context beyond the nominal signed frame.
      if (!count) expect([x, y, z]).toEqual([-132, -130, -129]);
      count++;
      return 1;
    },
  };
  expect(contour(largest, 1).indices.length).toBe(0);
  expect(count).toBe(67 * 35 * 35);
});

it("keeps a tied oblique slab and a saddle finite under anisotropic sampling", () => {
  for (const sample of [
    (x: number, y: number, z: number) => 0.25 * x - y + 0.5 * z,
    (x: number, y: number, z: number) => x * z - y * y,
  ]) {
    const q: VoidWindow = {
      origin: [-3, -1, -2],
      spacing: [0.75, 0.25, 0.5],
      cells: [8, 8, 8],
      sample,
    };
    const g = contour(q, 6000);
    expect(rim(g, q).length).toBeGreaterThan(10);
    expect(Math.max(...g.indices)).toBe(g.positions.length / 3 - 1);
  }
});

it("classifies unavailable halo, excessive work, corrupt cells and cancellation before any partial result escapes", () => {
  const statuses: string[] = [];
  const observe = () => ({
    finish: (status: string) => {
      statuses.push(status);
    },
  });
  expect(traceVoidBoundary({ ...cavity, sample: (x) => (x < -4 ? null : 1) }, { observe })).toEqual(
    { kind: "Unknown", reason: "Samples" },
  );
  expect(traceVoidBoundary({ ...cavity, sample: () => NaN }, { observe }).kind).toBe("Unknown");
  let reads = 0;
  const good = { ...cavity, sample: () => ++reads };
  expect(traceVoidBoundary({ ...good, cells: [41, 41, 41] }, { observe }).kind).toBe(
    "BudgetExceeded",
  );
  expect(traceVoidBoundary({ ...good, origin: [0, 0.07, 0] }, { observe }).kind).toBe("Rejected");
  expect(traceVoidBoundary({ ...good, spacing: [0, 1, 1] }, { observe }).kind).toBe("Rejected");
  expect(traceVoidBoundary(good, { observe, maxFaces: voidWindowLimits.faces + 1 }).kind).toBe(
    "Rejected",
  );
  expect(reads).toBe(0);
  const abort = new AbortController();
  const job: VoidWindow = {
    ...good,
    sample: () => {
      if (++reads === 23) abort.abort(new Error("Stop survey"));
      return 1;
    },
  };
  expect(() => traceVoidBoundary(job, { signal: abort.signal, observe })).toThrow("Stop survey");
  expect(reads).toBeLessThanOrEqual(42);
  expect(traceVoidBoundary(good, { observe, maxFaces: 1 }).kind).toBe("Built");
  expect(statuses).toEqual([
    "error",
    "error",
    "error",
    "error",
    "error",
    "error",
    "cancelled",
    "ok",
  ]);
  expect(
    traceVoidBoundary(good, {
      observe: () => {
        throw Error("Offline exporter");
      },
      maxFaces: 1,
    }).kind,
  ).toBe("Built");
});

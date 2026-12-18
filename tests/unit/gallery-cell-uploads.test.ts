import { expect, it } from "vitest";
import { CellUploads } from "../../apps/client/gallery/rendering/cell-uploads";
it("has both a wall-clock budget and step cap; activation is atomic even with pending GPU work", () => {
  const active = new Map<string, number[]>(),
    gc: number[] = [];
  let t = 0;
  const q = new CellUploads<number, number>(
    (n) => {
      t += 1;
      return n;
    },
    (k, v) => {
      const old = active.get(k) ?? [];
      if (v.length) active.set(k, v);
      else active.delete(k);
      return old;
    },
    (x) => gc.push(x),
  );
  q.set("a", [1, 2, 3, 4, 5]);
  q.flush(2, 6, () => t);
  expect(active.size).toBe(0);
  q.flush(100, 2, () => t);
  expect(active.size).toBe(0);
  q.flush(2, 2, () => t);
  expect(active.get("a")).toEqual([1, 2, 3, 4, 5]);
  q.set("a", [8, 9]);
  q.flush(1, 2, () => t);
  expect(active.get("a")).toEqual([1, 2, 3, 4, 5]);
  q.set("a", [10]);
  while (q.size) q.flush(2, 2, () => t);
  expect(active.get("a")).toEqual([10]);
  expect(gc.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 8]);
  q.set("a", undefined);
  expect(active.size).toBe(0);
  q.clear();
  expect(gc.includes(10)).toBe(true);
});

import { expect, it } from "vitest";
import { growthPresets, treePortrait } from "@scenurgy/nature-pack/trees";

it("keeps layered crowns within the existing survey triangle and clearance budgets", () => {
  let soft = 0,
    needle = 0;
  for (const { values } of growthPresets) {
    const tree = treePortrait(values, false);
    const palm = values.pinnate > 0.5;
    if (!palm) {
      if (values.needle > 0.5) needle++;
      else soft++;
    }
    const { positions: p, indices: ix, normals: n } = tree;
    expect(p.length / 3).toBe(palm ? 33 : 23);
    expect(ix.length / 3).toBe(palm ? 36 : 32);
    // Stay closed even between unequal belts. A single cone, open
    // cards or separate disconnected shells fail the topology contract.
    if (!palm) {
      const edges = new Map<number, number>();
      const direction = new Map<number, number>();
      const neighbours = new Map<number, Set<number>>();
      const rows = ix.slice(6 * 3);
      for (let f = 0; f < rows.length; f += 3)
        for (let i = 0; i < 3; i++) {
          const a = Number(rows[f + i]),
            b = Number(rows[f + ((i + 1) % 3)]);
          const key = Math.min(a, b) * p.length + Math.max(a, b);
          edges.set(key, (edges.get(key) ?? 0) + 1);
          direction.set(key, (direction.get(key) ?? 0) + Math.sign(a - b));
          const links = neighbours.get(a) ?? new Set<number>();
          links.add(b);
          neighbours.set(a, links);
        }
      expect([...edges.values()].every((k) => k === 2)).toBe(true);
      // Each shared edge is used once in each direction, including
      // the tucked belt where smooth normals can point away from faces.
      expect([...direction.values()].every((k) => k === 0)).toBe(true);
      const seen = new Set([8]);
      for (const id of seen) for (const next of neighbours.get(id) ?? []) seen.add(next);
      expect(seen.size).toBe(15);
      expect([...seen].every((id) => id >= 8)).toBe(true);
    }
    expect(Math.max(...ix)).toBeLessThan(p.length / 3);
    expect(tree.colors.length / 4).toBe(p.length / 3);
    expect(p.every(Number.isFinite)).toBe(true);
    let maxError = 0,
      over = 0;
    for (let i = 0; i < p.length; i += 3) {
      over = Math.max(
        over,
        Math.abs(Number(p[i])) - tree.width,
        Math.abs(Number(p[i + 2])) - tree.depth,
      );
      maxError = Math.max(
        maxError,
        Math.abs(1 - Math.hypot(Number(n[i]), Number(n[i + 1]), Number(n[i + 2]))),
      );
    }
    expect(maxError).toBeLessThan(0.00001);
    expect(over).toBeLessThan(0.00001);
  }
  expect(soft).toBeGreaterThan(0);
  expect(needle).toBeGreaterThan(0);
});

it("distinguishes a spreading fork from a needled leader under the same seed", () => {
  const [stock] = growthPresets;
  if (!stock) throw Error("Missing branching tree sample");
  // Compare horizontal diameters, not pigments. The middle tier of a
  // pointed tree tucks in under its shoulder. A broad fork stays filled.
  const profile = (needle: number, peak: number) => {
    const { positions: p } = treePortrait({ ...stock.values, needle, peak }, false);
    const diameter = (first: number) => {
      let longest = 0;
      for (let i = first; i < first + 4; i++) {
        const a = 3 * i,
          b = 3 * (first + ((i - first + 2) % 4));
        longest = Math.max(
          longest,
          Math.hypot(Number(p[a]) - Number(p[b]), Number(p[a + 2]) - Number(p[b + 2])),
        );
      }
      return longest;
    };
    return diameter(19) / diameter(15);
  };
  expect(profile(1, 0.12)).toBeGreaterThan(1.25 * profile(0, 0.6));
});

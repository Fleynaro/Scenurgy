import { describe, expect, it } from "vitest";
import { solveSite, verifySite } from "@scenurgy/settlement-pack";
import type { Cell, SiteItem, SitePlan, SiteRequest, SiteSample } from "@scenurgy/settlement-pack";

const style = { period: 0.28, richness: 0.64, hue: 242 };
const base: SiteRequest = {
  size: 15,
  cellSize: 3,
  seed: 9,
  style,
  relief: 6,
  vegetation: 0.63,
  rivers: 0,
  lakes: 0,
  samples: [],
  links: [],
  items: [],
};
const stock = (id: string, patch: Partial<SiteItem> = {}): SiteItem => ({
  id,
  form: "stall",
  width: 1,
  depth: 1,
  floors: 1,
  style,
  support: "land",
  entrance: true,
  ...patch,
});
const sample = (layer: SiteSample["layer"], x: number, z: number, value = 1): SiteSample => ({
  layer,
  at: [x, z],
  value,
});
/** A failing assertion includes the classified rejection and the input seed. */
function witness(r: SiteRequest): SitePlan {
  const result = solveSite(r);
  if (result.kind !== "Witness")
    throw new Error(`Seed ${String(r.seed)}: ${result.reason}: ${result.detail}`);
  expect(verifySite(r, result.plan)).toBe(true);
  return result.plan;
}
/** The test ribbon forces exactly one three-cell wet crossing; alternative detours cannot
 * satisfy it because the observed wet barrier reaches both survey edges. */
function barrier(): SiteRequest {
  const samples: SiteSample[] = [];
  for (let z = 0; z < base.size; z++)
    for (let x = 6; x <= 8; x++) samples.push(sample("water", x, z));
  return {
    ...base,
    samples,
    items: [
      stock("a", { pin: [2, 7], width: 3, depth: 3 }),
      stock("b", { pin: [12, 7], width: 3, depth: 3 }),
    ],
    links: [{ kind: "connect", from: "a", to: "b", distance: 1 }],
  };
}

describe("goal-directed survey geometry", () => {
  it("checks bearing-to-bearing wet coverage from the actual pixels and refuses a shortened span", () => {
    const r = barrier(),
      p = witness(r),
      bridges = p.tiles.flatMap((t, i) => (t.bridge ? [i] : []));
    expect(bridges).toHaveLength(3);
    const start = bridges[0] ?? 0;
    expect(bridges).toEqual([start, start + 1, start + 2]);
    expect(p.tiles[start - 1]?.road && p.tiles[start + 3]?.road).toBe(true);
    expect(
      verifySite(r, {
        ...p,
        tiles: p.tiles.map((t, i) => (i === start + 1 ? { ...t, bridge: false, road: false } : t)),
      }),
    ).toBe(false);
    expect(
      verifySite(r, { ...p, tiles: p.tiles.map((t, i) => (i === start - 1 ? { ...t, y: 6 } : t)) }),
    ).toBe(false);
    const blocked = {
      ...r,
      samples: [...r.samples, ...Array.from({ length: r.size }, (_, z) => sample("exclude", 7, z))],
    };
    expect(solveSite(blocked).kind).toBe("Unresolved");
  });
  it("preserves positive and negative paint, marks on dry ground, and real dry supports for marked bridges", () => {
    const samples = [
      sample("height", 0, 2, 0.75),
      sample("forest", 1, 3, 0.825),
      sample("rock", 0, 0, 0.25),
      sample("clear", 8, 9),
      sample("water", 6, 7),
      sample("road", 6, 7),
      sample("road", 11, 13),
      sample("road", 2, 6, 0),
      sample("exclude", 3, 6),
    ];
    const r = { ...base, samples },
      p = witness(r);
    const t = (x: number, z: number) => p.tiles[z * r.size + x];
    expect(t(6, 7)?.bridge).toBe(true);
    expect((t(5, 7)?.road && t(7, 7)?.road) || (t(6, 6)?.road && t(6, 8)?.road)).toBe(true);
    expect(t(0, 2)?.y).toBe(4.5);
    expect(t(1, 3)?.vegetation).toBe(0.825);
    expect(t(0, 0)?.rock).toBe(0.25);
    expect(t(8, 9)?.vegetation).toBe(0);
    expect(t(8, 9)?.rock).toBe(0);
    for (const conflict of [
      sample("height", 0, 2, 0.5),
      sample("road", 3, 6),
      sample("water", 1, 3),
      sample("rock", 8, 9, 0.4),
    ]) {
      expect(solveSite({ ...r, samples: [...samples, conflict] })).toMatchObject({
        kind: "Unresolved",
        reason: "RejectedAssignment",
      });
    }
    const edited = {
      ...p,
      tiles: p.tiles.map((v, i) => (i === 3 * r.size + 1 ? { ...v, vegetation: 0.8249 } : v)),
    };
    expect(verifySite(r, edited)).toBe(false);
  });
  it("fits the entire rotated footprint in a nonconvex mask and respects a translated elevation pin", () => {
    const size = 11,
      mask = [2 * size + 4, 3 * size + 4, 4 * size + 4, 5 * size + 4, 6 * size + 4, 6 * size + 3];
    const a = stock("oblong", {
      width: 5,
      depth: 1,
      allowedCells: mask,
      region: [3, 2, 4, 6],
      pin: [4, 4],
    });
    const r = { ...base, size, items: [a], samples: [sample("height", 4, 6, 0.5)] },
      p = witness(r),
      placed = p.placed[0];
    expect(placed?.turn === 1 || placed?.turn === 3).toBe(true);
    expect(placed?.y).toBe(3);
    expect(p.tiles[2 * size + 4]?.y).toBe(3);
    expect(
      solveSite({ ...r, items: [{ ...a, allowedCells: mask.filter((i) => i !== 3 * size + 4) }] })
        .kind,
    ).toBe("Unresolved");
    if (placed) expect(verifySite(r, { ...p, placed: [{ ...placed, turn: 0 }] })).toBe(false);
    expect(
      verifySite(r, {
        ...p,
        tiles: p.tiles.map((t, i) => (i === 2 * size + 4 ? { ...t, y: 2.999 } : t)),
      }),
    ).toBe(false);
  });
  it("keeps mandatory ordered links and chooses an entrance whose road reaches the remote front", () => {
    const size = 9;
    const a = stock("origin", { pin: [3, 3] }),
      b = stock("outlet", { pin: [6, 4] });
    // Only the east frontage of the origin is open. The south and west entries cannot
    // pass this occupied ring. The scaffold does not tell the solver which turn to take.
    const r: SiteRequest = {
      ...base,
      size,
      items: [a, b],
      samples: [
        [2, 3],
        [3, 2],
        [3, 4],
      ].map(([x, z]) => sample("exclude", x ?? 0, z ?? 0)),
      links: [
        { kind: "west", from: "origin", to: "outlet", distance: 3 },
        { kind: "near", from: "origin", to: "outlet", distance: 4 },
        { kind: "connect", from: "origin", to: "outlet", distance: 1 },
      ],
    };
    const p = witness(r);
    expect(p.placed.find((o) => o.id === "origin")?.turn).toBe(1);
    expect(
      solveSite({ ...r, links: [{ kind: "west", from: "outlet", to: "origin", distance: 1 }] })
        .kind,
    ).toBe("Unresolved");
    expect(
      solveSite({ ...r, links: [{ kind: "apart", from: "origin", to: "outlet", distance: 5 }] })
        .kind,
    ).toBe("Unresolved");
    expect(
      witness({
        ...r,
        items: [b, a],
        links: [...r.links].reverse(),
        samples: [...r.samples].reverse(),
      }),
    ).toEqual(p);
  });
  it("retains explicit dry paint and wet stock, with continuous channels and separate connected lake records", () => {
    const r: SiteRequest = {
      ...base,
      size: 26,
      seed: 1381,
      rivers: 2,
      lakes: 2,
      items: [
        stock("moored", { form: "boat", support: "water", entrance: false, pin: [6, 17] }),
        stock("mast", { pin: [19, 6] }),
      ],
      samples: [sample("water", 19, 6, 0), sample("forest", 2, 12, 0.8)],
    };
    const p = witness(r);
    expect(
      p.rivers.every((path) => {
        const start = path[0] ?? [0, 0],
          end = path.at(-1) ?? [0, 0];
        return (
          Math.max(Math.abs(start[0] - end[0]), Math.abs(start[1] - end[1])) === 25 &&
          path.every(
            ([x, z], k) =>
              k === 0 ||
              Math.abs(x - (path[k - 1]?.[0] ?? 0)) + Math.abs(z - (path[k - 1]?.[1] ?? 0)) === 1,
          )
        );
      }),
    ).toBe(true);
    expect(p.lakes).toHaveLength(2);
    expect(p.tiles[17 * r.size + 6]?.water).toBe(true);
    const path = p.rivers[0] ?? [];
    expect(
      verifySite(r, { ...p, rivers: [path.filter((_, k) => k !== 2), ...p.rivers.slice(1)] }),
    ).toBe(false);
    expect(verifySite(r, { ...p, lakes: [p.lakes[1] ?? [], p.lakes[1] ?? []] })).toBe(false);
    const outside = p.tiles.findIndex((t) => !t.water);
    expect(
      verifySite(r, {
        ...p,
        tiles: p.tiles.map((t, i) => (i === outside ? { ...t, water: true, y: 0 } : t)),
      }),
    ).toBe(false);
  });
  it("prepares only the missing support of a water-dependent role and reuses a painted shore first", () => {
    const o = stock("vessel", { support: "water", pin: [5, 5], width: 3, depth: 1 });
    const r = { ...base, items: [o] },
      p = witness(r),
      roles = p.preparedWater;
    expect(roles).toEqual(["vessel"]);
    expect(p.rivers).toHaveLength(0);
    expect(p.lakes).toHaveLength(0);
    const wet = p.tiles.flatMap((t, i) => (t.water ? [i] : []));
    expect(wet).toHaveLength(4);
    const painted = {
      ...r,
      samples: wet.map((i) => sample("water", i % r.size, Math.floor(i / r.size))),
    };
    expect(witness(painted).preparedWater).toBeUndefined();
    expect(witness({ ...r, items: [] }).tiles.every((t) => !t.water)).toBe(true);
    expect(solveSite({ ...r, samples: [sample("water", 5, 5, 0)] }).kind).toBe("Unresolved");
    expect(verifySite(r, { ...p, preparedWater: ["orphan"] })).toBe(false);
    expect(verifySite(r, { ...p, preparedWater: [] })).toBe(false);
    const fullDry = Array.from({ length: r.size ** 2 }, (_, i) =>
      sample("water", i % r.size, Math.floor(i / r.size), 0),
    );
    expect(
      solveSite({ ...r, items: [stock("floating", { support: "water" })], samples: fullDry }).kind,
    ).toBe("Unresolved");
    // A natural lake with a hard water pin admits an actual dry mooring station.
    const lake = witness({
      ...base,
      lakes: 1,
      size: 31,
      items: [stock("tender", { support: "water", pin: [15, 15] })],
    });
    expect(lake.preparedWater).toBeUndefined();
    expect(lake.lakes[0]).toContainEqual([15, 15]);
  });
  it("reports cancellation, budget and unsupported dimensions without leaking trial state", () => {
    const input = barrier(),
      unchanged = structuredClone(input),
      controller = new AbortController();
    controller.abort();
    expect(solveSite(input, { maxWork: 1 })).toMatchObject({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
    expect(solveSite(input, { signal: controller.signal })).toMatchObject({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
    expect(solveSite({ ...input, size: 1000 })).toMatchObject({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expect(solveSite({ ...input, items: [stock("bad", { width: 8 })] })).toMatchObject({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expect(input).toEqual(unchanged);
  });
  it("measures 120 seed, scale and asymmetric role variants with an independent footprint and route oracle", () => {
    const signatures = new Set<string>();
    for (let seed = 0; seed < 120; seed++) {
      const size = 11 + (seed % 6),
        shape = seed % 2 === 0 ? 3 : 1;
      const a = stock("east", { width: shape, depth: 1, pin: [size - 3, size - 3] }),
        b = stock("west", { pin: [2, 2] });
      const r: SiteRequest = {
        ...base,
        seed,
        size,
        cellSize: 1 + (seed % 8),
        relief: seed % 9,
        rivers: seed % 2,
        lakes: 0,
        items: seed % 3 ? [a, b] : [b, a],
        links: [
          { kind: "west", from: "west", to: "east", distance: 2 },
          { kind: "connect", from: "west", to: "east", distance: 1 },
        ],
      };
      const p = witness(r);
      const ports = p.placed.map((o) => {
        const [x, z] = o.at,
          depth = (o.depth + 1) / 2;
        const c: Cell =
          o.turn === 0
            ? [x, z + depth]
            : o.turn === 1
              ? [x + depth, z]
              : o.turn === 2
                ? [x, z - depth]
                : [x - depth, z];
        return c[1] * size + c[0];
      });
      const source = ports[0] ?? -1,
        destination = ports[1] ?? -2,
        seen = new Set([source]),
        wave = [source];
      while (wave.length) {
        const i = wave.pop() ?? 0;
        for (const j of [i + size, i - size, i + 1, i - 1]) {
          if (Math.abs((j % size) - (i % size)) > 1 || seen.has(j) || !p.tiles[j]?.road) continue;
          seen.add(j);
          wave.push(j);
        }
      }
      expect(seen.has(destination)).toBe(true);
      for (const o of p.placed)
        expect(p.tiles[o.at[1] * size + o.at[0]]).toMatchObject({
          y: o.y,
          water: false,
          road: false,
          rock: 0,
          vegetation: 0,
        });
      signatures.add(
        JSON.stringify([
          p.placed.map((o) => o.turn),
          p.tiles.flatMap((t, i) => (t.road ? [i] : [])),
        ]),
      );
    }
    expect(signatures.size).toBeGreaterThan(90);
  });
});

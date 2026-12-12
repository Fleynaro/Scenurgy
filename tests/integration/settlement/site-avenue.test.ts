import { expect, it } from "vitest";
import { solveSite, type SiteRequest, type Cell } from "@scenurgy/settlement-pack";
import { installSiteProviders, regionalSitePack } from "@scenurgy/settlement-pack/specialists";
import {
  planSiteFrontier,
  avenueVersion,
  regionalVersion,
  planDistrictNetwork,
  verifyDistrictNetwork,
  planDistricts,
  containsStation,
  type RegionContext,
  type FrontageZone,
} from "@scenurgy/settlement-pack/frontier";

async function street(seed = 127, north = false, wet = false, positive = false) {
  const kit = await installSiteProviders([regionalSitePack]);
  const request: SiteRequest = {
    size: 15,
    cellSize: north ? 3.8 : 4.3,
    seed,
    relief: 1.2,
    vegetation: 0.4,
    lakes: 0,
    rivers: wet ? 1 : 0,
    ...(wet ? { features: [{ id: "stream", kind: "river" as const }] } : {}),
    style: { hue: 40, period: 0.4, richness: 0.62 },
    samples: [0, 1, 2].map((i) => ({
      at: north ? [7, positive ? 14 - i : i] : [positive ? 14 - i : i, 7],
      layer: "road",
      value: 1,
    })),
    items: [],
    links: [],
  };
  const result = solveSite(request, { stock: kit.stock });
  if (result.kind !== "Witness") throw Error(result.detail);
  const field = planSiteFrontier(request, result.plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error(field.detail);
  const grant = {
    catalog: kit.metadata.lock,
    generation: regionalVersion,
    network: avenueVersion,
    min: [-100, -100],
    end: [100, 100],
    excluded: [],
  } as const;
  const context: RegionContext = { field, grant, kit };
  const zone: FrontageZone = {
    id: "highland",
    type: "site:Shelter",
    min: north ? [-54, -26] : [-26, -54],
    end: north ? [13, -3] : [-3, 13],
    count: [9, 10],
  };
  return { context, zone };
}
function issue(context: RegionContext, zone: FrontageZone) {
  const solution = planDistrictNetwork(context, [zone]);
  if (solution.kind !== "Planned" || !solution.avenue)
    throw Error(JSON.stringify(solution).slice(0, 100));
  const { avenue, plots } = solution;
  const field = verifyDistrictNetwork(context, [zone], plots, avenue);
  if (!field) throw Error("Readback failed");
  return { solution, plots, avenue, field };
}
it.each([
  [127, false],
  [128, true],
  [5532, false],
  [6631, true],
] as const)(
  "branches into a second signed axis from two unchanged road junctions (seed %i, north %s)",
  async (seed, north) => {
    const { context, zone } = await street(seed, north);
    const { avenue, plots, field, solution } = issue(context, zone);
    expect(planDistrictNetwork(context, [zone])).toEqual(solution);
    expect(plots.length).toBeGreaterThanOrEqual(zone.count[0]);
    expect(plots.length).toBeLessThanOrEqual(zone.count[1]);
    expect(
      plots.some((p) => p.item.at[0] < -8 && p.item.at[1] < -8 && p.port === "avenue:highland"),
    ).toBe(true);
    expect(new Set(plots.map((p) => p.item.id)).size).toBe(plots.length);
    expect(avenue.cells.length).toBeLessThanOrEqual(256);
    expect(new Set(avenue.cells.map((p) => p.join(":"))).size).toBe(avenue.cells.length);
    const source = context.field,
      old = source.ports.find((p) => p.id === avenue.port);
    if (!old) throw Error("No measured junction");
    const delta: Cell[] = [
      [1, 0],
      [0, -1],
      [-1, 0],
      [0, 1],
    ];
    for (const [i, at] of avenue.cells.entries()) {
      const [x, z] = at;
      expect(containsStation(zone, x, z)).toBe(true);
      const previous = avenue.cells[i - 1];
      if (previous) expect(Math.abs(x - previous[0]) + Math.abs(z - previous[1])).toBe(1);
      const t = field.sample(x, z);
      expect(t).toMatchObject({ road: true, bridge: false, water: false, y: old.y });
      const oldTile = source.sample(x, z);
      const degree = delta.filter(([a, b]) => field.sample(x + a, z + b).road).length;
      if (i === 0 || i === avenue.cells.length - 1) {
        expect(t).toEqual(oldTile);
        expect(degree).toBeGreaterThanOrEqual(3);
      } else {
        expect(oldTile.road).toBe(false);
        expect(t.port).toBe("avenue:highland");
        expect(degree).toBe(2);
      }
    }
    for (let i = -1; i <= 15; i++)
      for (let j = -1; j <= 15; j++) expect(field.sample(i, j)).toEqual(source.sample(i, j));
    expect(field.sample(-110002, 7)).toEqual(source.sample(-110002, 7));
  },
);

it("refuses an unsupported avenue even when all the receiver plots remain intact", async () => {
  const { context, zone } = await street();
  const { avenue, plots } = issue(context, zone);
  const { cells } = avenue;
  const cut = cells.findIndex(
    (c, i) => i > 19 && !plots.some((p) => p.front[0] === c[0] && p.front[1] === c[1]),
  );
  const at = cells[cut];
  if (!at) throw Error("No non-owner station");
  const reject = (path: readonly Cell[]) => {
    expect(
      verifyDistrictNetwork(context, [zone], plots, { ...avenue, cells: path }),
    ).toBeUndefined();
  };
  reject(cells.slice(1));
  reject(cells.slice(0, -1));
  reject(cells.filter((_, i) => i !== cut));
  reject([...cells.slice(0, cut), at, ...cells.slice(cut)]);
  reject([
    ...cells.slice(0, cut),
    [at[0], at[1] + Number.EPSILON * Math.max(1, Math.abs(at[1]))],
    ...cells.slice(cut + 1),
  ]);
  reject([...cells, ...cells, ...cells]);
  expect(
    verifyDistrictNetwork(context, [zone], plots, { ...avenue, port: "road:missing" }),
  ).toBeUndefined();
  expect(verifyDistrictNetwork(context, [zone], plots)).toBeUndefined();
  expect(verifyDistrictNetwork(context, [zone], plots.slice(0, 1), avenue)).toBeUndefined();
  expect(
    verifyDistrictNetwork(context, [{ ...zone, count: [1, 10] }], plots, avenue),
  ).toBeUndefined();
  const { network, ...grant } = context.grant;
  expect(network).toBe(avenueVersion);
  expect(verifyDistrictNetwork({ ...context, grant }, [zone], plots, avenue)).toBeUndefined();
  const failed = {
    ...context,
    grant: { ...context.grant, excluded: [{ min: at, end: [at[0] + 1, at[1] + 1] as const }] },
  };
  expect(verifyDistrictNetwork(failed, [zone], plots, avenue)).toBeUndefined();
  const reroute = issue(failed, zone);
  expect(reroute.avenue.cells).not.toContainEqual(at);
  expect(reroute.avenue).not.toEqual(avenue);
});

it("preserves an available ordinary allocation, disallows speculative zoning and cancels before any chart reads", async () => {
  const { context, zone } = await street();
  const ordinary = { ...zone, count: [1, 2] as const };
  expect(planDistrictNetwork(context, [ordinary])).toEqual(planDistricts(context, [ordinary]));
  expect(planDistrictNetwork(context, [{ ...zone, min: [-28, -100], end: [-3, -4] }])).toEqual({
    kind: "Unresolved",
    reason: "NoFrontage",
  });
  expect(planDistrictNetwork(context, [{ ...zone, min: [-101, -8] }])).toEqual({
    kind: "Unresolved",
    reason: "Authority",
  });
  const cancel = new AbortController();
  cancel.abort(new Error("No chart"));
  expect(() =>
    planDistrictNetwork(
      {
        ...context,
        field: {
          ...context.field,
          sample() {
            throw Error("Unexpected sample");
          },
        },
      },
      [zone],
      cancel.signal,
    ),
  ).toThrow("No chart");
});

it.each([6, 8, 9])(
  "reads both banks of a named river, never paving a water crossing (seed %i)",
  async (seed) => {
    const { context, zone } = await street(seed, false, true);
    const { field } = context;
    const port = field.ports.find((p) => p.kind === "river" && p.out[0] === -1);
    if (!port) throw Error("No westward water bearing");
    expect(port.feature).toBe("stream");
    if (seed === 9) {
      // The road stays north of the water, so a dry street fits. An
      // independently probed real river remains unchanged at every depth.
      const { field: extended, avenue } = issue(context, zone);
      expect(avenue.cells.every(([, z]) => z < 8)).toBe(true);
      for (let x = -54; x < 0; x++) {
        const wet = field.sample(x, 8);
        expect(wet).toMatchObject({ water: true, port: port.id });
        expect(extended.sample(x, 8)).toEqual(wet);
      }
    } else {
      // Same requested district, but now the river separates the two.
      expect(port.at).toEqual([0, 6]);
      expect(planDistrictNetwork(context, [zone])).toEqual({
        kind: "Unresolved",
        reason: "NoFrontage",
      });
    }
  },
);

it.each([true, false])(
  "uses a remote positive two-axis area without reserving the million-station gap (north %s)",
  async (north) => {
    const { context, zone } = await street(north ? 732 : 1054, north, false, true);
    const remote: FrontageZone = {
      ...zone,
      min: north ? [2, 1_000_002] : [1_000_002, 2],
      end: north ? [69, 1_000_025] : [1_000_025, 69],
    };
    const within: RegionContext = {
      ...context,
      grant: { ...context.grant, min: remote.min, end: remote.end },
    };
    const { field, plots, avenue } = issue(within, remote);
    expect(avenue.cells.every((p) => containsStation(remote, ...p))).toBe(true);
    expect(plots.some((p) => p.item.at[0] > 15 && p.item.at[1] > 15)).toBe(true);
    for (const d of [120, 32887, 962227, 999999]) {
      const at: Cell = north ? [7, d] : [d, 7];
      expect(field.sample(...at)).toEqual(context.field.sample(...at));
    }
  },
);

import { expect, it } from "vitest";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  pairStations,
  solveSite,
  siteStockRegistry,
  defaultSiteStock,
  verifySite,
  type SiteItem,
  type SiteLink,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

const refused = { kind: "Unresolved", reason: "RejectedAssignment" } as const;
const style = { period: 0.5, richness: 0.3, hue: 20 };
/** The second package supplies a measurement. Neither it nor the core placement algorithm
 * knows what the consumer will use that measurement for. */
const survey: SiteProviderPack = {
  namespace: "instrument",
  version: "1.0.0",
  symbols: [],
  recipes: [],
  assessments: [
    {
      id: "instrument:measure",
      version: "1",
      description: "Read a station's centre on the horizontal survey axis.",
      project(_, plan) {
        return {
          goals: [],
          methods: new Map(
            plan.placed.map((piece) => [
              "position/" + piece.id,
              [
                {
                  id: "instrument:readX",
                  cost: 0,
                  propose: () => ({ kind: "Produced", value: piece.at[0] }),
                  verify: (x) => x === piece.at[0] || refused,
                },
              ],
            ]),
          ),
          check: () => true,
        };
      },
    },
  ],
};
/** Demand a compatible location after initial geometry. This test deliberately chooses
 * the side opposite the independently measured first solution, across several seeds. */
function policy(target: number, observations: number[]): SiteProviderPack {
  return {
    namespace: "care",
    version: "1.0.0",
    symbols: [],
    recipes: [],
    assessments: [
      {
        id: "care:staging",
        version: "column-" + String(target),
        description: "Keep the staging station on the service line.",
        project(_, plan) {
          const station = plan.placed.find((item) => item.id === "staging");
          if (!station) return;
          const key = "position/" + station.id;
          return {
            goals: ["access/line"],
            methods: new Map([
              [
                "access/line",
                [
                  {
                    id: "care:line",
                    cost: 0,
                    reads: [key],
                    propose(inputs) {
                      observations.push(station.at[0]);
                      return { kind: "Produced", value: inputs.get(key) === target };
                    },
                    verify: (value) => (value === true && station.at[0] === target) || refused,
                  },
                ],
              ],
            ]),
            check: ({ values }) => values.get("access/line") === true || refused,
          };
        },
      },
    ],
  };
}
it.each([17, 253, 2219])(
  "a second pack reopens a physical choice under the same semantic grant, seed %i",
  async (seed) => {
    const head = {
      world: parseDurableId("review:site", ""),
      timeline: parseDurableId("review:history", ""),
      seed: parseWorldSeed(seed),
      writerEpoch: 1,
      nextSequence: 1,
      revision: 0,
    };
    async function run(packs: SiteProviderPack[]) {
      const installation = await installSiteProviders(packs);
      const root = { ...head, catalog: installation.metadata.lock };
      const journal = new WorldJournal(root);
      const command = siteDraft(root, {
        size: 9,
        cellSize: 2,
        items: [{ id: "staging", form: "rock" }],
        links: [],
        samples: [],
        relief: 0,
        rivers: 0,
        lakes: 0,
        vegetation: 0,
        style,
      });
      const generation = await siteGeneration(journal, undefined, { installation });
      const result = await generation.handle(command, new AbortController().signal);
      return { root, installation, journal, result };
    }
    const first = await run([]);
    const initial = await restoreSite(first.journal);
    const x = initial.plan.placed[0]?.at[0];
    if (x === undefined) throw Error("Missing baseline");
    const target = x < 4 ? 6 : 2;
    const observations: number[] = [];
    const rule = policy(target, observations);
    const { root, installation, journal, result } = await run([survey, rule]);
    expect(result.kind).toBe("Committed");
    expect(observations[0]).toBe(x);
    expect(observations.at(-1)).toBe(target);
    expect(journal.batches(undefined, 4)).toHaveLength(1);
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const restored = await restoreSite(cold, undefined, await installSiteProviders([rule, survey]));
    expect(restored.plan.placed[0]?.at[0]).toBe(target);
    expect(verifySite(initial.request, initial.plan, installation.stock)).toBe(false);
    expect(solveSite(restored.request, { stock: installation.stock, maxWork: 1 })).toMatchObject({
      reason: "BudgetExceeded",
    });
    const verifiedCount = observations.length;
    const absent = await run([rule]);
    expect(observations).toHaveLength(verifiedCount);
    expect(absent.result).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
    expect(absent.journal.head().revision).toBe(0);
  },
);
it("counts distinct consumers, not duplicated logical proofs, against a physical interface", () => {
  const registry = siteStockRegistry(
    defaultSiteStock.rows.map((row) =>
      row.form === "lamp" ? { ...row, serviceCapacity: 2 } : row,
    ),
  );
  const item = (id: string, form: SiteItem["form"]): SiteItem => ({
    id,
    form,
    width: 1,
    depth: 1,
    floors: 1,
    style,
    entrance: false,
    support: "land",
  });
  const members = [
    item("north", "stall"),
    item("south", "stall"),
    item("east", "stall"),
    item("signal", "lamp"),
  ];
  const needs = (from: string): SiteLink => ({ from, to: "signal", kind: "near", distance: 5 });
  const services = [needs("north"), needs("north"), needs("south")];
  expect(pairStations(members, services, 2, registry)).toHaveLength(4);
  expect(pairStations(members, [...services, needs("east")], 2, registry)).toEqual(
    "RejectedAssignment",
  );
});

it("reopens a location whose conditional dependency has no reader without losing feasible peers", () => {
  const item: SiteItem = {
    id: "staging",
    form: "rock",
    width: 1,
    depth: 1,
    floors: 1,
    style,
    entrance: false,
    support: "land",
  };
  const request = {
    size: 7,
    seed: 375,
    cellSize: 2,
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    style,
    samples: [],
    links: [],
    items: [item],
  };
  const unmeasured = solveSite(request);
  if (unmeasured.kind !== "Witness") throw Error("No baseline");
  const first = unmeasured.plan.placed[0]?.at[0];
  const probes: number[] = [];
  const stock = siteStockRegistry(defaultSiteStock.rows, [
    {
      id: "probe:conditional",
      version: "1",
      description: "Require additional evidence on an unobserved transect.",
      project(_, plan) {
        const x = plan.placed[0]?.at[0];
        if (x === undefined) throw Error("Missing placement");
        probes.push(x);
        if (x === first) return { goals: ["missing"], methods: new Map(), check: () => true };
        return;
      },
    },
  ]);
  const result = solveSite(request, { stock });
  expect(result.kind).toBe("Witness");
  expect(probes[0]).toBe(first);
  expect(probes.at(-1)).not.toBe(first);
});

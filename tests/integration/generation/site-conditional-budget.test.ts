import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { Cell, SiteSketch, SurveyReading } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";

const signal = new AbortController().signal;
const stage = "marker";
const siteID = (value: string) => parseDurableId(value, "");
const contact = "neighborhood/heights",
  position = "datum/selected_position",
  rule = "inspection/clearance";
const noFit = { kind: "Unresolved", reason: "RejectedAssignment" } as const;
const unknown = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const localBudget = { kind: "Unresolved", reason: "BudgetExceeded" } as const;

/** An independently registered datum and bounded terrain inspection. Only a
 * dependent provider that asks for the local neighborhood pays for its read.
 * Scope is candidate-relative; this implementation cannot spend more than
 * four of the tile samples needed for a complete 3 × 3 inspection. */
function terrainReader(caps: Cell[]): SiteProviderPack {
  return {
    namespace: "terrainprobe",
    version: "1.0.0",
    symbols: [],
    recipes: [],
    assessments: [
      {
        id: "terrainprobe:receiver",
        version: "1",
        description: "Read a marker datum and bound a local terrain scan.",
        project(_, plan) {
          const placed = plan.placed.find(({ id }) => id === stage);
          if (!placed) return;
          const [x, z] = placed.at;
          return {
            goals: [],
            methods: new Map([
              [
                position,
                [
                  {
                    id: "terrainprobe:position",
                    cost: 0,
                    propose: () => ({ kind: "Produced", value: placed.at }),
                    verify: (value: SurveyReading) =>
                      (Array.isArray(value) && value[0] === x && value[1] === z) || noFit,
                  },
                ],
              ],
              [
                contact,
                [
                  {
                    id: "terrainprobe:ground",
                    cost: 0,
                    propose() {
                      const measured: number[] = [];
                      for (let v = z - 1; v <= z + 1; v++) {
                        for (let u = x - 1; u <= x + 1; u++) {
                          if (u < 0 || v < 0 || u >= plan.size || v >= plan.size) return unknown;
                          if (measured.length === 4) {
                            caps.push([x, z]);
                            return localBudget;
                          }
                          const surface = plan.tiles[v * plan.size + u];
                          if (!surface || !Number.isFinite(surface.y)) return unknown;
                          measured.push(surface.y);
                        }
                      }
                      return { kind: "Produced", value: measured };
                    },
                    verify: (value: SurveyReading) =>
                      (Array.isArray(value) && value.length === 9) || noFit,
                  },
                ],
              ],
            ]),
            check: () => true,
          };
        },
      },
    ],
  };
}

/** The policy does not infer subsoil from the marker's pose. An ordinary
 * independent datum determines whether this branch currently needs the
 * broader geotechnical query. Peers off the transect do not need this read. */
function inspectionPolicy(
  axis: 0 | 1,
  transect: number,
  visits: Cell[],
  missingElsewhere = false,
): SiteProviderPack {
  return {
    namespace: "inspection",
    version: "1.0.0",
    symbols: [],
    recipes: [],
    assessments: [
      {
        id: "inspection:clearance",
        version:
          "cut-" + String(axis) + "-" + String(transect) + (missingElsewhere ? "-unread" : ""),
        description: "Require a neighborhood survey only on a protected transect.",
        project() {
          return {
            goals: [rule],
            methods: new Map([
              [
                rule,
                [
                  {
                    id: "inspection:survey",
                    cost: 0,
                    reads: [position],
                    propose(inputs) {
                      const at = inputs.get(position);
                      if (!Array.isArray(at) || at.length !== 2) return unknown;
                      visits.push([Number(at[0]), Number(at[1])]);
                      if (at[axis] !== transect)
                        return missingElsewhere ? unknown : { kind: "Produced", value: true };
                      if (!inputs.has(contact)) return { kind: "Needs", reads: [contact] };
                      const scan = inputs.get(contact);
                      return {
                        kind: "Produced",
                        value: Array.isArray(scan) && new Set(scan).size === 1,
                      };
                    },
                    verify: (value) => value === true || noFit,
                  },
                ],
              ],
            ]),
            check: ({ values }) => values.get(rule) === true || noFit,
          };
        },
      },
    ],
  };
}

async function generate(seed: number, packs: readonly SiteProviderPack[], pin?: Cell) {
  const kit = await installSiteProviders(packs);
  const genesis = {
    world: siteID("conditional:survey"),
    timeline: siteID("conditional:live"),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
  };
  const sketch: SiteSketch = {
    size: 9,
    cellSize: 3,
    style: { period: 0.65, richness: 0.28, hue: (seed * 11) % 360 },
    relief: 0,
    lakes: 0,
    rivers: 0,
    vegetation: 0,
    samples: [],
    links: [],
    items: [{ id: stage, form: "rock", region: [2, 2, 6, 6], ...(pin && { pin }) }],
  };
  const journal = new WorldJournal(genesis);
  const before = journal.snapshot();
  const writer = new InstalledLayoutRegistry([siteLayoutCapability(kit)]);
  const result = await writer.handle(journal, canonicalJson(siteDraft(genesis, sketch)), signal);
  return { kit, genesis, journal, before, result };
}

it.each([
  [47, 0],
  [8047, 1],
] as const)(
  "reopens an actual provisional location after its conditional local read caps out, seed %i",
  async (seed, axis) => {
    const plain = await generate(seed, []);
    const first = (await restoreSite(plain.journal, undefined, plain.kit)).plan.placed[0]?.at;
    if (!first) throw Error("No independent baseline placement");

    const capped: Cell[] = [],
      visited: Cell[] = [];
    const packs = [inspectionPolicy(axis, first[axis], visited), terrainReader(capped)];
    const live = await generate(seed, packs);
    expect(capped[0]).toEqual(first);
    expect(visited[0]).toEqual(first);
    expect(live.result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    const saved = live.journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(live.genesis, structuredClone(saved));
    const check = await restoreSite(
      cold,
      undefined,
      await installSiteProviders([...packs].reverse()),
    );
    expect(check.plan.placed).toHaveLength(1);
    const actual = check.plan.placed[0]?.at;
    expect(actual?.[axis]).not.toBe(first[axis]);
    expect(actual).not.toEqual(first);
    expect(saved.batches).toHaveLength(1);
    expect(cold.read().asset(siteID("site:" + stage))).toBeDefined();

    const fixed = await generate(seed, packs, first);
    expect(fixed.result).toEqual(localBudget);
    expect(fixed.journal.head()).toBe(fixed.before.head);
    expect(fixed.journal.read()).toBe(fixed.before.view);
    expect(fixed.journal.receipt(siteID("site:generate"))).toBeUndefined();
    expect(fixed.journal.batches(undefined, 1)).toEqual([]);
  },
);

it("remembers the stronger bounded refusal after visiting other unresolved terrain", async () => {
  const seed = 9713;
  const plain = await generate(seed, []);
  const first = (await restoreSite(plain.journal, undefined, plain.kit)).plan.placed[0]?.at;
  if (!first) throw Error("No baseline");
  const capped: Cell[] = [],
    visited: Cell[] = [];
  const pockets = [terrainReader(capped), inspectionPolicy(1, first[1], visited, true)];
  const { before, journal, result } = await generate(seed, pockets);
  expect(capped[0]).toEqual(first);
  expect(visited.some((at) => at[1] !== first[1])).toBe(true);
  expect(result).toEqual(localBudget);
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
});

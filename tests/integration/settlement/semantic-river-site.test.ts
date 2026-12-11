import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { describe, expect, it, vi } from "vitest";
import {
  riverSiteGeneration,
  riverSiteDraft,
  restoreRiverSite,
} from "../../../apps/world-host/compatibility/river-site/river-site-generation";
import type { RiverSiteGenerationOptions } from "../../../apps/world-host/compatibility/river-site/river-site-generation";
import {
  installedRiverSite,
  riverSiteOffers as offers,
  riverSiteOps as ops,
} from "../../../apps/world-host/compatibility/river-site/river-site-design";
import { surveyRiverSite } from "../../../apps/world-host/compatibility/river-site/river-site-specialists";
const signal = new AbortController().signal;
async function fixture(options: RiverSiteGenerationOptions = {}, seed = 41017) {
  const { catalog } = await installedRiverSite();
  const genesis = {
    world: parseDurableId("river-test:world", ""),
    timeline: parseDurableId("river-test:main", ""),
    seed: parseWorldSeed(seed),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  return { journal, run: await riverSiteGeneration(journal, options), genesis };
}
/** Compare the authoritative event and receipt prefixes independently: no partial road should be
 * observable after a rejected plot, and an unanswered attempt is not a finalized empty success. */
function empty(journal: WorldJournal) {
  expect(journal.head()).toMatchObject({ revision: 0, nextSequence: 1, commandCursor: 0 });
  expect(journal.batches(undefined, 10)).toEqual([]);
  expect(journal.commandReceipts(undefined, 10)).toEqual([]);
  expect(journal.read().reservation(offers.claim)).toBeUndefined();
}
describe("ordinary World.Generate for a coupled terrain, river, plot and dry approach", () => {
  it("jointly switches parcel and road when measured setback crosses the near bank limit", async () => {
    const witnesses: string[] = [];
    for (const [d, pair] of [
      [16, offers.pairs[0]],
      [16.001, offers.pairs[1]],
      [28, offers.pairs[1]],
    ] as const) {
      const { run, journal } = await fixture(),
        draft = riverSiteDraft(journal.head(), d);
      expect(await run.handle(draft, signal)).toMatchObject({
        kind: "Committed",
        outcome: {
          revision: 1,
          bindings: { land: offers.land, river: offers.river, plot: pair.plot, road: pair.road },
        },
      });
      const other = offers.pairs.find((p) => p !== pair);
      if (!other) throw Error("Missing alternate offer");
      expect(journal.read().entity(other.plot)).toBeUndefined();
      expect(journal.read().entity(other.road)).toBeUndefined();
      const claim = journal.read().reservation(offers.claim);
      expect(claim).toMatchObject({
        owner: pair.plot,
        bounds: { min: [pair.westMm / 1000, 24], max: [pair.westMm / 1000 + 8, 40] },
        verifiedRevision: 1,
      });
      const cold = await restoreRiverSite(journal, signal);
      expect(cold?.water.indices.length).toBeGreaterThan(0);
      expect(cold?.placement.witness).toBe(claim?.witness);
      expect(cold?.placement.approach.stations.at(-1)).toEqual({
        xMm: pair.westMm,
        yMm: cold?.placement.parcel.access.yMm,
        zMm: 32000,
      });
      witnesses.push(cold?.placement.witness ?? "missing");
    }
    expect(witnesses[0]).not.toEqual(witnesses[1]);
    // Strengthening a satisfied threshold does not change the constructed far site or its evidence.
    expect(witnesses[1]).toEqual(witnesses[2]);
  });
  it("adopts the caller's role names; raw wire and typed SI thresholds reuse one command receipt", async () => {
    const names: string[] = [],
      observation = (phase: string) => {
        names.push(phase);
        return { child: observation, finish: () => {} };
      };
    const { run, journal } = await fixture({ observe: observation });
    const base = riverSiteDraft(journal.head());
    const draft: GenerationDraft = {
      ...base,
      entities: [
        { id: "terrainA", type: "nature:Terrain", reuse: "new" },
        { id: "stream", type: "nature:River", reuse: "new" },
        { id: "site", type: "settlement:Plot", reuse: "new" },
        { id: "access", type: "settlement:GroundApproach", reuse: "new" },
      ],
      constraints: [
        author.require("streambed", ops.channel, author.ref("stream"), author.ref("terrainA")),
        author.require("route", ops.approach, author.ref("access"), author.ref("site")),
        author.require("riverDistance", ops.setback, author.ref("site"), author.ref("stream"), {
          value: 20000,
          unit: "mm",
        }),
      ],
    };
    expect(await run.handle(canonicalJson(draft), signal)).toMatchObject({
      kind: "Committed",
      outcome: { bindings: { site: offers.pairs[1].plot, access: offers.pairs[1].road } },
    });
    const si = {
      ...draft,
      entities: [...draft.entities].reverse(),
      constraints: [
        author.require("riverDistance", ops.setback, author.ref("site"), author.ref("stream"), {
          value: 20,
          unit: "m",
        }),
        ...draft.constraints.slice(0, 2).reverse(),
      ],
    };
    expect(await run.handle(si, signal)).toMatchObject({
      kind: "GenerationFinalized",
      receipt: { kind: "Committed" },
    });
    expect(journal.head()).toMatchObject({ commandCursor: 1, nextSequence: 9, revision: 1 });
    expect(names).toEqual(
      expect.arrayContaining([
        "solver.logical.slice",
        "nature.hydrology.verify_reach",
        "settlement.parcel.verify",
        "transport.parcel.verify",
      ]),
    );
  });
  it("rejects only the fixed assignment domain and distinguishes insufficient data, budget and unsupported topology", async () => {
    const cases = [
      { options: {}, expected: "RejectedAssignment", setback: 28.001 },
      {
        options: { survey: () => Promise.resolve(undefined) },
        expected: "IncompleteContext",
        setback: 8,
      },
      { options: { maxSolverNodes: 1 }, expected: "BudgetExceeded", setback: 8 },
    ] as const;
    for (const c of cases) {
      const { run, journal } = await fixture(c.options);
      expect(await run.handle(riverSiteDraft(journal.head(), c.setback), signal)).toEqual({
        kind: "Unresolved",
        reason: c.expected,
      });
      empty(journal);
    }
    const skip = vi.fn(() => Promise.resolve(undefined)),
      limited = await fixture({ maxSiteAlternatives: 1, survey: skip });
    expect(await limited.run.handle(riverSiteDraft(limited.journal.head()), signal)).toEqual({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
    expect(skip).not.toHaveBeenCalled();
    empty(limited.journal);
    const unsupported = await fixture(),
      base = riverSiteDraft(unsupported.journal.head());
    // Successfully solving three of the four requested roles must never create a half-finished site.
    const lost = { ...base, constraints: base.constraints.filter((c) => c.op !== ops.approach) };
    expect(await unsupported.run.handle(lost, signal)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    empty(unsupported.journal);
  });
  it("independently challenges both optimistic and pessimistic specialist evidence", async () => {
    const witness = await surveyRiverSite(parseWorldSeed(41017), signal);
    if (!witness || "kind" in witness) throw Error("Reference specialists failed");
    const optimistic = await fixture({
      survey: () =>
        Promise.resolve({
          ...witness,
          placements: witness.placements.map((p) => ({ ...p, setbackM: p.setbackM + 100 })),
        }),
    });
    // The claimed 100m clearance is structurally well-typed and passes the logical operation. The
    // detached geometry of the selected placement does not have it, so F11 must reject publication.
    await expect(
      optimistic.run.handle(riverSiteDraft(optimistic.journal.head(), 80), signal),
    ).rejects.toMatchObject({ code: "InvalidProposal" });
    empty(optimistic.journal);
    const pessimistic = await fixture({
      survey: () => Promise.resolve({ ...witness, reliefM: 0 }),
    });
    expect(
      await pessimistic.run.handle(riverSiteDraft(pessimistic.journal.head()), signal),
    ).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
    empty(pessimistic.journal);
  });
});

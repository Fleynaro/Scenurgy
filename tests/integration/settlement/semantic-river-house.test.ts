import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { describe, expect, it } from "vitest";
import {
  installedRiverHouseSite,
  restoreRiverHouseSite,
  restoreRiverSite,
  riverHouseSiteDraft,
  riverHouseSiteGeneration,
  riverSiteGeneration,
} from "../../../apps/world-host/compatibility/river-site/river-site-generation";
import {
  houseIds,
  houseOps,
  installedRiverSite,
} from "../../../apps/world-host/compatibility/river-site/river-site-design";
import type { RiverSiteGenerationOptions } from "../../../apps/world-host/compatibility/river-site/river-site-generation";
import { surveyRiverHouseSite } from "../../../apps/world-host/compatibility/river-site/house/river-house-specialist";

const signal = new AbortController().signal;

/** Use the public catalog and journal APIs. No test is allowed to stage a fake positive World. */
async function fixture(options?: RiverSiteGenerationOptions) {
  const { catalog } = await installedRiverHouseSite();
  const journal = new WorldJournal({
    world: parseDurableId("cottage-test:world", ""),
    timeline: parseDurableId("cottage-test:main", ""),
    seed: parseWorldSeed(41017),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  });
  return { journal, run: await riverHouseSiteGeneration(journal, options) };
}

/** Unsolved geometry is not an empty finalized generation and must not consume a receipt. */
function expectVirgin(journal: WorldJournal) {
  expect(journal.head()).toMatchObject({ revision: 0, nextSequence: 1, commandCursor: 0 });
  expect(journal.batches(undefined, 10)).toEqual([]);
  expect(journal.commandReceipts(undefined, 10)).toEqual([]);
}

describe("five-role World.Generate cottage edition", () => {
  it("accepts an exact door requirement and canonical replay without replacing the four-role edition", async () => {
    const completed: string[] = [];
    const observe = (phase: string) => ({
      child: observe,
      finish: () => {
        completed.push(phase);
      },
    });
    const { journal, run } = await fixture({ observe });
    const draft = riverHouseSiteDraft(journal.head(), 20, 1.5);
    const oldPin = (await installedRiverSite()).catalog;
    // This content address was measured on the published four-role commit before adding houses.
    // Merely producing two different new locks would not protect existing four-role saves.
    expect(oldPin).toBe("e3c12fe319496b30dafe6ca27ec882f5b4699ab3e6942ef5251579cc5620de8d");
    // A shared mesh helper may change implementation, but published cottage geometry remains
    // bound to this exact edition and witness. A historical save cannot silently be rerolled.
    expect(journal.head().catalog).toBe(
      "c8abed61c5a363859086f9332c8494c9b1536fbd6fd4b3cd8ab7b7234ddf0258",
    );
    await expect(riverSiteGeneration(journal)).rejects.toThrow(/catalog unavailable/);

    // Submit raw JSON once and an equivalent, reordered mm declaration on retry. Only one
    // command and one five-role batch should ever appear in the authoritative writer.
    expect(await run.handle(canonicalJson(draft), signal)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, bindings: { house: houseIds.b } },
    });
    const equivalent = {
      ...draft,
      constraints: [
        ...draft.constraints.filter((c) => c.op !== houseOps.width).reverse(),
        author.require("door-width", houseOps.width, author.ref("house"), {
          value: 1500,
          unit: "mm",
        }),
      ],
    };
    expect(await run.handle(equivalent, signal)).toMatchObject({
      kind: "GenerationFinalized",
      receipt: { kind: "Committed" },
    });
    expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1, nextSequence: 12 });
    expect(await restoreRiverSite(journal, signal)).toBeUndefined();
    expect(await restoreRiverHouseSite(journal, signal)).toMatchObject({
      revision: 1,
      placement: { setbackM: 28 },
      house: {
        doorWidthM: 1.5,
        witness: "6cb4cf6cac7dedee0e90e3fcc1b910e8a2f9218961644aab6c2f178c9e3edb9f",
      },
    });
    expect(completed).toEqual(
      expect.arrayContaining([
        "generation.river_house.survey",
        "generation.river_house.verify",
        "settlement.placement.frontage.plan",
        "solver.logical.slice",
      ]),
    );
  });

  it("proves only the finite aperture limit and refuses to synthesize a missing requested relation", async () => {
    const { journal, run } = await fixture();
    const impossible = riverHouseSiteDraft(journal.head(), 8, 1.501);
    expect(await run.handle(impossible, signal)).toEqual({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expectVirgin(journal);

    const good = riverHouseSiteDraft(journal.head());
    // A rejected draft still owns its command identity during the claim horizon. Exercise the
    // independently malformed request with a fresh identity rather than overriding that claim.
    const missing = {
      ...good,
      commandId: "cottage-test:missing-route",
      constraints: good.constraints.filter((c) => c.op !== houseOps.access),
    };
    expect(await run.handle(missing, signal)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expectVirgin(journal);
  });

  it("fails closed on falsely widened worker evidence even if semantic search accepts it", async () => {
    const facts = await surveyRiverHouseSite(parseWorldSeed(41017), signal);
    if (!facts || "kind" in facts) throw Error("Reference cottage survey missing");
    const inflated = {
      ...facts,
      placements: facts.placements.map((p) => {
        if (!p.house) throw Error("Expected a cottage measurement on every plot");
        return { ...p, house: { ...p.house, doorWidthM: 2 } };
      }),
    };
    const { journal, run } = await fixture({ survey: () => Promise.resolve(inflated) });

    // This result is well-formed and satisfies the logical predicate, but the rebuilt jambs
    // enclose only 1.50 m. Publication must fail without leaking the other four roles.
    await expect(
      run.handle(riverHouseSiteDraft(journal.head(), 8, 1.8), signal),
    ).rejects.toMatchObject({ code: "InvalidProposal" });
    expectVirgin(journal);
  });
});

import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { WorldJournal } from "@scenurgy/world";
import { describe, expect, it } from "vitest";
import {
  crossingDraft,
  crossingGeneration,
  crossingIds,
  crossingOps,
  installedCrossing,
  restoreCrossing,
  surveyCrossing,
} from "../../../apps/client/crossing/generation";
import {
  hallDraft,
  hallGeneration,
  installedHall,
  restoreHall,
} from "../../../apps/client/hall/generation";

const signal = new AbortController().signal;
/** Root-scoped fixture with exact metadata chosen by the test, not by the request payload. */
const genesis = (catalog: string, name: string) => ({
  world: parseDurableId(`registered:${name}`, ""),
  timeline: parseDurableId("registered:main", ""),
  seed: parseWorldSeed(41017),
  catalog,
  revision: 0,
  nextSequence: 1,
  writerEpoch: 1,
});
/** Negatives must not leave a receipt, partial bridge, or invisible reservation. */
function empty(journal: WorldJournal) {
  expect(journal.head()).toMatchObject({ revision: 0, nextSequence: 1, commandCursor: 0 });
  expect(journal.batches(undefined, 10)).toEqual([]);
  expect(journal.commandReceipts(undefined, 10)).toEqual([]);
  expect(journal.read().reservation(crossingIds.claim)).toBeUndefined();
}

describe("installed finite-layout synthesis across two specialist families", () => {
  it("dispatches the hall and joined water crossing over the same World.Generate interface", async () => {
    const hall = (await installedHall()).catalog,
      crossing = (await installedCrossing()).catalog;
    const production = await installedWorldGeneration();
    const registry = await installedWorldGeneration({}, [
      { catalog: hall, open: hallGeneration },
      { catalog: crossing, open: crossingGeneration },
    ]);
    const dry = new WorldJournal(genesis(hall, "hall")),
      wet = new WorldJournal(genesis(crossing, "crossing"));
    // Historical witnesses remain reproducible through explicit links only.
    // The default installation never falls back to a finite scene recognizer.
    for (const journal of [dry, wet]) {
      expect(await production.handle(journal, {}, signal)).toEqual({
        kind: "Unresolved",
        reason: "Unsupported",
      });
      expect(journal.head().revision).toBe(0);
    }
    expect(await registry.handle(dry, canonicalJson(hallDraft(dry.head())), signal)).toMatchObject({
      kind: "Committed",
    });
    expect(await restoreHall(dry, signal)).toMatchObject({
      route: { rises: 16 },
      // This witness was captured from the published hall before moving the transaction and
      // mesh sealing into common modules. A second, silently rerolled hall would fail here.
      witness: "81123655e004d051e4e1d3e3b6db0cf4392e516489b796c7122167761571999b",
    });

    const draft = crossingDraft(wet.head());
    const names: Readonly<Record<string, string>> = {
      land: "slope",
      river: "channel",
      west: "startPath",
      bridge: "crossing",
      east: "endPath",
    };
    const designAgnostic = (inMillimetres: boolean) => ({
      ...draft,
      entities: draft.entities
        .map(({ id, type, reuse }) => ({ id: names[id] ?? id, type, reuse }))
        .reverse(),
      constraints: [
        author.require("site", crossingOps.channel, author.ref("channel"), author.ref("slope")),
        author.require("span", crossingOps.spans, author.ref("crossing"), author.ref("channel")),
        author.require(
          "inbound",
          crossingOps.joins,
          author.ref("startPath"),
          author.ref("crossing"),
        ),
        author.require(
          "outbound",
          crossingOps.joins,
          author.ref("crossing"),
          author.ref("endPath"),
        ),
        author.require("clear", crossingOps.width, author.ref("crossing"), {
          value: inMillimetres ? 700 : 0.7,
          unit: inMillimetres ? "mm" : "m",
        }),
        author.require("head", crossingOps.headroom, author.ref("crossing"), {
          value: 1.8,
          unit: "m",
        }),
      ],
    });
    const serial = canonicalJson(designAgnostic(true));
    expect(await registry.handle(wet, serial, signal)).toMatchObject({
      kind: "Committed",
      outcome: {
        revision: 1,
        bindings: {
          slope: crossingIds.land,
          channel: crossingIds.river,
          startPath: crossingIds.west,
          crossing: crossingIds.bridge,
          endPath: crossingIds.east,
        },
      },
    });
    expect(await registry.handle(wet, designAgnostic(false), signal)).toMatchObject({
      kind: "GenerationFinalized",
      receipt: { kind: "Committed" },
    });
    expect(wet.head()).toMatchObject({ revision: 1, commandCursor: 1, nextSequence: 11 });
    expect(wet.read().relations(crossingIds.west, crossingOps.joins, "out", undefined, 20)).toEqual(
      [{ from: crossingIds.west, relation: crossingOps.joins, to: crossingIds.bridge }],
    );
    expect(await restoreCrossing(wet, signal)).toMatchObject({
      revision: 1,
      route: { spanM: 28, routeLengthM: 35.5, clearWidthM: 3, headroomM: 1.8, wetWidthM: 8 },
    });
    // The declared World lock controls dispatch. An unrelated legacy pin cannot gain a
    // specialized recipe by placing a valid-looking crossing draft in the request body.
    const unsupported = new WorldJournal(genesis("f".repeat(64), "unsupported"));
    expect(await registry.handle(unsupported, serial, signal)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    empty(unsupported);
  });

  it("leaves an uncertified limit or missing join unresolved, without side effects", async () => {
    const { catalog } = await installedCrossing();
    const journal = new WorldJournal(genesis(catalog, "impossible"));
    const run = await crossingGeneration(journal);
    expect(
      await run.handle(crossingDraft(journal.head(), { minimumHeadroomM: 1.801 }), signal),
    ).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
    empty(journal);
    const draft = crossingDraft(journal.head());
    expect(
      await run.handle(
        {
          ...draft,
          commandId: "crossing:without-join",
          constraints: draft.constraints.slice(0, 2),
        },
        signal,
      ),
    ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
    empty(journal);
    // A single Street cannot play both ends just because the two requested roles have the
    // same type. Binding the exit to the entry with the other Street unused is unsupported.
    const alias = {
      ...draft,
      commandId: "crossing:aliased-ends",
      constraints: [
        ...draft.constraints.filter((c) => c.id !== "east-join"),
        author.require("east-join", crossingOps.joins, author.ref("bridge"), author.ref("west")),
      ],
    };
    expect(await run.handle(alias, signal)).toEqual({ kind: "Unresolved", reason: "Unsupported" });
    empty(journal);
  });

  it("does not publish a wider corridor claimed only by an advisory worker", async () => {
    const { catalog } = await installedCrossing(),
      initial = genesis(catalog, "adviser");
    const journal = new WorldJournal(initial),
      truth = await surveyCrossing(initial.seed, signal);
    if (!truth) throw Error("Missing actual crossing");
    const run = await crossingGeneration(journal, {
      survey: () => Promise.resolve({ ...truth, clearWidthM: 30 }),
    });
    // Search trusts this fact enough for a candidate. Fresh construction at F11 still
    // sees the actual path and neither copies its bounds nor writes the earlier proposal.
    await expect(
      run.handle(crossingDraft(journal.head(), { minimumClearWidthM: 9 }), signal),
    ).rejects.toMatchObject({ code: "InvalidProposal" });
    empty(journal);
  });
});

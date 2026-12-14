import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { rotateVector } from "@scenurgy/asset-sdk";
import { floorPolicy as p, FloorPlacement } from "@scenurgy/interior-pack";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  emptyFloorDraft,
  floorContext,
  furnishingGeneration,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { executeStaticAsset } from "../../../apps/client/assets/committed/static-asset-worker";

/** @param text - Stable fixture scope key. @returns Valid durable identity. */
const id = (text: string) => parseDurableId(text, "");
/** @param role - Caller-owned symbol. @param type - Admitted semantic class. @returns Fresh role declaration. */
const fresh = (role: string, type: string) => ({ id: role, type, reuse: "new" as const });
/** @param constraint - Stable root identity. @param operation - Installed binary predicate.
 * @param station - Named station. @param member - Named chair. @returns Director-authored hard root. */
function pair(constraint: string, operation: string, station: string, member: string) {
  return author.require(constraint, operation, author.ref(station), author.ref(member));
}

/** @param journal - Committed/recovered floor. @param station - Durable target. @param seat - Durable candidate.
 * @returns Independent signed dot product of actual chair forward and displacement to the correct station. */
function alignment(journal: WorldJournal, station: string, seat: string): number {
  const target = journal.read().asset(id("layout:" + station)),
    member = journal.read().asset(id("layout:" + seat));
  if (!target || !member) throw new Error("Missing committed pair");
  const [x, , z] = rotateVector([0, 0, 1], member.pose.rotation);
  return (
    x * (target.pose.position[0] - member.pose.position[0]) +
    z * (target.pose.position[2] - member.pose.position[2])
  );
}

it("proves a mandatory orientation against its exact assigned pair, preserves other defaults and restores without replanning", async () => {
  const { metadata, manifests } = await installedFurnishing();
  const genesis = {
    world: id("floor:orientations"),
    timeline: id("floor:main"),
    catalog: metadata.lock,
    seed: parseWorldSeed(17),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis),
    base = emptyFloorDraft(genesis);
  const telemetry = new Telemetry("test.facing", false);
  const signal = new AbortController().signal;
  const operations: FloorOperations = {
    propose: (plan, signal) => Promise.resolve(new FloorPlacement().propose(plan, { signal })),
    measure: async (job, signal) => {
      // Run the same pinned reference-geometry worker implementation the player uses.
      // Only browser transport is bypassed. The evidence still comes from real triangles.
      const packet = new TextEncoder().encode(
        canonicalJson({ ...job, manifests, setting: floorContext.setting }),
      ).buffer;
      return (
        await executeStaticAsset(
          { kind: "asset.static", version: 1, trace: {}, packet },
          telemetry,
          signal,
        )
      ).result;
    },
  };
  const entities = [
    fresh("left", p.station),
    fresh("right", p.station),
    fresh("turned", p.member),
    fresh("usual", p.member),
    fresh("ordered", p.member),
  ];
  const assignments = [
    pair("linkA", p.assigned, "left", "turned"),
    pair("linkB", p.assigned, "right", "usual"),
    pair("linkC", p.assigned, "left", "ordered"),
  ];
  const opposite = pair("hardFacing", p.away, "left", "turned");
  try {
    const reports: GenerationEvidence[] = [];
    const coordinator = await furnishingGeneration(journal, operations, {
      inspect: (report) => {
        reports.push(report);
      },
    });
    // The wrong station and two incompatible mandatory signs cannot leak an exception
    // to another table or change the journal. Root ordering is independent of match order.
    for (const [commandId, addition] of [
      ["floor:wrong", [pair("foreign", p.away, "right", "turned")]],
      ["floor:conflict", [opposite, pair("both", p.toward, "left", "turned")]],
    ] as const) {
      expect(
        await coordinator.handle(
          { ...base, commandId, entities, constraints: [...addition, ...assignments] },
          signal,
        ),
      ).toMatchObject({ kind: "Unresolved" });
      expect(journal.head().revision).toBe(0);
    }
    const draft = {
      ...base,
      entities,
      constraints: [opposite, pair("keep", p.toward, "left", "ordered"), ...assignments],
    };
    expect(await coordinator.handle(draft, signal)).toMatchObject({ kind: "Committed" });
    expect(reports).toHaveLength(1);
    const suppressed = reports[0]?.effects.filter((effect) => effect.suppressed);
    expect(suppressed).toMatchObject([
      {
        rule: p.useRule,
        roles: ["left", "turned"],
        premises: [
          { kind: "constraint", id: "linkA" },
          { kind: "constraint", id: "hardFacing" },
        ],
      },
    ]);
    expect(suppressed?.[0]?.overrides).toBeUndefined();
    expect(alignment(journal, "left", "turned")).toBeLessThan(0);
    expect(alignment(journal, "left", "ordered")).toBeGreaterThan(0);
    expect(alignment(journal, "right", "usual")).toBeGreaterThan(0);
    const cold = WorldJournal.recover(genesis, {
      head: journal.head(),
      batches: journal.batches(undefined, 10),
      receipts: journal.commandReceipts(undefined, 10),
    });
    await restoreFurnishing(
      cold,
      {
        ...operations,
        propose: () => {
          throw Error("Cold readback must retain the chosen orientation");
        },
      },
      signal,
    );
    expect(alignment(cold, "left", "turned")).toBe(alignment(journal, "left", "turned"));
    expect(alignment(cold, "right", "usual")).toBe(alignment(journal, "right", "usual"));
  } finally {
    await telemetry.shutdown();
  }
});

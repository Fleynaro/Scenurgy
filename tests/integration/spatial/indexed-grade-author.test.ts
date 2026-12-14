import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import {
  restoreRecordedLiteralElevation,
  type FixedGradePlan,
} from "@scenurgy/settlement-pack/transport/literal-elevation";
import { literalRoadMembers } from "@scenurgy/settlement-pack/transport/literal-world";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { gradeReplayCatalog } from "../../../apps/client/composition/site/grade-replay.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedIndexedLiteralGrade,
  reviewIndexedLiteralGrade,
} from "../../../apps/client/composition/transport/grade-author";
import {
  applyReviewedIndexedLiteralTerminal,
  reviewIndexedLiteralTerminal,
} from "../../../apps/client/composition/transport/literal-site";
import { id, profiles, scene, signal } from "./literal-world-fixture";

it.each(profiles)(
  "approves and cold reopens a true grade on the new indexed $pitch m terminal",
  async (profile) => {
    const kit = await siteForLock(gradeReplayCatalog);
    const { journal, genesis } = await scene(profile, kit);
    const requirement =
      profile.axis === 0
        ? { gradePermille: 200, riseMm: 4500, rampRunMm: 24000, upperRunMm: 10000 }
        : { gradePermille: 140, riseMm: 3250 };
    const rampRunMm = profile.axis === 0 ? 24000 : 26000;
    const terminal = await reviewIndexedLiteralTerminal(
      journal,
      id("grade-prefix"),
      {
        gradePermille: requirement.gradePermille,
        ...(profile.axis === 0 && { widthMm: 1250, landingMm: 2750 }),
      },
      signal,
    );
    if (!terminal) throw Error("The signed original terminal was not measured");
    const accepted = await applyReviewedIndexedLiteralTerminal(journal, terminal, signal);
    if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
    const { wedge, landing } = literalRoadMembers(accepted.outcome.hash);
    const prefix = journal.captureRootCheckpoint();
    const approval = await reviewIndexedLiteralGrade(
      journal,
      id("reviewed-grade"),
      wedge,
      requirement,
      signal,
    );
    if (!approval) throw Error("A bounded independently supported grade did not reach review");
    expect(approval).toMatchObject({
      wedge,
      riseMm: requirement.riseMm,
      rampRunMm,
      upperRunMm: requirement.upperRunMm ?? 8000,
    });
    expect(journal.captureRootCheckpoint()).toEqual(prefix);
    expect(await applyReviewedIndexedLiteralGrade(journal, { ...approval }, signal)).toMatchObject({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    const other = WorldJournal.recover(genesis, structuredClone(prefix));
    expect(await applyReviewedIndexedLiteralGrade(other, approval, signal)).toMatchObject({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    // A different exact review of the same prefix cannot win after this
    // revision, even when it would have selected the same geometry.
    const pending =
      profile.axis === 0
        ? await reviewIndexedLiteralGrade(
            journal,
            id("parallel-review"),
            wedge,
            requirement,
            signal,
          )
        : undefined;
    if (profile.axis === 0 && !pending) throw Error("Missing second exact review");
    const oldOwners = [wedge, landing].map((owner) => journal.read().asset(owner));
    const installed = await applyReviewedIndexedLiteralGrade(journal, approval, signal);
    if (installed.kind !== "Committed") throw Error(canonicalJson(installed));
    expect(installed.outcome).toMatchObject({ revision: 3, hash: approval.hash });
    expect(Object.values(installed.outcome.bindings)).toHaveLength(6);
    expect([wedge, landing].map((owner) => journal.read().asset(owner))).toEqual(oldOwners);
    if (pending)
      expect(await applyReviewedIndexedLiteralGrade(journal, pending, signal)).toMatchObject({
        kind: "Unresolved",
        reason: "Stale",
      });
    const receipt = journal.read().lastConstraint(wedge, "gradejoin:Approach.v2");
    expect(receipt?.data.version).toBe(2);
    const plan = receipt?.data.replay as FixedGradePlan | undefined;
    const [departure, crest, arrival] = plan?.stations ?? [];
    if (!plan || !departure || !crest || !arrival) throw Error("Missing retained stations");
    expect(plan.stations).toHaveLength(3);
    expect(plan.corridors).toHaveLength(2);
    expect(crest.atMm[1] - departure.atMm[1]).toBe(requirement.riseMm);
    expect(arrival.atMm[1]).toBe(crest.atMm[1]);
    expect(crest.atMm[profile.axis] - departure.atMm[profile.axis]).toBe(profile.sign * rampRunMm);
    expect(plan.feet.map(({ groundMm }) => groundMm)).toEqual([0, 0, 0, 0]);
    expect(canonicalJson(receipt)).not.toMatch(/"positions"|"indices"|"geometry"|"collision"/u);
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches.slice(0, -1)).toEqual(prefix.batches);
    expect(await applyReviewedIndexedLiteralGrade(journal, approval, signal)).toMatchObject({
      kind: "Unresolved",
      reason: "Unsupported",
    });

    const recovered = WorldJournal.recover(genesis, structuredClone(saved));
    const child = recovered.fork(id("continued-grade"));
    const exact = await restoreRecordedLiteralElevation(child, kit, wedge, signal);
    if (!exact) throw Error("Cold replay still requires an out-of-band measurement");
    expect(exact.path).toEqual([
      landing,
      installed.outcome.bindings.incline,
      installed.outcome.bindings.upper,
    ]);
    expect(exact.stock).toHaveLength(6);
    expect(exact.prior.map((part) => part.asset.owner)).toEqual([wedge, landing]);
    expect(recovered.captureRootCheckpoint()).toEqual(saved);
    expect(
      await reviewIndexedLiteralGrade(child, id("new-grade"), wedge, requirement, signal),
    ).toBeUndefined();

    // Re-signing the edited envelope alone is not proof of a different seat.
    const altered = structuredClone(saved);
    const append = altered.batches
      .at(-1)
      ?.events.find((event) => event.kind === "Constraint.Append");
    if (append?.kind !== "Constraint.Append") throw Error("Missing real grade receipt");
    const envelope = append.constraint as unknown as {
      data: { replay: { feet: { groundMm: number }[] } };
      digest: string;
    };
    const foot = envelope.data.replay.feet[0];
    if (!foot) throw Error("Missing physical footing");
    foot.groundMm += 125;
    envelope.digest = await canonicalHash(envelope.data);
    const changed = WorldJournal.recover(genesis, altered).fork(id("changed-recorded-grade"));
    expect(await restoreRecordedLiteralElevation(changed, kit, wedge, signal)).toBeUndefined();
  },
);

it("rejects an actual lower road outside the prefix's independent scope without changing World", async () => {
  const kit = await siteForLock(gradeReplayCatalog);
  const { genesis } = await scene(profiles[0], kit);
  const root = { ...genesis, world: id("occupied-by-lower-road") };
  const target = new WorldJournal(root);
  const sketch: SiteSketch = {
    size: 19,
    cellSize: 6.25,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.4, richness: 0.5, hue: 128 },
    samples: [],
    items: [],
    links: [],
    courses: [
      {
        id: "local-drive",
        layer: "road",
        vertices: [
          [8, 0],
          [8, 5],
        ],
      },
      {
        id: "lower-road",
        layer: "road",
        vertices: [
          [4, 8],
          [13, 8],
        ],
      },
    ],
  };
  const writer = await siteGeneration(target, undefined, { installation: kit });
  expect(await writer.handle(canonicalJson(siteDraft(root, sketch)), signal)).toMatchObject({
    kind: "Committed",
  });
  const { plan } = await restoreSite(target, undefined, kit);
  // The second authored course really occupies the signed centre line
  // three cells beyond the old rim. It is not simply a denied grant.
  expect(plan.tiles[plan.size * 8 + 8]).toMatchObject({ road: true, bridge: false });
  const review = await reviewIndexedLiteralTerminal(
    target,
    id("verified-short-prefix"),
    { gradePermille: 140, station: [8, 5] },
    signal,
  );
  if (!review) throw Error("The approach must terminate before the lower-road domain");
  const accepted = await applyReviewedIndexedLiteralTerminal(target, review, signal);
  if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
  const { wedge } = literalRoadMembers(accepted.outcome.hash);
  const before = target.captureRootCheckpoint();
  expect(
    await reviewIndexedLiteralGrade(
      target,
      id("outside-bounded-proof"),
      wedge,
      { riseMm: 3000, gradePermille: 140 },
      signal,
    ),
  ).toBeUndefined();
  expect(
    await reviewIndexedLiteralGrade(
      target,
      id("grade-too-short"),
      wedge,
      { riseMm: 3000, gradePermille: 140, rampRunMm: 16000 },
      signal,
    ),
  ).toBeUndefined();
  expect(target.captureRootCheckpoint()).toEqual(before);
});

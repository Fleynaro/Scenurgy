import { canonicalJson } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, sealMeshLayer } from "@scenurgy/generation";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import {
  literalRoadCapability,
  literalRoadDraft,
  literalRoadMembers,
  restoreLiteralRoadGroup,
} from "@scenurgy/settlement-pack/transport/literal-world";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { gradeReplayCatalog } from "../../../apps/client/composition/site/grade-replay.edition";
import { roadPageSite, siteForLock } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedIndexedLiteralTerminal,
  restoreIndexedLiteralPrefix,
  reviewIndexedLiteralTerminal,
} from "../../../apps/client/composition/transport/literal-site";
import {
  restoreRecordedGradeDisplay,
  restoreSiteRoadDisplay,
} from "../../../apps/client/rendering/site/transport/grade-display";
import { id, profiles, scene, signal } from "./literal-world-fixture";

it.each(profiles)(
  "commits and cold recovers a fresh original supported terminal at $pitch m pitch",
  async (profile) => {
    const kit = await siteForLock(gradeReplayCatalog);
    const { journal, genesis, original } = await scene(profile, kit);
    const before = journal.snapshot();
    // No submitted vertex, path angle, old-rim height, foundation or
    // policy callback. The originally drawn boundary hub is not free.
    const review = await reviewIndexedLiteralTerminal(
      journal,
      id("indexed-append"),
      {
        gradePermille: profile.axis === 0 ? 200 : 140,
        ...(profile.axis === 0 && { widthMm: 1250, landingMm: 2750 }),
      },
      signal,
    );
    if (!review) throw Error("Missing real indexed terminal review");
    expect(review.station).toEqual(profile.axis === 0 ? [13, 8] : [8, 5]);
    expect(review.command).toContain("site-free/1:");
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.captureRootCheckpoint()).toEqual(original);
    expect(await applyReviewedIndexedLiteralTerminal(journal, { ...review }, signal)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    const result = await applyReviewedIndexedLiteralTerminal(journal, review, signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    expect(result.outcome.hash).toBe(review.hash);
    expect(result.outcome.revision).toBe(2);
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches[0]).toEqual(original.batches[0]);
    const members = literalRoadMembers(review.hash);
    expect(Object.values(result.outcome.bindings).sort()).toEqual(Object.values(members).sort());
    const copy = WorldJournal.recover(genesis, structuredClone(saved));
    const child = copy.fork(id("cold-indexed-prefix"));
    const read = await restoreIndexedLiteralPrefix(child, members.wedge, signal);
    if (!read) throw Error("Missing physical prefix after cold Continue");
    expect(read.map((part) => part.asset.owner)).toEqual([members.wedge, members.landing]);
    for (const { mesh, asset } of read) {
      expect(asset).toEqual(journal.read().asset(asset.owner));
      expect(mesh.geometry.indices).toHaveLength(36);
      expect(mesh.collision.indices).toHaveLength(36);
      expect(await sealMeshLayer(mesh)).toHaveProperty("collision");
    }
    const { plan } = await restoreSite(child, undefined, kit);
    const optical = await restoreSiteRoadDisplay(
      child,
      kit,
      plan,
      members.wedge,
      signal,
      "archive",
    );
    expect(optical?.kind).toBe("prefix");
    expect(optical?.geometry.owners.map(({ id }) => id)).toEqual([members.wedge, members.landing]);
    expect(await restoreRecordedGradeDisplay(child, kit, plan, signal)).toBeUndefined();
    expect(
      await restoreSiteRoadDisplay(child, kit, plan, members.wedge, signal, "active-root"),
    ).toBeUndefined();
    expect(copy.captureRootCheckpoint()).toEqual(saved);
    expect(
      await reviewIndexedLiteralTerminal(child, id("forged"), { gradePermille: 140 }, signal),
    ).toBeUndefined();
    expect(await restoreIndexedLiteralPrefix(child, id("unlinked"), signal)).toBeUndefined();
  },
);

it("rejects two real admissible terminals, a degree-three junction and a signed through-mouth", async () => {
  const kit = await siteForLock(gradeReplayCatalog);
  const { genesis, journal } = await scene(profiles[0], kit);
  const { plan, request } = await restoreSite(journal, undefined, kit);
  const frontier = planSiteFrontier(request, plan, kit.stock, kit);
  if (frontier.kind !== "Planned") throw Error(frontier.detail);
  const mouth = frontier.ports.find((p) => p.kind === "road");
  if (!mouth) throw Error("Missing genuinely signed through-mouth");
  expect(
    await reviewIndexedLiteralTerminal(
      journal,
      id("through-mouth"),
      {
        station: mouth.at,
        gradePermille: 140,
      },
      signal,
    ),
  ).toBeUndefined();

  const root = { ...genesis, world: id("existing-junction") };
  const target = new WorldJournal(root);
  const sketch: SiteSketch = {
    size: 19,
    cellSize: 6.25,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.4, hue: 91, richness: 0.32 },
    items: [],
    links: [],
    samples: [],
    courses: [
      {
        id: "through",
        layer: "road",
        vertices: [
          [6, 8],
          [12, 8],
        ],
      },
      {
        id: "driveway",
        layer: "road",
        vertices: [
          [9, 8],
          [9, 12],
        ],
      },
    ],
  };
  const writer = await siteGeneration(target, undefined, { installation: kit });
  expect(await writer.handle(canonicalJson(siteDraft(root, sketch)), signal)).toMatchObject({
    kind: "Committed",
  });
  const saved = target.captureRootCheckpoint();
  expect(
    await reviewIndexedLiteralTerminal(target, id("ambiguous"), { gradePermille: 140 }, signal),
  ).toBeUndefined();
  expect(
    await reviewIndexedLiteralTerminal(
      target,
      id("occupied-hub"),
      {
        station: [9, 8],
        gradePermille: 140,
      },
      signal,
    ),
  ).toBeUndefined();
  for (const [i, station] of [
    [6, 8],
    [12, 8],
  ] as const) {
    expect(
      await reviewIndexedLiteralTerminal(
        target,
        id("pin-" + String(i)),
        {
          station: [i, station],
          gradePermille: 140,
        },
        signal,
      ),
    ).toMatchObject({ station: [i, station] });
  }
  expect(target.captureRootCheckpoint()).toEqual(saved);
});

it("never interprets the historical opaque aperture as new indexed authority", async () => {
  const kit = await siteForLock(gradeReplayCatalog);
  const old = await scene(profiles[0], kit);
  const receiver = new InstalledLayoutRegistry([
    literalRoadCapability(kit, old.reader(old.journal).ports),
  ]);
  const accepted = await receiver.handle(
    old.journal,
    literalRoadDraft(old.journal.head(), id("old-callback"), old.selection),
    signal,
  );
  if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
  const root = WorldJournal.recover(old.genesis, old.journal.captureRootCheckpoint());
  const child = root.fork(id("legacy-continued"));
  const { wedge } = literalRoadMembers(accepted.outcome.hash);
  expect(await restoreIndexedLiteralPrefix(child, wedge, signal)).toBeUndefined();
  expect(
    await restoreLiteralRoadGroup(child, kit, wedge, old.reader(child).ports, signal),
  ).toHaveLength(2);
  expect((await roadPageSite()).metadata.lock).not.toBe(kit.metadata.lock);
});

it("keeps a stopped exact Player terminal review saveable with no connector published", async () => {
  const kit = await siteForLock(gradeReplayCatalog);
  const { journal, original } = await scene(profiles[0], kit);
  const command = id("stop-fresh-reviewed-prefix");
  const review = await reviewIndexedLiteralTerminal(
    journal,
    command,
    { gradePermille: 140 },
    signal,
  );
  if (!review) throw Error("Missing true terminal");
  const stop = new AbortController();
  let verified = false;
  await expect(
    applyReviewedIndexedLiteralTerminal(journal, review, stop.signal, {
      trace(decision) {
        if (decision.phase === "verification" && decision.outcome === "verified") {
          verified = true;
          stop.abort();
        }
      },
    }),
  ).rejects.toMatchObject({ code: "Cancelled" });
  expect(verified).toBe(true);
  const checkpoint = journal.captureRootCheckpoint();
  expect(checkpoint.batches).toEqual(original.batches);
  expect(checkpoint.head.revision).toBe(original.head.revision);
  expect(checkpoint.head.commandCursor).toBe(original.head.commandCursor + 1);
  expect(journal.receipt(command)).toMatchObject({
    kind: "Cancelled",
    outcome: { commandId: command, hash: review.hash },
  });
});

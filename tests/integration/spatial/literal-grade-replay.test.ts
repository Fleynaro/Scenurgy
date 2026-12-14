import { canonicalHash, canonicalJson, GenerationGateway } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import {
  habitatSitePack,
  layeredRoadSitePack,
  restoreSite,
  siteContext,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import {
  installLiteralElevation,
  literalElevationCapability,
  literalLiftDraft,
  restoreLiteralElevation,
  restoreRecordedLiteralElevation,
} from "@scenurgy/settlement-pack/transport/literal-elevation";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { gradeReplayCatalog } from "../../../apps/client/composition/site/grade-replay.edition";
import { roadPageSite, siteForLock } from "../../../apps/client/composition/site-installation";
import {
  activateLiteralGradeContacts,
  readRecordedGradeContacts,
} from "../../../apps/client/rendering/site/transport/literal-contacts";
import { sameDraw } from "../../../apps/client/rendering/site/transport/display-streams";
import { restoreRecordedGradeDisplay } from "../../../apps/client/rendering/site/transport/grade-display";
import { native } from "../physics/static-contact-scene";
import { mounted } from "./literal-approach-fixture";
import { id, profiles, signal } from "./literal-world-fixture";

it.each(profiles)(
  "reopens the exact v2 approach with no runtime ports at $pitch m pitch",
  async (profile) => {
    const kits = [habitatSitePack, layeredRoadSitePack];
    const kit = await siteForLock(gradeReplayCatalog);
    const legacy = await installLiteralElevation(kits);
    expect(kit.metadata.lock).not.toBe(legacy.metadata.lock);
    expect((await roadPageSite()).metadata.lock).toBe(
      "c67002496534122db9b89c753ec6c02442f0a23f5933d0117e575c557cfe1203",
    );
    const { a, request, selection, use } = await mounted(profile, kit);
    const ports = use(a.cold);
    const writer = new InstalledLayoutRegistry([literalElevationCapability(kit, ports.ports)]);
    const answer = await writer.handle(a.cold, request, signal);
    if (answer.kind !== "Committed") throw Error(canonicalJson({ answer, reads: ports.reads() }));
    expect(ports.reads()).toBe(1); // F11 uses the installed source resolver, never the review callback.
    const saved = a.cold.captureRootCheckpoint();
    const exact = a.cold.read().lastConstraint(selection.wedge, "gradejoin:Approach.v2");
    expect(exact?.data).toMatchObject({ version: 2, replay: { source: a.selection.source } });
    expect(canonicalJson(exact?.data).length).toBeLessThan(8000);
    expect(canonicalJson(exact?.data)).not.toMatch(/"positions"|"indices"|"geometry"|"collision"/u);
    expect(a.cold.read().lastConstraint(selection.wedge, "gradejoin:Approach.v1")).toBeUndefined();

    const restored = WorldJournal.recover(a.old.genesis, structuredClone(saved));
    const cold = restored.fork(id("recorded-grade"));
    // This is a fresh installed reader; only the retained journal/lock and member are inputs.
    const fresh = await siteForLock(cold.head().catalog);
    const group = await restoreRecordedLiteralElevation(cold, fresh, selection.wedge, signal);
    if (!group) throw Error("Named or external ports were still needed for replay");
    expect(group.stock).toHaveLength(6);
    expect(group.path[0]).toBe(a.members.landing);
    expect(group.prior.map(({ asset }) => asset.owner)).toEqual([
      a.members.wedge,
      a.members.landing,
    ]);
    const { plan } = await restoreSite(cold, undefined, fresh);
    const original = buildSiteGeometry(plan, "near", 0, plan.size, undefined, fresh.stock);
    const visible = await restoreRecordedGradeDisplay(cold, fresh, plan, signal);
    if (!visible) throw Error("Complete v2 optics could not be published");
    expect(visible.geometry.owners.map(({ id: owner }) => owner).sort()).toEqual(
      [
        ...group.prior.map(({ asset }) => asset.owner),
        ...group.stock.map(({ owner }) => owner),
      ].sort(),
    );
    expect(
      original.batches.every((draw, i) => {
        const actual = visible.geometry.batches[i];
        return actual && sameDraw(draw, actual);
      }),
    ).toBe(true);
    expect(await restoreRecordedGradeDisplay(a.cold, fresh, plan, signal)).toBeUndefined(); // Live writer, not an archived continuation.
    const added = visible.geometry.batches.slice(original.batches.length);
    expect(
      added.flatMap(({ parts }) => [...parts]).find(({ owner }) => owner === selection.wedge)?.part,
    ).toBe("road");
    const access = await readRecordedGradeContacts(cold, selection.wedge, signal);
    if (!access) throw Error("No recorded grade contact handoff");
    expect(access.grant.pins).toHaveLength(9);
    await native(async (scene, engine) => {
      const lease = await activateLiteralGradeContacts(scene, access, signal);
      if (!lease) throw Error("No exact cold native activation");
      expect(lease.current().covered).toEqual(access.grant.covered);
      expect(engine.getBodies()).toHaveLength(9);
      lease.dispose();
      expect(engine.getBodies()).toHaveLength(0);
    });
    expect(
      await restoreRecordedLiteralElevation(cold, legacy, selection.wedge, signal),
    ).toBeUndefined();
    expect(
      await restoreRecordedLiteralElevation(cold, fresh, id("not-a-retained-wedge"), signal),
    ).toBeUndefined();
    expect(
      await restoreLiteralElevation(cold, fresh, selection.wedge, use(cold).ports, signal),
    ).toBeUndefined();
    expect(restored.captureRootCheckpoint()).toEqual(saved);

    // Even after recomputing the edited appendix's byte hash, the install must
    // independently find the real footing at the original pinned elevation.
    const changed = structuredClone(saved);
    const envelope = changed.batches.at(-1)?.events.find((e) => e.kind === "Constraint.Append");
    if (envelope?.kind !== "Constraint.Append") throw Error("Absent v2 archive record");
    const detached = envelope.constraint as unknown as {
      data: { replay: { feet: { groundMm: number }[] } };
      digest: string;
    };
    const foot = detached.data.replay.feet[0];
    if (!foot) throw Error("Absent exact registered footing");
    foot.groundMm += 125;
    detached.digest = await canonicalHash(detached.data);
    const forged = WorldJournal.recover(a.old.genesis, changed).fork(id("rewritten-grade"));
    expect(await restoreRecordedGradeDisplay(forged, fresh, plan, signal)).toBeUndefined();
    expect(
      await restoreRecordedLiteralElevation(forged, fresh, selection.wedge, signal),
    ).toBeUndefined();
  },
);

it("uses the same full indexed original when a 33-cell Site needs row-stripped worker rendering", async () => {
  const kit = await siteForLock(gradeReplayCatalog);
  const { a, request, use } = await mounted({ ...profiles[0], seed: 2647771, size: 33 }, kit);
  const writer = new InstalledLayoutRegistry([literalElevationCapability(kit, use(a.cold).ports)]);
  const appended = await writer.handle(a.cold, request, signal);
  expect(appended.kind).toBe("Committed");
  const cold = WorldJournal.recover(a.old.genesis, a.cold.captureRootCheckpoint()).fork(
    id("wide-recorded-grade"),
  );
  const { plan } = await restoreSite(cold, undefined, kit);
  expect(plan.size).toBe(33);
  const original = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const firstBand = buildSiteGeometry(plan, "near", 0, 8, undefined, kit.stock);
  expect(
    firstBand.batches.some((draw, i) => {
      const full = original.batches[i];
      return !full || !sameDraw(draw, full);
    }),
  ).toBe(true);
  const complete = await restoreRecordedGradeDisplay(cold, kit, plan, signal);
  if (!complete) throw Error("The retained complete grade must not depend on worker row partition");
  expect(complete.geometry.coverage.endRow).toBe(33);
  expect(complete.geometry.owners).toHaveLength(8);
  expect(
    original.batches.every((draw, i) => {
      const actual = complete.geometry.batches[i];
      return actual && sameDraw(draw, actual);
    }),
  ).toBe(true);
}, 10000);

/** @param world - Exact signed prefix under live authority. @param command -
 * Original bytes to review. @param kit - Actually linked edition. @returns
 * The normal, exact immutable admission used by the installed layout registry. */
async function approval(
  world: WorldJournal,
  command: string | GenerationDraft,
  kit: Awaited<ReturnType<typeof siteForLock>>,
) {
  const snapshot = world.snapshot();
  const { world: id, timeline, catalog, seed } = snapshot.head;
  // Independently use the installed operation's fixed centred local envelope,
  // never an authority derived from arbitrary draft coordinates.
  const admitted = await new GenerationGateway(kit.metadata, {
    world: id,
    timeline,
    seed,
    catalogId: catalog,
    context: siteContext,
    scope: { frame: siteFrame, min: [-64, -64, -64], max: [64, 64, 64] },
    allowPartial: false,
    allowLocalRules: false,
  }).admit(command);
  if (admitted.kind !== "Admitted") throw Error("Expected an admitted grade request");
  return { review: { ...snapshot, hash: admitted.hash }, commandId: admitted.ir.commandId };
}

it.each(profiles)(
  "keeps an approved $pitch m grade saveable when stopped after independent F11 verification",
  async (profile) => {
    const kit = await siteForLock(gradeReplayCatalog);
    const { a, request, selection, use } = await mounted(profile, kit);
    const world = a.cold;
    const old = world.captureRootCheckpoint();
    const { review, commandId } = await approval(world, request, kit);
    const ports = use(world);
    const life = new AbortController();
    let atF11 = false;
    const receiver = new InstalledLayoutRegistry([literalElevationCapability(kit, ports.ports)], {
      trace(event) {
        // All real original geometry and stock have independently verified.
        // Cancel before the existing writer can publish the prepared proposal.
        if (event.phase === "verification" && event.outcome === "verified") {
          atF11 = true;
          life.abort();
        }
      },
    });
    await expect(receiver.handle(world, request, life.signal, review)).rejects.toMatchObject({
      code: "Cancelled",
    });
    expect(atF11).toBe(true);
    expect(ports.reads()).toBe(1);
    expect(world.read()).toBe(review.view);
    const saved = world.captureRootCheckpoint();
    expect(saved.batches).toEqual(old.batches);
    expect(saved.head.revision).toBe(old.head.revision);
    expect(saved.head.nextSequence).toBe(old.head.nextSequence);
    expect(saved.head.commandCursor).toBe(old.head.commandCursor + 1);
    expect(world.receipt(commandId)).toMatchObject({
      kind: "Cancelled",
      outcome: { commandId, hash: review.hash },
    });
    expect(world.read().lastConstraint(selection.wedge, "gradejoin:Approach.v2")).toBeUndefined();
    const restored = WorldJournal.recover(a.old.genesis, structuredClone(saved));
    expect(restored.captureRootCheckpoint()).toEqual(saved);
    const nextPorts = use(restored);
    const restoreReceiver = new InstalledLayoutRegistry([
      literalElevationCapability(kit, nextPorts.ports),
    ]);
    expect(await restoreReceiver.handle(restored, request, signal)).toMatchObject({
      kind: "GenerationFinalized",
      receipt: { kind: "Cancelled" },
    });
    expect(nextPorts.reads()).toBe(0);

    // A fresh approval can still add an exact supported grade to the original prefix.
    const retry = canonicalJson(
      literalLiftDraft(restored.head(), id("fresh-reviewed-lift"), selection),
    );
    const next = await approval(restored, retry, kit);
    expect(await restoreReceiver.handle(restored, retry, signal, next.review)).toMatchObject({
      kind: "Committed",
      outcome: { revision: old.head.revision + 1 },
    });
    expect(nextPorts.reads()).toBe(1);
    const archive = restored.captureRootCheckpoint();
    expect(archive.batches.slice(0, -1)).toEqual(old.batches);
    const child = WorldJournal.recover(a.old.genesis, archive).fork(id("finished-reviewed-grade"));
    expect(
      await restoreRecordedLiteralElevation(child, kit, selection.wedge, signal),
    ).toBeDefined();
  },
);

it.each(["unreviewed v2", "reviewed v1"] as const)(
  "keeps a stopped %s grade eligible for the same authorized retry",
  async (edition) => {
    const legacy = edition === "reviewed v1";
    const kit = legacy
      ? await installLiteralElevation([habitatSitePack, layeredRoadSitePack])
      : await siteForLock(gradeReplayCatalog);
    const { a, request, use } = await mounted(profiles[0], kit);
    const world = a.cold;
    const old = world.captureRootCheckpoint();
    const { commandId, review } = await approval(world, request, kit);
    const life = new AbortController();
    const ports = use(world);
    const receiver = new InstalledLayoutRegistry([literalElevationCapability(kit, ports.ports)], {
      trace(event) {
        if (event.phase === "verification" && event.outcome === "verified") life.abort();
      },
    });
    await expect(
      receiver.handle(world, request, life.signal, legacy ? review : undefined),
    ).rejects.toMatchObject({
      code: "Cancelled",
    });
    expect(world.receipt(commandId)).toBeUndefined();
    expect(() => world.captureRootCheckpoint()).toThrow(
      "Cannot checkpoint unresolved command claims",
    );
    expect(world.head().revision).toBe(old.head.revision);
    const retry = new InstalledLayoutRegistry([literalElevationCapability(kit, ports.ports)]);
    expect(await retry.handle(world, request, signal, legacy ? review : undefined)).toMatchObject({
      kind: "Committed",
    });
    const recovered = world.captureRootCheckpoint();
    expect(recovered.batches.slice(0, -1)).toEqual(old.batches);
    expect(recovered.receipts.at(-1)).toMatchObject({ kind: "Committed", outcome: { commandId } });
  },
);

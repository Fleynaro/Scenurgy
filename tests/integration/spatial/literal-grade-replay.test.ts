import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { habitatSitePack, layeredRoadSitePack } from "@scenurgy/settlement-pack/specialists";
import {
  installLiteralElevation,
  literalElevationCapability,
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
    expect(
      await restoreRecordedLiteralElevation(forged, fresh, selection.wedge, signal),
    ).toBeUndefined();
  },
);

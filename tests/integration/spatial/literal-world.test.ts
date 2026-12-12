import { canonicalJson } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  habitatSitePack,
  installSiteProviders,
  layeredRoadSitePack,
} from "@scenurgy/settlement-pack/specialists";
import {
  literalRoadCapability,
  literalRoadDraft,
  literalRoadMembers,
  restoreLiteralRoadGroup,
} from "@scenurgy/settlement-pack/transport/literal-world";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { id, profiles, scene, signal } from "./literal-world-fixture";

const exactLegacy = "c67002496534122db9b89c753ec6c02442f0a23f5933d0117e575c557cfe1203";

it.each(profiles)(
  "commits both independently supported owners and cold-renews the exact free end at $pitch m",
  async (profile) => {
    const { kit, journal, genesis, selection, original, reader } = await scene(profile);
    const { source } = selection;
    const initial = journal.read().asset(source);
    const initialHistory = journal.birthBatch(source);
    const live = reader(journal);
    const registry = new InstalledLayoutRegistry([literalRoadCapability(kit, live.ports)]);
    const request = literalRoadDraft(journal.head(), id("build"), selection);
    const answer = await registry.handle(journal, request, signal);
    if (answer.kind !== "Committed")
      throw Error(
        canonicalJson({ answer, liveChecks: live.checks(), livePermits: live.permits() }),
      );
    expect(live.checks()).toBe(2);
    expect(live.permits()).toBe(1);
    const members = literalRoadMembers(answer.outcome.hash);
    const group = journal.birthBatch(members.wedge);
    expect(group?.events.map(({ kind }) => kind)).toEqual([
      "Entity.Genesis",
      "Entity.Genesis",
      "Asset.Bind",
      "Asset.Bind",
    ]);
    expect(journal.birthBatch(members.landing)).toBe(group);
    expect(journal.head().revision).toBe(original.head.revision + 1);
    expect(journal.birthBatch(source)).toBe(initialHistory);
    expect(journal.read().asset(source)).toBe(initial);
    const wedge = journal.read().asset(members.wedge);
    const landed = journal.read().asset(members.landing);
    expect(wedge?.recipe.provider).toBe("roadjoin:build.transition");
    expect(landed?.recipe.provider).toBe("roadjoin:build.landing");
    expect(wedge?.recipe.construction).toMatchObject({
      roadJoin: { source, sourceRecipe: initial?.recipe.digest },
    });
    const stored = canonicalJson(wedge?.recipe.construction);
    expect(stored).not.toMatch(/"fromM"|"toMm"|"positions"|"indices"/u);
    await expect(registry.handle(journal, request, signal)).resolves.toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(live.checks()).toBe(2);

    const save = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, structuredClone(save));
    const ownReceipt = reader(cold);
    const coldPair = await restoreLiteralRoadGroup(
      cold,
      kit,
      members.wedge,
      ownReceipt.ports,
      signal,
    );
    expect(coldPair?.map(({ asset }) => asset)).toEqual([wedge, landed]);
    expect(ownReceipt.checks()).toBe(1);
    expect(ownReceipt.permits()).toBe(0);
    const fork = cold.fork(id("continue"));
    const readback = reader(fork);
    const restored = await restoreLiteralRoadGroup(
      fork,
      kit,
      members.wedge,
      readback.ports,
      signal,
    );
    if (!restored) throw Error("Missing physical cold pair");
    expect(restored.map(({ asset }) => asset)).toEqual([wedge, landed]);
    expect(restored.map(({ mesh }) => mesh.collision.indices.length)).toEqual([36, 36]);
    expect(readback.checks()).toBe(1);
    expect(readback.permits()).toBe(0);
    const ordinary = await installSiteProviders([habitatSitePack, layeredRoadSitePack]);
    expect(ordinary.metadata.lock).toBe(exactLegacy);
    expect(ordinary.stock.rows.map(({ provider }) => provider)).toEqual(
      kit.stock.rows.map(({ provider }) => provider),
    );
    expect(
      await restoreLiteralRoadGroup(fork, ordinary, members.wedge, readback.ports, signal),
    ).toBeUndefined();

    const broken = reader(fork, (o) => {
      const p = o.pavement.collision.positions.slice();
      for (let i = 0; i < p.length; i += 3)
        if (p[i + profile.axis] === o.fromM[profile.axis])
          p[i + 1] = Math.fround(o.fromM[1] + 2 ** -22);
      return {
        ...o,
        pavement: { ...o.pavement, collision: { ...o.pavement.collision, positions: p } },
      };
    });
    expect(
      await restoreLiteralRoadGroup(fork, kit, members.wedge, broken.ports, signal),
    ).toBeUndefined();
    expect(cold.captureRootCheckpoint()).toEqual(save);
  },
);

it("keeps the prior retained Site unchanged when native support disappears during independent F11", async () => {
  const { kit, journal, selection, reader } = await scene(profiles[0]);
  const readback = reader(journal, (o, call) =>
    call === 1
      ? o
      : {
          ...o,
          soil: {
            ...o.soil,
            collision: {
              ...o.soil.collision,
              positions: o.soil.collision.positions.map((value, i) =>
                i % 3 === 1 ? value - 0.125 : value,
              ),
            },
          },
        },
  );
  const registry = new InstalledLayoutRegistry([literalRoadCapability(kit, readback.ports)]);
  const head = journal.head(),
    view = journal.read(),
    body = view.asset(selection.source);
  const unauthorized = literalRoadDraft(head, id("other-bank"), {
    ...selection,
    aperture: "not-nominated",
  });
  await expect(registry.handle(journal, unauthorized, signal)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  expect(readback.checks()).toBe(0);
  const request = literalRoadDraft(head, id("corrupt-native"), selection);
  await expect(registry.handle(journal, request, signal)).rejects.toMatchObject({
    code: "InvalidProposal",
  });
  expect(readback.checks()).toBe(2);
  expect(journal.head()).toBe(head);
  expect(journal.read()).toBe(view);
  expect(journal.read().asset(selection.source)).toBe(body);
  expect(journal.batches(undefined, 8)).toHaveLength(1);
});

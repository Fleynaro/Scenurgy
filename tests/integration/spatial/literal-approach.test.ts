import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  proposeLiteralElevatedApproach,
  type LiteralApproachSurvey,
} from "@scenurgy/settlement-pack/transport/literal-approach";
import { restoreLiteralRoadGroup } from "@scenurgy/settlement-pack/transport/literal-world";
import {
  literalElevationCapability,
  literalLiftDraft,
  literalLiftMembers,
  restoreLiteralElevation,
} from "@scenurgy/settlement-pack/transport/literal-elevation";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { district, liftRoles, mounted } from "./literal-approach-fixture";
import { id, profiles, signal } from "./literal-world-fixture";

it.each(profiles)(
  "follows real retained pavement into separately supported elevated stock at $pitch m pitch",
  async (p) => {
    const a = await district(p);
    const result = proposeLiteralElevatedApproach(a.demand, a.survey, signal);
    if (result.kind !== "Verified") throw Error(canonicalJson(result));
    expect(result.literal).toEqual({ pavement: a.selection.source, wedge: a.members.wedge });
    expect(result.path).toEqual([a.members.landing, a.rampId, a.deckId]);
    expect(
      result.district.supports.map(({ lane, proof }) => [lane, proof.bearings.length]),
    ).toEqual(
      [
        [a.deckId, 2],
        [a.rampId, 2],
      ].sort(([x], [y]) => String(x).localeCompare(String(y))),
    );
    expect(
      result.district.supports.flatMap(({ proof }) =>
        proof.bearings.map(({ evidence }) => evidence.foundation),
      ),
    ).toEqual(Array(4).fill(a.selection.source));
    const ramp = result.district.value.network.links.find(({ id: owner }) => owner === a.rampId);
    expect(ramp?.mesh.geometry.indices).not.toEqual(ramp?.mesh.collision.indices);
    const stops = new Map(result.district.value.network.stops.map(({ id, atMm }) => [id, atMm]));
    const top = ramp && stops.get(ramp.to);
    expect((top?.[1] ?? 0) - a.demand.exit.atMm[1]).toBe(a.run.rise);
    expect(Math.abs((top?.[p.axis] ?? 0) - a.demand.exit.atMm[p.axis])).toBe(a.run.length);
    expect(
      proposeLiteralElevatedApproach(
        {
          ...a.demand,
          district: {
            ...a.demand.district,
            gradePermille: Math.ceil((a.run.rise * 1000) / a.run.length) - 1,
          },
        },
        a.survey,
        signal,
      ).kind,
    ).not.toBe("Verified");
    expect(a.cold.captureRootCheckpoint()).toEqual(a.checkpoint);
  },
);

it("rejects two plausible links when the one measured ramp footing lacks native support, and a true reverse bypass", async () => {
  const a = await district(profiles[1]);
  const negative: LiteralApproachSurvey = {
    ...a.survey,
    elevated: {
      ...a.survey.elevated,
      candidates(lane, network) {
        const options = a.survey.elevated.candidates(lane, network);
        if (lane.id !== a.rampId) return options;
        return options.map((option, i) =>
          i
            ? option
            : {
                ...option,
                foundation: {
                  ...option.foundation,
                  collision: {
                    ...option.foundation.collision,
                    positions: option.foundation.collision.positions.map((v, j) =>
                      j % 3 === 1 ? v - 0.125 : v,
                    ),
                  },
                },
              },
        );
      },
    },
  };
  expect(proposeLiteralElevatedApproach(a.demand, negative, signal)).toMatchObject({
    kind: "Unresolved",
    district: { kind: "Unknown", reason: "SearchExhausted" },
  });

  const l = a.survey.retained.to;
  expect(
    proposeLiteralElevatedApproach(
      a.demand,
      {
        ...a.survey,
        retained: {
          ...a.survey.retained,
          to: {
            ...l,
            collision: {
              ...l.collision,
              positions: l.collision.positions.map((v, i) => (i % 3 === 1 ? v + 0.125 : v)),
            },
          },
        },
      },
      signal,
    ),
  ).toEqual({ kind: "Rejected", reason: "LiteralContact" });
  const reverse = {
    ...a.demand,
    district: {
      ...a.demand.district,
      corridors: a.demand.district.corridors.map((corridor) => ({
        ...corridor,
        lane: { ...corridor.lane, traffic: "both" as const },
      })),
    },
  };
  // Both render/native chains really admit reverse traffic if it is allowed.
  expect(
    proposeLiteralElevatedApproach(
      {
        ...reverse,
        district: {
          ...reverse.district,
          forbidden: [],
          required: [{ from: reverse.destination, to: reverse.exit.id }],
        },
      },
      a.survey,
      signal,
    ),
  ).toMatchObject({
    kind: "Verified",
    district: {
      value: {
        evidence: {
          paths: [
            [a.deckId, a.rampId],
            [a.rampId, a.deckId],
          ],
        },
      },
    },
  });
  expect(proposeLiteralElevatedApproach(reverse, a.survey, signal)).toMatchObject({
    kind: "Unresolved",
    district: { kind: "Rejected", reason: "Topology" },
  });
  expect(a.cold.captureRootCheckpoint()).toEqual(a.checkpoint);
});

it.each(profiles)(
  "mounts and renews the exact supported upper route in the World at $pitch m",
  async (profile) => {
    const { a, kit, request, selection, before, use } = await mounted(profile);
    const originalIds = [a.selection.source, a.members.wedge, a.members.landing];
    const oldBindings = originalIds.map((owner) => a.cold.read().asset(owner));
    const live = use(a.cold);
    const registry = new InstalledLayoutRegistry([literalElevationCapability(kit, live.ports)]);
    const answer = await registry.handle(a.cold, request, signal);
    if (answer.kind !== "Committed")
      throw Error(canonicalJson({ answer, reads: live.reads(), old: live.oldReads() }));
    expect(live.permits()).toBe(1);
    expect(live.reads()).toBe(2);
    expect(live.oldReads()).toBe(2);
    expect(a.cold.head().revision).toBe(before.head.revision + 1);
    const slots = literalLiftMembers(answer.outcome.hash, liftRoles);
    const [first] = slots;
    if (!first) throw Error("No allocated lifted stock");
    const batch = a.cold.birthBatch(first.owner);
    expect(batch?.events).toHaveLength(13);
    expect(batch?.events.map((event) => event.kind)).toEqual([
      ...Array<string>(6).fill("Entity.Genesis"),
      "Constraint.Append",
      ...Array<string>(6).fill("Asset.Bind"),
    ]);
    for (const { owner } of slots) expect(a.cold.birthBatch(owner)).toBe(batch);
    expect(originalIds.map((owner) => a.cold.read().asset(owner))).toEqual(oldBindings);

    const saved = a.cold.captureRootCheckpoint();
    const recovered = WorldJournal.recover(a.old.genesis, structuredClone(saved));
    const fork = recovered.fork(id("lift-continue"));
    const read = use(fork);
    const result = await restoreLiteralElevation(fork, kit, selection.wedge, read.ports, signal);
    if (!result)
      throw Error(
        "Missing inherited verified lift: " +
          canonicalJson({ reads: read.reads(), old: read.oldReads() }),
      );
    const ramp = slots.find(({ role }) => role === "incline");
    const upper = slots.find(({ role }) => role === "upper");
    expect(result.path).toEqual([a.members.landing, ramp?.owner, upper?.owner]);
    expect(result.stock.map(({ owner }) => owner).sort()).toEqual(
      slots.map(({ owner }) => owner).sort(),
    );
    expect(result.stock.filter(({ kind }) => kind === "bearing")).toHaveLength(4);
    expect(result.prior.map(({ asset }) => asset.owner)).toEqual([
      a.members.wedge,
      a.members.landing,
    ]);
    expect(
      result.stock.every(
        ({ collision, geometry }) => collision.indices.length && geometry.indices.length,
      ),
    ).toBe(true);
    expect(read.permits()).toBe(0);
    expect(read.reads()).toBe(1);
    expect(
      await restoreLiteralRoadGroup(fork, kit, selection.wedge, read.ports.literal, signal),
    ).toBeUndefined();
    expect(recovered.captureRootCheckpoint()).toEqual(saved);

    // Even a genuinely accepted later logical-only event is outside this bounded
    // historical-cut edition. It cannot become an implicit occupancy exception.
    const lateOwner = id("late-logical-observation");
    const lateHead = fork.head();
    const cmd = fork.begin(
      {
        world: lateHead.world,
        timeline: lateHead.timeline,
        catalog: lateHead.catalog,
        expectedRevision: lateHead.revision,
        commandId: id("unrelated-later-command"),
        hash: await canonicalHash({ lateOwner, revision: lateHead.revision }),
      },
      {
        world: lateHead.world,
        timeline: lateHead.timeline,
        continuity: id("unrelated-continuity"),
        genesisTypes: ["roadjoin:Transition"],
        roles: ["logical"],
        subjectGenesis: [],
        destroyIds: [],
      },
    );
    if (cmd.kind !== "Attempt") throw Error("No independent control attempt");
    fork.commit(
      await fork.prepare(
        cmd.attempt,
        {
          events: [
            { kind: "Entity.Genesis", entity: { id: lateOwner, types: ["roadjoin:Transition"] } },
          ],
          bindings: { logical: lateOwner },
        },
        () => true,
      ),
    );
    expect(fork.read().entity(lateOwner)?.status).toBe("live");
    expect(
      await restoreLiteralElevation(fork, kit, selection.wedge, read.ports, signal),
    ).toBeUndefined();
    expect(read.reads()).toBe(1);
    await expect(registry.handle(a.cold, request, signal)).resolves.toMatchObject({
      kind: "GenerationFinalized",
    });
  },
);

it.each(["native-foot", "prior-rim"] as const)(
  "rolls back the entire new suffix on %s drift during F11",
  async (fault) => {
    const { a, kit, request, use, before } = await mounted(profiles[1]);
    const live = use(a.cold, fault);
    const registry = new InstalledLayoutRegistry([literalElevationCapability(kit, live.ports)]);
    const head = a.cold.head(),
      world = a.cold.read();
    await expect(registry.handle(a.cold, request, signal)).rejects.toMatchObject({
      code: "InvalidProposal",
    });
    expect(a.cold.read()).toBe(world);
    expect(a.cold.head()).toBe(head);
    expect(a.cold.batches(undefined, 8)).toEqual(before.batches);
    expect(world.lastConstraint(a.members.wedge, "gradejoin:Approach.v1")).toBeUndefined();
    expect(live.oldReads()).toBe(2);
    expect(live.reads()).toBe(fault === "native-foot" ? 2 : 1);
  },
);

it("denies an unreviewed nomination and never fills a missing permitted member from another owner", async () => {
  const { a, kit, selection, request, use, before } = await mounted(profiles[0]);
  const live = use(a.cold, "foreign-grant");
  const registry = new InstalledLayoutRegistry([literalElevationCapability(kit, live.ports)]);
  await expect(
    registry.handle(
      a.cold,
      literalLiftDraft(a.cold.head(), id("unreviewed-lift"), {
        ...selection,
        review: "another-site",
      }),
      signal,
    ),
  ).rejects.toMatchObject({ code: "Unauthorized" });
  expect(live.reads()).toBe(0);
  await expect(registry.handle(a.cold, request, signal)).resolves.toMatchObject({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  expect(a.cold.batches(undefined, 8)).toEqual(before.batches);
  expect(a.cold.read().lastConstraint(a.members.wedge, "gradejoin:Approach.v1")).toBeUndefined();
});

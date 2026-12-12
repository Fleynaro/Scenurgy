import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseLocalId,
  parseSymbol,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import {
  habitatSitePack,
  installSiteProviders,
  siteAuthority,
  siteContext,
  siteFrame,
  layeredRoadSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { roadStockSymbols } from "@scenurgy/settlement-pack/transport/road-stock";
import { WorldJournal, WorldProtocol } from "@scenurgy/world";
import { layeredRoadExecution } from "../../../apps/client/rendering/site/transport/execute";
import { withMeasuredRoadClearance } from "../../../apps/client/rendering/site/transport/clearance-policy";
import {
  roadChoiceAppendix,
  type TransportGrant,
} from "../../../apps/client/rendering/site/transport/publication";
import { openRoadSource } from "../../../apps/client/rendering/site/transport/source";
import { climb, elevated, landing } from "./frontier-road-demand";
import { id, read, retain, samples } from "./frontier-road-source";

const signal = new AbortController().signal;

it.each(samples)(
  "seals separately anchored lane and bearings into the ordinary World at $seed",
  async (profile) => {
    const kit = await installSiteProviders([habitatSitePack, layeredRoadSitePack]);
    const { journal, genesis } = await retain(profile, 0, 0.125, kit);
    const before = journal.head();
    const old = await read(journal, profile, 0.125, kit);
    const source = {
      world: before.world,
      timeline: before.timeline,
      catalog: before.catalog,
      owner: old.retained.id,
      sourceRevision: before.revision,
      cell: old.cell,
      port: old.mouth.id,
    };
    const opened = await openRoadSource(journal, kit, source, signal);
    if (opened.kind !== "Ready") throw Error(canonicalJson(opened));
    const land = opened.source.surface(opened.source.landId, "ground");
    if (land.kind !== "Surface") throw Error(canonicalJson(land));
    const scope = { frame: siteFrame, min: [0, -64, 0], max: [480, 256, 480] } as const;
    const signed = {
      ...old,
      frame: opened.source.frame,
      land: {
        ...old.land,
        id: land.id,
        frame: land.frame,
        geometry: land.geometry,
        collision: land.collision,
      },
      mouth: opened.source.mouth,
    };
    const shape = elevated(signed);
    const slots = [
      [climb, "lane"],
      [landing, "lane"],
      ...[shape.west, shape.east, shape.upper, shape.extra].map(
        ({ request }) => [request.id, "bearing"] as const,
      ),
    ] as const;
    const pack = kit.metadata.packPin("roads");
    if (!pack) throw Error("Missing exact road pack");
    const fence: TransportGrant = {
      sourceOwner: source.owner,
      frame: signed.frame,
      continuity: siteContext.continuity,
      packageDigest: pack.digest,
      assignments: [
        [0, 1, 2, 3, 4],
        [0, 1, 3, 4, 5],
      ].map((candidate) => candidate.map((i) => parseLocalId("member." + String(i), ""))),
      members: slots.map(([owner, kind], i) => {
        const definition = roadStockSymbols.find(
          (s) => s.kind === "provider" && s.id === "roads:build." + kind,
        );
        if (definition?.kind !== "provider") throw Error("Missing stock provider");
        const output = definition.outputs?.[0];
        if (!output) throw Error("Missing stock output");
        return {
          role: parseLocalId("member." + String(i), ""),
          owner,
          kind,
          provider: parseSymbol(definition.id, ""),
          output: parseSymbol(output, ""),
        };
      }),
    };
    const protocol = new WorldProtocol(journal, kit.metadata, {
      canGenerate: true,
      generation: siteAuthority(before, kit),
      read: {
        world: before.world,
        timeline: before.timeline,
        ...siteContext,
        entities: [],
        subjects: [],
        relations: [],
      },
    });
    let reads = 0;
    let invalidateVerification = true;
    let allowWrongWay = false;
    const coordinator = new GenerationCoordinator(
      protocol,
      journal,
      layeredRoadExecution(journal, {
        site: kit,
        project(ticket) {
          const [constraint, extra] = ticket.ir.constraints;
          if (
            !constraint ||
            extra ||
            constraint.strength !== "hard" ||
            constraint.expression.kind !== "call" ||
            constraint.expression.op !== "roads:crossing"
          )
            return;
          const [outlet, grade] = constraint.expression.args;
          if (
            outlet?.kind !== "literal" ||
            outlet.value !== source.port ||
            grade?.kind !== "literal" ||
            typeof grade.value !== "number"
          )
            return;
          const [ascent] = shape.demand.required;
          if (!ascent) return;
          return {
            source,
            fence,
            demand: {
              ...shape.demand,
              gradePermille: grade.value,
              forbidden: [{ from: ascent.to, to: ascent.from }],
              corridors: shape.demand.corridors.map((corridor) =>
                allowWrongWay && corridor.lane.id === climb
                  ? { ...corridor, lane: { ...corridor.lane, traffic: "both" } }
                  : corridor,
              ),
            },
          };
        },
        survey(actual, demand) {
          reads++;
          const sheet = actual.surface(actual.landId, "ground");
          if (sheet.kind !== "Surface") return;
          const sampled = elevated({
            ...signed,
            mouth: actual.mouth,
            land: { ...signed.land, geometry: sheet.geometry, collision: sheet.collision },
          }).survey;
          expect(demand.frame).toBe(actual.frame);
          const half = actual.pitch * 4000;
          const genuine = withMeasuredRoadClearance(
            actual,
            demand,
            {
              // Retain the real independently read foundation offers, not the old
              // hand-sized traffic box or its stop-altitude predicate.
              ...sampled,
              protectedSpace: [],
              admits: (network) => network.frame === actual.frame,
            },
            { minMm: [-half, -half], maxMm: [half, half] },
            signal,
          );
          if (genuine.kind !== "Prepared") throw Error(genuine.reason);
          return invalidateVerification && reads === 2
            ? { ...genuine.survey, candidates: () => [] }
            : genuine.survey;
        },
      }),
    );
    const draft = (grade: number, key: string): GenerationDraft => ({
      schemaVersion: 1,
      op: "World.Generate",
      world: before.world,
      timeline: before.timeline,
      catalog: before.catalog,
      seed: before.seed,
      expectedRevision: before.revision,
      commandId: id(key),
      context: siteContext,
      scope: { ...scope, unit: "m" },
      commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
      entities: [],
      constraints: [author.require("scoped", "roads:crossing", source.port, grade)],
    });
    const retained = journal.read().asset(source.owner);
    const finalizeNegative = async (request: GenerationDraft) => {
      const original = await protocol.handle(request);
      if (original.kind !== "GenerationPending") throw Error("Expected open rejection identity");
      const { world, timeline, writerEpoch } = journal.head();
      const receipt = protocol.cancelGeneration(original.intent, {
        world,
        timeline,
        writerEpoch,
        commandId: original.intent.commandId,
      });
      expect(receipt.kind).toBe("Cancelled");
    };
    const invalid = draft(50, "loop-invalid");
    await expect(coordinator.handle(invalid, signal)).rejects.toMatchObject({
      code: "InvalidProposal",
    });
    expect(reads).toBe(2);
    expect(journal.head()).toBe(before);
    expect(journal.read().asset(source.owner)).toBe(retained);
    expect(journal.read().occupancy(signed.frame, 20).assets).toEqual([]);
    await finalizeNegative(invalid);

    invalidateVerification = false;
    const steep = draft(49, "too-steep");
    expect(await coordinator.handle(steep, signal)).toMatchObject({
      kind: "Unresolved",
    });
    expect(journal.head().revision).toBe(before.revision);
    await finalizeNegative(steep);
    // The same real deck and piers cannot make a forbidden descent lawful.
    // The failed graph must leave no new owners or signed terrain changes.
    allowWrongWay = true;
    const wrongWay = draft(50, "loop-wrong-way");
    const beforeWrongWay = journal.head();
    const beforeWrongWayView = journal.read();
    await expect(coordinator.handle(wrongWay, signal)).resolves.toMatchObject({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expect(journal.head()).toBe(beforeWrongWay);
    expect(journal.read()).toBe(beforeWrongWayView);
    expect(journal.read().occupancy(signed.frame, 20).assets).toEqual([]);
    await finalizeNegative(wrongWay);
    allowWrongWay = false;

    const winning = draft(50, "loop-good");
    const committed = await coordinator.handle(winning, signal);
    expect(committed).toMatchObject({ kind: "Committed" });
    expect(journal.head().revision).toBe(before.revision + 1);
    expect(journal.read().asset(source.owner)).toBe(retained);
    const pin = journal.read().lastConstraint(source.owner, roadChoiceAppendix);
    expect(pin?.data).toMatchObject({
      source: { survey: opened.source.survey },
    });
    expect(Array.isArray(pin?.data.members)).toBe(true);
    const members = journal.read().occupancy(signed.frame, 20).assets;
    expect(members.map((asset) => asset.owner).sort()).toEqual(
      [climb, landing, shape.west.request.id, shape.east.request.id, shape.upper.request.id].sort(),
    );
    expect(await coordinator.handle(winning, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    const saved = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, saved);
    expect(cold.read().lastConstraint(source.owner, roadChoiceAppendix)).toEqual(pin);
    expect(cold.read().occupancy(signed.frame, 20)).toEqual(
      journal.read().occupancy(signed.frame, 20),
    );
    // A new-placement lease must not be widened for a page now occupied by this road.
    expect(await openRoadSource(cold, kit, source, signal)).toEqual({
      kind: "Rejected",
      reason: "Occupied",
    });
  },
);

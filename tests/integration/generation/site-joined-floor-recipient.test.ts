import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { applyPose, sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { supportRelation, type SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { siteWorkroomType, siteWorkroomUse } from "@scenurgy/settlement-pack/specialists/workroom";
import { WorldJournal, type WorldGenesis } from "@scenurgy/world";
import { assert, expect, it } from "vitest";
import deployment from "../../../apps/client/composition/joined-floor.deployment";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { loadJoinedFloor } from "../../../apps/client/composition/site/floor-recipient.edition";
import { restoreJoinedFloorRecipient } from "../../../apps/client/composition/site/floor-recipient";

const lives = new AbortController().signal;
const variants = [
  { label: "scoped-gallery", sample: 823190, pin: [11, 8], compact: true, output: "rooms:Gallery" },
  {
    label: "fitted-dwelling",
    sample: 942801,
    pin: [9, 10],
    compact: false,
    output: "built:OpenHouse",
  },
] as const;

it.each(variants)(
  "joins and cold-verifies an independent SDK body and directed service on $label",
  async (v) => {
    const { kit, link } = await loadJoinedFloor();
    const host = v.compact
      ? await installedWorldGeneration()
      : new InstalledLayoutRegistry(await deployment.layouts());
    const genesis: WorldGenesis = {
      world: parseDurableId("attic:" + v.label, ""),
      timeline: parseDurableId("attic:root", ""),
      catalog: kit.metadata.lock,
      seed: parseWorldSeed(v.sample),
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
    };
    const journal = new WorldJournal(genesis);
    const [u, w] = v.pin;
    const sketch: SiteSketch = {
      size: 19,
      cellSize: 2.4,
      relief: 0,
      rivers: 0,
      lakes: 0,
      vegetation: 0.1,
      style: { period: v.compact ? 0.63 : 0.38, richness: 0.41, hue: 81 },
      samples: [],
      links: [],
      items: [
        {
          id: "foundry",
          form: siteWorkroomType,
          uses: [siteWorkroomUse],
          pin: v.pin,
          ...(v.compact && { region: [u - 3, w - 3, u + 3, w + 3] }),
        },
      ],
      limits: [
        { form: "site:Table", max: 0 },
        { form: "site:Seat", max: 0 },
        { form: "site:Bench", max: 0 },
        ...(!v.compact ? [{ form: "rooms:Interior" as const, max: 0 }] : []),
      ],
    };
    const draft = siteDraft(genesis, sketch);
    const germ = await host.handle(journal, canonicalJson(draft), lives);
    expect(germ, canonicalJson(germ)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const prior = journal.captureRootCheckpoint();
    const savedBefore = journal.read();
    const original = await restoreSite(journal, undefined, kit);
    const room = journal.read().asset(parseDurableId("site:foundry", ""));
    const nativelyServed = original.edges.find((e) => e.from === room?.owner)?.to;
    const furnishing = nativelyServed && savedBefore.asset(nativelyServed);
    assert(room && furnishing);
    expect(room.recipe.outputType).toBe(v.output);
    // The fixture director picks an actual seat bay beside a reserved standing
    // area and uses the measured workroom datum, not a rounded guessed floor.
    // Provider code does not branch on these names, locations, or dimensions.
    const [x, , z] = applyPose([v.compact ? 0 : 2.2, 0, 0], room.pose);
    const floor = furnishing.pose.position[1];
    const cm = (value: number) => Math.round(value * 100) / 100;
    const body = {
      kind: "volume" as const,
      min: [cm(x - 0.76), floor, cm(z - 0.39)] as const,
      max: [cm(x - 0.09), floor + 1.4, cm(z + 0.39)] as const,
    };
    const aisle = {
      kind: "volume" as const,
      min: [cm(x + 0.07), floor, cm(z - 0.65)] as const,
      max: [cm(x + 0.8), floor + 1.72, cm(z + 0.65)] as const,
    };
    const add: GenerationDraft = {
      ...draft,
      commandId: "attic:install-joinery",
      expectedRevision: 1,
      scope: {
        frame: room.frame,
        unit: "m",
        min: [cm(x - 0.83), 0, cm(z - 0.72)],
        max: [cm(x + 0.86), floor + 1.9, cm(z + 0.72)],
      },
      entities: [
        {
          id: "retainedSpace",
          type: siteWorkroomType,
          reuse: "existing-only",
          worldRef: room.owner,
        },
        { id: "newSeat", type: "interior:Seating", reuse: "new" },
      ],
      shapes: { fit: body, passBy: aisle },
      constraints: [
        author.require(
          "directed-use",
          supportRelation,
          author.ref("retainedSpace"),
          author.ref("newSeat"),
        ),
        author.require("closed-body", "site:inside", author.ref("newSeat"), author.shape("fit")),
        author.require(
          "leave-standing",
          link.clearance,
          author.ref("newSeat"),
          author.shape("passBy"),
        ),
      ],
    };

    const malformedFit = {
      ...add,
      commandId: "attic:insufficient-bay",
      shapes: {
        ...add.shapes,
        fit: { ...body, max: [body.min[0] + 0.24, body.max[1], body.max[2]] as const },
      },
    };
    const negative = WorldJournal.recover(genesis, structuredClone(prior));
    const negativeView = negative.read();
    const rejected = await host.handle(negative, canonicalJson(malformedFit), lives);
    expect(rejected, canonicalJson(rejected)).toEqual({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expect(negative.batches(undefined, 4)).toEqual(prior.batches);
    expect(negative.commandReceipts(undefined, 4)).toEqual(prior.receipts);
    expect(negative.read()).toBe(negativeView);

    const added = await host.handle(journal, canonicalJson(add), lives);
    expect(added, canonicalJson(added)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 2 },
    });
    assert(added.kind === "Committed");
    const id = added.outcome.bindings.newSeat;
    assert(id);
    expect(journal.read().asset(room.owner)).toBe(room);
    expect(journal.read().entity(room.owner)).toBe(savedBefore.entity(room.owner));
    const edge = { from: room.owner, relation: supportRelation, to: id };
    expect(
      journal.read().relations(room.owner, supportRelation, "out", undefined, 8),
    ).toContainEqual(edge);
    const saved = journal.captureRootCheckpoint();
    const birth = saved.batches.at(-1);
    assert(birth);
    expect(birth.events.map((e) => e.kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
      "Relation.Add",
    ]);
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    const proof = await restoreJoinedFloorRecipient(cold, kit, link, id, lives);
    assert(proof);
    expect(proof.edge).toEqual(edge);
    expect(proof.contacts).toHaveLength(4);
    expect(proof.asset.recipe.provider).toBe(link.provider);
    expect(proof.asset.pose).toEqual(journal.read().asset(id)?.pose);
    expect(proof.geometry.geometry.some((part) => part.indices.length > 6)).toBe(true);
    expect(cold.read().asset(room.owner)).toEqual(room);
    if (v.compact) {
      const continued = cold.fork(parseDurableId("attic:readonly-continue", ""));
      const inherited = await restoreJoinedFloorRecipient(continued, kit, link, id, lives);
      expect(inherited?.asset.pose).toEqual(proof.asset.pose);
      expect(inherited?.edge).toEqual(edge);
    }

    const { digest: _knownDigest, ...payload } = validatePreparedAsset(proof.asset.recipe);
    const forgedRecipe = await sealAssetRecipe({
      ...payload,
      [link.sourceField]: canonicalJson({
        ...add,
        shapes: {
          ...add.shapes,
          passBy: { ...aisle, max: [aisle.max[0], floor + 1.61, aisle.max[2]] as const },
        },
      }),
    });
    expect(forgedRecipe.digest).not.toBe(_knownDigest);
    // Rehashing a recipe with a physically plausible but different author
    // operand does not change the original admitted command receipt.
    const forgedSource = {
      ...saved,
      batches: saved.batches.map((batch) =>
        batch.revision !== birth.revision
          ? batch
          : {
              ...batch,
              events: batch.events.map((e) =>
                e.kind === "Asset.Bind"
                  ? { ...e, binding: { ...e.binding, recipe: forgedRecipe } }
                  : e,
              ),
            },
      ),
    };
    expect(
      await restoreJoinedFloorRecipient(
        WorldJournal.recover(genesis, forgedSource),
        kit,
        link,
        id,
        lives,
      ),
    ).toBeUndefined();

    // A structurally loadable relation with another real endpoint still has
    // no receiver authority. Cold must compare the actual persisted edge.
    const altered = {
      ...saved,
      batches: saved.batches.map((batch) =>
        batch.revision !== birth.revision
          ? batch
          : {
              ...batch,
              events: batch.events.map((e) =>
                e.kind === "Relation.Add"
                  ? { ...e, edge: { ...e.edge, from: furnishing.owner } }
                  : e,
              ),
            },
      ),
    };
    expect(
      await restoreJoinedFloorRecipient(
        WorldJournal.recover(genesis, altered),
        kit,
        link,
        id,
        lives,
      ),
    ).toBeUndefined();
  },
  25_000,
);

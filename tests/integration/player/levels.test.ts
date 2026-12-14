import { checkedGalleryValues, validatePreparedAsset } from "@scenurgy/asset-sdk";
import { it, expect, vi, afterEach } from "vitest";
import { levelExamples } from "@scenurgy/levels-pack/examples";
import {
  decodeLevel,
  levelsCapability,
  levelsIds,
  restoreLevels,
} from "@scenurgy/levels-pack/world";
import type { LevelsMaterializer } from "@scenurgy/levels-pack/world";
import { planLevel, levelModel, buildModule, domains } from "@scenurgy/levels-pack";
import { parseDurableId } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { WorldJournal } from "@scenurgy/world";
import { allocatePlayerDraft, PlayerRefusal } from "@scenurgy/player-sdk";
import { readGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { Telemetry } from "@scenurgy/telemetry";
import { levels } from "../../../apps/client/player/capabilities/levels.player";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { receiveLevels } from "../../../apps/client/player/capabilities/levels/receive";
import { layoutField } from "../../../apps/client/player/capabilities/levels/form";
import { examples } from "../../../apps/client/player/examples/catalog";
import workshop from "@scenurgy/levels-pack/gallery";
const suffix = "5fd3a493-08d4-42ba-b17b-8d7f4185fe3c";
const signal = new AbortController().signal;
const custom = {
  count: 3,
  rooms: [
    { id: "mine", shape: "box", at: [-10, -2, 11] },
    { id: "drum", shape: "round", width: 13.2 },
  ],
  links: [
    {
      id: "wing",
      from: "mine",
      to: "drum",
      bearing: 31,
      turn: -52,
      run: 12.4,
      profile: "square",
      endProfile: "vault",
      stairs: true,
      rise: 3.41,
      finish: { pipes: 4, overgrowth: 0.77 },
    },
  ],
};
const author = (data: unknown) =>
  levels.author(
    "340282366920938463463374607431768211455",
    suffix,
    new Map([[layoutField.id, JSON.stringify(data)]]),
  );
const worker: LevelsMaterializer = async (v) => {
  const builder = workshop.find((b) => b.id === "layout");
  if (!builder) throw Error("Missing graph workshop");
  // Match the real Gallery worker: validate every control, including the
  // off-by-default flight flag. Never accept fracture stock into World.
  const model = await builder.build(checkedGalleryValues(builder, v));
  expect(model.fracture).toBeUndefined();
  return structuredClone(model);
};
afterEach(() => {
  vi.restoreAllMocks();
});

it.each(levelExamples.map((example, index) => ({ ...example, index })))(
  "opens shipped $title via World.Generate",
  async ({ index, intent, title }) => {
    const card = examples.find((c) => c.title === title);
    if (!card) throw Error();
    const data = readGenerationPreset(card.source);
    expect(data.seed).toBe(String(71701 + index));
    const context = allocatePlayerDraft(data.seed, suffix);
    const { capability, genesis } = await resolvePlayerCatalog(data.lock, context);
    expect(capability).toBe(levels);
    const grant = await capability.admission(context);
    const command = await data.rebind(
      grant.metadata,
      grant.authority,
      parseDurableId("test:rebound", ""),
    );
    const req = await capability.review(context, command.command);
    const recovered = await levels.editFields?.recover(req);
    expect(decodeLevel(recovered?.get(layoutField.id) ?? "")).toEqual(intent);
    const journal = new WorldJournal(genesis);
    const result = await new InstalledLayoutRegistry([await levelsCapability(worker)]).handle(
      journal,
      req.command,
      signal,
      { ...journal.snapshot(), hash: req.hash },
    );
    expect(result.kind).toBe("Committed");
    const native = journal.read().asset(levelsIds.owner);
    if (!native) throw Error();
    const installed = validatePreparedAsset(native.recipe);
    const plan = planLevel(intent);
    expect(installed.construction.attachments).toHaveLength(plan.links.length * 4);
    expect(installed.construction.colliders).toHaveLength(plan.links.length + plan.rooms.length);
    expect(journal.birthBatch(levelsIds.owner)?.events.map((x) => x.kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
    ]);
  },
  20000,
);

it("continues an unscripted angled stair without another command, rechecking immutable faces and receipt", async () => {
  const telemetry = new Telemetry("test.levels.replay", false);
  const observe = (phase: string) => telemetry.observe(phase);
  const handle = vi.spyOn(InstalledLayoutRegistry.prototype, "handle");
  try {
    const request = await author(custom);
    const saved = await receiveLevels({ kind: "fresh", request }, signal, observe, worker);
    const checkpoint = structuredClone(saved.journal.captureRootCheckpoint());
    const { genesis } = await resolvePlayerCatalog(checkpoint.head.catalog, request);
    const cold = WorldJournal.recover(genesis, checkpoint).fork(
      parseDurableId("test:restored", ""),
    );
    const before = cold.snapshot();
    const reopened = await receiveLevels(
      { kind: "restored", journal: cold },
      signal,
      observe,
      worker,
    );
    expect(reopened.system.recipeDigest).toEqual(saved.system.recipeDigest);
    expect(reopened.system.measurements).toEqual(saved.system.measurements);
    expect(reopened.system.plan).toEqual(saved.system.plan);
    expect(reopened.system.layout.links?.[0]).toEqual(custom.links[0]);
    const flight = reopened.system.plan.links.find((p) => p.id === "wing");
    if (!flight) throw Error("Missing wing");
    // Compare the reconstructed World collider with the separately written
    // low-detail contact stream, not only with another run of the survey.
    const far = await buildModule(flight, reopened.system.plan.seed, 2);
    expect(reopened.system.measurements.find((m) => m.id === "link.wing")?.contact).toBe(
      far.digest,
    );
    expect(reopened.system.provenance.timeline).toBe(request.identity.timeline);
    expect(cold.head()).toBe(before.head);
    expect(cold.read()).toBe(before.view);
    expect(handle).toHaveBeenCalledTimes(1);
    expect(await restoreLevels(cold, signal, distorted)).toBeUndefined();
    vi.spyOn(cold, "inheritedReceipt").mockReturnValue(undefined);
    await expect(
      receiveLevels({ kind: "restored", journal: cold }, signal, observe, worker),
    ).rejects.toBeInstanceOf(PlayerRefusal);
    expect(handle).toHaveBeenCalledTimes(1);
  } finally {
    await telemetry.shutdown();
  }
}, 20000);

const distorted: LevelsMaterializer = async (v) => {
  const model = await levelModel(planLevel(decodeLevel(String(v.layout))), 0);
  const m = model.meshes[0];
  if (!m) throw Error();
  m.positions[0] = (m.positions[0] ?? 0) + 0.005;
  return model;
};

it("rejects a shifted worker vertex, contradictory pins, foreign hash and unknown requirements without publishing", async () => {
  const registry = new InstalledLayoutRegistry([await levelsCapability(distorted)]);
  const request = await author(custom);
  const journal = new WorldJournal(await levels.genesis(request));
  await expect(
    registry.handle(journal, request.command, signal, {
      ...journal.snapshot(),
      hash: request.hash,
    }),
  ).rejects.toThrow("Independent verifier rejected candidate");
  expect(journal.head().revision).toBe(0);
  expect(journal.read().asset(levelsIds.owner)).toBeUndefined();
  const pinned = await author({
    rooms: [
      { id: "a", at: [0, 0, 0] },
      { id: "b", at: [0, 0, 0] },
    ],
  });
  const empty = new WorldJournal(await levels.genesis(pinned));
  const failure = await registry.handle(empty, pinned.command, signal);
  expect(failure.kind).not.toBe("Committed");
  expect(empty.head().revision).toBe(0);
  const callback = vi.fn(worker);
  const wrong = new WorldJournal(await levels.genesis(request));
  const rejected = await new InstalledLayoutRegistry([await levelsCapability(callback)]).handle(
    wrong,
    request.command,
    signal,
    { ...wrong.snapshot(), hash: "0".repeat(64) },
  );
  expect(rejected.kind).not.toBe("Committed");
  expect(callback).not.toHaveBeenCalled();
  await expect(author({ furniture: true })).rejects.toThrow();
  await expect(author({ rooms: [{ id: "a" }, { id: "a" }] })).rejects.toThrow();
}, 15000);

it("keeps the prompt grammar aligned with every finish channel and never inserts sample pins", async () => {
  const codec = await layoutField.prompt?.();
  if (!codec) throw Error("Missing Director grammar");
  for (const key of Object.keys(domains)) expect(codec.guide).toContain(key);
  expect(decodeLevel(codec.encode({}))).toEqual({});
  expect(decodeLevel(codec.encode(custom))).toEqual(custom);
  expect(() => codec.encode({ finish: { imagined: 1 } })).toThrow();
});

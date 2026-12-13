import { expect, it } from "vitest";
import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import furniture from "@scenurgy/furniture-pack/site-stock";
import homeware from "@scenurgy/indoor-props-pack/site-stock";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import {
  buildSiteGeometry,
  siteCardinalTurns,
  sitePose,
  supportRelation,
  type Cell,
  type SiteFacing,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  retainedSourceSiteCore,
  siteDraft,
  siteLayoutCapability,
  siteOrientationPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

const id = (v: string) => parseDurableId(v, "");
const packs = [furniture, homeware, siteOrientationPack];
const signal = new AbortController().signal;
const scope = author.require("some-workplace", "site:provide.work");
const use = author.require("at-this-desk", "site:use.work", author.ref("exhibit"));
const size = 17;

type Mode = "idle" | "scope" | "named-control" | "active-block" | "cap" | "open-pool";
interface Trial {
  readonly seed: number;
  readonly turned?: boolean;
  readonly pitch: number;
}
const original: Trial = { seed: 90181, pitch: 2.1 };
const another: Trial = { seed: 21109, turned: true, pitch: 2.28 };
const clockwise = { south: "west", east: "south", north: "east", west: "north" } as const;

/** @param at - Cell of the unrotated requirements. @param turned - Rotate the held-out survey.
 * @returns The corresponding centre, not a proposed furniture transform. */
const point = ([x, z]: Cell, turned?: boolean): Cell => (turned ? [size - 1 - z, x] : [x, z]);

/** @param mode - Director's scope or explicit resource authority.
 * @param trial - Survey and seed variation.
 * @param retained - Link the existing exact typed-source core instead of ordinary Site.
 * @returns Actual provider decisions and World state through the production coordinator. */
async function run(mode: Mode, trial = original, retained = false) {
  const kit = await installSiteProviders(packs, [], retained ? retainedSourceSiteCore : undefined);
  const root = {
    world: id("resource:workplace"),
    timeline: id("resource:main"),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    seed: parseWorldSeed(trial.seed),
    catalog: kit.metadata.lock,
  };
  const at = (cell: Cell) => point(cell, trial.turned);
  const face = (value: SiteFacing) => (trial.turned ? clockwise[value] : value);
  const sketch: SiteSketch = {
    size,
    cellSize: trial.pitch,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.6, hue: 253, richness: 0.42 },
    samples: [
      { at: at([1, 0]), layer: "exclude", value: 1 },
      { at: at([0, 1]), layer: "exclude", value: 1 },
    ],
    items: [
      {
        id: "exhibit",
        form: "furnish:WritingDesk",
        pin: at(mode === "open-pool" ? [11, 7] : [0, 0]),
        facing: face("west"),
      },
      {
        id: "chair",
        form: "furnish:SpindleChair",
        ...(mode !== "open-pool" && { pin: at([10, 7]) }),
        facing: face("east"),
      },
      { id: "pot", form: "props:Hamper", pin: at([13, 12]) },
      ...(mode === "named-control" ? [{ id: "second-workplace", form: "work" as const }] : []),
    ],
    links: [],
    limits: [
      { form: "site:Table", max: 0 },
      { form: "site:Rest", max: 1 },
      { form: "site:Work", max: mode === "cap" ? 1 : 2 },
    ],
  };
  const world = new WorldJournal(root);
  const before = world.snapshot();
  const decisions: GenerationDecision[] = [];
  const writer = new InstalledLayoutRegistry([siteLayoutCapability(kit)], {
    trace: (value) => decisions.push(value),
  });
  const draft = siteDraft(root, sketch);
  const command = {
    ...draft,
    constraints: [
      ...draft.constraints,
      ...(mode === "idle" ? [] : [scope]),
      ...(mode === "active-block" ? [use] : []),
    ],
  };
  const result = await writer.handle(world, canonicalJson(command), signal);
  return { result, kit, world, root, before, decisions, sketch, retained };
}

type Run = Awaited<ReturnType<typeof run>>;
/** @param run - Actual published command. @returns Independently read stock and receipt. */
async function reopen(out: Run) {
  expect(out.result, canonicalJson(out.result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const saved = out.world.captureRootCheckpoint();
  expect(saved.batches).toHaveLength(1);
  const surface = saved.batches[0]?.events.find(
    (e) => e.kind === "Asset.Bind" && e.binding.recipe.outputType === "site:Surface",
  );
  if (surface?.kind !== "Asset.Bind") throw Error("Missing persisted surface recipe");
  if (out.retained)
    expect(surface.binding.recipe.construction).toHaveProperty("siteSource.choices");
  else expect(surface.binding.recipe.construction).not.toHaveProperty("siteSource");
  const cold = WorldJournal.recover(out.root, structuredClone(saved));
  const kit = await installSiteProviders(
    [...packs].reverse(),
    [],
    out.retained ? retainedSourceSiteCore : undefined,
  );
  expect(kit.metadata.lock).toBe(out.root.catalog);
  const record = await restoreSite(cold, undefined, kit);
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  return { record, kit, saved, cold, surface };
}

/** @param out - Failed actual World. @returns No tentative asset, relation or receipt was published. */
function refused(out: Run) {
  expect(out.result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(out.world.head()).toBe(out.before.head);
  expect(out.world.read()).toBe(out.before.view);
  expect(out.world.batches(undefined, 1)).toEqual([]);
  expect(out.world.receipt(id("site:generate"))).toBeUndefined();
  expect(out.decisions.filter((e) => e.phase === "providers").length).toBeLessThanOrEqual(32);
}

it.each([original, another])(
  "activates a separately verified work surface instead of forcing a dormant pinned exhibit, seed $seed",
  async (trial) => {
    const idle = await reopen(await run("idle", trial));
    const out = await run("scope", trial);
    const { record, kit, cold, saved, surface } = await reopen(out);
    const control = await reopen(await run("named-control", trial));
    const active = record.decisions.find((d) => d.uses.includes("site:Work"));
    if (!active) throw Error("Scope has no verified work surface");
    expect(active.id).not.toBe("exhibit");
    expect(active.requested).toBe("site:Work");
    expect(active.supports).toContainEqual({ rule: "site:supply.work", source: "some-workplace" });
    const inactive = record.decisions.find((d) => d.id === "exhibit");
    expect(inactive).toEqual(idle.record.decisions.find((d) => d.id === "exhibit"));
    expect(inactive?.uses).toEqual([]);
    const desk = record.plan.placed.find((p) => p.id === active.id),
      display = record.plan.placed.find((p) => p.id === "exhibit"),
      chair = record.plan.placed.find((p) => p.id === "chair");
    if (!desk || !display || !chair) throw Error("Missing exact furniture");
    expect(display).toEqual(idle.record.plan.placed.find((p) => p.id === "exhibit"));
    expect(record.plan.placed.find((p) => p.id === "pot")).toEqual(
      idle.record.plan.placed.find((p) => p.id === "pot"),
    );
    const reserved = record.plan.placed.find((p) => p.id === "chair");
    expect(desk.at).toEqual(point([11, 7], trial.turned));
    expect(reserved?.at).toEqual(point([10, 7], trial.turned));
    expect(display.turn).toBe(siteCardinalTurns[trial.turned ? "north" : "west"]);
    expect(chair.joint?.peer).toBe(desk.id);
    expect(record.plan.placed).toHaveLength(4);
    expect(record.edges).toEqual([
      { relation: supportRelation, from: "site:" + active.id, to: "site:chair" },
    ]);
    // Ordinary Continue does not invoke constructive search. A surface
    // binding retains the exact verified decision and directed support.
    // The new native body's own receipt independently binds its provider,
    // exact package, digest, intent and pose to the same successful batch.
    const birth = saved.batches[0];
    const native = birth?.events.find(
      (e) => e.kind === "Asset.Bind" && e.binding.owner === id("site:" + desk.id),
    );
    if (native?.kind !== "Asset.Bind") throw Error("Missing native evidence in the durable batch");
    expect(surface.binding.recipe.construction).toEqual({
      request: record.request,
      plan: record.plan,
      decisions: record.decisions,
      edges: record.edges,
    });
    const reopenedDesk = cold.read().asset(id("site:" + desk.id));
    expect(reopenedDesk).toEqual(native.binding);
    expect(reopenedDesk?.recipe).toMatchObject({
      provider: "furnish:build.WritingDesk",
      packageDigest: kit.metadata.packPin("furnish")?.digest,
      dependencyFingerprint: birth?.outcome.hash,
      catalog: out.root.catalog,
    });
    expect(cold.read().asset(id("site:pot"))?.recipe.provider).toBe("props:build.Hamper");
    const named = control.record.plan.placed.find((p) => p.id === "second-workplace");
    if (!named) throw Error("Missing manually feasible independent control");
    expect(sitePose(desk, trial.pitch)).toEqual(sitePose(named, trial.pitch));
    const a = sitePose(desk, trial.pitch),
      b = sitePose(chair, trial.pitch);
    const dx = Math.abs(a.x - b.x),
      dz = Math.abs(a.z - b.z);
    expect(dx + dz).toBeCloseTo(0.94, 10);
    expect(trial.turned ? dx : dz).toBe(0);
    for (const detail of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(record.plan, detail, 0, size, undefined, kit.stock);
      const bounds = (role: string) => mesh.owners.find((entry) => entry.id === role)?.bounds;
      const ab = bounds(desk.id),
        bb = bounds(chair.id);
      if (!ab || !bb) throw Error("Missing actual independent surfaces");
      const axis = trial.turned ? 2 : 0;
      expect(ab.min[axis] - bb.max[axis]).toBeGreaterThan(0.09);
      expect(ab.min[1]).toBeLessThan(0.015);
      expect(bb.min[1]).toBeLessThan(0.015);
    }
    const attempted = out.decisions.filter((row) => row.phase === "providers");
    // Rank every old reuse candidate before the successful authorized
    // fallback in this case. The exact cap is shared across both closures.
    expect(attempted).toHaveLength(6);
    expect(attempted[0]?.offers?.some(({ role }) => role === active.id)).toBe(false);
    expect(attempted.at(-1)?.offers?.some(({ role }) => role === active.id)).toBe(true);
    expect(
      out.decisions.filter((d) => d.phase === "verification" && d.outcome === "verified"),
    ).toHaveLength(1);
  },
  15000,
);

it("preserves ordinary reuse, idle bytes, and the exact prior retained-source format", async () => {
  for (const [mode, retained, expected] of [
    ["idle", false, "f22fb8313344a0edc55ee08feebfdf176d8170abe301cd51f01e34b60c2a3cbf"],
    ["open-pool", false, "b3b5484b7738e12e3ee6f3a55086dafde1c60391ed56580673cce2ae4254d191"],
    ["open-pool", true, "36affad93d76a74e021d5175504413620cd1ddd839679683f8d8d916992b152b"],
  ] as const) {
    const out = await run(mode, original, retained);
    expect(out.decisions.filter((e) => e.phase === "providers")).toHaveLength(1);
    const { record, saved } = await reopen(out);
    expect(record.plan.placed).toHaveLength(3);
    expect(await canonicalHash(saved)).toBe(expected);
  }
}, 15000);

it("does not extend a hard use, genesis cap, or prior retained proof profile", async () => {
  const exact = await run("active-block");
  refused(exact);
  expect(exact.decisions.filter(({ phase }) => phase === "providers")).toHaveLength(5);
  const capped = await run("cap");
  refused(capped);
  expect(capped.decisions.filter(({ phase }) => phase === "providers")).toHaveLength(15);
  refused(await run("scope", original, true));
}, 15000);

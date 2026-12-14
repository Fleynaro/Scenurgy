import { expect, it } from "vitest";
import { defaultSiteStock, preservesSite, solveSite, verifySite } from "@scenurgy/settlement-pack";
import type { SiteItem, SiteRequest } from "@scenurgy/settlement-pack";

const style = { hue: 137, richness: 0.53, period: 0.65 };
function stock(id: string, form: string, x: number, z: number): SiteItem {
  return {
    id,
    form,
    pin: [x, z],
    width: 1,
    depth: 1,
    support: "land",
    entrance: false,
    style,
    floors: 1,
  };
}
it.each([3, 17, 71, 139])(
  "adds a different orientation on an observed field with fixed identities and foreign reservations, seed %i",
  (seed) => {
    const initial: SiteRequest = {
      size: 12,
      cellSize: 2,
      seed,
      style,
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      samples: [{ at: [1, 1], layer: "rock", value: 0.9 }],
      links: [],
      items: [stock("marker", "lamp", 4, 6), stock("rocky", "rock", 8, 2)],
    };
    const first = solveSite(initial);
    if (first.kind !== "Witness") throw Error(first.detail);
    const frozen = structuredClone(first.plan);
    const added = stock("weather", "lamp", 7, 5);
    const joined = {
      ...initial,
      items: [...initial.items, added],
      links: [{ kind: "near" as const, from: "weather", to: "marker", distance: 4 }],
    };
    const free = { plan: first.plan, blocked: [0, 2, 16] };
    const result = solveSite(joined, { observation: free });
    if (result.kind !== "Witness") throw Error(result.detail);
    expect(first.plan).toEqual(frozen);
    expect(verifySite(joined, result.plan)).toBe(true);
    expect(preservesSite(joined, result.plan, free, defaultSiteStock)).toBe(true);
    expect(result.plan.tiles).toEqual(first.plan.tiles);
    expect(result.plan.placed.filter((p) => p.id !== added.id)).toEqual(first.plan.placed);
    const occupied = { ...free, blocked: [5 * 12 + 7] };
    expect(solveSite(joined, { observation: occupied }).kind).toBe("Unresolved");
    expect(preservesSite(joined, result.plan, occupied, defaultSiteStock)).toBe(false);
    const changed = {
      ...result.plan,
      placed: result.plan.placed.map((p) =>
        p.id === "marker" ? { ...p, turn: ((p.turn + 1) % 4) as typeof p.turn } : p,
      ),
    };
    expect(preservesSite(joined, changed, free, defaultSiteStock)).toBe(false);
  },
);

import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import {
  installedSite,
  restoreSite,
  siteDraft,
  siteGeneration,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import type { SiteOperation } from "@scenurgy/settlement-pack/specialists";

const stop = new AbortController().signal;
async function history(seed: number) {
  const kit = await installedSite(),
    root = {
      world: parseDurableId("occupied:world", ""),
      timeline: parseDurableId("occupied:timeline", ""),
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
      catalog: kit.metadata.lock,
      seed: parseWorldSeed(seed),
    };
  const journal = new WorldJournal(root);
  const first = siteDraft(root, {
    size: 14,
    cellSize: 2,
    style,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    links: [],
    items: [
      { id: "shared", form: "lamp", pin: [7, 6] },
      { id: "merchant", form: "trade", pin: [7, 9] },
    ],
  });
  const host = await siteGeneration(journal);
  const one = await host.handle(
    canonicalJson({
      ...first,
      constraints: [
        ...first.constraints,
        author.require("contract", "site:servedBy", author.ref("merchant"), author.ref("shared")),
      ],
    }),
    stop,
  );
  if (one.kind !== "Committed") throw Error(canonicalJson(one));
  const saved = await restoreSite(journal),
    ground = journal.read().byType("site:Surface", undefined, 2)[0];
  if (!ground) throw Error("Missing established surface");
  const add: GenerationDraft = {
    ...first,
    commandId: "occupied:extend",
    entities: [
      { id: "already", type: "site:Surface", reuse: "existing-only", worldRef: ground.id },
      { id: "renamedSupply", type: "site:Light", reuse: "existing-only", worldRef: "site:shared" },
      { id: "merchant", type: "site:Trade", reuse: "new" },
    ],
    shapes: { there: { kind: "point", position: [21, 0, 13] } },
    constraints: [
      author.require("spacing", "site:resolution", 2),
      author.require("spot", "site:at", author.ref("merchant"), author.shape("there")),
      author.require(
        "contract",
        "site:servedBy",
        author.ref("merchant"),
        author.ref("renamedSupply"),
      ),
    ],
  };
  return { kit, root, journal, host, add, saved };
}
it.each([79, 218, 637])(
  "shares one occupied light with a second merchant, refusing an occupied pin and recovering exactly two atomic revisions, seed %i",
  async (seed) => {
    const { root, journal, host, add, saved } = await history(seed);
    const previous = journal.captureRootCheckpoint(),
      oldLight = journal.read().asset(parseDurableId("site:shared", ""));
    const denied = WorldJournal.recover(root, structuredClone(previous));
    const bad = await (
      await siteGeneration(denied)
    ).handle(
      canonicalJson({
        ...add,
        commandId: "occupied:blocked",
        shapes: { there: { kind: "point", position: [15, 0, 19] } },
      }),
      stop,
    );
    expect(bad.kind).toBe("Unresolved");
    expect(denied.batches(undefined, 100)).toEqual(previous.batches);
    expect(denied.head()).toEqual(journal.head());
    const second = await host.handle(canonicalJson(add), stop);
    if (second.kind !== "Committed") throw Error(canonicalJson(second));
    expect(second.outcome.bindings).toMatchObject({
      renamedSupply: "site:shared",
      merchant: "site:merchant.new1",
    });
    const delta = journal.batchAtRevision(2);
    expect(delta?.events.map((e) => e.kind)).toEqual([
      "Entity.Genesis",
      "Relation.Add",
      "Asset.Bind",
    ]);
    expect(journal.read().asset(parseDurableId("site:shared", ""))).toEqual(oldLight);
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const data = await restoreSite(cold);
    expect(data.plan.tiles).toEqual(saved.plan.tiles);
    expect(data.plan.placed.filter((p) => p.id !== "merchant.new1")).toEqual(saved.plan.placed);
    expect(
      data.edges
        .filter((e) => e.to === "site:shared")
        .map((e) => e.from)
        .sort(),
    ).toEqual(["site:merchant", "site:merchant.new1"]);
    expect(cold.read().occupancy(siteFrame, 100).assets).toEqual(
      journal.read().occupancy(siteFrame, 100).assets,
    );
    const again = await (await siteGeneration(cold)).handle(canonicalJson(add), stop);
    expect(again).toMatchObject({
      kind: "GenerationFinalized",
      receipt: { kind: "Committed", outcome: second.outcome },
    });
    expect(cold.head().revision).toBe(2);
  },
);
it("detects worker movement of an earlier World owner before publishing an addition", async () => {
  const { journal, add } = await history(41);
  const before = journal.captureRootCheckpoint();
  const hostile: SiteOperation = async (r, signal, observation) => {
    const result = await Promise.resolve(
      solveSite(r, { signal, ...(observation && { observation }) }),
    );
    if (result.kind !== "Witness") return result;
    return {
      ...result,
      plan: {
        ...result.plan,
        placed: result.plan.placed.map((p) =>
          p.id === "merchant" ? { ...p, turn: ((p.turn + 1) % 4) as typeof p.turn } : p,
        ),
      },
    };
  };
  const outcome = await (await siteGeneration(journal, hostile)).handle(canonicalJson(add), stop);
  expect(outcome.kind).toBe("Unresolved");
  expect(journal.batches(undefined, 100)).toEqual(before.batches);
  expect(journal.head().revision).toBe(1);
});

it.each([33, 679])(
  "commits only a service relation between unchanged owners and restores its measured reach, seed %i",
  async (seed) => {
    const kit = await installedSite(),
      root = {
        world: parseDurableId("pure:site", ""),
        timeline: parseDurableId("pure:path", ""),
        revision: 0,
        nextSequence: 1,
        writerEpoch: 1,
        seed: parseWorldSeed(seed),
        catalog: kit.metadata.lock,
      };
    const journal = new WorldJournal(root),
      host = await siteGeneration(journal);
    const first = siteDraft(root, {
      size: 12,
      cellSize: 2,
      style,
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      items: [
        { id: "resident", form: "stall", pin: [2, 4] },
        { id: "lamp", form: "lamp", pin: [5, 4] },
        { id: "far", form: "lamp", pin: [10, 9] },
      ],
      links: [],
      samples: [],
    });
    expect((await host.handle(canonicalJson(first), stop)).kind).toBe("Committed");
    const saved = journal.captureRootCheckpoint(),
      prior = await restoreSite(journal);
    const ground = journal.read().byType("site:Surface", undefined, 2)[0];
    if (!ground) throw Error("Missing observed survey");
    const connect = (to: string): GenerationDraft => ({
      ...first,
      commandId: "pure:connect",
      entities: [
        { id: "terrain", type: "site:Surface", reuse: "existing-only", worldRef: ground.id },
        { id: "booth", type: "site:Stall", reuse: "existing-only", worldRef: "site:resident" },
        { id: "source", type: "site:Lamp", reuse: "existing-only", worldRef: to },
      ],
      constraints: [
        author.require("supply", "site:servedBy", author.ref("booth"), author.ref("source")),
      ],
    });
    const invalid = WorldJournal.recover(root, structuredClone(saved));
    expect(
      (await (await siteGeneration(invalid)).handle(canonicalJson(connect("site:far")), stop)).kind,
    ).toBe("Unresolved");
    expect(invalid.batches(undefined, 5)).toEqual(saved.batches);
    const pair = connect("site:lamp");
    // A pure observation can reuse both owners even when it adds no durable relationship.
    // The verified receipt binds both aliases. Activating a new use or constructing a path
    // would need additional retained data, so neither may be reported as an observed fact.
    const observed = WorldJournal.recover(root, structuredClone(saved));
    const observe = {
      ...pair,
      commandId: "pure:observe",
      constraints: [
        author.require("reach", "site:near", author.ref("booth"), author.ref("source"), 5),
      ],
    };
    const receipt = await (await siteGeneration(observed)).handle(canonicalJson(observe), stop);
    expect(receipt.kind).toBe("Committed");
    if (receipt.kind !== "Committed") throw Error(canonicalJson(receipt));
    expect(receipt.outcome.bindings).toMatchObject({ booth: "site:resident", source: "site:lamp" });
    expect(observed.batches(undefined, 5)).toEqual(saved.batches);
    for (const [constraint, reason] of [
      [author.require("activate", "site:use.light", author.ref("source")), "Unsupported"],
      [
        author.require("path", "site:connect", author.ref("booth"), author.ref("source"), 1),
        "SearchExhausted",
      ],
    ] as const) {
      const fork = WorldJournal.recover(root, structuredClone(saved));
      const response = await (
        await siteGeneration(fork)
      ).handle(
        canonicalJson({
          ...pair,
          commandId: "pure:change",
          constraints: [...pair.constraints, constraint],
        }),
        stop,
      );
      expect(response).toMatchObject({ kind: "Unresolved", reason });
      expect(fork.batches(undefined, 5)).toEqual(saved.batches);
    }
    const result = await host.handle(canonicalJson(pair), stop);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    expect(journal.batchAtRevision(2)?.events).toEqual([
      {
        kind: "Relation.Add",
        edge: { from: "site:resident", relation: "site:servedBy", to: "site:lamp" },
      },
    ]);
    const cold = WorldJournal.recover(root, journal.captureRootCheckpoint()),
      joined = await restoreSite(cold);
    expect(joined.plan).toEqual(prior.plan);
    expect(joined.edges).toEqual([
      { from: "site:resident", relation: "site:servedBy", to: "site:lamp" },
    ]);
    expect(joined.request.links).toContainEqual({
      kind: "near",
      from: "resident",
      to: "lamp",
      distance: 5,
    });
    expect(cold.read().occupancy(siteFrame, 100).assets).toEqual(
      journal.read().occupancy(siteFrame, 100).assets,
    );
    expect(
      (await (await siteGeneration(cold)).handle(canonicalJson(connect("site:lamp")), stop)).kind,
    ).toBe("GenerationFinalized");
  },
);

it.each([23, 163, 509])(
  "extends a recovered network only along authorized corridors and refuses a forged spur, seed %i",
  async (seed) => {
    const kit = await installedSite();
    const root = {
      world: parseDurableId("network:world", ""),
      timeline: parseDurableId("network:timeline", ""),
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
      catalog: kit.metadata.lock,
      seed: parseWorldSeed(seed),
    };
    const survey = {
      size: 18,
      cellSize: 2,
      style,
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      samples: [],
      links: [],
    };
    const start = siteDraft(root, {
      ...survey,
      items: [{ id: "first", form: "house", pin: [3, 6] }],
    });
    const journal = new WorldJournal(root);
    const one = await (await siteGeneration(journal)).handle(canonicalJson(start), stop);
    if (one.kind !== "Committed") throw Error(canonicalJson(one));
    const before = await restoreSite(journal);
    const retained = journal.read().asset(parseDurableId("site:first", ""));
    const second = siteDraft(root, {
      ...survey,
      items: [{ id: "next", form: "house", pin: [14, 9] }],
    });
    const add = canonicalJson({
      ...second,
      commandId: "network:extend",
      entities: [
        ...second.entities,
        { id: "home", type: "site:House", reuse: "existing-only", worldRef: "site:first" },
      ],
      constraints: [
        ...second.constraints,
        author.require("join", "site:connect", author.ref("home"), author.ref("next"), 1),
      ],
    });
    const live = WorldJournal.recover(root, journal.captureRootCheckpoint());
    const result = await (await siteGeneration(live)).handle(add, stop);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    const recovered = WorldJournal.recover(root, live.captureRootCheckpoint());
    const { request, plan } = await restoreSite(recovered);
    expect(recovered.read().asset(parseDurableId("site:first", ""))).toEqual(retained);
    expect(recovered.batches(undefined, 5)).toHaveLength(2);
    expect(await (await siteGeneration(recovered)).handle(add, stop)).toMatchObject({
      kind: "GenerationFinalized",
      receipt: { kind: "Committed", outcome: result.outcome },
    });
    expect(recovered.batches(undefined, 5)).toHaveLength(2);
    const observation = { plan: before.plan, blocked: [] };
    expect(plan.placed).toHaveLength(2);
    expect(plan.tiles.filter((t) => t.road).length).toBeGreaterThan(5);
    expect(plan.tiles.map((t) => ({ ...t, road: false }))).toEqual(before.plan.tiles);
    expect(preservesSite(request, plan, observation, kit.stock)).toBe(true);
    const path = plan.tiles.findIndex((t, i) => t.road && i % survey.size === 8);
    expect(path).toBeGreaterThan(0);
    const blocked = { ...observation, blocked: [path] };
    expect(preservesSite(request, plan, blocked, kit.stock)).toBe(false);
    const detour = solveSite(request, { observation: blocked, stock: kit.stock });
    if (detour.kind !== "Witness") throw Error(detour.detail);
    expect(detour.plan.tiles[path]?.road).toBe(false);
    const cut = {
      ...observation,
      blocked: Array.from({ length: survey.size }, (_, z) => z * survey.size + 8),
    };
    expect(solveSite(request, { observation: cut, stock: kit.stock }).kind).toBe("Unresolved");
    const extra = plan.tiles.findIndex(
      (t, i) =>
        !t.road &&
        i % survey.size === 8 &&
        [i + 1, i - 1, i + survey.size, i - survey.size].some((j) => plan.tiles[j]?.road),
    );
    expect(extra).toBeGreaterThan(0);
    const forged = {
      ...plan,
      tiles: plan.tiles.map((t, i) => (i === extra ? { ...t, road: true } : t)),
    };
    // Mere connectivity would wrongly accept a connected side branch.
    expect(verifySite(request, forged, kit.stock)).toBe(true);
    expect(preservesSite(request, forged, observation, kit.stock)).toBe(false);
  },
);

it.each([37, 427])(
  "reuses the measured banks when a later route crosses an occupied watercourse, seed %i",
  (seed) => {
    const size = 17;
    const base: SiteRequest = {
      size,
      cellSize: 2,
      seed,
      style,
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      samples: Array.from({ length: size }, (_, z) => ({ layer: "water", at: [8, z], value: 1 })),
      items: [{ ...stock("west", "tent", 3, 4), entrance: true }],
      links: [],
    };
    const field = solveSite(base);
    if (field.kind !== "Witness") throw Error(field.detail);
    const request: SiteRequest = {
      ...base,
      items: [...base.items, { ...stock("east", "tent", 13, 11), entrance: true }],
      links: [{ kind: "connect", from: "west", to: "east", distance: 1 }],
    };
    const observation = { plan: field.plan, blocked: [] };
    const crossing = solveSite(request, { observation });
    if (crossing.kind !== "Witness") throw Error(crossing.detail);
    expect(crossing.plan.tiles.filter((t) => t.bridge)).toHaveLength(1);
    expect(crossing.plan.tiles.map((t) => ({ ...t, road: false, bridge: false }))).toEqual(
      field.plan.tiles,
    );
    const next: SiteRequest = {
      ...request,
      items: [...request.items, { ...stock("annex", "tent", 4, 12), entrance: true }],
      links: [...request.links, { kind: "connect", from: "annex", to: "west", distance: 1 }],
    };
    const earlier = { plan: crossing.plan, blocked: [] };
    const fork = solveSite(next, { observation: earlier });
    if (fork.kind !== "Witness") throw Error(fork.detail);
    expect(fork.plan.tiles.filter((t) => t.bridge)).toHaveLength(1);
    expect(crossing.plan.tiles.every((t, i) => !t.road || fork.plan.tiles[i]?.road)).toBe(true);
    const deck = crossing.plan.tiles.findIndex((t) => t.bridge);
    expect(preservesSite(next, fork.plan, { ...earlier, blocked: [deck] }, defaultSiteStock)).toBe(
      false,
    );
    expect(
      preservesSite(
        next,
        {
          ...fork.plan,
          tiles: fork.plan.tiles.map((t, i) =>
            i === deck ? { ...t, bridge: false, road: false } : t,
          ),
        },
        earlier,
        defaultSiteStock,
      ),
    ).toBe(false);
  },
);

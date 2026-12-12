import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  verifySite,
  buildSiteGeometry,
  siteStockRegistry,
  type SiteStockRecipe,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  siteGeneration,
  restoreSite,
  siteDraft,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

/** This policy knows only interfaces and a support surface. The normal work
 * obligation supplies the second occupant and the physical contact between them. */
function venue(aisle: number): SiteProviderPack {
  return {
    namespace: "venue",
    version: "1.0.0",
    symbols: [],
    recipes: [],
    contacts: [
      {
        parent: "site:Shelter",
        dependency: "site:Work",
        interior: { surface: "floor", margin: 0.23, headroom: 2.2, aisle },
      },
    ],
  };
}
async function compose(seed: number, aisle: number) {
  const installation = await installSiteProviders([venue(aisle)]);
  const root = {
    world: parseDurableId("test:inside", ""),
    timeline: parseDurableId("test:origin", ""),
    seed: parseWorldSeed(seed),
    catalog: installation.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const raw = siteDraft(root, {
    size: 12,
    cellSize: 2,
    style: { richness: 0.4, hue: 50, period: 0.6 },
    samples: [],
    links: [],
    items: [],
    vegetation: 0,
    relief: 0,
    rivers: 0,
    lakes: 0,
  });
  const command = {
    ...raw,
    entities: [
      { id: "venue", type: "site:Hall", reuse: "new" as const },
      { id: "desk", type: "site:Work", reuse: "new" as const },
      { id: "supply", type: "site:Well", reuse: "new" as const },
    ],
    constraints: [
      ...raw.constraints,
      author.require("use", "site:servedBy", author.ref("venue"), author.ref("desk")),
      author.require("access", "site:connect", author.ref("venue"), author.ref("supply"), 1),
    ],
  };
  const host = await siteGeneration(journal, undefined, { installation });
  const result = await host.handle(command, new AbortController().signal);
  return { root, journal, installation, result };
}
it.each([91, 3103, 71981])(
  "reserves an interior passage and a real external approach at seed %i",
  async (seed) => {
    const { journal, installation, root, result } = await compose(seed, 1.1);
    expect(result).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const { plan, request } = await restoreSite(cold, undefined, installation);
    expect(plan.tiles.some((t) => t.road)).toBe(true);
    const hall = plan.placed.find((p) => p.id === "venue");
    if (!hall) throw Error("Missing venue");
    const inside = plan.placed.filter((p) => p.bay?.owner === hall.id);
    expect(inside).toHaveLength(2);
    expect(inside.find((p) => p.id === "desk")?.form).toBe("table");
    const mate = inside.find((p) => p.id !== "desk");
    if (!mate) throw Error("Missing assigned seat");
    expect(installation.stock.form(mate.form)?.services).toContain("site:Rest");
    expect(mate.joint?.peer).toBe("desk");
    for (const level of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(plan, level, 0, plan.size, undefined, installation.stock);
      for (const p of inside) {
        const bounds = mesh.owners.find((o) => o.id === p.id)?.bounds;
        if (!bounds) throw Error("Missing interior geometry");
        const lateral = hall.turn % 2 === 0 ? 0 : 2;
        const origin = (hall.at[lateral === 0 ? 0 : 1] + 0.5 - plan.size / 2) * plan.cellSize;
        expect(bounds.min[lateral] >= origin + 0.55 || bounds.max[lateral] <= origin - 0.55).toBe(
          true,
        );
        expect(bounds.min[lateral]).toBeGreaterThan(origin - 3.92);
        expect(bounds.max[lateral]).toBeLessThan(origin + 3.92);
        expect(bounds.min[1]).toBeCloseTo(hall.y + 0.265);
      }
    }
    expect(
      verifySite(
        request,
        { ...plan, placed: plan.placed.map((p) => (p.bay ? { ...p, y: 0 } : p)) },
        installation.stock,
      ),
    ).toBe(false);
  },
);
it("refuses a passage wider than its host without publishing any terrain", async () => {
  const { result, journal } = await compose(283, 30);
  expect(result.kind).toBe("Unresolved");
  expect(journal.head().revision).toBe(0);
});

it("checks both host meshes, crossed floor winding and the complete occupied area of nested stock", async () => {
  const { journal, installation } = await compose(397, 1.1);
  const { request, plan } = await restoreSite(journal, undefined, installation);
  const desk = plan.placed.find((p) => p.id === "desk");
  if (!desk) throw Error("Missing desk");
  const variant = (
    form: string,
    change: (original: SiteStockRecipe["build"]) => SiteStockRecipe["build"],
  ) =>
    siteStockRegistry(
      installation.stock.rows.map((r) => (r.form === form ? { ...r, build: change(r.build) } : r)),
      [],
      installation.stock.policy,
    );
  for (const detail of ["near", "far"] as const) {
    // No change in total shell height. A short panel cuts across the passage
    // in just one LOD, and the independent verifier must see it.
    const blocked = variant("hall", (original) => (frame, ...args) => {
      original(frame, ...args);
      if (frame.mesh.detail === detail)
        frame.face("partition", "wood", 0x534220, [-1, 0.5, 0], [1, 0.5, 0], [1, 1, 0], [-1, 1, 0]);
    });
    expect(verifySite(request, plan, blocked)).toBe(false);
  }
  const folded = variant("hall", () => (frame) => {
    frame.face(
      "floor",
      "wood",
      0xffffff,
      [-4.15, 0.265, -2.4],
      [-4.15, 0.265, 2.4],
      [4.15, 0.265, -2.4],
      [4.15, 0.265, 2.4],
    );
    frame.face("roof", "wood", 0xffffff, [-4, 4, -2], [4, 4, -2], [0, 4, 2]);
  });
  expect(verifySite(request, plan, folded)).toBe(false);
  const extended = variant("table", (original) => (frame, ...args) => {
    original(frame, ...args);
    frame.face("extension", "wood", 0x534220, [-1.1, 0.72, 0], [1.1, 0.72, 0], [1.1, 0.72, 0.04]);
  });
  expect(verifySite(request, plan, extended)).toBe(true);
  const mask = [desk.at[1] * plan.size + desk.at[0]];
  const crop = <T extends { id: string }>(item: T) =>
    item.id === "desk" ? { ...item, allowedCells: mask } : item;
  expect(
    verifySite(
      { ...request, items: request.items.map(crop) },
      { ...plan, placed: plan.placed.map(crop) },
      extended,
    ),
  ).toBe(false);
});

it.each([131, 397, 859])(
  "adds a derived workplace inside a retained shelter and reaches another bank in one publication, seed %i",
  async (seed) => {
    const installation = await installSiteProviders([venue(1.1)]);
    const root = {
      world: parseDurableId("mix:region", ""),
      timeline: parseDurableId("mix:root", ""),
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
      seed: parseWorldSeed(seed),
      catalog: installation.metadata.lock,
    };
    const signal = new AbortController().signal;
    const survey = {
      size: 18,
      cellSize: 2,
      style: { period: 0.54, hue: 72, richness: 0.34 },
      relief: 0,
      rivers: 0,
      lakes: 0,
      vegetation: 0,
      links: [],
    };
    const journal = new WorldJournal(root);
    const first = siteDraft(root, {
      ...survey,
      samples: Array.from({ length: survey.size }, (_, z) => ({
        at: [9, z],
        layer: "water",
        value: 1,
      })),
      items: [{ id: "archive", form: "hall", pin: [4, 7] }],
    });
    const host = await siteGeneration(journal, undefined, { installation });
    const original = await host.handle(canonicalJson(first), signal);
    if (original.kind !== "Committed") throw Error(canonicalJson(original));
    const prior = await restoreSite(journal, undefined, installation);
    const checkpoint = journal.captureRootCheckpoint();
    const old = journal.read().asset(parseDurableId("site:archive", ""));
    const second = siteDraft(root, {
      ...survey,
      samples: [],
      items: [
        { id: "east", form: "well", pin: [14, 12] },
        { id: "work", form: "work" },
      ],
    });
    const command = {
      ...second,
      commandId: "mix:connect",
      entities: [
        ...second.entities,
        { id: "home", type: "site:Hall", reuse: "existing-only", worldRef: "site:archive" },
      ],
      constraints: [
        ...second.constraints,
        author.require("use", "site:servedBy", author.ref("home"), author.ref("work")),
        author.require("cross", "site:connect", author.ref("home"), author.ref("east"), 1),
      ],
    };
    const live = WorldJournal.recover(root, checkpoint);
    const publish = await siteGeneration(live, undefined, { installation });
    const accepted = await publish.handle(canonicalJson(command), signal);
    if (accepted.kind !== "Committed") throw Error(canonicalJson(accepted));
    const cold = WorldJournal.recover(root, live.captureRootCheckpoint());
    const { plan, request } = await restoreSite(cold, undefined, installation);
    expect(cold.head().revision).toBe(2);
    expect(cold.read().asset(parseDurableId("site:archive", ""))).toEqual(old);
    expect(plan.placed.find((p) => p.id === "archive")).toEqual(prior.plan.placed[0]);
    expect(plan.placed.filter((p) => p.bay?.owner === "archive")).toHaveLength(2);
    expect(plan.tiles.filter((t) => t.bridge)).toHaveLength(1);
    expect(plan.tiles.map((t) => ({ ...t, bridge: false, road: false }))).toEqual(prior.plan.tiles);
    expect(verifySite(request, plan, installation.stock)).toBe(true);
    // Keep exactly the same obligations but bar the only complete water cut.
    // Neither an interior assignment nor a partially constructed route may escape.
    const denied = WorldJournal.recover(root, checkpoint);
    const barrier = siteDraft(root, {
      ...survey,
      items: [],
      samples: Array.from({ length: survey.size }, (_, z) => ({
        at: [9, z],
        layer: "road",
        value: 0,
      })),
    });
    const impossible = await (
      await siteGeneration(denied, undefined, { installation })
    ).handle(
      canonicalJson({
        ...command,
        shapes: { ...command.shapes, ...barrier.shapes },
        constraints: [
          ...command.constraints,
          ...barrier.constraints.filter((c) => c.op === "site:paint"),
        ],
      }),
      signal,
    );
    expect(impossible.kind).toBe("Unresolved");
    expect(denied.batches(undefined, 10)).toEqual(checkpoint.batches);
  },
);

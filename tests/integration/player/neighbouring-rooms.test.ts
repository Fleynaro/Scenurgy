import { assert, expect, it } from "vitest";
import { author, canonicalJson, parseWorldSeed, type GenerationDraft } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  verifySite,
  siteFlights,
  sitePose,
  type SiteSketch,
  type SiteGeometry,
  type SitePlacement,
  type SitePlan,
} from "@scenurgy/settlement-pack";
import { siteDraft, siteGeneration, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { walkableRoomsCatalog } from "../../../apps/client/composition/site/walkable-rooms.edition";
import { residentRooms, sampledRooms } from "@scenurgy/levels-pack/site-stock";
import { nativeStandardPins } from "../../../apps/client/composition/site/native-connect.edition";
import {
  installPinnedSiteProviders,
  bundledSite,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { siteOutputBytes } from "../../../apps/client/compute/site";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { roomCircuit } from "../settlement/room-walk";
import { front, route } from "../settlement/site-footpath";
import { withGalleryGround } from "../settlement/gallery-walk";
const nonce = "c581857e-b2a0-49ab-b0da-acd39a936bfc",
  signal = new AbortController().signal;
// Deliberately reuse local names, including two links with different
// destinations on another owner. No advisory address contains a yaw.
function graph(arcs: readonly string[]) {
  return {
    kind: "graph",
    directed: true,
    nodes: [...new Set(arcs.join(""))].sort(),
    edges: arcs.map((s, i) => ({ id: "edge" + String(i), from: s.slice(0, 1), to: s.slice(-1) })),
  } as const;
}
const plain = graph(["an", "ab", "ac", "bd", "cd", "df", "be"]);
// Moving the first fork past an entrance leaves the stair outside
// the loop. Which column and side each outlet occupies is unbound.
const lifted = graph(["ah", "hb", "hc", "bd", "cd", "de", "hf"]);
const curves = {
  kind: "graph",
  directed: true,
  nodes: ["d", "e", "h", "f"],
  edges: lifted.edges.slice(-2),
};
const north = graph(["ab", "ac", "bd", "be", "cf"]);
async function publish(floors: number, resident: boolean) {
  const east = resident ? lifted : plain;
  const run = allocatePlayerDraft(parseWorldSeed(194913), nonce);
  const kit = resident ? await siteForLock(walkableRoomsCatalog) : await bundledSite();
  const { capability, genesis } = await resolvePlayerCatalog(kit.metadata.lock, run);
  const sketch: SiteSketch = {
    size: 43,
    cellSize: 3.7,
    relief: 0.35,
    vegetation: 0.05,
    rivers: 0,
    lakes: 0,
    style: { period: 0.4, richness: 0.32, hue: 292 },
    samples: [],
    items: [
      { id: "hub", form: "rooms:Interior", pin: [11, 12], facing: "east", floors },
      { id: "annex", form: "rooms:Interior", pin: [33, 27], facing: "north", floors: 1 },
      { id: "table", form: "furnish:WritingDesk" },
      { id: "chair", form: "furnish:SpindleChair" },
      { id: "goods", form: "props:Hamper" },
    ],
    links: [{ kind: "connect", from: "hub", to: "annex", distance: 1 }],
  };
  const source = await capability.author(
    run.seed,
    nonce,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const raw = JSON.parse(source.command) as GenerationDraft;
  const command = canonicalJson({
    ...raw,
    shapes: { ...raw.shapes, east, north, ...(resident && { curves }) },
    constraints: [
      ...raw.constraints,
      author.require("study", "rooms:circulation", author.ref("hub"), author.shape("east")),
      ...(resident
        ? [author.require("turn", "rooms:curveAt", author.ref("hub"), author.shape("curves"))]
        : []),
      author.require("vault", "rooms:circulation", author.ref("annex"), author.shape("north")),
      author.require("work", "site:servedBy", author.ref("hub"), author.ref("table")),
      author.require("pair", "site:servedBy", author.ref("table"), author.ref("chair")),
      author.require("stock", "site:servedBy", author.ref("annex"), author.ref("goods")),
    ],
  });
  const checked = await capability.review(run, command);
  const journal = new WorldJournal(genesis),
    writer = await installedWorldGeneration();
  const before = journal.snapshot(),
    result = await writer.handle(journal, checked.command, signal);
  return { result, journal, before, genesis, east };
}

// Recover only cold published geometry and road stations. A single reset
// at the first front is the entire course's only spawn.
async function tour(plan: SitePlan, mesh: SiteGeometry, hub: SitePlacement, annex: SitePlacement) {
  const a = roomCircuit(plan, mesh, hub, true),
    b = roomCircuit(plan, mesh, annex, true);
  const left = front(hub),
    right = front(annex);
  const path = [left, ...route(plan, left, right)];
  return withGalleryGround(plan, mesh, (ground, surfaces) => {
    const actor = ground.controller;
    expect(actor.reset(ground.current(), a.start)).toMatchObject({
      kind: "Placed",
      pose: { support: "survey:land" },
    });
    let ticks = 0;
    const join = (dir: 1 | -1) => {
      for (let i = dir > 0 ? 1 : path.length - 2; i >= 0 && i < path.length; i += dir) {
        const cell = path[i],
          pose = actor.snapshot();
        assert(cell && pose);
        const [dx, dz] = cell.map(
          (v, j) => (v + 0.5 - plan.size / 2) * plan.cellSize - Number(pose.centre[2 * j]),
        );
        assert(dx !== undefined && dz !== undefined);
        const n = Math.ceil(Math.hypot(dx, dz) / siteWalker.stepMetres);
        assert(n > 0 && n < 100);
        for (let t = 0; t < n; t++) {
          ground.advance();
          const action = actor.step(ground.current(), [
            dx / (n * siteWalker.stepMetres),
            dz / (n * siteWalker.stepMetres),
          ]);
          if (action.kind !== "Moved") throw Error("street " + JSON.stringify({ i, t, action }));
          expect(action.pose.support).toBe("survey:land");
          ticks++;
        }
        const after = actor.snapshot();
        assert(after);
        expect(surfaces.inspect(after.centre, [0, -1, 0], 1.25)?.part).toBe("path");
      }
    };
    const first = a.run(ground, surfaces);
    join(1);
    const second = b.run(ground, surfaces);
    join(-1);
    const end = actor.snapshot();
    assert(end);
    expect(Math.hypot(end.centre[0] - a.start[0], end.centre[2] - a.start[2])).toBeLessThan(0.0001);
    return { first, second, ticks, stations: path.length };
  });
}
it.each([false, true])(
  "walks both independently furnished cold graphs (resident %s)",
  async (resident) => {
    const floors = resident ? 2 : 1;
    const { result, journal, genesis, east } = await publish(floors, resident);
    expect(result, canonicalJson(result).slice(0, 760)).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
    const kit = await siteForLock(cold.head().catalog);
    for (const detail of ["far", "near"] as const) {
      const { request, plan, readback } = await restoreSite(cold, undefined, kit, undefined, {
        signal,
        detail,
        maxBytes: siteOutputBytes,
      });
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
      const receipt = readback?.open(request, plan, cold.head().catalog, detail, signal);
      assert(receipt);
      receipt.accept(0, mesh);
      const bytes = receipt.finish(mesh);
      expect(bytes).toBeLessThan(siteOutputBytes);
      expect(verifySite(request, plan, kit.stock)).toBe(true);
      const find = (id: string) => plan.placed.find((p) => p.id === id);
      const a = find("hub"),
        b = find("annex");
      assert(a && b);
      expect(a).toMatchObject({ at: [11, 12], turn: 1, floors });
      expect(b).toMatchObject({ at: [33, 27], turn: 2, floors: 1 });
      expect(a.topology?.graph).toEqual(east);
      expect(b.topology?.graph).toEqual(north);
      expect(find("table")?.bay?.owner).toBe("hub");
      expect(find("chair")?.bay?.owner).toBe("hub");
      expect(find("goods")?.bay?.owner).toBe("annex");
      const desk = find("table"),
        chair = find("chair");
      assert(desk && chair);
      const dp = sitePose(desk, plan.cellSize),
        cp = sitePose(chair, plan.cellSize);
      expect(Math.hypot(dp.x - cp.x, dp.z - cp.z)).toBeCloseTo(0.94, 5);
      if (resident) {
        expect(a.topology?.selection?.edges).toEqual(["edge5", "edge6"]);
        expect(siteFlights(mesh, plan)?.flights).toMatchObject([
          { owner: "hub", count: 31, axis: "x", direction: -1 },
        ]);
      }
      if (detail === "near") {
        const trip = await tour(plan, mesh, a, b);
        expect(trip.first.blocked).toBe(resident ? 2 : 3);
        expect(trip.second.blocked).toBe(3);
        expect(trip.stations).toBeGreaterThan(10);
        expect(trip.ticks).toBe(
          2 * (trip.stations - 1) * Math.ceil(plan.cellSize / siteWalker.stepMetres),
        );
        if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
          console.info("Two venues", { resident, trip, bytes });
      } else if (resident) {
        // A real homonymous part is not permission to substitute another owner.
        // Reissue on a cold decode: every verification cursor is single-use.
        const proof = await restoreSite(cold, undefined, kit, undefined, {
          signal,
          detail,
          maxBytes: siteOutputBytes,
        });
        const check = proof.readback?.open(
          proof.request,
          proof.plan,
          cold.head().catalog,
          detail,
          signal,
        );
        assert(check);
        const part = "cell.n_a.floor.deck";
        const all = mesh.batches.flatMap((b) => b.parts.filter((p) => p.part === part));
        expect(new Set(all.map((p) => p.owner))).toEqual(new Set([a.id, b.id]));
        const bad = {
          ...mesh,
          batches: mesh.batches.map((batch) => ({
            ...batch,
            parts: batch.parts.map((p) =>
              p.part === part ? { ...p, owner: p.owner === a.id ? b.id : a.id } : p,
            ),
          })),
        };
        expect(() => {
          check.accept(0, bad);
          check.finish(bad);
        }).toThrow();
      }
    }
  },
  45000,
);

it("does not invent another entrance or move a pin to fit an impossible ascent", async () => {
  // In this graph a→n is the only entrance cut. The forced forward
  // flight leaves b and c on opposite sides of a. Their only common
  // cardinal neighbour is then a itself; d cannot be placed there.
  const { result, journal, before } = await publish(2, false);
  expect(result).toMatchObject({ kind: "Unresolved" });
  expect(journal.read()).toBe(before.view);
  expect(journal.head()).toBe(before.head);
  expect(journal.commandReceipts(undefined, 1)).toHaveLength(0);
  expect(journal.batches(undefined, 1)).toHaveLength(0);
}, 15000);

// A separate opt-in installation, never a replacement for the Player's
// published tools. Both venues use the same local node and flight names.
// The second room graph has no incoming edge to a single-socket terminal:
// no variation of a curved-terminal provider can satisfy it.
it("walks an upstairs loop with no free terminal and a separate swept flight", async () => {
  const base = nativeStandardPins.filter(([ns]) => ns !== "rooms");
  const kit = await installPinnedSiteProviders(base, [residentRooms]);
  expect(kit.metadata.packPin("rooms")?.version).toMatch(/^1\.12\.0-/u);
  const root = playerGenesis(allocatePlayerDraft(parseWorldSeed(194913), nonce), kit.metadata.lock);
  const journal = new WorldJournal(root);
  const ring = graph(["ah", "hb", "hc", "bd", "cd"]);
  const sketch = siteDraft(root, {
    size: 43,
    cellSize: 4.22,
    relief: 0.35,
    vegetation: 0.05,
    rivers: 0,
    lakes: 0,
    samples: [],
    style: { period: 0.4, richness: 0.32, hue: 292 },
    items: [
      { id: "hub", form: "rooms:Interior", pin: [11, 12], facing: "east", floors: 2 },
      { id: "annex", form: "rooms:Interior", pin: [33, 27], facing: "north", floors: 2 },
      { id: "goods", form: "props:Hamper" },
    ],
    links: [{ kind: "connect", from: "hub", to: "annex", distance: 1 }],
  });
  const command = canonicalJson({
    ...sketch,
    shapes: { ...sketch.shapes, lifted, curves, ring },
    constraints: [
      ...sketch.constraints,
      author.require("study", "rooms:circulation", author.ref("hub"), author.shape("lifted")),
      author.require("turn", "rooms:curveAt", author.ref("hub"), author.shape("curves")),
      author.require("vault", "rooms:circulation", author.ref("annex"), author.shape("ring")),
      author.require("stock", "site:servedBy", author.ref("annex"), author.ref("goods")),
    ],
  });
  const writer = await siteGeneration(journal, undefined, { installation: kit });
  const result = await writer.handle(command, signal);
  expect(result, JSON.stringify(result).slice(0, 700)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const prior = await installPinnedSiteProviders(base, [sampledRooms]);
  await expect(restoreSite(cold, undefined, prior)).rejects.toThrow();
  for (const detail of ["far", "near"] as const) {
    const { request, plan, readback } = await restoreSite(cold, undefined, kit, undefined, {
      signal,
      detail,
      maxBytes: siteOutputBytes,
    });
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const receipt = readback?.open(request, plan, cold.head().catalog, detail, signal);
    assert(receipt);
    receipt.accept(0, mesh);
    const bytes = receipt.finish(mesh);
    expect(bytes).toBeLessThan(siteOutputBytes);
    const a = plan.placed.find((p) => p.id === "hub"),
      b = plan.placed.find((p) => p.id === "annex");
    assert(a && b);
    expect(a).toMatchObject({
      form: "rooms:Swept",
      at: [11, 12],
      turn: 1,
      floors: 2,
      topology: { graph: lifted, selection: { edges: ["edge5", "edge6"] } },
    });
    expect(b).toMatchObject({
      form: "rooms:Circulation",
      at: [33, 27],
      turn: 2,
      floors: 2,
      topology: { graph: ring },
    });
    expect(b.topology?.selection).toBeUndefined();
    expect(plan.placed.find((p) => p.id === "goods")?.bay?.owner).toBe(b.id);
    const binding = siteFlights(mesh, plan);
    assert(binding);
    const flights = binding.flights;
    expect(flights).toHaveLength(2);
    expect(flights.find((f) => f.owner === a.id)).toMatchObject({
      count: 31,
      axis: "x",
      direction: -1,
    });
    expect(flights.find((f) => f.owner === b.id)).toMatchObject({
      count: 31,
      axis: "z",
      direction: 1,
    });
    // Both owners call their first flight "edge0". Range names alone
    // cannot transfer the other building's contact or any of its corners.
    const pair = mesh.batches.flatMap((batch) =>
      batch.parts.flatMap((part) => {
        if (part.part !== "link.e_edge0.bay.12.tread.deck") return [];
        expect(binding.member(part)?.flight.owner).toBe(part.owner);
        const ix = batch.indices[3 * part.firstFace];
        assert(ix !== undefined);
        return [{ owner: part.owner, x: 3 * ix, positions: batch.positions }];
      }),
    );
    const hub = pair.find((part) => part.owner === a.id),
      annex = pair.find((part) => part.owner === b.id);
    assert(hub && annex);
    const before = annex.positions[annex.x],
      borrowed = hub.positions[hub.x];
    assert(before !== undefined && borrowed !== undefined && before !== borrowed);
    try {
      annex.positions[annex.x] = borrowed;
      expect(() => siteFlights(mesh, plan)).toThrow("Displaced stair contact");
    } finally {
      annex.positions[annex.x] = before;
    }
    if (detail === "near") {
      const trip = await tour(plan, mesh, a, b);
      expect(trip.first.blocked).toBe(2);
      expect(trip.second.blocked).toBe(0);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1") console.info("Paired", { trip, bytes });
    }
  }
}, 45000);

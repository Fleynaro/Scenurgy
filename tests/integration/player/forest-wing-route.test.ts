import { assert, expect, it } from "vitest";
import { canonicalJson, parseWorldSeed, parseDurableId } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  sitePose,
  stockExtents,
  type SiteSketch,
  type Cell,
} from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { front, route, pavedFront, excursion } from "../settlement/site-footpath";

const signal = new AbortController().signal;
const nonce = "26a12a43-0189-4dfb-8789-5e57ce107234";
const source = {
  size: 31,
  cellSize: 5.3,
  west: [
    [2, 4],
    [10, 4],
    [12, 12],
    [10, 28],
    [1, 23],
  ],
  forest: [
    [16, 3],
    [29, 3],
    [30, 25],
    [19, 28],
    [15, 19],
  ],
  coverage: 22,
  proximity: 5,
} as const;

// These are two independently authored surveys, not permission for the
// solver to rescale a pin. Preserve coverage on the finer one: 164.5 m
// instead of 164.3 m; round every point from the same central datum, the
// named patch up in area and its maximum separation down in metres.
function brief(fine: boolean, desk = false) {
  const size = fine ? 35 : source.size,
    cellSize = fine ? 4.7 : source.cellSize;
  const scale = source.cellSize / cellSize;
  const station = (v: number) => Math.round((v - 15) * scale + (size - 1) / 2);
  const point = ([x, z]: Cell): Cell => [station(x), station(z)];
  const pin = point([6, 14]);
  const area = Math.ceil(source.coverage * scale * scale);
  const input: SiteSketch = {
    size,
    cellSize,
    relief: 0.6,
    vegetation: 0.26,
    rivers: 0,
    lakes: 0,
    style: { period: 0.42, richness: 0.58, hue: 94 },
    zones: [
      { id: "west", vertices: source.west.map(point) },
      { id: "forest", vertices: source.forest.map(point) },
    ],
    samples: [{ at: point([27, 24]), layer: "forest", value: 0.95 }],
    features: [{ id: "wood", kind: "forest", area, zones: ["forest"] }],
    items: [
      {
        id: "stop",
        form: "rooms:Interior",
        floors: 1,
        zones: ["forest"],
        terrain: [
          { kind: "near", feature: "wood", distance: Math.floor(source.proximity * scale) },
        ],
      },
      { id: "seat", form: "furnish:SpindleChair" },
      { id: "gate", form: "built:Shop", pin, facing: "east", zones: ["west"] },
      { id: "homes", form: "shelter", amount: [2, 2], zones: ["west"] },
      ...(desk ? [{ id: "desk", form: "furnish:WritingDesk" as const }] : []),
    ],
    links: [
      { from: "stop", to: desk ? "desk" : "seat", kind: "servedBy" },
      ...(desk ? [{ from: "desk", to: "seat", kind: "servedBy" as const }] : []),
      { from: "stop", to: "gate", kind: "connect", distance: 1 },
      { from: "homes", to: "gate", kind: "connect", distance: 1 },
    ],
  };
  return { pin, area, input };
}

async function write(input: SiteSketch, seed = 520871) {
  const context = allocatePlayerDraft(parseWorldSeed(seed), nonce);
  const genesis = await site.genesis(context);
  const draft = await site.author(context.seed, nonce, new Map([["sketch", canonicalJson(input)]]));
  const journal = new WorldJournal(genesis);
  const before = journal.snapshot();
  const result = await (await installedWorldGeneration()).handle(journal, draft.command, signal);
  return { genesis, draft, journal, before, result };
}
it.each([true, false])(
  "walks from an automatically furnished wing to the pinned west shop and back, refined survey %s",
  async (fine) => {
    const { pin, area, input } = brief(fine, !fine);
    const { genesis, draft, journal, result } = await write(input);
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, hash: draft.hash },
    });
    const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
    const kit = await siteForLock(cold.head().catalog);
    const { plan } = await restoreSite(cold, undefined, kit);
    const find = (id: string) => {
      const p = plan.placed.find((v) => v.id === id);
      if (!p) throw Error("Missing " + id);
      return p;
    };
    const wing = find("stop"),
      chair = find("seat"),
      shop = find("gate");
    expect(shop).toMatchObject({ at: pin, pin, turn: 1, form: "built:Shop" });
    expect(pin).toEqual(fine ? [7, 16] : [6, 14]);
    expect(wing.pin).toBeUndefined();
    expect(wing.form).toBe("rooms:Wing");
    expect(chair.bay?.owner).toBe(wing.id);
    expect(plan.placed).toHaveLength(fine ? 5 : 6);
    const homes = plan.placed.filter((p) => p.form === "built:Dwelling");
    expect(homes).toHaveLength(2);
    for (const home of homes)
      expect(route(plan, front(home), front(shop)).length).toBeGreaterThan(0);
    expect(plan.patches?.find((v) => v.id === "wood")?.cells).toHaveLength(area);
    expect(area * plan.cellSize ** 2).toBeGreaterThanOrEqual(
      source.coverage * source.cellSize ** 2 - 1e-8,
    );
    const body = sitePose(chair, plan.cellSize);
    // Independently measure the installed support from the exact signed
    // provider. Neither a visually plausible floor nor a terrain tile is
    // evidence that the feet actually contact the named service surface.
    const contact = kit.stock.policy.contacts.find(
      (c) => c.parent === chair.bay?.parent && c.dependency === chair.bay.dependency,
    )?.interior;
    assert(contact);
    const witnesses = new Set<string>();
    let width = Infinity,
      floorY = Infinity;
    const grant = stockExtents(
      wing,
      plan.cellSize,
      plan.seed,
      undefined,
      kit.stock,
      (name, points, detail) => {
        if (name !== contact.surface || points.length !== 4) return;
        for (const [x, y] of points) {
          width = Math.min(width, Math.abs(x) - contact.margin);
          floorY = Math.min(floorY, y);
        }
        witnesses.add(detail);
      },
    );
    assert(grant);
    expect(witnesses).toEqual(new Set(["near", "far"]));
    const extent = stockExtents(chair, plan.cellSize, plan.seed, undefined, kit.stock);
    assert(extent);
    // On the coarse survey the central station intersects the aisle.
    // Even the shortest possible side of this particular chair overhangs
    // the measured free volume at the next whole station. This is a domain
    // gap, not a forest or street-connectivity failure.
    const sides = [extent.max[0], extent.max[2], -extent.min[0], -extent.min[2]];
    const origin = sitePose(wing, plan.cellSize);
    const separation = Math.abs(wing.turn % 2 ? body.z - origin.z : body.x - origin.x);
    expect(separation - Math.max(...sides)).toBeGreaterThan(contact.aisle / 2);
    expect(source.cellSize + Math.min(...sides)).toBeGreaterThan(width);
    expect(separation + Math.max(...sides)).toBeLessThan(width);
    if (fine) expect(chair.joint).toBeUndefined();
    const gatePose = cold.read().asset(parseDurableId("site:gate", ""))?.pose.position;
    assert(gatePose);
    expect([gatePose[0], gatePose[2]]).toEqual(pin.map((v) => (v + 0.5) * plan.cellSize));
    const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
    const surfaces = await readSiteSurfaces(mesh, plan, signal);
    assert(surfaces);
    const near = surfaces.contacts.find((c) => c.owner === chair.id);
    assert(near);
    let y = Infinity;
    for (let i = 1; i < near.positions.length; i += 3) y = Math.min(y, Number(near.positions[i]));
    const corner = (plan.cellSize * plan.size) / 2;
    expect(y).toBeCloseTo(wing.y + floorY, 5);
    const at = (height: number) =>
      surfaces.inspect([body.x - corner, y + height, body.z - corner], [0, -1, 0], height + 0.1);
    expect(at(1.3)).toMatchObject({ owner: chair.id });
    expect(at(0.12)).toMatchObject({ owner: wing.id, part: "cell.core.floor.deck" });
    if (!fine) {
      const desk = sitePose(find("desk"), plan.cellSize);
      expect(Math.hypot(desk.x - body.x, desk.z - body.z)).toBeCloseTo(0.94);
    }
    const start = front(wing),
      goal = front(shop);
    const path = [start, ...route(plan, start, goal)];
    expect(path.length).toBeGreaterThan(5);
    const entrance = pavedFront(mesh, wing.id, "link.entry.approach");
    const market = pavedFront(mesh, shop.id);
    const ticks = await excursion(plan, surfaces, signal, start, 0, ({ point, move, pose }) => {
      const below = () => surfaces.inspect(pose().centre, [0, -1, 0], 1);
      move(entrance);
      expect(below()).toMatchObject({ owner: wing.id, part: "link.entry.approach" });
      for (const p of path) move(point(p));
      move(market);
      expect(below()).toMatchObject({ owner: shop.id, part: "frontage.walk" });
      for (const p of [...path].reverse()) move(point(p));
      move(entrance);
      expect(below()).toMatchObject({ owner: wing.id, part: "link.entry.approach" });
      move(point(start));
    });
    expect(ticks).toBeGreaterThan(400);
  },
  30000,
);

it("does not move an exact shop off a wet pin, even for an independent seed", async () => {
  const { pin, input } = brief(true);
  const { before, result, journal } = await write(
    { ...input, samples: [...input.samples, { at: pin, layer: "water", value: 1 }] },
    918407,
  );
  expect(result.kind).toBe("Unresolved");
  expect(journal.snapshot().head).toBe(before.head);
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.batches(undefined, 1)).toHaveLength(0);
}, 25000);

it("refuses loose coarse-grid furniture without moving the chair or publishing a partial scene", async () => {
  const { input } = brief(false);
  const { before, result, journal } = await write({
    ...input,
    items: input.items.filter((i) => i.id !== "homes"),
    links: input.links.filter((l) => l.from !== "homes"),
  });
  expect(result).toMatchObject({ kind: "Unresolved", reason: "SearchExhausted" });
  expect(journal.snapshot().head).toBe(before.head);
  expect(journal.snapshot().view).toBe(before.view);
}, 25000);

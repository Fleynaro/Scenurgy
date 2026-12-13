import { createHash } from "node:crypto";
import { assert, expect, it } from "vitest";
import { canonicalJson, parseWorldSeed, parseDurableId } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  sitePose,
  stockExtents,
  checkInteriorReceipt,
  siteRangeBehavior,
  solveSite,
  siteIssue,
  verifySite,
  type SitePlan,
  type SiteGeometry,
  type SiteSketch,
  type Cell,
} from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { front, route, pavedFront, excursion } from "../settlement/site-footpath";

import { siteOutputBytes } from "../../../apps/client/compute/site";
import { sampledRooms } from "@scenurgy/levels-pack/site-stock";
import {
  installSiteProviders,
  restoreSite,
  siteContext,
  siteDraft,
  siteGeneration,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { installation } from "../../../apps/client/composition/installed-packs";

type Contribution = SiteProviderPack | readonly SiteProviderPack[];
const packs = Object.values(
  import.meta.glob<Contribution>("../../../asset-packs/*/site-stock.ts", { import: "default" }),
);
async function link(replacement = sampledRooms) {
  const stock = (await Promise.all(packs.map((p) => p()))).flat();
  const programs = await installation.semantics(siteContext.setting);
  expect((await installSiteProviders(stock, programs)).metadata.lock).toBe(
    (await bundledSite()).metadata.lock,
  );
  const next = stock.map((p) => (p.namespace === replacement.namespace ? replacement : p));
  expect(next).toHaveLength(stock.length);
  expect(next.filter((p) => p === replacement)).toHaveLength(1);
  return installSiteProviders(next, programs);
}
async function sampled(input: SiteSketch) {
  const kit = await link();
  const context = allocatePlayerDraft(parseWorldSeed(520871), nonce);
  const genesis = playerGenesis(context, kit.metadata.lock);
  const journal = new WorldJournal(genesis);
  const writer = await siteGeneration(journal, undefined, { installation: kit });
  const result = await writer.handle(canonicalJson(siteDraft(genesis, input)), signal);
  expect(result, canonicalJson(result).slice(0, 338)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  return { genesis, kit, cold, journal };
}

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
// Register the same set, changing exactly the host support contract. No
// room names, new operation or private control reach the user command.
it("samples one loose unpinned bay on the original coarse survey and walks both real approaches", async () => {
  const { input, area, pin } = brief(false);
  const { cold, kit, genesis } = await sampled(input);
  const archived = await bundledSite();
  expect(kit.metadata.lock).not.toBe(archived.metadata.lock);
  await expect(restoreSite(cold, undefined, archived)).rejects.toThrow();
  const independent = await link();
  expect(independent.metadata.lock).toBe(kit.metadata.lock);
  await expect(
    restoreSite(cold, undefined, independent, undefined, {
      detail: "near",
      maxBytes: 96 * 1024,
      signal,
    }),
  ).rejects.toThrow(/budget/i);
  for (const detail of ["near", "far"] as const) {
    const { request, plan, readback } = await restoreSite(cold, undefined, independent, undefined, {
      detail,
      maxBytes: siteOutputBytes,
      signal,
    });
    const seat = plan.placed.find((p) => p.id === "seat");
    assert(seat);
    expect(plan.placed.filter((p) => p.interiorInset)).toEqual([seat]);
    expect(plan.placed).toHaveLength(5);
    expect(plan.cellSize).toBe(5.3);
    expect(verifySite(request, plan, archived.stock)).toBe(false);
    expect(verifySite(request, plan, independent.stock)).toBe(true);
    const offset = sitePose(seat, plan.cellSize);
    const durable = cold.read().asset(parseDurableId("site:seat", ""))?.pose.position;
    expect(durable).toEqual([offset.x, seat.y, offset.z]);
    const grid = seat.at.map((i) => (i + 0.5) * plan.cellSize);
    expect(Math.hypot(Number(grid[0]) - offset.x, Number(grid[1]) - offset.z)).toBeCloseTo(
      plan.cellSize / 4,
    );
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, independent.stock);
    const proof = readback?.open(request, plan, genesis.catalog, detail, signal);
    assert(proof);
    proof.accept(0, mesh);
    const bytes = proof.finish(mesh);
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(siteOutputBytes);
    assert(seat.bay);
    bearing(mesh, seat.id, seat.bay.owner);
    expect(() => {
      checkInteriorReceipt(structuredClone(mesh), plan);
    }).toThrow(/Missing sampled interior receipt/);
    checkInteriorReceipt(mesh, plan);
    if (detail === "near")
      await confirmWalk(cold, independent, plan, mesh, pin, area, false, false);
    expect(() => {
      checkInteriorReceipt(mesh, structuredClone(plan));
    }).toThrow(/Foreign sampled interior/);
    const moved = displace(mesh, seat.id);
    expect(() => {
      checkInteriorReceipt(mesh, plan);
    }).toThrow(/Displaced interior/);
    if (detail === "near")
      await expect(readSiteSurfaces(mesh, plan, signal)).rejects.toThrow(/Displaced interior/);
    moved();
    checkInteriorReceipt(mesh, plan);
    // Remove original index identities: even a byte-for-byte match no
    // longer carries the native optical/solid approval for this stream.
    const batch = mesh.batches.find((b) => b.parts.some((p) => p.owner === seat.id));
    assert(batch);
    const index = batch.indices;
    expect(Reflect.set(batch, "indices", index.slice())).toBe(true);
    expect(() => {
      checkInteriorReceipt(mesh, plan);
    }).toThrow(/Replaced interior stream/);
    Reflect.set(batch, "indices", index);
    // A cold placement is frozen. An otherwise equivalent mutable
    // look-alike cannot borrow this receipt at the actual native boundary.
    expect(Object.isFrozen(seat)).toBe(true);
    expect(Reflect.set(seat, "turn", (seat.turn + 1) % 4)).toBe(false);
    if (detail === "near")
      await expect(readSiteSurfaces(mesh, structuredClone(plan), signal)).rejects.toThrow(
        /Foreign sampled interior/,
      );
    checkInteriorReceipt(mesh, plan);
    if (detail === "far") {
      const replay = await restoreSite(cold, undefined, independent, undefined, {
        detail,
        maxBytes: siteOutputBytes,
        signal,
      });
      const forged = buildSiteGeometry(
        replay.plan,
        detail,
        0,
        plan.size,
        undefined,
        independent.stock,
      );
      const fresh = replay.readback?.open(
        replay.request,
        replay.plan,
        genesis.catalog,
        detail,
        signal,
      );
      assert(fresh);
      fresh.accept(0, forged);
      displace(forged, seat.bay.owner, "cell.core.floor.deck");
      expect(() => fresh.finish(forged)).toThrow(/Displaced interior/);
      expect(() => {
        checkInteriorReceipt(forged, replay.plan);
      }).toThrow(/Missing sampled interior/);
    }
  }
}, 30000);

/** The seat and plate are checked from the exact indexed streams that
 * reached the viewer. A bounding box or coincident pivot is not evidence
 * of either a solid/opaque surface or physical contact. */
function bearing(mesh: SiteGeometry, seat: string, host: string) {
  let bottom = Infinity,
    plate = -Infinity;
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (p.owner !== seat && (p.owner !== host || p.part !== "cell.core.floor.deck")) continue;
      const surface = siteRangeBehavior(b, p);
      if (!surface.opaque || !surface.solid) continue;
      for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++) {
        const y = Number(b.positions[3 * Number(b.indices[i]) + 1]);
        if (p.owner === seat) bottom = Math.min(bottom, y);
        else plate = Math.max(plate, y);
      }
    }
  expect(Number.isFinite(bottom + plate)).toBe(true);
  expect(bottom).toBeCloseTo(plate, 5);
}

function digest(mesh: SiteGeometry) {
  const hash = createHash("sha256");
  for (const b of mesh.batches) {
    hash.update(b.material);
    hash.update(b.indices);
    hash.update(b.positions);
    hash.update(b.normals);
    hash.update(b.colors);
    hash.update(canonicalJson(b.parts));
  }
  return hash.digest("hex");
}

it("preserves phase-zero plans, renderer bytes, fixed centres and reciprocal contacts", async () => {
  const archived = await bundledSite();
  // Isolate just the sample grant. Requiring real load-bearing contacts
  // itself costs additional measurements compared with the old reader.
  const physical = await link({
    ...sampledRooms,
    version: "1.11.1",
    contacts: (sampledRooms.contacts ?? []).map((c) => {
      if (!c.interior) return c;
      const interior = { ...c.interior };
      delete interior.sampling;
      return { ...c, interior };
    }),
  });
  for (const fine of [true, false]) {
    const { kit, cold } = await sampled(brief(fine, !fine).input);
    const { request, plan } = await restoreSite(cold, undefined, kit);
    expect(plan.placed.some((p) => "interiorInset" in p)).toBe(false);
    expect(verifySite(request, plan, archived.stock)).toBe(true);
    // A room which admits an extra station may spend additional domain
    // probes. The resulting wire plan and every renderer byte must match.
    const activated = solveSite(request, { stock: kit.stock });
    const previous = solveSite(request, { stock: archived.stock });
    assert(activated.kind === "Witness" && previous.kind === "Witness");
    expect(activated.plan).toEqual(previous.plan);
    for (const detail of ["near", "far"] as const) {
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
      checkInteriorReceipt(mesh, plan);
      expect(digest(mesh)).toEqual(
        digest(buildSiteGeometry(plan, detail, 0, plan.size, undefined, archived.stock)),
      );
    }
    const seat = plan.placed.find((p) => p.id === "seat");
    assert(seat);
    if (!fine) expect(seat.joint).toBeDefined();
    const locked = fine ? { ...seat, pin: seat.at } : seat;
    const input = fine
      ? {
          ...request,
          items: request.items.map((p) => (p.id === seat.id ? { ...p, pin: seat.at } : p)),
        }
      : request;
    const fixed = { ...plan, placed: plan.placed.map((p) => (p === seat ? locked : p)) };
    expect(verifySite(input, fixed, kit.stock)).toBe(true);
    // Ineligible roles must not even spend probes on an unused phase.
    expect(solveSite(input, { stock: kit.stock })).toEqual(
      solveSite(input, { stock: physical.stock }),
    );
    const forged = {
      ...fixed,
      placed: fixed.placed.map((p) => (p === locked ? { ...p, interiorInset: true as const } : p)),
    };
    expect(verifySite(input, forged, kit.stock)).toBe(false);
  }
}, 30000);

it("shares bay reservations, refuses wrong bindings and aborts without retrying the survey", async () => {
  const { input } = brief(false);
  const { cold, kit } = await sampled({
    ...input,
    items: [...input.items, { id: "other", form: "furnish:SpindleChair" }],
    links: [...input.links, { from: "stop", to: "other", kind: "servedBy" }],
  });
  const { plan, request } = await restoreSite(cold, undefined, kit);
  const left = plan.placed.find((p) => p.id === "seat"),
    right = plan.placed.find((p) => p.id === "other");
  assert(left?.bay && right?.bay);
  expect(left.interiorInset && right.interiorInset).toBe(true);
  const patch = (id: string, edits: object) =>
    verifySite(
      request,
      {
        ...plan,
        placed: plan.placed.map((p) => (p.id === id ? { ...p, ...edits } : p)),
      },
      kit.stock,
    );
  expect(patch(right.id, { at: left.at, turn: left.turn })).toBe(false);
  expect(patch(right.id, { bay: { ...right.bay, owner: "gate" } })).toBe(false);
  expect(patch(left.id, { interiorInset: 2 })).toBe(false);
  expect(patch("gate", { interiorInset: true })).toBe(false);
  expect(
    siteIssue(
      {
        ...request,
        items: request.items.map((p) => (p.id === left.id ? { ...p, interiorInset: true } : p)),
      },
      kit.stock,
    ),
  ).toMatch(/placement outcome/);
  const controller = new AbortController();
  const cancelled = solveSite(request, {
    stock: kit.stock,
    signal: controller.signal,
    acceptCandidate(candidate) {
      if (candidate.placed.some((p) => p.interiorInset)) controller.abort();
      return false;
    },
  });
  expect(controller.signal.aborted).toBe(true);
  expect(cancelled).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
    detail: "Site search cancelled",
  });
  expect(solveSite(request, { stock: kit.stock, maxWork: 1 })).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
}, 30000);

it("requires independently observed native bearing for a registered inset", async () => {
  const contacts = (sampledRooms.contacts ?? []).map((c) => {
    if (!c.interior) return c;
    const interior = { ...c.interior };
    delete interior.bearing;
    return { ...c, interior };
  });
  await expect(link({ ...sampledRooms, contacts })).rejects.toThrow(
    /Invalid interior service contract/,
  );
});

function displace(mesh: SiteGeometry, owner: string, part?: string) {
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (p.owner !== owner || (part !== undefined && p.part !== part)) continue;
      const i = 3 * Number(b.indices[3 * p.firstFace]);
      const x = Number(b.positions[i]);
      b.positions[i] = x + 0.12;
      return () => {
        b.positions[i] = x;
      };
    }
  throw Error("No target");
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
    const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
    await confirmWalk(cold, kit, plan, mesh, pin, area, fine, !fine);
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

/** Read both supply and dependent before walking the same two entrance
 * patches. A chair on a foreign plate, bare terrain or a floating pivot
 * must never be considered proof of a supported furnishing. */
async function confirmWalk(
  cold: WorldJournal,
  kit: Awaited<ReturnType<typeof siteForLock>>,
  plan: SitePlan,
  mesh: SiteGeometry,
  pin: Cell,
  area: number,
  fine: boolean,
  deskBound: boolean,
) {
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
  expect(plan.placed).toHaveLength(deskBound ? 6 : 5);
  const homes = plan.placed.filter((p) => p.form === "built:Dwelling");
  expect(homes).toHaveLength(2);
  for (const home of homes) expect(route(plan, front(home), front(shop)).length).toBeGreaterThan(0);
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
  if (!deskBound) expect(chair.joint).toBeUndefined();
  const gatePose = cold.read().asset(parseDurableId("site:gate", ""))?.pose.position;
  assert(gatePose);
  expect([gatePose[0], gatePose[2]]).toEqual(pin.map((v) => (v + 0.5) * plan.cellSize));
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
  if (deskBound) {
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
}

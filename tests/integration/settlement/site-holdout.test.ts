import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { WorldJournal, WorldProtocol } from "@scenurgy/world";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { siteVehicles } from "@scenurgy/vehicles-pack/site";
import {
  solveSite,
  observeRiverSpans,
  verifySite,
  type SiteSketch,
  type Cell,
  type SitePlacement,
  type SitePlan,
} from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  installSiteProviders,
  restoreSite,
  siteGeneration,
  siteDraft,
  siteAuthority,
  siteContext,
  type SiteRecord,
} from "@scenurgy/settlement-pack/specialists";
import { expect, it } from "vitest";
const signal = new AbortController().signal;
const size = 36;
// Draw before authoring any case. Keep failures at their original identities:
// adjusting a seed after a refusal would disguise a genuine regression.
const fresh = [1409003512, 885272372, 1617365997, 1323802719] as const;
const kit = (flip = false) =>
  installSiteProviders(
    flip
      ? [siteVehicles, districtSitePack, siteBuildings]
      : [siteBuildings, siteVehicles, districtSitePack],
  );
/** The deployment receives demands for services, not concrete stock. Both
 * counted memberships include a named role with narrower constraints.
 * @param ordinal - Quarter-turn family, pitch and freight capability. */
function survey(ordinal: number) {
  const yaw = ordinal % 4;
  const step = [4.25, 5.5, 4, 3.75][yaw] ?? 4;
  const rotate = ([x, z]: Cell, n = size - 1): Cell =>
    yaw === 0 ? [x, z] : yaw === 1 ? [n - z, x] : yaw === 2 ? [n - x, n - z] : [z, n - x];
  const zone = (id: string, vertices: Cell[]) => ({
    id,
    vertices: vertices.map((point) => rotate(point, size)),
  });
  const [community, home, freight, vehicle] =
    ordinal % 2
      ? (["arc", "court", "guild", "trader"] as const)
      : (["colony", "lodge", "pool", "load"] as const);
  const road = ordinal % 2 === 0;
  const count = 2;
  const input: SiteSketch = {
    size,
    cellSize: step,
    style: { period: 0.65, richness: 0.54, hue: 159 },
    relief: 2,
    vegetation: 0.15,
    rivers: 0,
    lakes: 0,
    zones: [
      zone("outer", [
        [1, 1],
        [35, 1],
        [35, 27],
        [30, 27],
        [30, 35],
        [1, 35],
      ]),
      zone("inner", [
        [5, 5],
        [32, 5],
        [32, 32],
        [5, 32],
      ]),
      zone("pass", [
        [9, 8],
        [27, 8],
        [27, 26],
        [9, 26],
      ]),
    ],
    features: [
      { id: "reach", kind: "river", crossing: true, zones: ["outer", "pass"] },
      {
        id: "thicket",
        kind: "forest",
        area: 18,
        near: { feature: "reach", distance: 5 },
        zones: ["outer", "inner"],
      },
    ],
    courses: [
      { id: "spur", layer: "road", vertices: [rotate([2, 2]), rotate([2, 5]), rotate([4, 5])] },
    ],
    samples: [
      { at: rotate([34, 34]), layer: "rock", value: 0.61 },
      { at: rotate([31, 33]), layer: "forest", value: 0.75 },
    ],
    items: [
      {
        id: community,
        form: "built:Housing",
        amount: [count, count],
        include: [home],
        uses: ["built:use.MultiFamily"],
        zones: ["outer", "inner"],
      },
      {
        id: home,
        form: "built:Housing",
        floors: 4,
        style: { period: 0.76, richness: 0.71, hue: 249 },
      },
      {
        id: freight,
        form: "move:Freight",
        amount: [count, count],
        include: [vehicle],
        uses: [road ? "move:use.Road" : "move:use.Rail"],
        zones: ["outer", "inner"],
      },
      { id: vehicle, form: "move:Freight" },
    ],
    links: [{ kind: "connect", from: home, to: vehicle, distance: 1 }],
  };
  return { input, rotate, home, vehicle, community, freight, road, count };
}
/** Admit a fresh site, recover from a checkpoint using a separately linked
 * installation, and measure the resulting immutable commitments.
 * @param seed - Independent replay address. @param ordinal - Survey variant.
 * @param flip - Reverse independent insertion and package registration order. */
async function trial(seed: number, ordinal: number, flip = false) {
  const fixture = survey(ordinal),
    { input } = fixture;
  const deployment = await kit(flip);
  const root = {
    world: parseDurableId("cohort:area", ""),
    timeline: parseDurableId("cohort:gen", ""),
    seed: parseWorldSeed(seed),
    catalog: deployment.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root),
    host = await siteGeneration(journal, undefined, { installation: deployment });
  const draft = siteDraft(
    root,
    flip
      ? {
          ...input,
          zones: [...(input.zones ?? [])].reverse(),
          samples: [...input.samples].reverse(),
          items: [...input.items].reverse(),
        }
      : input,
  );
  expect(draft.constraints.some((c) => c.op === "site:at")).toBe(false);
  const result = await host.handle(canonicalJson(draft), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const alternate = await kit(!flip);
  const record = await restoreSite(cold, undefined, alternate);
  const { request, plan } = record;
  expect(verifySite(request, plan, alternate.stock)).toBe(true);
  inspect(fixture, record);
  const before = cold.snapshot();
  const again = await siteGeneration(cold, undefined, { installation: alternate });
  expect(await again.handle(canonicalJson(draft), signal)).toMatchObject({
    kind: "GenerationFinalized",
  });
  expect(cold.snapshot().view).toBe(before.view);
  expect(cold.head()).toEqual(before.head);
  return { fixture, record, journal, draft, root, deployment };
}
const cell = ([x, z]: Cell) => z * size + x;

/** Compute the first street station from the whole occupied rectangle,
 * not the nominal centre or the solver's internal route.
 * @param item - The exterior owner with the physical approach. */
function front(item: SitePlacement): Cell {
  const [dx, dz] = (
    [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ] as const
  )[item.turn];
  const distance = (item.depth + 1) / 2;
  return [item.at[0] + dx * distance, item.at[1] + dz * distance];
}

/** Flood the measured road tiles, avoiding row wrapping and submerged cells.
 * @param plan - Recovered terrain. @param start - First approach. */
function roads(plan: SitePlan, start: Cell) {
  const reached = new Set<number>(),
    queue = [start];
  for (const at of queue) {
    const [x, z] = at,
      i = cell(at),
      tile = plan.tiles[i];
    if (
      x < 0 ||
      z < 0 ||
      x >= size ||
      z >= size ||
      reached.has(i) ||
      !tile?.road ||
      (tile.water && !tile.bridge)
    )
      continue;
    reached.add(i);
    queue.push([x + 1, z], [x - 1, z], [x, z - 1], [x, z + 1]);
  }
  return reached;
}

/** Independent discrete region oracle. Check the actual occupied edges, not just
 * centres. All sets use a transformed version of the original authored grid.
 * @param fixture - User-facing constraints. @param record - Readback, not planner scratch. */
function inspect(fixture: ReturnType<typeof survey>, record: SiteRecord) {
  const { input, rotate, home, vehicle, community, freight, road, count } = fixture;
  const { plan, request } = record;
  const mask = new Set<number>(),
    pass = new Set<number>();
  for (let z = 5; z < 32; z++)
    for (let x = 5; x < 32; x++) {
      if (x < 30 || z < 27) mask.add(cell(rotate([x, z])));
      if (x >= 9 && x < 27 && z >= 8 && z < 26) pass.add(cell(rotate([x, z])));
    }
  expect(plan.cellSize).toBe(input.cellSize);
  expect(plan.placed).toHaveLength(2 * count);
  const taken = new Set<number>();
  const index = new Map(plan.placed.map((p) => [p.id, p]));
  for (const [group, named, form] of [
    [community, home, "built:Apartments"],
    [freight, vehicle, road ? "move:Lorry" : "move:Boxcar"],
  ] as const) {
    const ids = request.populations?.find((g) => g.role === group)?.ids;
    if (!ids) throw Error("Missing population " + group);
    expect(new Set(ids).size).toBe(count);
    expect(ids).toHaveLength(count);
    expect(ids).toContain(named);
    for (const id of ids) {
      const p = index.get(id);
      if (!p) throw Error("Missing declared occupant " + id);
      expect(p.form).toBe(form);
      const [x, z] = p.at;
      const hx = ((p.turn % 2 ? p.depth : p.width) - 1) / 2;
      const hz = ((p.turn % 2 ? p.width : p.depth) - 1) / 2;
      for (let u = x - hx; u <= x + hx; u++)
        for (let v = z - hz; v <= z + hz; v++) {
          const i = cell([u, v]),
            tile = plan.tiles[i];
          if (!mask.has(i) || taken.has(i) || !tile || tile.road || tile.water || tile.excluded)
            throw Error(JSON.stringify({ id, u, v, tile }));
          taken.add(i);
        }
    }
  }
  const a = index.get(home),
    b = index.get(vehicle);
  if (!a || !b) throw Error("Missing named population members");
  expect(a.floors).toBe(4);
  expect(a.style.hue).toBe(249);
  const route = roads(plan, front(a));
  expect(route.has(cell(front(a)))).toBe(true);
  expect(route.has(cell(front(b)))).toBe(true);
  const woods = plan.patches?.find((p) => p.id === "thicket")?.cells;
  expect(woods).toHaveLength(18);
  expect(
    woods?.every((i) => mask.has(i) && !taken.has(i) && Number(plan.tiles[i]?.vegetation) > 0),
  ).toBe(true);
  const span = observeRiverSpans(request, plan)?.get("reach");
  if (!span) throw Error("No crossing on the named channel");
  expect(plan.rivers[0]).toContainEqual(span.channel);
  expect(span.stations).toContainEqual(span.channel);
  expect(span.stations.length).toBeGreaterThan(2);
  for (const [j, at] of span.stations.entries()) {
    const i = cell(at),
      middle = j > 0 && j + 1 < span.stations.length;
    expect(pass.has(i)).toBe(true);
    expect(plan.tiles[i]).toMatchObject({ road: true, water: middle, bridge: middle });
  }
  // Course segments are authored as vertices; all intermediate stations count.
  for (const at of [
    [2, 2],
    [2, 3],
    [2, 4],
    [2, 5],
    [3, 5],
    [4, 5],
  ] as const)
    expect(plan.tiles[cell(rotate(at))]?.road).toBe(true);
  expect(plan.tiles[cell(rotate([34, 34]))]?.rock).toBe(0.61);
  expect(plan.tiles[cell(rotate([31, 33]))]?.vegetation).toBe(0.75);
}

it("preserves one real district across registration and input-order permutations", async () => {
  const a = await trial(fresh[0], 0);
  const b = await trial(fresh[0], 0, true);
  // Different declaration order is real, not just a duplicate delivery.
  expect(canonicalJson(a.draft)).not.toBe(canonicalJson(b.draft));
  expect(a.root.catalog).toBe(b.root.catalog);
  expect(a.record.plan).toEqual(b.record.plan);
  expect(a.record.request.populations).toEqual(b.record.request.populations);
  const { request } = a.record,
    stock = a.deployment.stock;
  expect(solveSite(request, { stock, maxWork: 1 })).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(solveSite({ ...request, size: 49 }, { stock })).toMatchObject({
    kind: "Unresolved",
    reason: "Unsupported",
  });
}, 60000);

it("branches the same save, changes only a retained carrier's required use and preserves the rejected branch", async () => {
  const a = await trial(fresh[0], 0);
  const { journal, root, deployment } = a;
  const surface = journal.read().byType("site:Surface", undefined, 2)[0];
  if (!surface) throw Error("Missing retained ground");
  const delivery = (op: string): GenerationDraft => ({
    ...a.draft,
    commandId: "cohort:delivery",
    entities: [
      { id: "land", type: "site:Surface", worldRef: surface.id, reuse: "existing-only" },
      {
        id: "cargo",
        type: "move:Freight",
        reuse: "existing-only",
        worldRef: "site:" + a.fixture.vehicle,
      },
    ],
    shapes: {},
    constraints: [
      author.require("pitch", "site:resolution", a.fixture.input.cellSize),
      author.require("carrier", op, author.ref("cargo")),
    ],
  });
  const saved = journal.captureRootCheckpoint();
  const open = () => WorldJournal.recover(root, structuredClone(saved));
  const denied = open(),
    allowed = open();
  const head = denied.head(),
    view = denied.read();
  const bad = canonicalJson(delivery("move:use.Air"));
  const protocol = new WorldProtocol(denied, deployment.metadata, {
    generation: siteAuthority(head),
    canGenerate: true,
    read: {
      world: head.world,
      timeline: head.timeline,
      ...siteContext,
      entities: [],
      subjects: [],
      relations: [],
    },
  });
  const ticket = await protocol.handle(bad);
  if (ticket.kind !== "GenerationPending") throw Error(ticket.kind);
  const attempt = await siteGeneration(denied, undefined, { installation: deployment });
  expect(await attempt.handle(bad, signal)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(denied.read()).toBe(view);
  expect(denied.head()).toEqual(head);
  expect(denied.batches(undefined, 5)).toEqual(saved.batches);
  expect(denied.receipt(ticket.intent.commandId)).toBeUndefined();
  expect(await restoreSite(denied, undefined, deployment)).toEqual(a.record);
  // No durable edits, but a transient claim must fence a changed intent.
  // Only host-authorized terminal cancellation may release the checkpoint.
  expect(() => denied.captureRootCheckpoint()).toThrow("unresolved command claims");
  await expect(attempt.handle(canonicalJson(delivery("move:use.Road")), signal)).rejects.toThrow(
    "different hash",
  );
  const cancelled = denied.cancelCommand(ticket.intent, {
    ...ticket.intent,
    writerEpoch: head.writerEpoch,
  });
  expect(cancelled.kind).toBe("Cancelled");
  const reopened = WorldJournal.recover(root, structuredClone(denied.captureRootCheckpoint()));
  expect(reopened.receipt(ticket.intent.commandId)).toEqual(cancelled);
  expect(reopened.batches(undefined, 5)).toEqual(saved.batches);
  expect(await restoreSite(reopened, undefined, deployment)).toEqual(a.record);
  const host = await siteGeneration(allowed, undefined, { installation: deployment });
  const good = await host.handle(canonicalJson(delivery("move:use.Road")), signal);
  expect(good).toMatchObject({
    kind: "Committed",
    outcome: { bindings: { cargo: "site:" + a.fixture.vehicle, land: surface.id } },
  });
  const accepted = WorldJournal.recover(root, allowed.captureRootCheckpoint());
  const later = await restoreSite(accepted, undefined, deployment);
  expect(later.plan).toEqual(a.record.plan);
  // Reasserting an already satisfied use is a receipt-only success, not a
  // duplicate geometry revision. It differs durably from cancellation.
  expect(accepted.receipt(ticket.intent.commandId)).toMatchObject({
    kind: "Committed",
    cursor: head.commandCursor + 1,
  });
  expect(accepted.head().revision).toBe(head.revision);
  expect(accepted.batches(undefined, 5)).toEqual(saved.batches);
}, 60000);

it.each(fresh.slice(1).map((seed, i) => [seed, i + 1] as const))(
  "realizes a differently oriented mixed district at seed %i",
  async (seed, yaw) => {
    await trial(seed, yaw);
  },
  60000,
);

import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  checkDistricts,
  frontierSide,
  planSiteFrontier,
  supportsDryApproaches,
  supportsFrontierArms,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { front, route } from "../settlement/site-footpath";

const nonce = "c9aea1d0-2501-4aaa-8cc5-9074ee5ab112";
const signal = new AbortController().signal;
const disjointStandard = "1328ad37d89ee49cbe379f25eddf13b938a0e207eb711820ec1cc2ac2166c92b";

interface Case {
  readonly ban: "none" | "common" | "allLow";
  readonly turned?: boolean;
  readonly fifth?: boolean;
  readonly seed?: number;
}

/** @param sample - Rim restrictions and an independent survey bearing.
 * @returns Four unchanged hard districts on three sides, with an inland
 * service relationship but no positive street marks, courses or pins.
 * The two east zones are disjoint in depth; their lateral bands overlap. */
function input(sample: Case): SiteSketch {
  const n = 31;
  const uv = ([x, z]: Cell): Cell => (sample.turned ? [z, x] : [x, z]);
  const frontage = (id: string, type: string, min: Cell, end: Cell, floors: Cell) => ({
    id,
    type,
    min: uv(min),
    end: uv(end),
    count: [2, 2] as const,
    floors,
  });
  const banned =
    sample.ban === "none"
      ? []
      : Array.from(
          { length: sample.ban === "allLow" ? 13 : 4 },
          (_, i) => i + (sample.ban === "allLow" ? 3 : 12),
        );
  return {
    size: n,
    cellSize: 5.85,
    relief: 0,
    vegetation: 0.2,
    lakes: 0,
    rivers: 0,
    style: { period: 0.65, richness: 0.35, hue: 143 },
    zones: [
      {
        id: "depotward",
        vertices: (
          [
            [8, 8],
            [20, 8],
            [20, 20],
            [8, 20],
          ] as const
        ).map(uv),
      },
    ],
    items: [
      { id: "localcargo", form: "move:Freight", uses: ["move:use.Road"], zones: ["depotward"] },
      {
        id: "localpassengers",
        form: "move:Transit",
        uses: ["move:use.Road"],
        zones: ["depotward"],
      },
    ],
    links: [{ kind: "connect", from: "localcargo", to: "localpassengers", distance: 1 }],
    courses: [],
    samples: banned.map((z) => ({ at: uv([n - 1, z]), layer: "road", value: 0 })),
    frontages: [
      frontage("east_homes", "built:MultiFamily", [n + 4, 3], [n + 44, 16], [3, 3]),
      frontage("east_works", "built:Production", [n + 50, 12], [n + 95, 29], [1, 1]),
      frontage("south_shop", "built:Shop", [12, n + 4], [27, n + 51], [2, 2]),
      frontage("north_homes", "built:Dwelling", [11, -51], [27, -4], [1, 1]),
      ...(sample.fifth
        ? [frontage("west_barns", "built:Dwelling", [-50, 9], [-4, 25], [1, 1])]
        : []),
    ],
  };
}

/** @param sample - Fresh ordinary field directives. @param lock - Exact
 * archived edition for compatibility controls. @returns The public admission
 * and exact World references from before and after the one command. */
async function generate(sample: Case, lock?: string) {
  const current = await bundledSite(),
    writer = await installedWorldGeneration();
  const context = allocatePlayerDraft(parseWorldSeed(sample.seed ?? 1684314), nonce);
  const { capability, genesis } = await resolvePlayerCatalog(
    lock ?? current.metadata.lock,
    context,
  );
  const sketch = input(sample);
  const authored = await capability.author(
    context.seed,
    nonce,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const journal = new WorldJournal(genesis),
    before = journal.snapshot();
  const result = await writer.handle(journal, authored.command, signal);
  return { authored, before, genesis, journal, result, sketch, writer };
}

it.each([
  { ban: "common", turned: false, seed: 1684314 },
  { ban: "common", turned: true, seed: 3846761 },
] as const)(
  "finds four verified mouths for eight mandatory premises when their intersection is closed ($seed)",
  async (sample) => {
    const { authored, genesis, journal, result, sketch, writer } = await generate(sample);
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, hash: authored.hash },
    });
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    const kit = await siteForLock(cold.head().catalog);
    const { request, plan } = await restoreSite(cold, undefined, kit);
    expect(await canonicalHash(cold.captureRootCheckpoint())).toBe(await canonicalHash(saved));
    expect(request.frontages).toEqual(sketch.frontages);
    expect(request.samples.every(({ value }) => value === 0)).toBe(true);
    expect(plan.districts).toHaveLength(8);
    expect(plan.feeders).toHaveLength(4);
    const lots = plan.districts,
      arms = plan.feeders;
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (!lots || !arms || field.kind !== "Planned" || !field.growth)
      throw Error("Missing checked urban field");
    for (const {
      at: [x, z],
    } of sketch.samples)
      expect(plan.tiles[x + z * plan.size]?.road).toBe(false);
    const bus = plan.placed.find(({ id }) => id === "localpassengers"),
      lorry = plan.placed.find(({ id }) => id === "localcargo");
    if (!bus || !lorry) throw Error("Missing locally derived transport roles");
    expect([bus.form, lorry.form, bus.pin, lorry.pin]).toEqual([
      "move:Bus",
      "move:Lorry",
      undefined,
      undefined,
    ]);
    expect(route(plan, front(bus), front(lorry)).length).toBeGreaterThan(0);

    const mouths = arms.map(({ port }) => {
      const p = field.ports.find(({ id }) => id === port);
      if (!p) throw Error("No physical outlet");
      // Every outlet must have both a dry road to the original service
      // network and at least one independently served required premise.
      expect(route(plan, front(bus), p.at).length).toBeGreaterThan(0);
      expect(lots.some((plot) => plot.port === port)).toBe(true);
      return p;
    });
    expect(new Set(mouths.map(({ out }) => out.join(":"))).size).toBe(3);
    const paired = mouths
      .filter(({ out }) => (sample.turned ? out[1] === 1 : out[0] === 1))
      .map(({ at }) => at[sample.turned ? 0 : 1])
      .sort((a, b) => a - b);
    expect(paired).toHaveLength(2);
    expect(paired[0]).toBeLessThan(12);
    expect(paired[1]).toBeGreaterThanOrEqual(16);
    for (const [id, form] of [
      ["east_homes", "built:Apartments"],
      ["east_works", "built:Factory"],
      ["north_homes", "built:Dwelling"],
      ["south_shop", "built:Shop"],
    ] as const) {
      const members = lots.filter(({ zone }) => zone === id);
      expect(members).toHaveLength(2);
      for (const { front: at, item, port } of members) {
        expect(item.form).toBe(form);
        expect(item.pin).toBeUndefined();
        expect(field.sample(...at)).toMatchObject({ road: true, water: false, port });
      }
    }
    expect(checkDistricts(request, { ...plan, feeders: arms.slice(0, -1) }, kit)).toBe(false);
    const state = cold.snapshot();
    expect(await writer.handle(cold, authored.command, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(cold.head()).toBe(state.head);
    expect(cold.read()).toBe(state.view);

    const t = new Telemetry("metro.mouth", false),
      span = t.start("metro.mouth.cold"),
      worker = transport(t);
    let verified = false;
    try {
      const read = await openFrontierReader(
        worker.pool,
        request,
        field,
        t,
        t.inject(span),
        kit.metadata.lock,
      );
      const page = (x: number, z: number): Cell => [
        Math.floor(x / frontierSide),
        Math.floor(z / frontierSide),
      ];
      const cells = [
        ...mouths.map(({ at: [x, z], out: [dx, dz] }) => page(x + dx, z + dz)),
        ...lots.map(
          ({
            item: {
              at: [x, z],
            },
          }) => page(x, z),
        ),
      ];
      const observed = new Set<string>();
      for (const where of new Map(cells.map((a) => [a.join(":"), a])).values()) {
        const { geometry } = await read(where, signal);
        if (!geometry) throw Error("Missing Worker geometry for a required owner or exit");
        expect(supportsFrontierArms(field, where, geometry)).toBe(true);
        expect(verifyFrontierStock(field, where, geometry)).toBe(true);
        for (const { id } of geometry.owners) observed.add(id);
      }
      expect([...observed].sort()).toEqual(lots.map(({ item }) => item.id).sort());
      const local = await materializeSite(
        worker.pool,
        request,
        plan,
        t,
        t.inject(span),
        signal,
        "near",
        kit.metadata.lock,
      );
      expect(local.owners.map(({ id }) => id).sort()).toEqual([bus.id, lorry.id].sort());
      const surfaces = await readSiteSurfaces(local, plan, signal);
      expect(
        supportsDryApproaches(
          field,
          local,
          surfaces?.contacts.find(({ owner }) => owner === null),
        ),
      ).toBe(true);
      expect(worker.detached()).toBe(true);
      verified = true;
    } finally {
      worker.pool.dispose();
      t.finish(span, verified ? "ok" : "error");
    }
  },
  30_000,
);

it("keeps the valid common mouth and its complete pre-change World bytes", async () => {
  const { authored, genesis, journal, result } = await generate({ ban: "none" });
  expect(result.kind).toBe("Committed");
  expect(authored.hash).toBe("a0e40ff5f947598ad633c2fcf6c42431aa901d79db753c123be079c7978e145a");
  const saved = journal.captureRootCheckpoint();
  expect(await canonicalHash(saved)).toBe(
    "71367620dda58925d0b5092edf3c500a05c168e76ce9b5e36bb32117ec8e807a",
  );
  const cold = WorldJournal.recover(genesis, structuredClone(saved));
  const { plan } = await restoreSite(cold, undefined, await siteForLock(genesis.catalog));
  expect(plan.feeders).toHaveLength(3);
  expect(await canonicalHash(plan)).toBe(
    "d9c54155e7a35591ce028a1e6035db927292332f928b5a1dcc020f313b82d79a",
  );
}, 25_000);

it("cannot fill a sealed band, add a fifth mouth or acquire an old edition's missing authority", async () => {
  for (const [sample, pin] of [
    [{ ban: "allLow" }, undefined],
    [{ ban: "common", fifth: true }, undefined],
    [{ ban: "common" }, disjointStandard],
  ] as const) {
    const { authored, before, journal, result } = await generate(sample, pin);
    expect(result).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 1)).toEqual([]);
    const command = JSON.parse(authored.command) as { commandId: string };
    expect(journal.receipt(parseDurableId(command.commandId, ""))).toBeUndefined();
  }
}, 25_000);

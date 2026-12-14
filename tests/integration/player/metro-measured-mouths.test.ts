import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { solveSite, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  checkDistricts,
  frontierSide,
  planDistricts,
  planSiteFrontier,
  regionalVersion,
  supportsFrontierArms,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { transport } from "../assets/site-transport";
import { front, route } from "../settlement/site-footpath";

const earlier = "1328ad37d89ee49cbe379f25eddf13b938a0e207eb711820ec1cc2ac2166c92b",
  nonce = "c9aea1d0-2501-4aaa-8cc5-9074ee5ab112",
  signal = new AbortController().signal;

interface Survey {
  readonly turned: boolean;
  readonly keepCommon?: boolean;
  readonly sealed?: boolean;
  readonly onlyOneHome?: boolean;
}

const uv = ([x, z]: Cell, turned: boolean): Cell => (turned ? [z, x] : [x, z]);

/** A shared outlet is physically possible. One ordinary short road must
 * actually supply both areas before the planner can stop with one mouth.
 * @param sample - Independent bearing, stock and input lengths.
 * @returns Only group counts and zoning, not inferred individual streets. */
function input({ turned, keepCommon, sealed, onlyOneHome }: Survey): SiteSketch {
  const size = 31,
    overlap = keepCommon ? 15 : 14,
    short = turned && !keepCommon,
    point = (at: Cell) => uv(at, turned);
  return {
    size,
    cellSize: 5.85,
    relief: 0,
    vegetation: 0.2,
    lakes: 0,
    rivers: 0,
    style: { period: 0.65, richness: 0.35, hue: 143 },
    zones: [
      {
        id: "depotward",
        vertices: [point([8, 8]), point([20, 8]), point([20, 20]), point([8, 20])],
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
      ...(turned
        ? [{ id: "caretaker", form: "built:Dwelling" as const, region: [2, 6, 8, 12] as const }]
        : []),
    ],
    links: [{ kind: "connect", from: "localcargo", to: "localpassengers", distance: 1 }],
    courses: [],
    samples: sealed
      ? Array.from({ length: size - 2 }, (_, i) => i + 1)
          .filter((i) => i !== overlap)
          .map((i) => ({ at: point([size - 1, i]), layer: "road", value: 0 }))
      : [],
    frontages: [
      {
        id: "homes",
        type: "built:MultiFamily",
        min: point([36, 3]),
        end: point([short ? 54 : 59, overlap + 1]),
        count: onlyOneHome ? [1, 1] : [2, 2],
        floors: [3, 3],
      },
      ...(onlyOneHome
        ? []
        : [
            {
              id: "employers",
              type: short ? "built:Shop" : "built:Production",
              min: point([short ? 59 : 64, overlap]),
              end: point([short ? 79 : 88, 28]),
              count: [2, 2] as const,
              floors: short ? ([2, 2] as const) : ([1, 1] as const),
            },
          ]),
    ],
  };
}

/** The real capability and F11 writer, not an already chosen road graph.
 * @param sample - Declarative input. @param lock - Exact optional old edition.
 * @returns Both prepublication identities and the terminal result. */
async function generate(sample: Survey, lock?: string) {
  const kit = await bundledSite(),
    writer = await installedWorldGeneration(),
    seed = parseWorldSeed(sample.turned ? 2420075 : 1684314),
    context = allocatePlayerDraft(seed, nonce),
    { capability, genesis } = await resolvePlayerCatalog(lock ?? kit.metadata.lock, context);
  const sketch = input(sample);
  const authored = await capability.author(
    seed,
    nonce,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const journal = new WorldJournal(genesis),
    before = journal.snapshot();
  const result = await writer.handle(journal, authored.command, signal);
  return { result, authored, sketch, journal, before, genesis, writer };
}

it.each([false, true])(
  "uses measured frontage to separate a reachable shared outlet, keeping local roles (%s)",
  async (turned) => {
    const { result, authored, sketch, journal, genesis, writer } = await generate({ turned });
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, hash: authored.hash },
    });
    const archive = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, structuredClone(archive));
    const kit = await siteForLock(cold.head().catalog);
    const { request, plan } = await restoreSite(cold, undefined, kit);
    expect(await canonicalHash(cold.captureRootCheckpoint())).toBe(await canonicalHash(archive));
    expect(request.frontages).toEqual(sketch.frontages);
    expect(request.samples).toEqual([]);
    const final = planSiteFrontier(request, plan, kit.stock, kit);
    if (final.kind !== "Planned" || !plan.feeders || !plan.districts || !request.frontages)
      throw Error("No signed network in recovered World");
    expect(plan.feeders).toHaveLength(2);
    expect(plan.districts).toHaveLength(4);
    expect(new Set(plan.districts.map(({ port }) => port))).toEqual(
      new Set(plan.feeders.map(({ port }) => port)),
    );
    expect(checkDistricts(request, { ...plan, feeders: plan.feeders.slice(0, 1) }, kit)).toBe(
      false,
    );
    const bus = plan.placed.find(({ id }) => id === "localpassengers"),
      lorry = plan.placed.find(({ id }) => id === "localcargo");
    if (!bus || !lorry) throw Error("Missing independently supplied bus or lorry");
    expect([bus.form, lorry.form, bus.pin, lorry.pin]).toEqual([
      "move:Bus",
      "move:Lorry",
      undefined,
      undefined,
    ]);
    expect(route(plan, front(bus), front(lorry)).length).toBeGreaterThan(0);
    const needed = (zone: string) => plan.districts?.filter((plot) => plot.zone === zone) ?? [];
    expect(needed("homes").map(({ item }) => item.form)).toEqual([
      "built:Apartments",
      "built:Apartments",
    ]);
    const job = turned ? "built:Shop" : "built:Factory";
    expect(needed("employers").map(({ item }) => item.form)).toEqual([job, job]);
    for (const { port } of plan.feeders) {
      const outlet = final.ports.find((p) => p.id === port);
      if (!outlet) throw Error("Missing independently checked outlet");
      expect(outlet.out).toEqual(uv([1, 0], turned));
      expect(route(plan, front(bus), outlet.at).length).toBeGreaterThan(0);
    }

    if (turned) {
      const original = solveSite(request, { stock: kit.stock, signal });
      const unrelated = plan.placed.find(({ id }) => id === "caretaker");
      if (original.kind !== "Witness" || !unrelated) throw Error("Missing independent local home");
      expect(unrelated.form).toBe("built:Dwelling");
      expect(unrelated.pin).toBeUndefined();
      expect(unrelated).toEqual(original.plan.placed.find(({ id }) => id === "caretaker"));
      const [x, z] = front(unrelated);
      expect(plan.tiles[x + z * plan.size]?.road).toBe(
        original.plan.tiles[x + z * plan.size]?.road,
      );
    }
    const state = cold.snapshot();
    expect(await writer.handle(cold, authored.command, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(cold.head()).toBe(state.head);
    expect(cold.read()).toBe(state.view);

    const telemetry = new Telemetry("metro.measured.mouth", false),
      span = telemetry.start("metro.measured.cold"),
      worker = transport(telemetry);
    let verified = false;
    try {
      const read = await openFrontierReader(
        worker.pool,
        request,
        final,
        telemetry,
        telemetry.inject(span),
        kit.metadata.lock,
      );
      for (const {
        front: at,
        port,
        item: {
          id,
          at: [a, b],
          pin,
        },
      } of plan.districts) {
        expect(pin).toBeUndefined();
        expect(final.sample(...at)).toMatchObject({ port, water: false, road: true });
        const cell: Cell = [Math.floor(a / frontierSide), Math.floor(b / frontierSide)];
        const { geometry } = await read(cell, signal);
        if (!geometry) throw Error("Missing cold detached Worker geometry");
        expect(geometry.owners.map((owner) => owner.id)).toEqual([id]);
        expect(verifyFrontierStock(final, cell, geometry)).toBe(true);
        expect(supportsFrontierArms(final, cell, geometry)).toBe(true);
      }
      expect(worker.detached()).toBe(true);
      verified = true;
    } finally {
      worker.pool.dispose();
      telemetry.finish(span, verified ? "ok" : "error");
    }
  },
  25_000,
);

it("keeps a useful single mouth, regardless of a second unlinked local owner", async () => {
  const { result, journal, genesis, authored } = await generate({ turned: true, keepCommon: true });
  expect(result.kind).toBe("Committed");
  const archive = journal.captureRootCheckpoint();
  const kit = await siteForLock(genesis.catalog);
  const { plan } = await restoreSite(journal, undefined, kit);
  expect(plan.districts).toHaveLength(4);
  expect(plan.feeders?.map(({ port }) => port)).toEqual(["road:15:30:0:1"]);
  // Captured by the unmodified ordinary writer on the published baseline.
  expect(authored.hash).toBe("2eb016cc644767bed051f97e7bbe6afc28680c0de1b8f936feb62d32d30782d4");
  expect(await canonicalHash(archive)).toBe(
    "59f5f5c58aade84db6ce43435d1e73b4b0fc5fd9986858a1c4c6d661e77658d2",
  );
  expect(await canonicalHash(plan)).toBe(
    "4d800eb344adddf44436e64c1df93990e9fda9dd036523873e9714690f920c68",
  );
}, 25_000);

it("finds a real common mouth for a smaller order, not enough to fit both full districts", async () => {
  // This is an ordinary public authoring control, not an injected road. Only
  // one legal rim station is open and the smaller home count fits it.
  const { result, journal, genesis } = await generate({
    turned: false,
    sealed: true,
    onlyOneHome: true,
  });
  expect(result.kind).toBe("Committed");
  const kit = await siteForLock(genesis.catalog);
  const { plan, request } = await restoreSite(journal, undefined, kit);
  expect(plan.feeders?.map(({ port }) => port)).toEqual(["road:30:14:1:0"]);
  expect(plan.districts).toHaveLength(1);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  const full = input({ turned: false }).frontages;
  if (field.kind !== "Planned" || !full) throw Error("Missing independently verified single mouth");
  const grant = {
    min: [-100, -100] as const,
    end: [100, 100] as const,
    generation: regionalVersion,
    catalog: kit.metadata.lock,
    excluded: [],
  };
  const shortage = new Map<string, number>();
  expect(
    planDistricts({ kit, field, grant }, full, (zone, missing) => {
      shortage.set(zone, missing);
    }),
  ).toEqual({ kind: "Unresolved", reason: "NoFrontage" });
  expect([...shortage]).toEqual([
    ["homes", 1],
    ["employers", 2],
  ]);
}, 25_000);

it.each([
  [{ turned: false, sealed: true }, undefined],
  [{ turned: false }, earlier],
] as const)(
  "does not write a partial district when the extra outlet is unavailable (%j)",
  async (survey, lock) => {
    const { result, journal, before, authored } = await generate(survey, lock);
    expect(result.kind).toBe("Unresolved");
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 1)).toEqual([]);
    const command = JSON.parse(authored.command) as { commandId: string };
    expect(journal.receipt(parseDurableId(command.commandId, ""))).toBeUndefined();
  },
  25_000,
);

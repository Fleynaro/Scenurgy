import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  checkDistricts,
  frontierSide,
  planSiteFrontier,
  supportsFrontierArms,
  verifyFrontierStock,
  type DryFeeder,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  exportGenerationPreset,
  readGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { prepareFrontierSolids } from "../../../apps/client/rendering/site/frontier-contact";
import { transport } from "../assets/site-transport";
import { front, route } from "../settlement/site-footpath";

const suffix = "396ae169-3358-4d3b-9ab5-722918986c9c";
const previousStandard = "1328ad37d89ee49cbe379f25eddf13b938a0e207eb711820ec1cc2ac2166c92b";
const signal = new AbortController().signal;

interface Case {
  readonly open: "east" | "none";
  readonly eastOnly?: boolean;
  readonly transpose?: boolean;
}
/** Author leaves one (or two) ordinary openings in a map restriction.
 * The parks, streets, building contacts and vehicle types are not authored. */
function input(test: Case): SiteSketch {
  const n = 25,
    uv = ([x, z]: Cell): Cell => (test.transpose ? [z, x] : [x, z]);
  const barrier: Cell[] = [];
  for (let k = 0; k <= 12; k++) {
    if (!(k === 8 && test.open !== "none")) barrier.push([12, k]);
    if (k !== 12) barrier.push([k, 12]);
  }
  const square = (
    [
      [2, 3],
      [10, 3],
      [10, 11],
      [2, 11],
    ] as const
  ).map(uv);
  return {
    size: n,
    cellSize: 5.85,
    relief: 0,
    vegetation: 0.2,
    lakes: 0,
    rivers: 0,
    style: { period: 0.65, richness: 0.35, hue: 84 },
    zones: [{ id: "servicehub", vertices: square }],
    items: [
      { id: "haulage", form: "move:Freight", uses: ["move:use.Road"], zones: ["servicehub"] },
      { id: "transit", form: "move:Transit", uses: ["move:use.Road"], zones: ["servicehub"] },
    ],
    links: [{ kind: "connect", from: "haulage", to: "transit", distance: 1 }],
    samples: barrier.map((at) => ({ at: uv(at), layer: "road", value: 0 })),
    frontages: (
      [
        {
          id: "schoolrow",
          type: "built:MultiFamily",
          min: uv([n + 4, 15]),
          end: uv([n + 50, 25]),
          count: [2, 2],
          floors: [3, 3],
        },
        {
          id: "works",
          type: "built:Production",
          min: uv([15, n + 4]),
          end: uv([25, n + 50]),
          count: [2, 2],
          floors: [1, 1],
        },
      ] as const
    ).filter((_, i) => !test.eastOnly || i === 0),
  };
}
/** @param sample - Group needs and independent hard land constraints.
 * @param lock - Optional explicitly retained policy instead of active Standard.
 * @returns Ordinary exact draft admission and atomic World outcome. */
async function attempt(sample: Case, lock?: string) {
  const current = await bundledSite(),
    writer = await installedWorldGeneration();
  const context = allocatePlayerDraft(parseWorldSeed(734057), suffix);
  const { capability, genesis } = await resolvePlayerCatalog(
    lock ?? current.metadata.lock,
    context,
  );
  const sketch = input(sample);
  const draft = await capability.author(
    context.seed,
    suffix,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const journal = new WorldJournal(genesis),
    before = journal.snapshot();
  const result = await writer.handle(journal, draft.command, signal);
  return { capability, genesis, draft, sketch, result, journal, before, writer };
}

it.each([false, true])(
  "derives two connected free road axes through one unpainted opening, transposed=%s",
  async (transpose) => {
    const { genesis, draft, sketch, result, journal, writer } = await attempt({
      open: "east",
      transpose,
    });
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, hash: draft.hash },
    });
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    expect(await canonicalHash(cold.captureRootCheckpoint())).toBe(await canonicalHash(saved));
    const kit = await siteForLock(cold.head().catalog);
    expect(kit.metadata.packPin("feederbranches")?.namespace).toBe("feederbranches");
    const { request, plan } = await restoreSite(cold, undefined, kit);
    expect(request.frontages).toEqual(sketch.frontages);
    expect(request.samples.every(({ value }) => value === 0)).toBe(true);
    expect(
      draft.ir?.constraints.some(
        ({ expression }) => expression.kind === "call" && expression.op === "site:course",
      ),
    ).toBe(false);
    expect(plan.feeders).toHaveLength(2);
    const [a, b] = plan.feeders ?? [];
    if (!a || !b) throw Error("Expected two real branches");
    const n = plan.size;
    const point = (i: number): Cell => [i % n, Math.floor(i / n)];
    const gate = transpose ? 12 * n + 8 : 8 * n + 12;
    const wall = new Set([...sketch.samples.map(({ at: [x, z] }) => x + z * n), gate]);
    for (const {
      at: [x, z],
    } of sketch.samples)
      expect(plan.tiles[x + z * n]?.road).toBe(false);
    expect([...wall].filter((i) => plan.tiles[i]?.road)).toEqual([gate]);
    const shared = a.cells.filter((i) => b.cells.includes(i));
    expect(shared).toContain(gate);
    expect(shared.length).toBeGreaterThan(2);
    expect(shared).toEqual(a.cells.slice(0, shared.length));
    expect(shared).toEqual(b.cells.slice(0, shared.length));
    expect(shared.length).toBeLessThan(a.cells.length);
    expect(shared.length).toBeLessThan(b.cells.length);
    for (const i of new Set([...a.cells, ...b.cells]))
      expect(plan.tiles[i]).toMatchObject({ road: true, water: false, bridge: false });

    const field = planSiteFrontier(request, plan, kit.stock, kit);
    const lots = plan.districts;
    if (field.kind !== "Planned" || !field.growth || !lots) throw Error("Missing checked branches");
    const bus = plan.placed.find((p) => p.id === "transit"),
      lorry = plan.placed.find((p) => p.id === "haulage");
    if (!bus || !lorry) throw Error("Missing actual local services");
    expect([bus.form, lorry.form]).toEqual(["move:Bus", "move:Lorry"]);
    expect([bus.pin, lorry.pin]).toEqual([undefined, undefined]);
    expect(route(plan, front(bus), front(lorry)).length).toBeGreaterThan(0);
    const ends = [a, b].map(({ port }) => {
      const p = field.ports.find(({ id }) => id === port);
      if (!p) throw Error("Expected measured rim");
      expect(route(plan, front(bus), p.at)).toContainEqual(point(gate));
      return p;
    });
    expect(ends.map(({ out }) => out)).toEqual([
      [0, 1],
      [1, 0],
    ]);
    expect(lots.map(({ item }) => item.form).sort()).toEqual([
      "built:Apartments",
      "built:Apartments",
      "built:Factory",
      "built:Factory",
    ]);
    for (const lot of lots) {
      expect(lot.item.pin).toBeUndefined();
      expect(field.sample(...lot.front)).toMatchObject({
        road: true,
        water: false,
        port: lot.port,
      });
    }
    for (const { id } of ends) expect(lots.filter((p) => p.port === id)).toHaveLength(2);

    // Same indexed tree, different transcript order; never adopt a prefix
    // as a new retained root or allow an already visited vertex to come back.
    expect(checkDistricts(request, { ...plan, feeders: [b, a] }, kit)).toBe(true);
    expect(checkDistricts(request, plan, { ...kit })).toBe(false);
    expect(checkDistricts(request, plan, await siteForLock(previousStandard))).toBe(false);
    const wrong = (other: DryFeeder) => {
      expect(checkDistricts(request, { ...plan, feeders: [a, other] }, kit)).toBe(false);
    };
    wrong({ ...b, cells: b.cells.slice(1) });
    const [root, first, next] = b.cells;
    if (root === undefined || first === undefined || next === undefined) throw Error("Short trunk");
    wrong({ ...b, cells: [root, first, next, first, ...b.cells.slice(2)] });
    if (!transpose) {
      // Redirect just one transcript around the unused quadrant of a
      // right-angle corner. It is still simple, dry and cardinal all the
      // way to the same mouth, but now has two incoming parents at rejoin.
      let probed = false;
      for (let j = 1; j + 2 < shared.length; j++) {
        const [one, two, three] = shared.slice(j, j + 3);
        if (one === undefined || two === undefined || three === undefined) break;
        const [x, z] = point(one),
          [u, v] = point(two),
          [l, m] = point(three);
        if (Math.abs(x - l) !== 1 || Math.abs(z - m) !== 1) continue;
        const across = x + l - u,
          along = z + m - v;
        if (across <= 0 || along <= 0 || across >= n - 1 || along >= n - 1) continue;
        const other = across + along * n;
        const land = plan.tiles[other];
        if (
          !land ||
          land.road ||
          land.water ||
          land.excluded ||
          wall.has(other) ||
          land.y !== plan.tiles[one]?.y ||
          land.y !== plan.tiles[three]?.y
        )
          continue;
        const tiles = plan.tiles.slice();
        tiles[other] = { ...land, road: true, rock: 0, vegetation: 0 };
        const altered = {
          ...plan,
          tiles,
          feeders: [
            a,
            { ...b, cells: [...b.cells.slice(0, j + 1), other, ...b.cells.slice(j + 2)] },
          ],
        };
        expect(checkDistricts(request, altered, kit)).toBe(false);
        probed = true;
        break;
      }
      expect(probed).toBe(true);
    }

    const head = cold.snapshot();
    expect(await writer.handle(cold, draft.command, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(cold.head()).toBe(head.head);
    expect(cold.read()).toBe(head.view);

    const t = new Telemetry("branched.metro", false),
      span = t.start("branched.metro.read"),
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
      const pages = ends.map(
        ({ at: [x, z], out: [dx, dz] }): Cell => [
          Math.floor((x + dx) / frontierSide),
          Math.floor((z + dz) / frontierSide),
        ],
      );
      const mouths = [];
      for (const at of pages) {
        const { geometry } = await read(at, signal);
        if (!geometry) throw Error("Missing cold exit packet");
        expect(supportsFrontierArms(field, at, geometry)).toBe(true);
        expect(verifyFrontierStock(field, at, geometry)).toBe(true);
        mouths.push({ at, geometry });
      }
      for (const { item } of lots) {
        const page: Cell = [
          Math.floor(item.at[0] / frontierSide),
          Math.floor(item.at[1] / frontierSide),
        ];
        const { geometry } = await read(page, signal);
        if (!geometry) throw Error("Missing cold plot");
        expect(geometry.owners.map(({ id }) => id)).toEqual([item.id]);
        expect(verifyFrontierStock(field, page, geometry)).toBe(true);
      }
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
      expect(local.owners.map(({ id }) => id).sort()).toEqual([lorry.id, bus.id].sort());
      expect(worker.detached()).toBe(true);
      // The actual support preparation owns physical operands for the single
      // shared trunk and all its incident joints, not just two visual paths.
      if (!transpose) {
        const engine = new NullEngine(),
          scene = new Scene(engine);
        scene.useRightHandedSystem = true;
        try {
          const binary = await readFile(
            join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
          );
          const havok = await HavokPhysics({ wasmBinary: new Uint8Array(binary).buffer });
          expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, havok))).toBe(true);
          const base = await prepareFrontierSolids(scene, field, local, signal);
          try {
            expect(base.solids.length).toBeGreaterThan(0);
            for (const { at, geometry } of mouths) {
              const portion = await prepareFrontierSolids(scene, field, geometry, signal, at);
              expect(portion.armsCovered).toBe(true);
              portion.dispose();
            }
          } finally {
            base.dispose();
          }
        } finally {
          scene.dispose();
          engine.dispose();
        }
      }
      verified = true;
    } finally {
      worker.pool.dispose();
      t.finish(span, verified ? "ok" : "error");
    }
  },
  30_000,
);

it("does not make a hidden crossing, or give the historical pin a new authoring right", async () => {
  for (const [sample, pin] of [
    [{ open: "none" }, undefined],
    [{ open: "east" }, previousStandard],
  ] as const) {
    const { result, journal, before, draft } = await attempt(sample, pin);
    expect(result).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 1)).toEqual([]);
    const wire = JSON.parse(draft.command) as { commandId: string };
    expect(journal.receipt(parseDurableId(wire.commandId, ""))).toBeUndefined();
  }
}, 25_000);

it("keeps an earlier Standard draft, saved plan and checkpoint at their original exact bytes", async () => {
  const { capability, genesis, draft, journal, result } = await attempt(
    { open: "east", eastOnly: true },
    previousStandard,
  );
  expect(result.kind).toBe("Committed");
  // Observed with the published V1 implementation before the successor existed.
  expect(draft.hash).toBe("894ef33e94f2d5f490313cba9ba52622561fcfb24b65306d45836462300c633d");
  const saved = journal.captureRootCheckpoint();
  expect(await canonicalHash(saved)).toBe(
    "78290b287045521161f89cdd8e999d943c3ec9ac6002993ccc7c7741cea03941",
  );
  const old = await siteForLock(previousStandard);
  const cold = WorldJournal.recover(genesis, structuredClone(saved));
  const { plan } = await restoreSite(cold, undefined, old);
  expect(plan.feeders).toHaveLength(1);
  expect(await canonicalHash(plan)).toBe(
    "c3f9bf4701a8cad96d42decc9f5dea22bb723196249939dca7c3bfb6938f1d35",
  );
  const route = await capability.admission(draft);
  const source = await exportGenerationPreset(draft.command, route.metadata, route.authority);
  const portable = readGenerationPreset(source);
  expect(portable.lock).toBe(previousStandard);
  const context = allocatePlayerDraft(portable.seed, "12b3dc6c-3f0b-41ee-92a4-1034515297c8");
  const { capability: selected, genesis: reopened } = await resolvePlayerCatalog(
    portable.lock,
    context,
  );
  expect(reopened.catalog).toBe(previousStandard);
  const { metadata, authority } = await selected.admission(context);
  const commandId = parseDurableId("test:old-standard-draft", "");
  const current = await bundledSite();
  await expect(portable.rebind(current.metadata, authority, commandId)).rejects.toThrow();
  const rebound = await portable.rebind(metadata, authority, commandId);
  expect(await exportGenerationPreset(rebound.command, metadata, authority)).toBe(source);
}, 25_000);

import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import {
  frontierReply,
  geometryBytes,
  packetHash,
  payload,
} from "../../../apps/client/compute/site/packet";
import { Telemetry } from "@scenurgy/telemetry";
import type { SiteGeometry } from "@scenurgy/settlement-pack";
import { describe, expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import type { Cell, SiteSample } from "@scenurgy/settlement-pack";
import {
  installedSite,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import {
  planSiteFrontier,
  planDistricts,
  verifyDistricts,
  regionalVersion,
  type FrontageZone,
  type RegionContext,
  buildFrontierBlock,
  insideFrontier,
  frontierOrigin,
  siteFrontierVersion,
} from "@scenurgy/settlement-pack/frontier";

const style = { hue: 70, period: 0.33, richness: 0.73 };
async function declared(
  seed: number,
  cellSize: number,
  rotate: boolean,
  name: string,
  conflict = false,
) {
  const size = 15;
  const orient = (a: number, b: number): Cell => (rotate ? [b, a] : [a, b]);
  const samples: SiteSample[] = [];
  // Source and destination are independently forced by all other border stations being
  // declared dry. No dependency on the generator's soft orientation or phase.
  for (let i = 0; i < size; i++)
    for (let j = 0; j < size; j++) {
      if ((i === 0 || i === size - 1 || j === 0 || j === size - 1) && j !== 7)
        samples.push({ at: orient(i, j), value: 0, layer: "water" });
    }
  const root = {
    world: parseDurableId("world:regional", ""),
    timeline: parseDurableId("branch:local", ""),
    catalog: (await installedSite()).metadata.lock,
    seed: parseWorldSeed(seed),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    size,
    cellSize,
    style,
    rivers: 0,
    lakes: 0,
    relief: conflict ? 0 : 2.3,
    vegetation: 0.54,
    samples,
    links: [],
    items: [{ id: "marker", form: "lamp", pin: orient(7, 12) }],
    features: [{ id: name, kind: "river" }],
    courses: [
      {
        id: "path",
        layer: "road",
        vertices: conflict ? [orient(0, 6), orient(0, 8)] : [orient(0, 2), orient(4, 2)],
      },
    ],
  });
  const host = await siteGeneration(journal);
  const outcome = await host.handle(canonicalJson(draft), new AbortController().signal);
  expect(outcome.kind).toBe("Committed");
  const { plan, request } = await restoreSite(journal);
  const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
  return { request, plan, cold, journal };
}

describe("signed continuation of a declared and committed survey", () => {
  it.each([
    [172, 2, false, "fieldbrook"],
    [617, 3.25, true, "estuary"],
    [421, 1.5, false, "newname"],
  ] as const)(
    "follows a D4 route and named channel under rotation and pitch %i",
    async (seed, pitch, rotate, name) => {
      const { request, plan, cold, journal } = await declared(seed, pitch, rotate, name);
      const initial = canonicalJson(plan),
        geometry = buildSiteGeometry(plan, "far"),
        head = journal.head();
      const field = planSiteFrontier(request, plan);
      if (field.kind !== "Planned") throw Error(field.detail);
      expect(field.ports.filter((p) => p.feature === name)).toHaveLength(2);
      expect(field.ports.some((p) => p.kind === "road")).toBe(true);
      for (let z = 0; z < plan.size; z++)
        for (let x = 0; x < plan.size; x++)
          expect(field.sample(x, z)).toBe(plan.tiles[z * plan.size + x]);
      const expected = new Map<string, unknown>();
      for (const p of field.ports) {
        let previous = [p.out[0] === 0 ? p.at[0] : p.at[1]];
        for (let d = 1; d <= 96; d++) {
          const row: number[] = [];
          for (let i = 0; i < plan.size; i++) {
            const x = p.out[0] === 0 ? i : p.at[0] + p.out[0] * d,
              z = p.out[1] === 0 ? i : p.at[1] + p.out[1] * d;
            const t = field.sample(x, z);
            if (t.port !== p.id) continue;
            expect([t.road, t.water, t.bridge, t.vegetation, t.rock, t.y]).toEqual([
              p.kind === "road",
              p.kind === "river",
              false,
              0,
              0,
              p.y,
            ]);
            row.push(i);
            expected.set([x, z].join(","), t);
          }
          expect(row.some((i) => previous.includes(i))).toBe(true);
          expect(row.length === 1 || row[1] === Number(row[0]) + 1).toBe(true);
          previous = row;
        }
      }
      // Discard the entire derived graph. Fetch a distant signed sample first on the next
      // run, then read back every previous port station in reverse order.
      const restored = await restoreSite(cold);
      const replay = planSiteFrontier(restored.request, restored.plan);
      if (replay.kind !== "Planned") throw Error(replay.detail);
      expect(replay.sample(-858993632, 991234567)).toEqual(field.sample(-858993632, 991234567));
      expect(replay.ports).toEqual(field.ports);
      for (const [key, witness] of [...expected].reverse()) {
        const [x, z] = key.split(",").map(Number);
        expect(replay.sample(Number(x), Number(z))).toEqual(witness);
      }
      expect(canonicalJson(plan)).toBe(initial);
      expect(journal.head()).toEqual(head);
      expect(buildSiteGeometry(restored.plan, "far")).toEqual(geometry);
    },
  );
  it("refuses an outward longitudinal route with no bank before changing a valid transverse bridge", async () => {
    const { request, plan, journal } = await declared(524, 2, false, "delta", true);
    const before = canonicalJson(plan),
      head = journal.head();
    expect(plan.tiles[7 * plan.size]?.bridge).toBe(true);
    expect(planSiteFrontier(request, plan)).toMatchObject({
      kind: "Unresolved",
      reason: "MissingBearing",
    });
    expect(journal.head()).toEqual(head);
    expect(canonicalJson(plan)).toBe(before);
  });
  it("fences tampered control data, closed frame and numeric limits", async () => {
    const { request, plan } = await declared(99, 2, true, "north");
    expect(planSiteFrontier({ ...request, cellSize: 1 }, plan)).toMatchObject({
      reason: "InvalidSource",
    });
    const field = planSiteFrontier(request, plan);
    if (field.kind !== "Planned") throw Error(field.detail);
    for (const x of [NaN, Infinity, -Infinity, 0.5, 2 ** 36])
      expect(() => field.sample(x, 0)).toThrow();
  });
});

/** Exact triangle readback at display X/Z; not the planning lattice. */
function height(g: SiteGeometry, x: number, z: number, channel: "path" | "water" | "land") {
  let result = -Infinity;
  for (const b of g.batches)
    for (const r of b.parts) {
      const accepted =
        channel === "path"
          ? r.part === "path"
          : channel === "water"
            ? r.part === "water" || r.part === "shallows"
            : r.part === "ground" || r.part === "bank";
      if (!accepted) continue;
      for (let j = r.firstFace * 3; j < (r.firstFace + r.faceCount) * 3; j += 3) {
        const read = (a: number, c: number) =>
          Number(b.positions[3 * Number(b.indices[j + a]) + c]);
        const ax = read(0, 0),
          az = read(0, 2),
          ux = read(1, 0) - ax,
          uz = read(1, 2) - az,
          vx = read(2, 0) - ax,
          vz = read(2, 2) - az;
        const den = ux * vz - uz * vx;
        if (Math.abs(den) < 1e-12) continue;
        const u = ((x - ax) * vz - (z - az) * vx) / den,
          v = (ux * (z - az) - uz * (x - ax)) / den;
        if (Math.min(u, v, 1 - u - v) >= -1e-5)
          result = Math.max(result, read(0, 1) * (1 - u - v) + read(1, 1) * u + read(2, 1) * v);
      }
    }
  return result;
}

it.each([false, true])(
  "meets the old clipped banks and hub without replacing either survey half (rotated %s)",
  async (rotate) => {
    const { plan, request } = await declared(351, 2.75, rotate, "brook");
    const field = planSiteFrontier(request, plan);
    if (field.kind !== "Planned") throw Error(field.detail);
    const old = buildSiteGeometry(plan);
    const n = plan.size,
      w = plan.cellSize,
      h = (n * w) / 2;
    const local = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
    const edge = [-1, 0, 1].map((i) => {
      const cell = local(-1, i);
      const { geometry } = buildFrontierBlock(field, cell);
      if (!geometry) throw Error("Missing contact mesh");
      return { geometry, origin: frontierOrigin(plan, cell) };
    });
    for (let i = 0; i < n * 8; i++) {
      const cross = ((i + 0.5) / 8) * w - h;
      const [x, z] = local(-h, cross);
      for (const part of ["land", "water"] as const) {
        const before = height(old, x, z, part);
        const next = Math.max(
          ...edge.map(({ geometry, origin: [a, b] }) => height(geometry, x - a, z - b, part)),
        );
        if (Number.isFinite(before)) expect(next).toBeCloseTo(before, 4);
        else expect(next).toBe(-Infinity);
      }
    }
    // Explicitly include the previously missing piece from the old road rim to the
    // boundary. Neither a centre-only proof nor two adjacent hub squares suffice.
    for (const [station, part] of [
      [2, "path"],
      [7, "water"],
    ] as const) {
      const cross = (station + 0.5) * w - h;
      const reference = height(old, ...local(-h + 0.5 * w, cross), part);
      expect(Number.isFinite(reference)).toBe(true);
      for (let i = 0; i <= 120; i++) {
        const [x, z] = local(-h + (0.5 - i / 60) * w, cross);
        expect(
          Math.max(
            height(old, x, z, part),
            ...edge.map(({ geometry, origin: [a, b] }) => height(geometry, x - a, z - b, part)),
          ),
        ).toBeCloseTo(reference, 5);
      }
    }
  },
);

it("round trips signed blocks through the production worker, rejects wrong frame, uncovered strips and malformed addresses", async () => {
  const { plan, request } = await declared(511, 3, false, "ferry");
  const field = planSiteFrontier(request, plan);
  if (field.kind !== "Planned") throw Error(field.detail);
  const telemetry = new Telemetry("test.frontier", false),
    span = telemetry.start("field");
  const cell: Cell = [-1, 0],
    kit = await installedSite();
  const input = {
    op: "frontier" as const,
    request,
    plan,
    cell,
    version: siteFrontierVersion,
    catalog: kit.metadata.lock,
  };
  const packet = new TextEncoder().encode(canonicalJson(input)).buffer;
  const job = {
    kind: "site.work" as const,
    version: 1 as const,
    packet,
    hash: await packetHash(packet),
    trace: telemetry.inject(span),
  };
  const result = await executeSiteWork(job, telemetry, new AbortController().signal, kit);
  const raw: unknown = structuredClone(result.output.value, { transfer: result.transfer });
  expect(result.transfer.every((t) => t.byteLength === 0)).toBe(true);
  const block = frontierReply(raw, field, cell);
  expect(block).toEqual(buildFrontierBlock(field, cell));
  if (!block.geometry) throw Error("Missing worker geometry");
  expect(geometryBytes(block.geometry.batches)).toBeLessThan(512 * 1024);
  expect(() => frontierReply(raw, field, [0, -1])).toThrow();
  expect(() => frontierReply({ cell }, field, cell)).toThrow();
  expect(() =>
    frontierReply({ ...block, geometry: { ...block.geometry, nextSurface: 2 } }, field, cell),
  ).toThrow();
  expect(() => frontierReply({ ...block, cell: [0, 0] }, field, [0, 0])).toThrow();
  for (const bad of [NaN, 2 ** 31, -(2 ** 31), 0.1])
    expect(() => payload({ ...input, cell: [bad, 0] })).toThrow();
  expect(() => payload({ ...input, version: "future" })).toThrow();
  const absent = {
    ...block,
    geometry: {
      ...block.geometry,
      batches: block.geometry.batches.filter((b) => b.material !== "water"),
    },
  };
  expect(() => frontierReply(absent, field, cell)).toThrow("Missing channel station");
  const first = block.geometry.batches[0];
  if (!first) throw Error("Missing draw");
  first.positions[0] = 1e7;
  expect(() => frontierReply(raw, field, cell)).toThrow();
  telemetry.finish(span, "ok");
});

it("regenerates a distant signed contact strip without world-sized native coordinates", async () => {
  const { plan, request } = await declared(687, 5.5, false, "navigation");
  const field = planSiteFrontier(request, plan);
  if (field.kind !== "Planned") throw Error(field.detail);
  const address: Cell = [-160000823, 0];
  const block = buildFrontierBlock(field, address);
  expect(block.geometry?.batches.some((b) => b.parts.some((p) => p.part === "path"))).toBe(true);
  expect(block.geometry?.batches.some((b) => b.material === "water")).toBe(true);
  expect(frontierReply(block, field, address)).toEqual(block);
  expect(insideFrontier(field, [0, 0])).toBe(true);
  expect(buildFrontierBlock(field, [0, 0])).toEqual({ cell: [0, 0] });
  expect(() => buildFrontierBlock(field, [2 ** 31, 0])).toThrow();
});

it.each([false, true])(
  "walks real Havok contacts out of the retained road and back; missing arms never become native-ready (transpose %s)",
  async (rotate) => {
    const pitch = rotate ? 3.25 : 2;
    const { plan, request } = await declared(127, pitch, rotate, "captain");
    const field = planSiteFrontier(request, plan);
    if (field.kind !== "Planned") throw Error(field.detail);
    const body = await readFile(
      join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
    );
    const native = await HavokPhysics({ wasmBinary: new Uint8Array(body).buffer }),
      engine = new NullEngine(),
      scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native))).toBe(true);
    const life = new AbortController(),
      blocks: FrontierSolids[] = [];
    const old = await prepareFrontierSolids(scene, field, buildSiteGeometry(plan), life.signal);
    const physical = frontierContacts(scene, field, old, () => !life.signal.aborted);
    let damaged: FrontierSolids | undefined;
    const axis = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
    const brokenAddress = axis(-1, 0);
    try {
      for (let z = -2; z <= 2; z++)
        for (let x = -2; x <= 2; x++) {
          const cell: Cell = [x, z],
            { geometry } = buildFrontierBlock(field, cell);
          blocks.push(await prepareFrontierSolids(scene, field, geometry, life.signal, cell));
          // Keep unmodified graphics but make the route optically-only paint. A successful
          // triangle inspection would not be sufficient evidence of mechanical support.
          if (cell.join(",") === brokenAddress.join(",") && geometry) {
            const paint = {
              ...geometry,
              batches: geometry.batches.map((b) => ({
                ...b,
                parts: b.parts.map((p) => (p.part === "path" ? { ...p, part: "wheel-track" } : p)),
              })),
            };
            damaged = await prepareFrontierSolids(scene, field, paint, life.signal, cell);
          }
        }
      expect(physical.admit([0, 0], blocks), physical.rejection).toBe(true);
      const ready = physical.ready;
      if (!ready || !damaged) throw Error("Missing native witness");
      expect(ready.joined).toBe(field.ports.length);
      expect(ready.roads).toBeGreaterThan(12);
      expect(ready.water).toBeGreaterThan(18);
      const { ground } = ready,
        forward = axis(-1, 0);
      const [a, b] = axis(0, 2),
        x = (a + 0.5 - 4) * pitch,
        z = (b + 0.5 - 4) * pitch;
      const y = Number(plan.tiles[b * plan.size + a]?.y);
      expect(ground.controller.reset(ground.current(), [x, y + 1.15, z])).toMatchObject({
        kind: "Placed",
      });
      const length = Math.round((1.5 * pitch) / siteWalker.stepMetres);
      for (const sign of [1, -1]) {
        for (let i = 0; i < length; i++) {
          ground.advance();
          expect(
            ground.controller.step(ground.current(), [sign * forward[0], sign * forward[1]]),
          ).toMatchObject({ kind: "Moved" });
        }
        const pose = ground.controller.snapshot();
        if (!pose) throw Error("Missing native arrival");
        expect(Math.hypot(pose.centre[0] - x, pose.centre[2] - z)).toBeCloseTo(
          sign === 1 ? siteWalker.stepMetres * length : 0,
          4,
        );
      }
      const [u, v] = axis(-1, 7);
      expect(
        ground.controller.reset(ground.current(), [
          (u + 0.5 - 4) * pitch,
          1.15,
          (v + 0.5 - 4) * pitch,
        ]),
      ).toMatchObject({ kind: "Blocked", reason: "unsupported" });
      const painted = damaged;
      expect(
        physical.admit(
          [0, 0],
          blocks.map((b) => (b.cell?.join(",") === brokenAddress.join(",") ? painted : b)),
        ),
      ).toBe(false);
      expect(physical.rejection).toBe("Missing native path support");
      expect(ground.current().covered).toBeUndefined();
      const restored = physical.ready;
      if (!restored) throw Error("Lost the previous native window after rejecting damage");
      expect(restored.bodies).toBe(ready.bodies);
      expect(physical.admit([0, 0], blocks.slice(1))).toBe(false);
      const stillReady = physical.ready;
      if (!stillReady)
        throw Error("Lost the previous native window after rejecting a short window");
      expect(stillReady.joined).toBe(ready.joined);
      life.abort();
      expect(physical.ready).toBeUndefined();
    } finally {
      physical.dispose();
      const physics = scene.getPhysicsEngine();
      expect(physics instanceof PhysicsEngine && physics.getBodies()).toHaveLength(0);
      for (const b of blocks) b.dispose();
      old.dispose();
      damaged?.dispose();
      scene.dispose();
      engine.dispose();
    }
  },
  30000,
);

describe("explicit sparse zoning outside a closed survey", () => {
  it.each([
    [172, 2, false],
    [617, 3.25, true],
    [421, 1.5, false],
    [824, 3.8, true],
  ] as const)(
    "measures facing plots, survives reordered zones and remote admission, seed %s",
    async (seed, pitch, rotate) => {
      const { request, plan, cold } = await declared(seed, pitch, rotate, "estuary");
      const field = planSiteFrontier(request, plan);
      if (field.kind !== "Planned") throw Error(field.detail);
      const kit = await installedSite();
      const orient = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
      const authority: RegionContext = {
        field,
        kit,
        grant: {
          min: [-2_000_000, -2_000_000],
          end: [300, 300],
          catalog: kit.metadata.lock,
          generation: regionalVersion,
          excluded: [],
        },
      };
      const local: FrontageZone = {
        id: "quartier",
        min: orient(-64, -8),
        end: orient(-2, 15),
        type: "site:Shelter",
        count: [2, 4],
        floors: [2, 3],
      };
      const far: FrontageZone = {
        ...local,
        id: "harbour",
        min: orient(-1_000_064, -8),
        end: orient(-1_000_000, 15),
        type: "site:House",
        style: { period: 0.98, richness: 0.75, hue: 281 },
      };
      const before = canonicalJson(plan);
      const result = planDistricts(authority, [local, far]);
      expect(result.kind, result.kind === "Unresolved" ? result.reason : "").toBe("Planned");
      if (result.kind !== "Planned") return;
      const { plots } = result;
      expect(verifyDistricts(authority, [local, far], plots)).toBe(true);
      const occupied = new Set<string>();
      for (const plot of plots) {
        const { item, front, zone } = plot;
        const def = zone === "harbour" ? far : local;
        expect(item.style).toEqual(def.style ?? plan.style);
        expect(item.floors).toBeGreaterThanOrEqual(2);
        expect(item.floors).toBeLessThanOrEqual(3);
        if (zone === "harbour") expect(item.form).toBe("house");
        const street = field.sample(...front);
        expect(street.port).toBe(plot.port);
        expect(street.road && !street.water).toBe(true);
        expect(street.y).toBe(item.y);
        const f = (item.depth + 1) / 2;
        expect(front).toEqual([
          item.at[0] + (item.turn === 1 ? f : item.turn === 3 ? -f : 0),
          item.at[1] + (item.turn === 0 ? f : item.turn === 2 ? -f : 0),
        ]);
        const span =
          item.turn % 2 ? ([item.depth, item.width] as const) : ([item.width, item.depth] as const);
        for (let z = item.at[1] - (span[1] - 1) / 2; z <= item.at[1] + (span[1] - 1) / 2; z++)
          for (let x = item.at[0] - (span[0] - 1) / 2; x <= item.at[0] + (span[0] - 1) / 2; x++) {
            const key = [x, z].join(":");
            expect(occupied.has(key)).toBe(false);
            occupied.add(key);
            expect(x >= def.min[0] && x < def.end[0] && z >= def.min[1] && z < def.end[1]).toBe(
              true,
            );
            const t = field.sample(x, z);
            expect(t.road || t.water || t.excluded).toBe(false);
          }
      }
      const again = await restoreSite(cold);
      const restored = planSiteFrontier(again.request, again.plan);
      if (restored.kind !== "Planned") throw Error("Expired survey");
      expect(planDistricts({ ...authority, field: restored }, [far, local])).toEqual(result);
      expect(canonicalJson(plan)).toBe(before);
      expect(plan.placed.map((p) => p.id)).toHaveLength(1);
      const first = plots[0];
      if (!first) throw Error("Missing first plot");
      for (const forged of [
        { ...first, port: "road:imaginary" },
        { ...first, item: { ...first.item, turn: ((first.item.turn + 1) % 4) as 0 | 1 | 2 | 3 } },
        { ...first, item: { ...first.item, floors: 4 } },
        { ...first, item: { ...first.item, y: first.item.y + 0.04 } },
        { ...first, item: { ...first.item, style: { ...first.item.style, hue: 91 } } },
      ])
        expect(verifyDistricts(authority, [local, far], [forged, ...plots.slice(1)])).toBe(false);
      expect(verifyDistricts(authority, [local, far], [first, ...plots])).toBe(false);
      expect(
        verifyDistricts(
          authority,
          [local, far],
          plots.filter((p) => p.zone === far.id),
        ),
      ).toBe(false);
      const blocked = { ...authority, grant: { ...authority.grant, excluded: [far] } };
      expect(verifyDistricts(blocked, [local, far], plots)).toBe(false);
      expect(planDistricts(blocked, [local, far])).toEqual({
        kind: "Unresolved",
        reason: "NoFrontage",
      });
    },
  );
  it("does not invent a permit from a recipe, an impossible obligation, a cap or an unbounded scan", async () => {
    const { request, plan } = await declared(172, 2, false, "outlet");
    const field = planSiteFrontier(request, plan);
    if (field.kind !== "Planned") throw Error(field.detail);
    const kit = await installedSite();
    const context: RegionContext = {
      field,
      kit,
      grant: {
        min: [-512, -512],
        end: [512, 512],
        excluded: [],
        generation: regionalVersion,
        catalog: kit.metadata.lock,
      },
    };
    const zone: FrontageZone = {
      id: "market",
      type: "site:House",
      count: [1, 2],
      min: [-48, -9],
      end: [-2, 12],
    };
    expect(planDistricts(context, [zone]).kind).toBe("Planned");
    expect(
      planDistricts({ ...context, grant: { ...context.grant, catalog: "changed" } }, [zone]),
    ).toEqual({ kind: "Unresolved", reason: "Authority" });
    expect(planDistricts(context, [{ ...zone, end: [1, 12] }])).toEqual({
      kind: "Unresolved",
      reason: "Authority",
    });
    expect(planDistricts(context, [{ ...zone, min: [-999, -5] }])).toEqual({
      kind: "Unresolved",
      reason: "Authority",
    });
    expect(planDistricts(context, [zone, { ...zone, id: "conflict" }])).toEqual({
      kind: "Unresolved",
      reason: "InvalidZones",
    });
    expect(planDistricts(context, [{ ...zone, min: [-500, -500] }])).toEqual({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
    expect(planDistricts(context, [{ ...zone, floors: [10, 10] }])).toEqual({
      kind: "Unresolved",
      reason: "NoFrontage",
    });
    expect(planDistricts(context, [{ ...zone, min: [-48, 6] }])).toEqual({
      kind: "Unresolved",
      reason: "NoFrontage",
    });
    expect(
      planDistricts(
        { ...context, field: { ...field, limits: [{ type: "site:Shelter", max: 0 }] } },
        [zone],
      ),
    ).toEqual({ kind: "Unresolved", reason: "NoFrontage" });
  });
});

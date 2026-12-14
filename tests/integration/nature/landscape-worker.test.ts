import { describe, expect, it, vi } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { terrainInspector } from "../../../apps/client/terrain/rendering/inspection";
import { uploadLandscape } from "../../../apps/client/terrain/rendering/landscape-lease";
import { caveFootprint, inMouth } from "@scenurgy/nature-pack/landscape";
import { ray } from "./landscape-ray";
import { withNativeContacts } from "../physics/native-contact-chamber";
import {
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  surfaceGridVersion,
} from "@scenurgy/contracts";
import type { SurfaceCell, Vec3 } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import {
  createTerrainRegion,
  readTerrainRegion,
} from "../../../apps/client/terrain/terrain-region";
import {
  prepareFlightLandscape,
  runLandscapeWork,
} from "../../../apps/client/terrain/generation/landscape-work";
import {
  decodeLandscapeTile,
  isLandscapeWork,
  landscapeJobKey,
} from "../../../apps/client/terrain/generation/landscape-wire";
import type {
  LandscapeTile,
  LandscapeWork,
} from "../../../apps/client/terrain/generation/landscape-wire";
import {
  isTerrainWork,
  runTerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import { decodeTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";
import {
  flightCellBytes,
  flightWindow,
} from "../../../apps/client/terrain/generation/flight-window";
import { terrainFrame, terrainOwner } from "@scenurgy/nature-pack/elevation/terrain-design";

/** @param tile - Decoded payload. @param x - Local face X. @returns Actual ordinate, normal
 * and colour bytes sorted by Z. A shared sampler alone would not certify the transferred mesh. */
function edge(tile: LandscapeTile, x: number) {
  const out: number[][] = [];
  for (let i = 0; i < tile.positions.length / 3; i++) {
    if (tile.positions[i * 3] !== x) continue;
    out.push([
      Number(tile.positions[i * 3 + 2]),
      Number(tile.positions[i * 3 + 1]),
      ...tile.normals.slice(i * 3, i * 3 + 3),
      ...tile.colors.slice(i * 4, i * 4 + 4),
    ]);
  }
  return out.sort((a, b) => Number(a[0]) - Number(b[0]));
}

/** @param seed - Independent world root. @returns Real World.Generate/recovery and job factory. */
async function scene(seed: number) {
  const { journal } = await createTerrainRegion(parseWorldSeed(seed));
  const source = await readTerrainRegion(journal);
  const landscape = await prepareFlightLandscape(source);
  const telemetry = new Telemetry("test.terrain.flight", false),
    root = telemetry.start("test.flight");
  const job = (cell: SurfaceCell): LandscapeWork => ({
    kind: "terrain.landscape",
    version: 1,
    cell,
    seed: source.seed,
    catalog: source.catalog,
    pin: source.pin,
    recipe: landscape.recipe,
    trace: telemetry.inject(root),
  });
  const run = (input: LandscapeWork, signal = new AbortController().signal) =>
    runLandscapeWork(input, telemetry, signal);
  const materialize = async (cell: SurfaceCell) => {
    const request = job(cell);
    expect(isLandscapeWork(request)).toBe(true);
    const { output, transfer } = await run(request);
    expect(transfer.reduce((n, b) => n + b.byteLength, 0)).toBeLessThan(flightCellBytes);
    const owned = structuredClone(output, { transfer });
    expect(transfer.every((b) => b.byteLength === 0)).toBe(true);
    const tile = decodeLandscapeTile(owned, request);
    const expected = landscape.forest(cell)?.expected(cell);
    if (expected) decodeTreeTile(tile.forest, expected);
    else expect(tile.forest).toBeNull();
    return tile;
  };
  return {
    job,
    run,
    materialize,
    landscape,
    telemetry,
    journal,
    close: async () => {
      telemetry.finish(root, "ok");
      await telemetry.shutdown();
    },
  };
}

describe("signed flight worker projection", () => {
  it("preserves the original bank, water and vegetation without widening the survey or contact grants", async () => {
    const { job, materialize, telemetry, journal, close } = await scene(41017);
    try {
      const east = { x: 1, z: 0 };
      const base = job(east);
      const { output } = await runTerrainWork(
        { ...base, kind: "terrain.tile", detail: 16, resource: "scenery-v1" },
        telemetry,
        new AbortController().signal,
      );
      if (!("positions" in output) || output.lake?.kind !== "WaterMesh")
        throw Error("Expected real lake");
      const tile = await materialize(east);
      expect(tile.cave).toBeUndefined();
      expect(tile.positions).toEqual(output.positions);
      expect(tile.normals).toEqual(output.normals);
      expect(tile.water?.positions).toEqual(output.lake.positions);
      expect(tile.forest).toEqual(output.forest);
      const next = { x: 2, z: 0 };
      expect(edge(tile, 64)).toHaveLength(65);
      expect(edge(tile, 64)).toEqual(edge(await materialize(next), 0));
      expect(
        isTerrainWork({ ...job(next), kind: "terrain.tile", detail: 8, resource: "contact-v1" }),
      ).toBe(false);
      expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
    } finally {
      await close();
    }
  });

  it("keeps a terrain receipt charged during its decoder and progresses with one worker", async () => {
    const source = await scene(41017);
    const handled: SurfaceCell[] = [];
    let launchCount = 0;
    let detached = true;
    const pool = new ComputePool(
      () => {
        launchCount++;
        let receive: (value: unknown) => void = () => {
          throw Error("No compute receiver");
        };
        return {
          listen(reply) {
            receive = reply;
          },
          send(command) {
            if (command.kind !== "compute.run") throw Error("Unexpected terrain cancellation");
            const input: unknown = structuredClone(command.input);
            if (!isLandscapeWork(input)) throw Error("Missing registered terrain job");
            handled.push(input.cell);
            // The real terrain worker kernel and transferable ownership run here;
            // this adapter only replaces the browser's message delivery.
            void source.run(input).then(
              ({ output, transfer }) => {
                const owned: unknown = structuredClone(output, { transfer });
                detached &&= transfer.every((buffer) => buffer.byteLength === 0);
                receive({ kind: "compute.completed", version: 1, id: command.id, output: owned });
              },
              () => {
                receive({ kind: "compute.failed", version: 1, id: command.id });
              },
            );
          },
          dispose() {},
        };
      },
      { jobs: 2, bytes: flightCellBytes, watchdogMs: 5000 },
    );
    const west = { x: 1, z: 0 };
    const east = { x: 2, z: 0 };
    const submit = (cell: SurfaceCell, whileDecoding?: () => void) => {
      const input = source.job(cell);
      return pool.submit({
        key: landscapeJobKey(input),
        priority: 10,
        input,
        reserveBytes: flightCellBytes,
        decode(value) {
          const tile = decodeLandscapeTile(value, input);
          whileDecoding?.();
          return tile;
        },
      });
    };
    try {
      let excess: Promise<string> | undefined;
      const left = await submit(west, () => {
        excess = submit(east).then(
          () => "admitted",
          (error: unknown) => (error instanceof Error ? error.message : "unexpected rejection"),
        );
      });
      if (excess === undefined) throw Error("Decoder did not try to reserve a second tile");
      expect(await excess).toBe("Compute pool budget exceeded");
      expect(handled).toEqual([west]);

      const right = await submit(east);
      expect(edge(left, 64)).toHaveLength(65);
      expect(edge(left, 64)).toEqual(edge(right, 0));
      expect(handled).toEqual([west, east]);
      expect(detached).toBe(true);
      expect(launchCount).toBe(1);
    } finally {
      pool.dispose();
      await source.close();
    }
  });

  it("reverses two distant neighbouring worker receipts without changing the edge or cold bytes", async () => {
    const source = await scene(630593);
    const [west, east] = [
      { x: -2047, z: 1493 },
      { x: -2046, z: 1493 },
    ] as const;
    type Work = {
      cell: SurfaceCell;
      deliver(): Promise<void>;
    };
    const held: Work[] = [];
    const first = new AbortController();
    let launches = 0;
    const pool = new ComputePool(
      () => {
        ++launches;
        let receive: (value: unknown) => void = () => {};
        return {
          listen: (listener) => {
            receive = listener;
          },
          send(command) {
            if (command.kind !== "compute.run") return;
            const input: unknown = structuredClone(command.input);
            if (!isLandscapeWork(input)) throw Error("Expected a signed landscape task");
            held.push({
              cell: input.cell,
              async deliver() {
                const { output, transfer } = await source.run(input);
                const reply: unknown = structuredClone(output, { transfer });
                expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
                receive({ kind: "compute.completed", version: 1, id: command.id, output: reply });
              },
            });
          },
          dispose() {},
        };
      },
      { workers: 2, jobs: 2, bytes: 2 * flightCellBytes, watchdogMs: 5000 },
    );
    const demand = (cell: SurfaceCell, signal: AbortSignal) => {
      const input = source.job(cell);
      return pool.submitDeferred({
        key: landscapeJobKey(input),
        priority: 10,
        portable: true,
        small: true,
        signal,
        reserveBytes: flightCellBytes,
        prepare: () => ({ input, decode: (reply) => decodeLandscapeTile(reply, input) }),
      });
    };
    try {
      const left = demand(west, first.signal),
        right = demand(east, first.signal);
      await expect.poll(() => held.length).toBe(2);
      expect(held.map((work) => work.cell)).toEqual([west, east]);
      const [a, b] = held;
      if (!a || !b) throw Error("Missing two worker dispatches");
      // Deliberately evaluate the later job first. This gate controls only
      // scheduling; each reply still runs the actual signed worker and transfers.
      await b.deliver();
      const r = await right;
      await a.deliver();
      const l = await left;
      expect(launches).toBe(2);
      expect(edge(l, 64)).toHaveLength(65);
      expect(edge(l, 64)).toEqual(edge(r, 0));
      expect(await source.materialize(east)).toEqual(r);
      expect(await source.materialize(west)).toEqual(l);
      expect(source.journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
    } finally {
      first.abort();
      pool.dispose();
      await source.close();
    }
  });

  it("keeps the installed terrain seam when the native gate retires an incoming window", async () => {
    const source = await scene(41017);
    const origin = { x: 1, z: 0 },
      obsolete = { x: 2, z: 0 },
      opposite = { x: 0, z: 0 };
    const snapshots: { centre: number; tiles: readonly LandscapeTile[] }[] = [];
    const disposed = new Set<LandscapeTile>();
    const stream = flightWindow<LandscapeTile>({
      owner: terrainOwner,
      frame: terrainFrame,
      recipe: source.landscape.recipe,
      current: () => true,
      async load(cell, signal) {
        const input = source.job(cell);
        const { output, transfer } = await source.run(input, signal);
        const bytes = transfer.reduce((sum, buffer) => sum + buffer.byteLength, 0);
        const owned: unknown = structuredClone(output, { transfer });
        expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
        return { value: decodeLandscapeTile(owned, input), bytes };
      },
      admit(centre) {
        if (centre.x === obsolete.x) stream.retire();
        return true;
      },
      show(centre, tiles) {
        snapshots.push({ centre: centre.x, tiles });
      },
      dispose(tile) {
        expect(disposed.has(tile)).toBe(false);
        disposed.add(tile);
      },
    });
    try {
      expect(await stream.shift(origin)).toBe("Ready");
      expect(await stream.shift(obsolete)).toBe("Retired");
      expect(snapshots.map(({ centre }) => centre)).toEqual([origin.x]);
      expect(stream.stats()).toMatchObject({ providerCalls: 30, units: 25, visibleUnits: 25 });
      expect(disposed.size).toBe(5);

      expect(await stream.shift(opposite)).toBe("Ready");
      expect(snapshots.map(({ centre }) => centre)).toEqual([origin.x, opposite.x]);
      expect(stream.stats()).toMatchObject({ providerCalls: 35, units: 25, visibleUnits: 25 });
      const first = snapshots[0]?.tiles,
        latest = snapshots[1]?.tiles;
      const west = latest?.find((tile) => tile.cell.x === 1 && tile.cell.z === 0);
      const east = latest?.find((tile) => tile.cell.x === 2 && tile.cell.z === 0);
      if (!west || !east) throw Error("Missing shared terrain seam");
      expect(first?.includes(west) && first.includes(east)).toBe(true);
      expect(disposed.has(west) || disposed.has(east)).toBe(false);
      expect(edge(west, 64)).toHaveLength(65);
      expect(edge(west, 64)).toEqual(edge(east, 0));
      expect(source.journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
    } finally {
      await stream.close();
      await source.close();
    }
    expect(disposed.size).toBe(stream.stats().providerCalls);
  });

  it("hashes only new paid cell addresses on a signed zigzag, eviction and return", async () => {
    const source = await scene(620391);
    const first = { x: -734, z: 1267 };
    let centre = first;
    const route = [first];
    for (let i = 1; i <= 12; i++) {
      centre = { x: centre.x - 1, z: centre.z + Number(i % 3 === 0) };
      route.push(centre);
    }
    route.push({ x: first.x + 113, z: first.z - 37 }, first);
    const key = ({ x, z }: SurfaceCell) => [x, z].join(":");
    let visible = new Map<string, LandscapeTile>();
    const retired = new WeakSet<LandscapeTile>();
    let disposals = 0;
    let gate: "deny" | "cancel" | undefined;
    const stream = flightWindow<LandscapeTile>({
      owner: terrainOwner,
      frame: terrainFrame,
      recipe: source.landscape.recipe,
      current: () => true,
      async load(cell, signal) {
        const input = source.job(cell);
        const { output, transfer } = await source.run(input, signal);
        const bytes = transfer.reduce((sum, buffer) => sum + buffer.byteLength, 0);
        const owned: unknown = structuredClone(output, { transfer });
        expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
        return { value: decodeLandscapeTile(owned, input), bytes };
      },
      admit() {
        if (gate === "cancel") stream.retire();
        return gate !== "deny";
      },
      show(_, tiles) {
        visible = new Map(tiles.map((tile) => [key(tile.cell), tile]));
      },
      dispose(tile) {
        expect(retired.has(tile)).toBe(false);
        retired.add(tile);
        disposals++;
      },
    });
    const text = new TextDecoder(),
      hashes: string[] = [],
      pins = new Map<string, string>();
    const prefix =
      canonicalJson([
        surfaceGridVersion,
        terrainOwner,
        terrainFrame,
        source.landscape.recipe,
      ]).slice(0, -1) + ",";
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    const observe = vi
      .spyOn(crypto.subtle, "digest")
      .mockImplementation(async (algorithm, bytes) => {
        const input = text.decode(bytes);
        const isCell = input.startsWith(prefix);
        if (isCell) hashes.push(input.slice(prefix.length, -1).replace(",", ":"));
        const value = await digest(algorithm, bytes);
        if (isCell) {
          const hex = Buffer.from(value).toString("hex");
          const old = pins.get(input);
          if (old !== undefined) expect(hex).toBe(old);
          pins.set(input, hex);
        }
        return value;
      });
    try {
      const observations: { actual: string[]; expected: string[] }[] = [];
      let startEdge: readonly number[][] | undefined;
      for (const [index, target] of route.entries()) {
        const prior = visible,
          offset = hashes.length;
        expect(await stream.shift(target)).toBe("Ready");
        expect(visible.size).toBe(25);
        const entered: string[] = [];
        for (const [address, tile] of visible) {
          expect(retired.has(tile)).toBe(false);
          const retained = prior.get(address);
          if (retained) expect(tile).toBe(retained);
          else entered.push(address);
        }
        observations.push({ actual: hashes.slice(offset).sort(), expected: entered.sort() });
        expect(stream.stats()).toMatchObject({ units: 25, leases: 1, running: 0 });
        const a = visible.get(key(target));
        const b = visible.get(key({ x: target.x + 1, z: target.z }));
        if (!a || !b) throw Error("Missing signed neighboring buffers");
        const rim = edge(a, 64);
        expect(rim).toHaveLength(65);
        expect(rim).toEqual(edge(b, 0));
        if (index === 0) startEdge = rim;
        if (index === route.length - 1) expect(rim).toEqual(startEdge);
      }
      expect(stream.stats().providerCalls).toBe(151);
      expect(hashes.length).toBe(151); // Previously 15 × 25 = 375 real SHA-256 requests.
      for (const { actual, expected } of observations) expect(actual).toEqual(expected);

      const held = visible;
      const neighbor = { x: first.x - 1, z: first.z };
      for (const problem of ["deny", "cancel", undefined] as const) {
        const count = hashes.length;
        gate = problem;
        expect(await stream.shift(neighbor)).toBe(
          problem === "cancel" ? "Retired" : problem === "deny" ? "Failed" : "Ready",
        );
        // A failed or superseded candidate cannot seed the installed cache.
        expect(hashes.length - count).toBe(5);
        if (problem) expect(visible).toBe(held);
      }
      expect(stream.stats().peakChargedBytes).toBeLessThanOrEqual(51 * flightCellBytes);
      expect(source.journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
    } finally {
      observe.mockRestore();
      await stream.close();
      await source.close();
    }
    expect(disposals).toBe(stream.stats().providerCalls);
    expect(stream.stats()).toMatchObject({ units: 0, chargedBytes: 0, leases: 0 });
  });

  it("replays remote signed coordinates after intervening materializations and cache eviction", async () => {
    const a = await scene(97131);
    try {
      const west = { x: -178345672, z: 1267188 };
      const first = await a.materialize(west);
      const alt = await scene(42);
      try {
        expect((await alt.materialize(west)).positions).not.toEqual(first.positions);
      } finally {
        await alt.close();
      }
      const adjacent = await a.materialize({ x: west.x + 1, z: west.z });
      expect(edge(first, 64)).toHaveLength(65);
      expect(edge(first, 64)).toEqual(edge(adjacent, 0));
      expect(await a.materialize(west)).toEqual(first);
    } finally {
      await a.close();
    }
  });

  it("fences signal, recipe, malformed arrays, invalid owner and grid halo", async () => {
    const { job, run, close } = await scene(31);
    try {
      const input = job({ x: -9, z: 17 });
      for (const x of [NaN, Infinity, 0.2, 2 ** 31 - 1, -(2 ** 31)])
        expect(isLandscapeWork({ ...input, cell: { x, z: 1 } })).toBe(false);
      expect(isLandscapeWork({ ...input, seed: "7".repeat(65) })).toBe(false);
      await expect(run({ ...input, recipe: "0".repeat(64) })).rejects.toThrow();
      const abort = new AbortController();
      abort.abort();
      await expect(run(input, abort.signal)).rejects.toThrow();
      const { output } = await run(input);
      const stale = job({ x: -9, z: 18 });
      expect(() => decodeLandscapeTile(output, stale)).toThrow();
      expect(() =>
        decodeLandscapeTile({ ...output, colors: new Float32Array(1) }, input),
      ).toThrow();
      expect(() =>
        decodeLandscapeTile(
          { ...output, water: { ...output.water, indices: new Uint16Array([1, 1, 1]) } },
          input,
        ),
      ).toThrow();
      const p = new Float32Array(output.positions.length + 2).subarray(2);
      p.set(output.positions);
      expect(() => decodeLandscapeTile({ ...output, positions: p }, input)).toThrow();
    } finally {
      await close();
    }
  });
});

it("cuts and replays the original bank, rejects hidden or flooded output and leaves the retained grant intact", async () => {
  const a = await scene(41017);
  try {
    const cell = { x: 3, z: -1 },
      req = a.job(cell);
    const { output } = await a.run(req);
    const result = await a.materialize(cell);
    const { cave } = result;
    if (!cave || !output.cave || !output.forest) throw Error("Expected gallery and woodland");
    const [x, z] = caveFootprint(cave.site, 0, 12);
    expect(ray(output, x, z)).toBeGreaterThan(cave.site.floor);
    expect(ray(result, x, z)).toBeUndefined();
    expect(ray(cave, x, z)).toBeCloseTo(cave.site.top * 0.25 + cave.site.floor * 0.75, 5);
    expect(result.indices.length).toBe(output.indices.length - 3 * output.cave.removed.length);
    const original = a.landscape.forest(cell)?.build(cell);
    if (!original) throw Error("Missing forest");
    expect(output.forest.candidates).toEqual(
      original.candidates.filter(
        (tree) =>
          !inMouth(cave.site, tree.xM - cell.x * 64, tree.zM - cell.z * 64, tree.radiusMm * 0.0044),
      ),
    );
    expect(original.candidates.length - output.forest.candidates.length).toBe(2);
    const engine = new NullEngine(),
      sc = new Scene(engine);
    try {
      const ground = new PBRMaterial("bank", sc),
        water = new PBRMaterial("surface", sc);
      await expect(
        uploadLandscape(
          {
            scene: sc,
            ground,
            water,
            inspection: terrainInspector([]),
            paint: () => Promise.resolve(),
            observe: (name) => a.telemetry.observe(name),
          },
          { ...result, forest: original },
          a.landscape.forest(cell)?.expected(cell),
          new AbortController().signal,
        ),
      ).rejects.toThrow(/Vegetation over landscape entrance/);
      expect(sc.meshes).toHaveLength(0);
    } finally {
      sc.dispose();
      engine.dispose();
    }
    const legacy = a.job({ x: 0, z: 0 });
    const retained = await a.run(legacy);
    expect(() => decodeLandscapeTile({ ...retained.output, cave: output.cave }, legacy)).toThrow(
      /preserved/,
    );
    const forged = structuredClone(output.cave);
    forged.removed[0] = 0;
    expect(() => decodeLandscapeTile({ ...output, cave: forged }, req)).toThrow();
    const water = {
      positions: new Float32Array([x, 30, z, x, 30, z + 1, x + 1, 30, z]),
      normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]),
      indices: new Uint16Array([0, 1, 2]),
    };
    expect(() => decodeLandscapeTile({ ...output, water }, req)).toThrow(/water overlaps/);
    expect(await a.materialize(cell)).toEqual(result);
    expect(a.journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
  } finally {
    await a.close();
  }
});

it("measures native contact against the transported cut and refuses a reinserted bank", async () => {
  const a = await scene(41017);
  try {
    const cell = { x: 3, z: -1 };
    const tile = await a.materialize(cell),
      { output } = await a.run(a.job(cell));
    const { cave } = tile;
    if (!cave) throw Error("Expected physical witness");
    const { site } = cave;
    const point = (v: number, h: number): Vec3 => {
      const [x, z] = caveFootprint(site, 0, v);
      const y =
        v <= 16 ? site.top + (site.floor - site.top) * (v / 16) : site.floor - (v - 16) * 0.01;
      return [x, y + h, z];
    };
    const owner = parseDurableId("fixture:flight-bank", "");
    for (const open of [true, false]) {
      await withNativeContacts(
        {
          frame: a.landscape.landscape.frame,
          covered: { min: [-1, -100, -1], max: [65, 100, 65] },
          bodies: [
            { owner, contact: open ? tile : output },
            { owner, contact: cave },
          ],
          profile: { radius: 0.34, height: 1.8, maxDistance: 32, endpointError: 0.00001 },
        },
        (q) => {
          expect(q.ray(point(12, 1), point(12, 10)).kind).toBe(open ? "Miss" : "Hit");
          expect(q.sweep(point(12, 9), point(12, 1.02)).kind).toBe(open ? "Clear" : "Blocked");
          if (open) expect(q.sweep(point(5, 1.02), point(16, 1.02)).kind).toBe("Clear");
          expect(q.sweep(point(16, 1.02), point(35, 1.02)).kind).toBe("Clear");
        },
      );
    }
  } finally {
    await a.close();
  }
});

it("attributes actual Babylon picks on a second projected gallery across rebase, then retires all surfaces", async () => {
  const a = await scene(50103);
  const engine = new NullEngine(),
    sc = new Scene(engine);
  sc.useRightHandedSystem = true;
  try {
    // The NullEngine does not draw thin instances; select an actual barren
    // hillside. Browser coverage separately exercises the whole 25-owner window.
    const cell = { x: 0, z: -1 };
    const tile = await a.materialize(cell),
      { cave } = tile;
    if (!cave) throw Error("Expected gallery on the secondary hillside");
    let origin = cell;
    const camera = new TargetCamera("probe", new Vector3(0, 30, -10), sc);
    sc.activeCamera = camera;
    const inspection = terrainInspector([], () => origin);
    const ground = new PBRMaterial("bank", sc),
      water = new PBRMaterial("surface", sc);
    const upload = await uploadLandscape(
      {
        scene: sc,
        ground,
        water,
        inspection,
        paint: () => new Promise((resolve) => setTimeout(resolve, 0)),
        observe: (name) => a.telemetry.observe(name),
      },
      tile,
      a.landscape.forest(cell)?.expected(cell),
      new AbortController().signal,
    );
    expect(upload.value.caveTriangles).toBe(cave.indices.length / 3);
    expect(upload.bytes).toBeLessThan(flightCellBytes);
    expect(sc.meshes.every((m) => !m.isEnabled())).toBe(true);
    const patch = sc.meshes.find((mesh) => mesh.name.startsWith("flight:Cave:"));
    if (!patch) throw Error("No prepared cave mesh");
    // Prepared meshes must not be optically addressable; the registered label
    // ranges accompany the displayed lease, not the earlier GPU allocation.
    expect(inspection.accepts(patch)).toBe(false);
    for (origin of [cell, { x: -1, z: -2 }]) {
      upload.value.show(origin);
      expect(inspection.layers.get(patch)?.surfaces?.length).toBeGreaterThan(0);
      for (const mesh of sc.meshes) mesh.computeWorldMatrix(true);
      const { site } = cave;
      const inspect = (station: number, h: number, dir: Vector3) => {
        const [x, z] = caveFootprint(site, 0, station);
        const eye = new Vector3(
          x + 64 * (cell.x - origin.x),
          site.floor + h,
          z + 64 * (cell.z - origin.z),
        );
        const hit = sc.pickWithRay(new Ray(eye, dir, 36));
        if (!hit?.hit) throw Error("Missing optical surface");
        const selection = inspection.resolve(hit)?.value;
        if (!selection) throw Error("Missing ownership");
        expect(selection.fields.find((f) => f.label === "Cell")?.value).toBe("0, -1");
        expect(selection.point[2]).toBeLessThan(0);
        return selection.fields.find((f) => f.label === "Part")?.value;
      };
      expect(inspect(12, 4, Vector3.Down())).toBe("approach");
      expect(inspect(22, 1, Vector3.Down())).toBe("floor");
      expect(inspect(22, 1, Vector3.Up())).toBe("vault");
      expect(inspect(18, 1, new Vector3(site.dx, 0, site.dz))).toBe("endwall");
      expect(inspect(11, 4.1, new Vector3(site.dx, 0, site.dz))).toBe("arch");
      upload.value.hide();
      expect(inspection.accepts(patch)).toBe(false);
    }
    upload.value.dispose();
    upload.value.dispose();
    expect(sc.meshes).toHaveLength(0);
    expect(inspection.accepts(patch)).toBe(false);
  } finally {
    sc.dispose();
    engine.dispose();
    await a.close();
  }
}, 20000);

import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { buildSiteGeometry, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  planSiteFrontier,
  siteFrontierVersion,
  verifyFrontierStock,
  visitPad,
  frontierSide as side,
} from "@scenurgy/settlement-pack/frontier";
import {
  habitatSitePack,
  siteDraft,
  installSiteProviders,
  regionalSitePack,
  siteGeneration,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { packetHash, frontierReply, geometryBytes } from "../../../apps/client/compute/site/packet";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
const signal = new AbortController().signal;

async function source() {
  const kit = await installSiteProviders([siteBuildings, regionalSitePack, habitatSitePack]);
  const root = {
    world: parseDurableId("world:streets", ""),
    timeline: parseDurableId("branch:west", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(192254),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const sketch = {
    size: 19,
    cellSize: 4.3,
    style: { hue: 39, period: 0.38, richness: 0.56 },
    rivers: 0,
    lakes: 0,
    relief: 1.24,
    vegetation: 0.92,
    links: [],
    samples: [],
    courses: [
      {
        id: "byway",
        layer: "road",
        vertices: [
          [0, 7],
          [18, 7],
        ],
      },
    ],
    items: [{ id: "store", form: "stall" }],
    frontages: [
      { id: "town", type: "site:House", min: [-48, -8], end: [-2, 20], count: [2, 2] },
      {
        id: "counter",
        type: "built:Housing",
        min: [1_100_004, -8],
        end: [1_100_068, 20],
        count: [2, 2],
        floors: [1, 1],
      },
    ],
  } as const;
  const draft = siteDraft(root, sketch);
  const journal = new WorldJournal(root),
    host = await siteGeneration(journal, undefined, { installation: kit });
  const outcome = await host.handle(canonicalJson(draft), signal);
  if (outcome.kind !== "Committed") throw Error(canonicalJson(outcome));
  const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
  const { request, plan } = await restoreSite(cold, undefined, kit);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned" || !field.growth || !plan.districts)
    throw Error("No authorized growth");
  const tiers = plan.districts;
  const admitted = field;
  async function send(cell: Cell, body = plan) {
    const telemetry = new Telemetry("test.signed-traffic", false),
      span = telemetry.start("block");
    const packet = new TextEncoder().encode(
      canonicalJson({
        op: "frontier",
        version: siteFrontierVersion,
        catalog: kit.metadata.lock,
        plan: body,
        request,
        cell,
      }),
    ).buffer;
    const result = await executeSiteWork(
      {
        kind: "site.work",
        version: 1,
        packet,
        hash: await packetHash(packet),
        trace: telemetry.inject(span),
      },
      telemetry,
      signal,
      kit,
    );
    const raw: unknown = structuredClone(result.output.value, { transfer: result.transfer });
    expect(result.transfer.every((a) => a.byteLength === 0)).toBe(true);
    return frontierReply(raw, admitted, cell);
  }
  return { kit, root, sketch, request, plan, field, tiers, send };
}

const block = ([x, z]: Cell): Cell => [Math.floor(x / side), Math.floor(z / side)];

it("receives only authorized owners at their own signed blocks, checks real indexed dry pads and both construction tiers", async () => {
  const { kit, request, plan, field, tiers, send } = await source();
  expect(planSiteFrontier(request, plan, kit.stock).kind).toBe("Unresolved");
  const original = canonicalJson(plan);
  for (const plot of [...tiers].reverse()) {
    const { item } = plot,
      cell = block(item.at);
    expect(field.growth?.at(cell)).toEqual(plot);
    expect(field.sample(...plot.front)).toMatchObject({
      port: plot.port,
      y: item.y,
      water: false,
      road: true,
    });
    expect(
      visitPad(item, (x, z) => {
        const t = field.sample(x, z);
        return !t.water && t.y === item.y && t.rock === 0 && t.vegetation === 0;
      }),
    ).toBe(true);
    const transferred = await send(cell);
    const near = transferred.geometry;
    if (!near) throw Error("Missing declared building");
    expect(near.owners.map((o) => o.id)).toEqual([item.id]);
    expect(geometryBytes(near.batches)).toBeLessThan(1.5 * 1024 * 1024);
    expect(verifyFrontierStock(field, cell, near)).toBe(true);
    const far = buildFrontierBlock(field, cell, "far").geometry;
    if (!far) throw Error("Missing signed far tier");
    expect(far.owners.map((o) => o.id)).toEqual([item.id]);
    expect(verifyFrontierStock(field, cell, far)).toBe(true);
    expect(verifyFrontierStock(field, [cell[0] + 1, cell[1]], near)).toBe(false);
    expect(() =>
      frontierReply({ ...transferred, geometry: { ...near, owners: [] } }, field, cell),
    ).toThrow();
  }
  const empty = await send([3000, 1]);
  expect(empty.geometry?.owners).toEqual([]);
  const head = tiers[0];
  if (!head) throw Error("Missing signed placements");
  await expect(send(block(head.item.at), { ...plan, districts: tiers.slice(1) })).rejects.toThrow();
  expect(canonicalJson(plan)).toBe(original);
}, 30000);

function damage(geometry: SiteGeometry) {
  const changed = structuredClone(geometry);
  for (const batch of changed.batches) {
    const part = batch.parts.find((p) => p.owner !== null);
    if (!part) continue;
    const i = Number(batch.indices[part.firstFace * 3]) * 3;
    batch.positions[i] = Number(batch.positions[i]) + 0.003;
    return changed;
  }
  throw Error("No owner to damage");
}

async function nativeScene() {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const binary = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const havok = await HavokPhysics({ wasmBinary: new Uint8Array(binary).buffer });
  expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, havok))).toBe(true);
  const physics = scene.getPhysicsEngine();
  if (!(physics instanceof PhysicsEngine)) throw Error("Missing Havok scene");
  return { scene, engine, physics };
}

it("rejects one shifted corner before cooking; rebinds different native premises after eviction without losing the old authority", async () => {
  const { kit, plan, field, tiers, send } = await source();
  const { scene, engine } = await nativeScene();
  const old = await prepareFrontierSolids(
    scene,
    field,
    buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock),
    signal,
  );
  const backend = frontierContacts(scene, field, old, () => true);
  let live: FrontierSolids[] = [];
  const first = tiers.find((p) => p.zone === "town"),
    other = tiers.find((p) => p.zone === "counter");
  if (!first || !other) throw Error("Missing distant affiliations");
  let original: SiteGeometry | undefined;
  try {
    for (const selected of [first, other, first]) {
      const cell = block(selected.item.at);
      const { geometry } = await send(cell);
      if (!geometry) throw Error("Lost signed lease");
      if (selected === first) {
        if (original) expect(geometry).toEqual(original);
        original = geometry;
      }
      const invalid = damage(geometry);
      expect(verifyFrontierStock(field, cell, invalid)).toBe(false);
      const before = backend.ready;
      await expect(prepareFrontierSolids(scene, field, invalid, signal, cell)).rejects.toThrow(
        "Unverified signed stock",
      );
      expect(backend.ready).toBe(before);
      const next: FrontierSolids[] = [];
      for (let z = cell[1] - 2; z <= cell[1] + 2; z++)
        for (let x = cell[0] - 2; x <= cell[0] + 2; x++) {
          const at: Cell = [x, z];
          const data =
            x === cell[0] && z === cell[1] ? geometry : buildFrontierBlock(field, at).geometry;
          next.push(await prepareFrontierSolids(scene, field, data, signal, at));
        }
      expect(backend.admit(cell, next), backend.rejection).toBe(true);
      for (const b of live) b.dispose();
      live = next;
      expect(backend.ready?.premises).toBe(next.filter((b) => b.witness).length);
      expect(backend.ready?.premises).toBeGreaterThan(0);
      expect(backend.ready?.districtOwners).toContainEqual({
        id: selected.item.id,
        measured: true,
      });
      expect(backend.ready?.districtOwners.map((o) => o.id)).toEqual(
        next.flatMap((b) => (b.witness ? [b.witness.id.slice("district:".length)] : [])).sort(),
      );
      const required = next.find((b) => b.witness?.id === "district:" + selected.item.id);
      expect(required?.witness?.point[1]).toBeGreaterThan(selected.item.y + 0.1);
      expect(backend.ready?.ground.current().covered).toBeDefined();
      if (selected === other) {
        const missing = next.map((resource) => {
          if (resource !== required) return resource;
          const { witness, ...rest } = resource;
          expect(witness?.id).toBe("district:" + selected.item.id);
          return rest;
        });
        // A coplanar ground tie must neither impersonate the owner nor steal
        // readiness from the previous, fully verified native window.
        expect(backend.admit(cell, missing)).toBe(false);
        expect(backend.rejection).toContain("unambiguous elevated bearing");
        expect(backend.ready?.ground.current().covered).toBeDefined();
      }
    }
  } finally {
    backend.dispose();
    for (const b of live) b.dispose();
    old.dispose();
    const physics = scene.getPhysicsEngine();
    expect(physics instanceof PhysicsEngine && physics.getBodies()).toHaveLength(0);
    scene.dispose();
    engine.dispose();
  }
}, 30000);

it("does not let a cooked lot outlive its grant even if the street, terrain and station address are unchanged", async () => {
  const { kit, root, sketch, plan, field, tiers, send } = await source();
  const { frontages, ...unbuilt } = sketch;
  const { districts, ...expected } = plan;
  expect(districts).toBeDefined();
  expect(frontages).toHaveLength(2);
  const plot = tiers.find((d) => d.zone === "counter");
  if (!plot) throw Error("No signed plot");
  const cell = block(plot.item.at),
    { scene, engine, physics } = await nativeScene();
  const stale = await prepareFrontierSolids(
    scene,
    field,
    (await send(cell)).geometry,
    signal,
    cell,
  );
  try {
    if (!stale.witness) throw Error("No signed witness");
    const [x, y, z] = stale.witness.point;
    expect(stale.witness.id).toBe("district:" + plot.item.id);
    // Generate two independent roots. No amendment or mutable grant under a
    // running World: the old survey simply no longer owns this display.
    for (const grant of [false, true]) {
      const head = { ...root, world: parseDurableId(grant ? "world:regrant" : "world:bare", "") };
      const journal = new WorldJournal(head);
      const host = await siteGeneration(journal, undefined, { installation: kit });
      const result = await host.handle(
        canonicalJson(siteDraft(head, grant ? sketch : unbuilt)),
        signal,
      );
      expect(result.kind).toBe("Committed");
      const cold = WorldJournal.recover(head, journal.captureRootCheckpoint());
      for (const session of [journal, cold]) {
        const { plan: active, request } = await restoreSite(session, undefined, kit);
        expect(active).toEqual(grant ? plan : expected);
        const current = planSiteFrontier(request, active, kit.stock, kit);
        if (current.kind !== "Planned") throw Error("Lost the public road");
        expect(current.sample(...plot.front)).toEqual(field.sample(...plot.front));
        const base = await prepareFrontierSolids(
          scene,
          current,
          buildSiteGeometry(active, "near", 0, active.size, undefined, kit.stock),
          signal,
        );
        const contacts = frontierContacts(scene, current, base, () => true);
        const open: FrontierSolids[] = [];
        try {
          for (let z = cell[1] - 2; z <= cell[1] + 2; z++)
            for (let x = cell[0] - 2; x <= cell[0] + 2; x++) {
              const at: Cell = [x, z];
              open.push(
                await prepareFrontierSolids(
                  scene,
                  current,
                  buildFrontierBlock(current, at).geometry,
                  signal,
                  at,
                ),
              );
            }
          expect(contacts.admit(cell, open), contacts.rejection).toBe(true);
          const before = contacts.ready;
          if (!before) throw Error("No initial native evidence");
          if (grant)
            expect(before.districtOwners).toContainEqual({ id: plot.item.id, measured: true });
          else expect(before.districtOwners).toEqual([]);

          // Even a fresh grant for identical serialized recipes requires a
          // freshly cooked lease. No old block may impersonate a new session.
          const wrong = open.map((b) =>
            b.cell?.[0] === cell[0] && b.cell[1] === cell[1] ? stale : b,
          );
          expect(contacts.admit(cell, wrong)).toBe(false);
          expect(contacts.rejection).toBe("Foreign regional contact authority");
          expect(before.ground.current().covered).toBeUndefined();
          const recovered = contacts.ready;
          expect(recovered).toBeDefined();
          expect(recovered.ground.current().covered).toBeDefined();
          expect(recovered.districtOwners).toEqual(before.districtOwners);
          expect(recovered.bodies).toBe(before.bodies);
          const state = recovered.ground.current();
          const owners = physics
            .getBodies()
            .map((b) => state.owners.get(b))
            .filter((id) => id?.startsWith("district:"));
          const ray = createSolidRayQuery(scene, () => recovered.ground.current(), 1, 0.001);
          const hit = ray({ ...state, from: [x, y + 0.05, z], to: [x, y - 0.05, z] });
          if (grant) expect(hit).toMatchObject({ kind: "Hit", owner: "district:" + plot.item.id });
          else expect(hit.kind).toBe("Miss");
          expect(owners.sort()).toEqual(recovered.districtOwners.map((o) => "district:" + o.id));
        } finally {
          contacts.dispose();
          for (const b of open) b.dispose();
          base.dispose();
        }
      }
    }
  } finally {
    stale.dispose();
    scene.dispose();
    engine.dispose();
  }
}, 30000);

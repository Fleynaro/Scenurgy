import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "vitest";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import type { Cell, SiteBatch, SiteMaterial } from "@scenurgy/settlement-pack";
import { buildFrontierBlock, frontierOrigin } from "@scenurgy/settlement-pack/frontier";
import {
  frontierPacketBytes,
  geometryBytes,
  siteOutputBytes,
} from "../../../apps/client/compute/site/packet";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import {
  prepareFrontierSolids,
  roadStageCurrent,
  roadStageDrawsCurrent,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import {
  installSiteGround,
  enterSiteGround,
  type SiteGround,
} from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { prepareRoadDisplay } from "../../../apps/client/rendering/site/transport/display";
import {
  applied,
  copyDraw,
  sameDraw,
  type DisplayRow,
} from "../../../apps/client/rendering/site/transport/display-streams";
import type { roadHost } from "./road-stage-fixture";

type Source = Awaited<ReturnType<typeof roadHost>>;
const slots: readonly SiteMaterial[] = [
  "earth",
  "stone",
  "roof",
  "metal",
  "wood",
  "glass",
  "water",
  "cloth",
  "leaf",
  "light",
];
const cap = 3 * 1024 * 1024;

export interface Page {
  readonly rows: readonly DisplayRow[];
  readonly solids: FrontierSolids;
  readonly bytes: number;
  readonly offset: Cell;
  current(): boolean;
  dispose(): void;
}

/** @param source - Cold parent and its authorized worker.
 * @param scene - Finite display and its existing survey controller.
 * @param regional - Private bank destination in the same engine.
 * @param local - Real live finite actor. @param finiteContacts - Input
 * bytes still charged to the existing local native ground.
 * @returns One instrumented page store. Rows stay in the nominated
 * optical basis, even when the second physical origin moves. No row is
 * moved, hidden, copied or recooked when a second lease borrows it. */
async function pages(
  source: Source,
  scene: Scene,
  regional: Scene,
  local: SiteGround,
  finiteContacts: number,
) {
  const { original, plan, anchor, kit, journal, owner, worker } = source;
  const { field, cell } = anchor;
  const finishes = new Map(slots.map((s) => [s, new PBRMaterial("site-" + s, scene)] as const));
  const create = (batch: SiteBatch, offset: Cell, enabled = false) => {
    const finish = finishes.get(batch.material);
    if (!finish) throw Error("No finish");
    const mesh = new Mesh(batch.material, scene);
    mesh.setEnabled(enabled);
    mesh.position.set(offset[0], 0, offset[1]);
    upload(mesh, batch, finish);
    return { mesh, batch, finish };
  };
  const base = original.batches.map((batch) => create(batch, [0, 0], true));
  const stage = await prepareRoadDisplay(
    {
      scene,
      native: regional,
      local,
      original,
      plan,
      journal,
      kit,
      finishes,
      batches: new Map(base.map(({ mesh, batch }) => [mesh, batch])),
      request: source.request,
      catalog: source.head.catalog,
      stock: kit.stock,
      pool: worker.pool,
      telemetry: source.log,
      trace: source.trace,
      current: () => !owner.signal.aborted,
    },
    anchor,
    cell,
    owner.signal,
  );
  expect(stage.verify()).toBe(true);
  const origin = frontierOrigin(plan, cell);
  const offset: Cell = [-origin[0], -origin[1]];
  // The old finite host is not a template to mutate. Charge an additional
  // placed copy for each unaffected survey draw; use the actual cut holders.
  const uncut = base.filter((r) => !stage.masks.some((m) => m.previous === r.mesh));
  const retainedBytes =
    stage.retainedBytes + finiteContacts + geometryBytes(uncut.map((r) => r.batch));
  expect(retainedBytes).toBeLessThanOrEqual(siteOutputBytes);
  const later = uncut.map((r) => create(copyDraw(r.batch), offset));
  const retained = [...stage.masks, ...later];
  const originals = new Map(base.map(({ mesh, batch }) => [mesh, batch]));
  const retains = () =>
    stage.masks.every((m) => {
      const prior = originals.get(m.previous);
      return prior && sameDraw(m.batch, prior);
    }) &&
    later.every((r, i) => {
      const prior = uncut[i];
      return prior && sameDraw(r.batch, prior.batch);
    });
  const cache = new Map<string, Page>();
  cache.set(cell.join(":"), {
    solids: stage.page,
    rows: stage.rows,
    offset: [0, 0],
    bytes: stage.signedBytes + frontierPacketBytes(source.geometry),
    current: () =>
      roadStageDrawsCurrent(stage.page, regional, anchor) &&
      source.geometry.batches.every((b, i) => {
        const r = stage.rows[i];
        return r && sameDraw(r.batch, b);
      }),
    dispose: stage.dispose,
  });
  // Rebuild the expected streams independently of the worker. Only the
  // retained and nominated pages have the recovery-specific C witnesses.
  async function fetch(at: Cell): Promise<Page> {
    const key = at.join(":");
    const known = cache.get(key);
    if (known) return known;
    const { geometry } = await source.read(at, owner.signal);
    const expected = buildFrontierBlock(field, at).geometry?.batches ?? [];
    const input = frontierPacketBytes(geometry) + geometryBytes(expected) + (geometry ? 128 : 16);
    const solids = await prepareFrontierSolids(
      regional,
      field,
      geometry,
      owner.signal,
      at,
      undefined,
      cap - input,
      anchor,
    );
    const position = frontierOrigin(plan, at);
    const delta: Cell = [position[0] - origin[0], position[1] - origin[1]];
    const rows = (geometry?.batches ?? []).map((batch) => create(batch, delta));
    const page: Page = {
      rows,
      solids,
      offset: delta,
      bytes: input + solids.bytes,
      current: () =>
        roadStageCurrent(solids, regional, anchor) &&
        expected.length === rows.length &&
        expected.every((b, i) => {
          const row = rows[i];
          return row && sameDraw(row.batch, b);
        }),
      dispose: () => {
        if (!cache.delete(key)) return;
        for (const r of rows) r.mesh.dispose(true, false);
        solids.dispose();
      },
    };
    cache.set(key, page);
    expect(page.current()).toBe(true);
    return page;
  }
  return {
    local,
    regional,
    scene,
    origin,
    retained,
    retainedBytes,
    cache,
    base: stage.base,
    async window(centre: Cell) {
      const list: Page[] = [];
      for (let z = -2; z <= 2; z++)
        for (let x = -2; x <= 2; x++) list.push(await fetch([centre[0] + x, centre[1] + z]));
      expect(list.every((p) => p.bytes > 0 && p.bytes <= cap)).toBe(true);
      return list;
    },
    valid(list: readonly Page[]) {
      return (
        roadStageCurrent(stage.base, regional, anchor) &&
        journal.head() === source.head &&
        retains() &&
        list.length === 25 &&
        new Set(list).size === 25 &&
        list.every((p) => p.current() && p.rows.every((r) => applied(r, scene, true, p.offset))) &&
        retained.every((r) =>
          applied(
            r,
            scene,
            true,
            offset,
            stage.masks.some((m) => m.mesh === r.mesh),
          ),
        )
      );
    },
    dispose() {
      for (const page of cache.values()) page.dispose();
      cache.clear();
      for (const row of later) row.mesh.dispose(true, false);
    },
  };
}

export type FramePages = Awaited<ReturnType<typeof pages>>;

/** @param source - Independent cold World read.
 * @param scene - One real finite physical host. @param visit - Lifetime
 * of both native banks. Neither bank may outlive its own page holders. */
export async function withFramePages(
  source: Source,
  scene: Scene,
  visit: (store: FramePages, physical: PhysicsEngine) => Promise<void>,
) {
  await withPairedScene(source, scene, async (regional, local, physical, localBytes) => {
    const store = await pages(source, scene, regional, local, localBytes);
    try {
      await visit(store, physical);
    } finally {
      store.dispose();
    }
  });
}

/** @param source - Cold survey and licensed installation.
 * @param scene - Host of the original finite walker.
 * @param visit - Exercise a candidate owner against one empty, real
 * regional backend. Physical inventory is measured independently. */
export async function withPairedScene(
  source: Source,
  scene: Scene,
  visit: (
    regional: Scene,
    local: SiteGround,
    physical: PhysicsEngine,
    localBytes: number,
  ) => Promise<void>,
) {
  const { original, plan, owner } = source;
  const surfaces = await readSiteSurfaces(original, plan, owner.signal);
  if (!surfaces) throw Error("Missing survey");
  const local = await installSiteGround(scene, plan, surfaces, owner.signal);
  if (!local || !enterSiteGround(plan, local)) throw Error("No actor");
  const regional = new Scene(scene.getEngine(), { virtual: true });
  regional.useRightHandedSystem = true;
  try {
    const bytes = await readFile(
      join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
    );
    const plugin = new HavokPlugin(
      false,
      await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer }),
    );
    regional.enablePhysics(Vector3.Zero(), plugin);
    const physical = regional.getPhysicsEngine();
    if (!(physical instanceof PhysicsEngine)) throw Error("No regional physics");
    const localBytes = surfaces.contacts.reduce(
      (n, s) => n + s.positions.byteLength + s.indices.byteLength,
      0,
    );
    await visit(regional, local, physical, localBytes);
  } finally {
    regional.dispose();
    local.dispose();
  }
}

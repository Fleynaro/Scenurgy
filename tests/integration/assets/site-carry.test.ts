import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect, it } from "vitest";
import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import { buildSiteGeometry, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  planSiteFrontier,
  frontierSide,
} from "@scenurgy/settlement-pack/frontier";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import {
  enterSiteGround,
  installSiteGround,
  siteWalker,
  type SiteGround,
} from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { roadSurvey } from "./site-road";

const signal = new AbortController().signal;
const zero: Cell = [0, 0];

// Shorten a single lane corner 0.125 mm without touching any central
// support, the first port station, the rest of the road or the observer.
function missingRim(mesh: SiteGeometry, pitch: number, north: boolean) {
  const centre = north ? [-2.5, 3.5] : [3.5, 3.5];
  const along = north ? 2 : 0,
    across = 2 - along;
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (p.part !== "path" || p.owner !== null) continue;
      for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++) {
        const k = 3 * Number(b.indices[i]);
        const x = Number(b.positions[k + along]) - pitch * Number(centre[along / 2]);
        const z = Number(b.positions[k + across]) - pitch * Number(centre[across / 2]);
        if (
          Math.abs(x - pitch / 2) < 1e-5 &&
          Math.abs(z) > pitch * 0.2 &&
          Math.abs(z) < pitch * 0.3
        ) {
          b.positions[k + along] = Number(b.positions[k + along]) - 0.000125;
          return mesh;
        }
      }
    }
  throw Error("No signed corner");
}

function locate(lease: SiteGround, origin: Cell = zero) {
  const s = lease.current(),
    p = lease.controller.snapshot();
  if (!p || !s.covered) throw Error("No carried pose");
  const [x, y, z] = p.centre;
  return { centre: [x + origin[0], y, z + origin[1]] as Vec3, support: p.support, tick: s.tick };
}
function sameStanding(a: ReturnType<typeof locate>, b: ReturnType<typeof locate>) {
  expect(a.support).toBe(b.support);
  for (const axis of [0, 1, 2] as const)
    expect(Math.abs(a.centre[axis] - b.centre[axis])).toBeLessThanOrEqual(
      axis === 1 ? siteWalker.endpointError : 1e-10,
    );
}

it.each([false, true])(
  "transfers a cold local walker across a signed boundary and walks home through a restored support (north: %s)",
  async (north) => {
    const { request, plan, kit, stock } = await roadSurvey(north);
    const field = planSiteFrontier(request, plan, stock, kit);
    if (field.kind === "Unresolved") throw Error(field.detail);
    const packet = buildSiteGeometry(plan, "near", 0, plan.size, undefined, stock);
    const surfaces = await readSiteSurfaces(packet, plan, signal);
    if (!surfaces) throw Error("No survey");
    const engine = new NullEngine();
    const binary = await readFile(
      join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
    );
    const native = async () => {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      scene.enablePhysics(
        Vector3.Zero(),
        new HavokPlugin(false, await HavokPhysics({ wasmBinary: new Uint8Array(binary).buffer })),
      );
      return scene;
    };
    const localScene = await native(),
      signedScene = await native();
    const local = await installSiteGround(localScene, plan, surfaces, signal);
    if (!local || !enterSiteGround(plan, local)) throw Error("No actual surveyed spawn");
    let live = true;
    const other = await prepareFrontierSolids(signedScene, field, structuredClone(packet), signal);
    // A matching hash or cloned packet does not acquire another game's actor.
    expect(() => frontierContacts(signedScene, field, other, () => live, local)).toThrow(
      /Foreign survey/,
    );
    other.dispose();
    const base = await prepareFrontierSolids(signedScene, field, packet, signal);
    const backend = frontierContacts(signedScene, field, base, () => live, local);
    const pages = new Map<string, FrontierSolids>();
    const window = async (centre: Cell) => {
      const blocks: FrontierSolids[] = [];
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const cell: Cell = [centre[0] + i, centre[1] + j];
          const id = cell.join(":");
          let b = pages.get(id);
          if (!b) {
            b = await prepareFrontierSolids(
              signedScene,
              field,
              buildFrontierBlock(field, cell).geometry,
              signal,
              cell,
            );
            pages.set(id, b);
          }
          blocks.push(b);
        }
      return blocks;
    };
    const lease = () => {
      const l = backend.ready;
      if (!l) throw Error(backend.rejection ?? "No signed lease");
      return l;
    };
    const signed = () => locate(lease().ground, lease().origin);
    const initial: Cell = north ? [1, 0] : [0, 0],
      street: Cell = north ? [1, -1] : [-1, 0];
    const axis = north ? 2 : 0;
    const step = (ground: SiteGround, sign: number) => {
      const stick: Cell = north ? [0, sign] : [sign, 0];
      ground.advance();
      const r = ground.controller.step(ground.current(), stick);
      if (r.kind !== "Moved")
        throw Error(
          JSON.stringify({ north, sign, r, at: locate(ground), origin: backend.ready?.origin }),
        );
    };
    try {
      const spawn = locate(local);
      expect(spawn.centre[axis]).toBeCloseTo(-5 * plan.cellSize, 8);
      for (let t = 0; t < 12; t++) step(local, -1);
      const a = locate(local);
      // Do not reinterpret an existing local pose as a broad spawn request.
      const wrong = { centre: a.centre, support: parseDurableId("site:other", "") };
      expect(local.controller.adopt(local.current(), wrong).kind).toBe("Blocked");
      expect(
        local.controller.adopt(local.current(), {
          support: a.support,
          centre: [a.centre[0], a.centre[1] + 0.03, a.centre[2]],
        }).kind,
      ).toBe("Blocked");
      expect(locate(local)).toEqual(a);
      const home = await window(initial),
        away = await window(street);
      expect(backend.admit(initial, home), backend.rejection).toBe(true);
      sameStanding(a, signed());
      expect(signed().tick).toBe(a.tick);
      const travel = Math.round((4 * plan.cellSize) / siteWalker.stepMetres) - 12;
      for (let t = 0; t < travel; t++) step(lease().ground, -1);
      const b = signed();
      expect(b.support).toBe(["frontier", ...street].join(":"));
      expect(b.centre[axis]).toBeLessThan(-7.5 * plan.cellSize);
      expect(backend.returnToSurvey()).toBe(false);
      expect(locate(local)).toEqual(a);
      const old = lease().ground;
      const mesh = buildFrontierBlock(field, street).geometry;
      if (!mesh) throw Error("No signed port");
      const cut = await prepareFrontierSolids(
        signedScene,
        field,
        missingRim(mesh, plan.cellSize, north),
        signal,
        street,
      );
      try {
        expect(
          backend.admit(
            street,
            away.map((p) => (p.cell?.join(":") === street.join(":") ? cut : p)),
          ),
        ).toBe(false);
        expect(backend.rejection).toBe("Missing native path support");
        expect(old.current().covered).toBeUndefined();
        sameStanding(b, signed());
        expect(signed().tick).toBe(b.tick);
      } finally {
        cut.dispose();
      }
      expect(backend.admit(street, away), backend.rejection).toBe(true);
      sameStanding(b, signed());
      expect(signed().tick).toBe(b.tick);
      expect(Math.abs(lease().origin[north ? 1 : 0])).toBeGreaterThanOrEqual(
        frontierSide * plan.cellSize,
      );
      for (let t = 0; t < travel; t++) step(lease().ground, 1);
      sameStanding(a, signed());
      expect(backend.admit(initial, home), backend.rejection).toBe(true);
      sameStanding(a, signed());
      // Walk to a different pose before switching back. Reusing the old
      // dormant bounded pose without a new native measurement cannot pass.
      for (let t = 0; t < 7; t++) step(lease().ground, 1);
      const final = signed();
      expect(backend.returnToSurvey()).toBe(true);
      expect(backend.ready).toBeUndefined();
      sameStanding(final, locate(local));
      for (let t = 0; t < 5; t++) step(local, 1);
      sameStanding(spawn, locate(local));
      expect(backend.admit(street, away)).toBe(false);
      const retry = frontierContacts(signedScene, field, base, () => live, local);
      try {
        // Even a fully supported new window may not jump to empty
        // observer space, or inherit the actor after cancellation.
        const remote: Cell = north ? [1, -4] : [-4, 0];
        const far = await window(remote);
        expect(retry.admit(remote, far)).toBe(false);
        expect(retry.rejection).toBe("Unverified carried support");
        sameStanding(spawn, locate(local));
        expect(retry.admit(initial, home)).toBe(true);
        const revoked = retry.ready?.ground;
        expect(revoked?.current().covered).toBeDefined();
        live = false;
        expect(revoked?.current().covered).toBeUndefined();
        expect(retry.returnToSurvey()).toBe(false);
        expect(retry.admit(street, away)).toBe(false);
      } finally {
        retry.dispose();
      }
    } finally {
      backend.dispose();
      for (const b of pages.values()) b.dispose();
      base.dispose();
      local.dispose();
      signedScene.dispose();
      localScene.dispose();
      engine.dispose();
    }
  },
  30000,
);

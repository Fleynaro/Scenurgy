import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { solveSite, verifySite, buildSiteGeometry } from "@scenurgy/settlement-pack";
import type { SiteSketch, SiteSample, Cell, SiteRequest } from "@scenurgy/settlement-pack";
import {
  habitatSitePack,
  installSiteProviders,
  restoreSite,
  siteGeneration,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { installSiteGround, siteWalker } from "../../../apps/client/rendering/site/native-ground";
import HavokPhysics from "@babylonjs/havok";
import { readFile } from "node:fs/promises";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
const kit = () => installSiteProviders([habitatSitePack]);
const style = { period: 0.34, hue: 75, richness: 0.52 };
const stop = new AbortController().signal;

async function generate(seed: number, sketch: SiteSketch) {
  const installation = await kit();
  const root = {
    world: parseDurableId("valley:earth", ""),
    timeline: parseDurableId("valley:root", ""),
    catalog: installation.metadata.lock,
    seed: parseWorldSeed(seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal, undefined, { installation });
  const result = await host.handle(canonicalJson(siteDraft(root, sketch)), stop);
  return { root, journal, result };
}

it("keeps a wet catchment high away from water across 96 held-out stream and basin layouts", async () => {
  const reg = await kit();
  const peaks: number[] = [];
  for (let i = 0; i < 96; i++) {
    const seed = 120700 + i * 37;
    const request: SiteRequest = {
      style,
      seed,
      size: 23 + (i % 5),
      cellSize: [1.15, 2, 3.4, 4.1][i % 4] ?? 3,
      relief: 18 + (i % 5) * 4,
      vegetation: 0.36,
      lakes: i % 2,
      rivers: 1,
      links: [],
      items: [],
      samples: [],
    };
    const result = solveSite(request, { stock: reg.stock });
    if (result.kind !== "Witness") throw Error(JSON.stringify({ request, result }));
    const p = result.plan;
    expect(verifySite(request, p, reg.stock)).toBe(true);
    expect(p.tiles.some((t) => t.water)).toBe(true);
    expect(
      p.tiles.every((t) => !t.road && (!t.water || t.y === 0) && t.y >= 0 && t.y <= request.relief),
    ).toBe(true);
    peaks.push(Math.max(...p.tiles.map((t) => t.y)) / request.relief);
    const frontier = planSiteFrontier(request, p, reg.stock);
    if (frontier.kind !== "Planned") throw Error(frontier.detail);
    const far = frontier.sample(-457888, 302195);
    expect(far.y).toBeGreaterThan(0);
    expect(far.y).toBeLessThanOrEqual(request.relief);
    for (const x of [0, 7, 17]) expect(frontier.sample(x, -1).y).toBe(p.tiles[x]?.y);
    expect(frontier.sample(-457888, 302195)).toEqual(far);
  }
  expect(peaks.filter((t) => t > 0.6).length).toBeGreaterThan(85);
  expect(Math.max(...peaks)).toBeLessThan(1);
}, 30000);

it("retains exact pinned elevations and native deck clearance without flattening unclaimed relief on either axis", async () => {
  for (const transposed of [false, true]) {
    const at = (u: number, v: number): Cell => (transposed ? [v, u] : [u, v]);
    for (const steep of [false, true]) {
      const samples: SiteSample[] = [];
      const size = 21,
        step = 1.1;
      for (let u = 0; u < size; u++)
        for (let v = 0; v < size; v++) {
          if (u >= 9 && u <= 11) samples.push({ at: at(u, v), layer: "water", value: 1 });
          if (v !== 10 || u < 7 || u > 13) samples.push({ at: at(u, v), layer: "road", value: 0 });
        }
      samples.push(
        { at: at(8, 10), layer: "height", value: (steep ? 2 : 0.075) / 18 },
        { at: at(0, 1), layer: "forest", value: 0.82 },
        { at: at(19, 18), layer: "rock", value: 0.64 },
      );
      const { root, journal, result } = await generate(transposed ? 7329 : 93018, {
        size,
        cellSize: step,
        style,
        relief: 18,
        vegetation: 0.4,
        lakes: 0,
        rivers: 0,
        samples,
        items: [
          { id: "from", form: "lamp", pin: at(6, 10) },
          { id: "to", form: "lamp", pin: at(14, 10) },
        ],
        links: [{ from: "from", to: "to", kind: "connect", distance: 1 }],
      });
      if (steep) {
        expect(result.kind).toBe("Unresolved");
        expect(journal.head().revision).toBe(0);
        continue;
      }
      expect(result.kind).toBe("Committed");
      const fresh = await kit();
      const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
      const { plan, request } = await restoreSite(cold, undefined, fresh);
      const [land] = cold.read().byType("site:Surface", undefined, 2);
      if (!land) throw Error("Missing ground");
      expect(cold.read().asset(land.id)?.recipe).toMatchObject({
        provider: "habitat:basin",
        packageDigest: fresh.metadata.packPin("habitat")?.digest,
      });
      expect(verifySite(request, plan, fresh.stock)).toBe(true);
      const tile = (p: Cell) => plan.tiles[p[0] + p[1] * size];
      expect(tile(at(8, 10))?.y).toBeCloseTo(0.075, 7);
      expect(tile(at(0, 1))?.vegetation).toBe(0.82);
      expect(tile(at(19, 18))?.rock).toBe(0.64);
      expect(Math.max(...plan.tiles.map((t) => t.y))).toBeGreaterThan(4);
      expect(plan.tiles.filter((t) => t.bridge).length).toBe(3);
      const mesh = buildSiteGeometry(plan, "near", 0, size, undefined, fresh.stock);
      const physical = await readSiteSurfaces(mesh, plan, stop);
      if (!physical) throw Error("No contacts");
      const native = await HavokPhysics({
        wasmBinary: new Uint8Array(
          await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
        ).buffer,
      });
      const engine = new NullEngine(),
        scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native));
      try {
        const ground = await installSiteGround(scene, plan, physical, stop);
        if (!ground) throw Error("No terrain");
        try {
          const [x, z] = at(-3 * step, 0),
            [dx, dz] = at(1, 0);
          const rise = plan.placed.find((i) => i.id === "from")?.y;
          if (rise === undefined) throw Error("Missing frontage");
          expect(ground.controller.reset(ground.current(), [x, rise + 1.15, z]).kind).toBe(
            "Placed",
          );
          const n = Math.round((6 * step) / siteWalker.stepMetres);
          for (const sign of [1, -1])
            for (let i = 0; i < n; i++) {
              ground.advance();
              const move = ground.controller.step(ground.current(), [sign * dx, sign * dz]);
              if (move.kind !== "Moved") throw Error(JSON.stringify({ i, sign, move }));
            }
        } finally {
          ground.dispose();
        }
      } finally {
        scene.dispose();
        engine.dispose();
      }
    }
  }
}, 30000);

it("rejects competing or misdeclared survey owners without changing historical surface identity", async () => {
  const c = await installSiteProviders([]);
  expect(c.metadata.lock).toBe("ec8e4e5ecc1826b42cb877d268f0cb365a2378331ca9448b97ef4054ca4957af");
  expect(c.stock.landscape).toBeUndefined();
  await expect(installSiteProviders([habitatSitePack, habitatSitePack])).rejects.toThrow(
    "Conflicting survey",
  );
  await expect(installSiteProviders([{ ...habitatSitePack, symbols: [] }])).rejects.toThrow(
    "Invalid site terrain",
  );
});

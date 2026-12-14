import { expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { bodyBalance } from "../../../apps/client/gallery/range/balance";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { movingBody } from "../../../apps/client/gallery/range/recoil";
import { measureModel } from "../../../apps/client/gallery/rendering/bounds";
import { createHash } from "node:crypto";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import type { GalleryBuilder, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { discover, measure, readSettings } from "../../../apps/client/gallery/catalog";

function requireValue<T>(v: T | undefined): T {
  if (v === undefined) throw Error("Missing vehicle fixture");
  return v;
}
const card = (id: string) => requireValue(vehicles.find((b) => b.id === id));
async function build(b: GalleryBuilder, extra: GalleryValues = {}, index = 0) {
  return b.build({ ...requireValue(b.presets[index]).values, destructible: true, ...extra });
}
// A flight session may refine surface owners. It may never change the
// actual geometry under the cursor or the prefix of uploaded draw slots.
function geometry(m: GalleryModel) {
  const hash = createHash("sha256");
  for (const g of m.meshes) {
    hash.update(JSON.stringify([g.part, g.material, g.color, g.opacity, g.indices.length]));
    hash.update(g.positions);
    hash.update(g.indices);
    if (g.normals) hash.update(g.normals);
  }
  return hash.digest("hex");
}

it("adds only an opt-in switch to legacy vehicle files and rejects typed impostors", async () => {
  const { catalog } = await discover({
    "./vehicles/gallery.ts": () => Promise.resolve({ default: vehicles }),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items).toHaveLength(7);
  for (const item of catalog.items) {
    const { destructible, ...values } = requireValue(item.presets[0]).values;
    expect(destructible).toBe(false);
    const load = (controls: GalleryValues) =>
      readSettings(item, { version: 1, builder: item.key, values: controls });
    expect(load(values)).toEqual({ ...values, destructible: false });
    expect(() => load({ ...values, destructible: "false" })).toThrow();
    if (item.id === "modern-car") {
      const old = requireValue(
        item.previousSettings?.find(
          (s) => "powerUnit" in s.additions && "destructible" in s.additions,
        ),
      );
      const early = Object.fromEntries(old.fields.map(({ key }) => [key, values[key]]));
      expect(load({ ...early, destructible: true })).toEqual({
        ...early,
        ...old.additions,
        destructible: true,
      });
      expect(() => load({ ...early, destructible: true, cabinDetails: false })).toThrow();
    }
  }
});

it.each(vehicles)(
  "binds every real $id owner and preserves dry geometry on three LODs",
  async (b) => {
    for (const lod of ["near", "mid", "far"]) {
      const model = await build(b, { lod });
      const dry = await build(b, { lod, destructible: false });
      expect(dry.fracture).toBeUndefined();
      expect(geometry(model)).toBe(geometry(dry));
      // Flight arms the exact worker-partitioned dry model. A hood or door
      // may own several substrates without remapping their moving draws.
      const active = bindMechanisms(model);
      const displayed = bindMechanisms(dry);
      expect(geometry(active)).toBe(geometry(displayed));
      expect(active.mechanisms).toEqual(displayed.mechanisms);
      expect(createGalleryDamageSession(active).scale).toBeGreaterThan(0);
      expect(measure(model).triangles).toBe(measure(dry).triangles);
      expect(createGalleryDamageSession(model).scale).toBeGreaterThan(0);
      const components = requireValue(model.fracture).components;
      const parts = new Map(components.map((c) => [c.part, c]));
      expect(components.some((c) => c.structure === "root")).toBe(true);
      for (const m of model.meshes) {
        if (!m.material.endsWith(":finish-glass")) continue;
        const ranges = m.surfaces ?? [m];
        expect(ranges.every((r) => parts.get(r.part)?.coreKind === "glass")).toBe(true);
        expect(ranges.every((r) => parts.get(r.part)?.structure === "trim")).toBe(true);
      }
    }
  },
  60000,
);

it("shatters the front pane, exposes the rear pane and keeps the window frame on the shell", async () => {
  const m = await build(card("modern-car"), { lod: "far" });
  const s = createGalleryDamageSession(m);
  const pick = () => requireValue(s.pick([0, 1.12, 8], [0, 0, -1]));
  const pane = pick();
  expect(pane.part).toBe("cabin.windshield");
  expect(s.deform(pane, 1).reason).toBe("rigid");
  const result = s.impact(pane, 0.7, 0.8);
  expect(result.removed).toBeGreaterThan(0);
  const shards = result.debris.filter((d) => d.mesh.material.endsWith(":finish-glass"));
  expect(shards.length).toBeGreaterThan(0);
  expect(shards.every((d) => d.mesh.opacity === m.meshes[pane.mesh]?.opacity)).toBe(true);
  expect(pick().part).toBe("cabin.backlight");
  const parts = new Map(m.fracture?.components.map((c) => [c.part, c]));
  expect(parts.get("cabin.windshield.frame")?.supports ?? []).not.toContain(pane.part);
  expect(parts.get("frontLeft.tyre")?.supports).toEqual(["frontLeft.rim"]);
  expect(parts.get("frontLeft.rim")?.supports).toEqual(["frontLeft.hub"]);
  expect(parts.get("frontLeft.hub")?.supports).toEqual(["leftFrontWell"]);
  expect(parts.get("frontLeft.tyre")?.coreKind).toBe("polymer");
  expect(parts.get("cabin.frontLeftSeat")?.coreColor).not.toEqual(
    parts.get("frontLeft.tyre")?.coreColor,
  );
  const metal = requireValue(s.pick([0, 0.7, 8], [0, 0, -1]));
  expect(parts.get(metal.part)?.coreKind).toBe("metal");
  expect(s.deform(metal, 0.6).changed.length).toBeGreaterThan(0);
});

it("holds the surviving indexed stock against its original deck on repeated tilted Flight contacts", async () => {
  const model = await build(card("modern-car"));
  const recipe = requireValue(model.fracture);
  const session = createGalleryDamageSession(model);
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    const bounds = measureModel(model);
    const supportY = bounds.center[1] - bounds.size[1] / 2;
    const body = movingBody({ scene, stock: () => [], supportY }, recipe.scale);
    const balance = bodyBalance(recipe, model.meshes, true);
    // Survey the *drawn* lower vertices using Babylon's matrix, not the support
    // planes, the compiler's nominal vehicle dimensions or a mesh bounding box.
    function clearance() {
      const m = body.node.computeWorldMatrix(true).m;
      let low = Infinity;
      for (const { positions: p, indices } of session.meshes) {
        for (const index of indices) {
          const i = 3 * index;
          const y =
            Number(m[1]) * Number(p[i]) +
            Number(m[5]) * Number(p[i + 1]) +
            Number(m[9]) * Number(p[i + 2]) +
            Number(m[13]);
          low = Math.min(low, y);
        }
      }
      return low - supportY;
    }
    expect(clearance()).toBeCloseTo(0, 6);
    // Three downward rays sampled from the fitted HD camera at the screen,
    // hood, then through the broken screen, in the same stationary view.
    const eye = [4.35048, 2.90437, 6.61134] as const;
    const parts: string[] = [];
    for (const direction of [
      [-0.577553, -0.236937, -0.781212],
      [-0.622681, -0.300972, -0.722277],
      [-0.577706, -0.23578, -0.781449],
    ] as const) {
      const ray = body.ray(eye, direction);
      const hit = requireValue(session.pick(ray.origin, ray.direction));
      parts.push(hit.part);
      const delta = session.impact(hit, 1, 2);
      const response = requireValue(balance(delta, hit, 1));
      expect(response.bearing).toBeDefined();
      body.react(response);
      for (const step of [0.1, 0.2, 0.4]) {
        body.tick(step);
        expect(clearance()).toBeGreaterThanOrEqual(-1e-5);
      }
    }
    expect(parts[0]).toBe("cabin.windshield");
    expect(new Set(parts).size).toBeGreaterThan(1);
    for (const step of [1, 2, 4, 8, 16, 32]) {
      body.tick(step);
      expect(clearance()).toBeCloseTo(0, 4);
    }
    expect(body.moving).toBe(false);
    expect(Math.hypot(body.node.position.x, body.node.position.z)).toBeGreaterThan(0.001);
    body.dispose();
  } finally {
    engine.dispose();
  }
});

it("resolves real shell material, not livery; glazing remains brittle on a timber hull", async () => {
  for (const [stock, kind] of [
    ["oak", "wood"],
    ["alloy", "metal"],
    ["composite", "polymer"],
  ] as const) {
    const m = await build(card("procedural-ships"), { lod: "far", stock });
    const parts = new Map(m.fracture?.components.map((c) => [c.part, c]));
    expect(parts.get("vessel.main.port")?.coreKind).toBe(kind);
    expect(parts.get("vessel.house.port.stock-pane")?.coreKind).toBe("glass");
    expect(parts.get("vessel.house.port.stock-pane")?.supports).toEqual(["vessel.house.port"]);
  }
});

it("retains a steam frame and keeps mixed consist contact size independent of car count", async () => {
  const b = card("modular-train");
  const steam = await build(b, { lod: "far" }, 6);
  expect(
    steam.fracture?.components.some((c) => c.part === "train.car0.frame" && c.structure === "root"),
  ).toBe(true);
  const long = b.presets.findIndex((p) => p.name === "Continental freight");
  if (long < 0) throw Error("Missing long consist preset");
  const train = await build(b, { lod: "far" }, long);
  expect(createGalleryDamageSession(train).scale).toBe(b.presets[long]?.values.length);
  expect(
    train.fracture?.components.some(
      (c) => c.part.startsWith("train.car63.") && c.structure === "root",
    ),
  ).toBe(true);
});

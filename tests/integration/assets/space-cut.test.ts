import { expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { createGalleryDamageSession, GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import { surfaceContact } from "../../../apps/client/games/space/surface-contact";
import { DamageStock } from "../../../apps/client/games/space/damage-stock";

import {
  SpaceFlight,
  flightFormation,
  type SpaceEvent,
} from "../../../apps/client/games/space/physics";
import { transfer } from "../../../apps/client/games/worker-assembly";

it("maps a real broadside game cue into independent persistent Models stock", async () => {
  const pilot = await buildFlight("x-wing", { damage: false, geometry: "standard", lod: "near" });
  const contact = await buildFlight("venator", { damage: false, geometry: "eco", lod: "far" });
  const events: SpaceEvent[] = [];
  const sim = new SpaceFlight(
    flightFormation(
      [
        { ...pilot, id: "flight-0" },
        { ...contact, id: "flight-1" },
      ],
      9,
    ),
    (e) => events.push(e),
    "surfaces",
  );
  sim.step(1 / 120, {
    roll: 0,
    pitch: 0,
    yaw: 0,
    throttle: 0,
    boost: false,
    brake: false,
    fire: true,
  });
  const launch = events.find((e) => e.kind === "launch");
  expect(events.map((e) => e.kind)).toEqual(["launch"]);
  expect(sim.sample()[1]?.integrity).toBe(1);
  const surfaces = new GallerySurfaceIndex();
  const near = await buildFlight("venator", { lod: "near" });
  for (const mesh of near.model.meshes) surfaces.add(mesh);
  const view = { lod: "near", surfaces } as const;
  if (!launch) throw Error("Missing launch");
  const sample = surfaceContact(
    sim.sample(),
    [pilot, contact],
    [view, view],
    { x: 0, y: 0, z: 0 },
    launch.direction,
  );
  if (!sample) throw Error("Missing displayed contact");

  const stock = new DamageStock();
  const cue = {
    index: 1,
    selection: { model: "star-wars/venator" },
    geometry: "standard",
    bump: false,
    ray: sample.ray,
  } as const;
  const first = await stock.edit(cue);
  if (first.status !== "cut") throw Error(first.status);
  expect(first.pieces.length).toBeGreaterThan(0);
  expect(first.pieces.length).toBeLessThanOrEqual(12);
  expect(first.draws.length).toBeGreaterThan(contact.model.meshes.length);
  const packet = structuredClone(first);
  structuredClone(packet, { transfer: transfer(packet) });
  const second = await stock.edit(cue);
  if (second.status !== "cut") throw Error(second.status);
  expect(second.draws.length).toBeGreaterThan(0);
  expect(second.draws.length).toBeLessThan(first.draws.length);
  expect(
    second.draws.some(
      ({ mesh, index }) => mesh.indices.length !== first.draws[index]?.mesh.indices.length,
    ),
  ).toBe(true);
  expect(contact.model.fracture).toBeUndefined();
}, 30000);

it.each(["near", "mid", "far"] as const)(
  "marks a real side panel of the main drive but never a gap at %s",
  async (lod) => {
    const model = await buildFlight("venator", { lod, geometry: "eco" });
    const surfaces = new GallerySurfaceIndex();
    for (const mesh of model.model.meshes) surfaces.add(mesh);
    const ray = { origin: [300, -24, -528], direction: [-1, 0, 0], reach: 620, lod } as const;
    const observed = surfaces.pick(ray.origin, ray.direction, ray.reach);
    if (!observed) throw Error("The displayed main drive was missed");
    expect(observed.part).toMatch(/drive|engine/i);
    const queue = new DamageStock();
    const cue = {
      index: 1,
      selection: { model: "star-wars/venator" },
      geometry: "eco",
      bump: false,
      ray,
    } as const;
    const gap = { ...ray, origin: [300, 48, -528] as const };
    expect(surfaces.pick(gap.origin, gap.direction, gap.reach)).toBeUndefined();
    expect(await queue.edit({ ...cue, ray: gap })).toEqual({ status: "miss" });
    const first = await queue.edit(cue);
    if (first.status !== "cut") throw Error(first.status);
    expect(first.lod).toBe(lod);
    expect(first.site.part).toMatch(/starboardMainDrive/i);
    const editable = await buildFlight("venator", { lod, geometry: "eco", damage: true });
    const oldStock = createGalleryDamageSession(editable.model);
    const hit = oldStock.pick(ray.origin, ray.direction, ray.reach);
    if (!hit) throw Error("Expected the same original surface in editable stock");
    const old = oldStock.impact(hit, 0.82, 1.1);
    // Old nominal scale is isolated to this regression comparison. Both
    // builds use the same local fixture; compare actual surviving depth
    // as well as the ratio of confirmed effect size to the old brush.
    expect(first.aperture).toBeDefined();
    expect(first.aperture?.radius).toBeCloseTo(old.radius * (0.38 / 1.1) * 0.24, 4);

    for (const k of [0, 1, 2] as const)
      expect(first.site.point[k]).toBeCloseTo(observed.point[k], 3);
    const current = new GallerySurfaceIndex();
    for (const { mesh } of first.draws) current.add(mesh);
    const after = current.pick(ray.origin, ray.direction, ray.reach);
    expect(after?.distance ?? Infinity).toBeGreaterThan(observed.distance + 0.02);
    const stale = await queue.edit({ ...cue, ray: { ...ray, reach: observed.distance + 0.01 } });
    expect(stale.status).toBe("miss");
  },
  30000,
);

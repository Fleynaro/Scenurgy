import { expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { createGalleryDamageSession, GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import { markCapital } from "../../../apps/client/games/space/breach/plate";
import { apertureBasis, type Aperture } from "../../../apps/client/games/space/breach/aperture";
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
  if (first.status !== "cut" && first.status !== "scorch") throw Error(first.status);
  expect(first.site.part).toBeTruthy();
  const packet = structuredClone(first);
  structuredClone(packet, { transfer: transfer(packet) });
  // This actual aimed introduction may be a retained plate instead of an
  // edge excavation. Do not change combat state from the renderer.
  expect(sim.sample()[1]?.integrity).toBe(1);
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
    if (first.status !== "cut" && first.status !== "scorch") throw Error(first.status);
    expect(first.site.part).toMatch(/starboardMainDrive/i);
    for (const k of [0, 1, 2] as const)
      expect(first.site.point[k]).toBeCloseTo(observed.point[k], 3);
    if (first.status !== "cut") return;
    expect(first.lod).toBe(lod);
    expect(first.aperture).toBeDefined();
    expect(first.drives.exhausts.length).toBeGreaterThan(0);
    const current = new GallerySurfaceIndex();
    for (const { mesh } of first.draws) current.add(mesh);
    const after = current.pick(ray.origin, ray.direction, ray.reach);
    expect(after?.distance ?? Infinity).toBeGreaterThan(observed.distance + 0.02);
    const stale = await queue.edit({ ...cue, ray: { ...ray, reach: observed.distance + 0.01 } });
    expect(stale.status).toBe("miss");
  },
  30000,
);

type Point = readonly [number, number, number];
const shift = (p: Point, n: Point, d: number): Point => [
  p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d,
];

it.each(["star-destroyer", "venator"] as const)(
  "retains the actual %s underside assembly and admits only bounded small cavities",
  async (id) => {
    const { model, center, half } = await buildFlight(id, { lod: "near", geometry: "eco", damage: true });
    const stock = createGalleryDamageSession(model);
    const untouched = stock.meshes;
    const sites: Aperture[] = [];
    const direction: Point = [0, 1, 0];
    const origin = (x: number,z: number): Point => [
      center[0] + half[0] * x, center[1] - half[1] * 2.5, center[2] + half[2] * z,
    ];
    const found = [];
    // Under the aft broad plate from the user's screenshot; keep clear of
    // the empty outside silhouette, and measure actual picking pre/post.
    for (const z of [-.47, -.35, -.22, -.09, .05, .18]) {
      for (const x of [.24, .37, .49, .58, -.24, -.37, -.49]) {
        const start = origin(x,z);
        const hit = stock.pick(start, direction);
        if (!hit || hit.normal[1] > -.65) continue;
        const old = stock.meshes;
        const { change, aperture } = markCapital(sites,stock,hit);
        if (change.reason === "restricted") expect(stock.meshes).toBe(old);
        if (aperture && change.changed.length) found.push({ start, hit, aperture, change });
        if (found.length) break;
      }
      if (found.length) break;
    }
    const first = found[0];
    if (!first) throw Error("No contiguous local cavity admitted on actual underside: " + id);
    const { aperture, hit, change } = first;
    expect(stock.meshes).not.toBe(untouched);
    expect(change.detached).toBeUndefined();
    expect(aperture.radius).toBeLessThan(stock.scale * .005);
    const forward: Point = [-hit.normal[0],-hit.normal[1],-hit.normal[2]];
    const read = (p: Point) => stock.pick(shift(p,hit.normal,aperture.brush*.38),forward);
    expect(read(hit.point)?.distance ?? Infinity).toBeGreaterThan(aperture.brush*.44);
    // Independently sample 16 close retained skin points. The unchanged
    // recipe emits many debris objects, so debris count isn't evidence.
    const { side,rise } = apertureBasis(hit.normal);
    for(let k=0;k<16;k++){
      const a=k*Math.PI/8, r=aperture.brush*1.36;
      const p=shift(shift(hit.point,side,r*Math.cos(a)),rise,r*Math.sin(a));
      const distance=read(p)?.distance;
      expect(distance, "continuous underbody rim ray " + String(k)).toBeDefined();
      expect(Math.abs(Number(distance)-aperture.brush*.38)).toBeLessThan(aperture.brush*.32);
    }
    const retained = stock.meshes;
    const rim = shift(hit.point, side, aperture.brush * 1.22);
    const adjacent = read(rim);
    if (!adjacent) throw Error("Expected nearby retained plate");
    for(let k=0;k<4;k++){
      const repeat=markCapital(sites,stock,adjacent);
      expect(repeat.aperture).toBeUndefined();
      expect(repeat.change.changed).toHaveLength(0);
      expect(repeat.change.reason).toBe("restricted");
      expect(stock.meshes).toBe(retained);
    }
    expect(sites).toHaveLength(1);
    expect(stock.pick(origin(1.3,0), direction)).toBeUndefined();
  },
  30000,
);

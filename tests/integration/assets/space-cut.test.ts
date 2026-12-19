import { expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import { apertureBasis } from "../../../apps/client/games/space/breach/aperture";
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
  expect(first.site.part).toBeTruthy();
  const packet = structuredClone(first);
  structuredClone(packet, { transfer: transfer(packet) });
  // The actual cut packet must not mutate scoring by itself.
  expect(first.draws.length).toBeGreaterThanOrEqual(contact.model.meshes.length);
  expect(first.pieces.length).toBeLessThanOrEqual(12);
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
    if (first.status !== "cut") throw Error(first.status);
    expect(first.site.part).toMatch(/starboardMainDrive/i);
    for (const k of [0, 1, 2] as const)
      expect(first.site.point[k]).toBeCloseTo(observed.point[k], 3);
    expect(first.lod).toBe(lod);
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

for (const id of ["star-destroyer", "venator"] as const) {
  it.each(["near", "mid", "far"] as const)(
    id + " edits eight actual %s surface sites, including neighbours and a full emitter pool",
    async (lod) => {
      const { model, center, half } = await buildFlight(id, { lod, geometry: "eco" });
      const queue = new DamageStock();
      const mounted = [...model.meshes];
      const direction: Point = [0, 1, 0];
      const reach = 6 * half[1];
      // The display owns a separate surface index. Rebuild it from the
      // exact worker deltas, never trusting a status string or particle.
      const surface = () => {
        const index = new GallerySurfaceIndex();
        for (const mesh of mounted) index.add(mesh);
        return index;
      };
      let display = surface();
      const x0 = id === "venator" ? .24 : .37;
      const samples = [
        [x0, -.47], [x0 + .06, -.47], [.49, -.47], [-.24, -.47],
        [-.37, -.47], [.25, -.47], [.20, -.18], [-.20, .09],
      ] as const;
      for (const [k, [x, z]] of samples.entries()) {
        const origin: Point = [
          center[0] + x * half[0], center[1] - half[1] * 2.5, center[2] + z * half[2],
        ];
        const before = display.pick(origin, direction, reach);
        if (!before) throw Error("Missing live surface " + String(k + 1));
        const result = await queue.edit({
          index: 1, selection: { model: "star-wars/" + id }, geometry: "eco",
          bump: false, ray: { origin, direction, reach, lod },
        });
        if (result.status !== "cut") throw Error(result.status + " at " + String(k + 1));
        expect(result.site.part).toBe(before.part);
        expect(result.draws.length).toBeGreaterThan(0);
        if (k) expect(result.draws.length).toBeLessThan(mounted.length);
        for (const { index, mesh } of result.draws) mounted[index] = mesh;
        display = surface();
        const after = display.pick(origin, direction, reach);
        expect(after?.distance ?? Infinity).toBeGreaterThan(before.distance + .02);
        // Even when the presentation budget is full, the fourth and
        // eighth edits must still modify the complete retained drawing.
        const vents = result.visibleApertures;
        expect(vents).toHaveLength(Math.min(3, k + 1));
        if (k !== 0 || lod !== "near") continue;
        const mouth = vents?.[0];
        if (!mouth?.hearth) throw Error("Missing inset on broad plate");
        expect(mouth.radius).toBeLessThan(half[2] * .01);
        expect(mouth.hearth.halfWidth).toBeGreaterThan(mouth.brush * .30);
        const { point, normal, brush } = mouth;
        const { side, rise } = apertureBasis(normal);
        const forward: Point = [-normal[0], -normal[1], -normal[2]];
        // An enlarged brush or an accidentally dropped panel would also
        // recede on these independent samples outside the local edit.
        for (let j = 0; j < 16; j++) {
          const a = j * Math.PI / 8, r = brush * 1.36;
          const p = shift(shift(point, side, r * Math.cos(a)), rise, r * Math.sin(a));
          const rim = display.pick(shift(p, normal, brush * .38), forward, brush * 1.5);
          if (!rim) throw Error("Missing retained rim " + String(j));
          expect(Math.abs(rim.distance - brush * .38)).toBeLessThan(brush * .32);
        }
      }
    },
    30000,
  );
}

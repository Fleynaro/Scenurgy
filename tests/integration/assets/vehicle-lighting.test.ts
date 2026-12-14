import { expect, it } from "vitest";
import { emissionRating, type GalleryModel, type GalleryValues } from "@scenurgy/asset-sdk";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";

async function build(id: string, edits: GalleryValues, preset?: string) {
  const card = vehicles.find((c) => c.id === id);
  const base = preset ? card?.presets.find((p) => p.name === preset) : card?.presets[0];
  if (!card || !base) throw Error("Missing vehicle");
  const raw = await card.build({ ...base.values, lod: "near", ...edits });
  const model = bindMechanisms(raw);
  const indices = (m: GalleryModel) => m.meshes.reduce((n, mesh) => n + mesh.indices.length, 0);
  expect(indices(model)).toBe(indices(raw));
  expect(model.stage?.lights?.length ?? 0).toBeLessThanOrEqual(2);
  return model;
}

function bank(m: GalleryModel, key: string) {
  const control = m.emissionControls?.find((c) => c.path?.[1] === key);
  if (!control) throw Error("Missing circuit " + key);
  return control;
}

it.each(["near", "mid", "far"])(
  "a cold matrix at %s lights two local beams and never the surround",
  async (lod) => {
    const car = await build("modern-car", {
      lod,
      lights: "matrix",
      temperature: "halogen",
      powered: false,
      destructible: true,
      tailLights: "rings",
    });
    const head = bank(car, "headlights");
    expect(head.parts).toHaveLength(lod === "far" ? 2 : 10);
    expect(head.initial).toBe(0);
    expect(head.practicals?.slice().sort()).toEqual(["left", "right"]);
    const stage = car.stage?.lights ?? [];
    expect(stage).toHaveLength(2);
    for (const l of stage) {
      expect(l.color).toBe(0xffdda4);
      expect(l.beam?.direction[2]).toBeGreaterThan(0);
      expect(l.beam?.direction[1]).toBeLessThan(0);
      expect(Math.sign(l.at[0])).toBe(l.id === "left" ? -1 : 1);
      expect(l.at[1]).toBeGreaterThan(0);
      expect(l.at[2]).toBeGreaterThan(1);
    }
    for (const mesh of car.meshes) {
      if (mesh.material.endsWith("-reflector")) expect(emissionRating(head, mesh)).toBeUndefined();
    }
    const tail = bank(car, "rear");
    expect(tail.parts.every((p) => p.startsWith("rear."))).toBe(true);
    expect(tail.parts.some((p) => p.includes("Reflector"))).toBe(false);
    expect(car.emissionControls?.some((c) => c.path?.includes("reverse"))).toBe(lod !== "far");
  },
  20000,
);

it("separate switches survive kitchen-sink body options, damage aliases and fractional reversal", async () => {
  const buildOptions = {
    lights: "split",
    powered: false,
    destructible: true,
    fogLights: true,
    roofGear: "lightbar",
    cockpitDisplay: "digital",
  };
  const car = await build("modern-car", buildOptions);
  const left = bank(car, "left"),
    right = bank(car, "right"),
    reverse = bank(car, "reverse"),
    head = bank(car, "headlights");
  expect(left.parts).toContain("rear.left.signal");
  expect(right.parts).toContain("rear.right.signal");
  expect(reverse.parts.slice().sort()).toEqual(["rear.left.reverse", "rear.right.reverse"]);
  expect(bank(car, "instruments").ratings?.map((r) => r.material)).toEqual([
    "automobiles:finish-reflector",
  ]);
  expect(bank(car, "console").ratings?.map((r) => r.material)).toEqual(["automobiles:finish-lens"]);
  expect(bank(car, "roof").parts).toContain("cabin.roofLamp");
  const levels = new Map<string, number>();
  const player = createInteractionPlayer(
    undefined,
    [],
    () => {},
    undefined,
    [],
    undefined,
    car,
    (c, t) => {
      for (const key of c.practicals ?? []) levels.set(key, t);
    },
  );
  try {
    player.target(head, 1);
    player.advance(0.05);
    expect(player.read(head).current).toBeGreaterThan(0);
    expect(player.read(head).current).toBeLessThan(1);
    player.target(head, 0.27);
    player.target(left, 0.62);
    player.target(reverse, 0.7);
    player.advance(1);
    expect(levels.get("left")).toBe(0.27);
    expect(levels.get("right")).toBe(0.27);
    expect(player.read(right).current).toBe(0);
    expect(player.read(left).current).toBe(0.62);
    expect(player.read(reverse).current).toBe(0.7);
  } finally {
    player.dispose();
  }
}, 20000);

it("only real motorcycle lenses are wired; auxiliary spots and signals are optional", async () => {
  const m = await build("motorcycle", {
    headlamp: "none",
    spots: false,
    blinkers: false,
    powered: false,
  });
  expect(m.emissionControls?.some((c) => c.path?.includes("headlights")) ?? false).toBe(false);
  expect(m.stage?.lights).toBeUndefined();
  const lit = await build("motorcycle", {
    headlamp: "strip",
    spots: true,
    blinkers: true,
    powered: false,
    lightColour: 0xf1da69,
    glow: 165,
  });
  expect(bank(lit, "headlights").ratings?.[0]).toMatchObject({ rgb: 0xf1da69, emission: 1.65 });
  expect(bank(lit, "auxiliary").parts).toHaveLength(2);
  expect(bank(lit, "left").parts).toHaveLength(2);
  expect(bank(lit, "right").parts).toHaveLength(2);
}, 20000);

it("shared truck, bus and train stocks never make passive trim, belts or cargo switchable", async () => {
  const truck = await build("modular-truck", { trailerCount: 1, trailerAngle: 22 });
  expect(bank(truck, "headlights").practicals).toHaveLength(2);
  expect(bank(truck, "reverse").parts.some((p) => p.startsWith("trailer"))).toBe(true);
  const bus = await build("passenger-bus", {});
  expect(bank(bus, "headlights").practicals).toHaveLength(2);
  expect(bank(bus, "cabin").parts.length).toBeGreaterThan(1);
  expect(bank(bus, "route").parts.length).toBeGreaterThan(1);
  const train = await build("modular-train", {}, "Orbital metro");
  expect(bank(train, "boarding").parts.length).toBeGreaterThan(0);
  for (const m of [truck, bus, train]) {
    for (const c of m.emissionControls ?? []) {
      for (const p of c.parts)
        expect(p).not.toMatch(/(belt\.|\.load\.|\.guard\.|\.closure\.|\.handle)/u);
    }
  }
}, 30000);

it("aircraft dim from their authored power; watercraft retain surveyed practicals", async () => {
  const air = await build("civil-aircraft", { powered: true, lumens: 37 });
  expect(bank(air, "instruments").initial).toBeCloseTo(0.37);
  expect(bank(air, "instruments").ratings?.[0]?.emission).toBeCloseTo(1.4);
  const ship = await build("procedural-ships", {}, "Delta paddle saloon");
  expect(ship.lightControls).toHaveLength(2);
  expect(ship.lightControls?.every((c) => c.continuous)).toBe(true);
}, 25000);

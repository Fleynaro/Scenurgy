import { expect, it } from "vitest";
import {
  buildFlight,
  flightCard,
  flightProfiles,
  supportsFlight,
} from "@scenurgy/star-wars-pack/spacecraft/flight";
import cards from "@scenurgy/star-wars-pack/gallery";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";

/** Opt-in must be deliberate. A new registry hull warrants a separate
 * pilot and engine audit; stations and grounded vehicles stay out. */
const cockpits = [
  "v19-torrent",
  "x-wing",
  "y-wing",
  "alpha3-vwing",
  "a-wing",
  "delta-7",
  "eta-2-jedi-starfighter",
  "naboo-n1-starfighter",
  "arc-170",
  "tie-fighter",
  "tie-interceptor",
  "tie-bomber",
  "lambda",
  "lambda-remake",
  "slave-i",
  "laat-gunship",
];
const exteriors = [
  "droid-tri-fighter",
  "venator",
  "arclight-cruiser",
  "star-destroyer",
  "hmp-droid-gunship",
  "cr90",
  "mc80",
  "mc75",
  "ef76-nebulon-b",
  "acclamator",
  "lucrehulk",
  "invisible-hand",
  "munificent",
  "millennium-falcon",
  "vulture-droid",
  "naboo-royal-starship",
];

it("discovers the exact standalone cards, not similarly named fixtures", async () => {
  const keys = [...cockpits, ...exteriors];
  expect(flightProfiles.map((p) => p.id).sort()).toEqual(keys.sort());
  expect(structuredClone(flightProfiles)).toEqual(flightProfiles);
  for (const p of flightProfiles) {
    expect(p.cockpit).toBe(cockpits.includes(p.id));
    expect(!!p.reason).toBe(!p.cockpit);
    expect(supportsFlight("star-wars/" + p.id)).toBe(true);
    expect(supportsFlight(p.id)).toBe(false);
    const entry = cards.find((c) => c.id === p.id),
      selected = await flightCard(p.id);
    if (!entry || !selected) throw Error(p.id);
    expect(selected.name).toBe(entry.name);
    expect(p.name).toBe(entry.name);
    if (p.id === "eta-2-jedi-starfighter") {
      // v9 Models and the flight-ready procedural stock intentionally share an ID,
      // not their default inspection finish or the live fracture control.
      const { eta2FlightGallery } = await import("@scenurgy/star-wars-pack/spacecraft/eta-2-jedi-starfighter");
      expect(selected.presets).toEqual(eta2FlightGallery.presets.map((preset) => ({
        ...preset, values: { ...preset.values, destructible: false },
      })));
      expect(selected.fields.filter((field) => field.key !== "destructible")).toEqual(entry.fields);
      expect(entry.fields.some((field) => field.key === "destructible")).toBe(false);
      expect(selected.fields.some((field) => field.key === "destructible")).toBe(true);
      expect(entry.presets[0]?.values).not.toEqual(eta2FlightGallery.presets[0]?.values);
    } else {
      expect(selected.presets).toEqual(entry.presets);
      expect(selected.fields).toEqual(entry.fields);
    }
    expect(
      [p.thrust, p.speedLimit, p.turnRate, p.mass, p.emission.period, p.emission.duration].every(
        (x) => Number.isFinite(x) && x > 0,
      ),
    ).toBe(true);
  }
  for (const other of [
    "death-star",
    "mtt",
    "venator-command-bridge",
    "../../../gallery",
    "__proto__",
    "toString",
  ]) {
    expect(supportsFlight("star-wars/" + other)).toBe(false);
    expect(await flightCard(other)).toBeUndefined();
  }
  expect(supportsFlight("other/x-wing")).toBe(false);
}, 20000);

it.each(flightProfiles)(
  "$id: projects this model's actual pilot, bus and contact envelope",
  async (p) => {
    const { center, half, hits, pilot, model, engines } = await buildFlight(p.id, {
      lod: "near",
      geometry: "eco",
    });
    expect(model.fracture).toBeUndefined();
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(16);
    for (const b of hits) {
      for (const k of [0, 1, 2] as const) {
        expect(b.half[k]).toBeGreaterThan(0);
        expect(Math.abs(b.center[k] - center[k]) + b.half[k]).toBeLessThanOrEqual(
          half[k] + 0.00101,
        );
      }
    }
    expect(!!pilot).toBe(p.cockpit);
    if (pilot) {
      expect(pilot.eye[1]).toBeGreaterThan(pilot.seat[1]);
      for (const v of [pilot.seat, pilot.eye])
        for (const k of [0, 1, 2] as const)
          expect(Math.abs(v[k] - center[k])).toBeLessThan(half[k]);
      if (pilot.floor !== undefined) expect(pilot.floor).toBeLessThan(pilot.seat[1]);
      if (pilot.toeStop !== undefined) expect(pilot.toeStop).toBeGreaterThan(pilot.seat[2]);
    }
    // Every admitted drawing now supplies a bus, including Vulture and the royal transport.
    expect(engines).toHaveLength(1);
    for (const c of engines) {
      expect(c.path).toEqual(["engines"]);
      expect(c.parts.length).toBeGreaterThan(0);
      expect(model.emissionControls?.includes(c)).toBe(true);
    }
    const far = await buildFlight(p.id, { lod: "far", geometry: "eco" });
    expect(far.model.meshes.length).toBeGreaterThan(0);
    expect(far.profile).toEqual(p);
    // A logical anchor persisted by the recipe is not an optical seat.
    if (p.id === "x-wing") expect(far.pilot).toBeUndefined();
  },
  15000,
);

it("keeps decoration and damage opt-in and does not mount a character in an empty hull", async () => {
  const bare = await buildFlight("slave-i", { preset: "Courier · Exterior only" });
  expect(bare.pilot).toBeUndefined();
  expect(
    (await buildFlight("eta-2-jedi-starfighter", { values: { upholstery: false } })).pilot,
  ).toBeUndefined();
  const { model, pilot } = await buildFlight("x-wing", { geometry: "ultra", damage: true });
  expect(pilot?.eye).toBeDefined();
  expect(createGalleryDamageSession(model).scale).toBeGreaterThan(0);
  const dry = await buildFlight("x-wing", { geometry: "eco", values: { destructible: true } });
  expect(dry.pilot?.seat).toEqual(pilot?.seat);
  expect(dry.model.fracture).toBeUndefined();
});

it("mounts the authored off-axis chair and moves the sight line with the slide", async () => {
  const a = (await buildFlight("laat-gunship")).pilot,
    b = (await buildFlight("laat-gunship", { values: { forwardSlide: 4 } })).pilot;
  if (!a || !b) throw Error("Missing transport seat");
  expect(b.seat[2] - a.seat[2]).toBeCloseTo(0.04);
  expect(b.eye[2] - a.eye[2]).toBeCloseTo(0.04);
  const shuttle = await buildFlight("lambda");
  expect(shuttle.pilot?.seat[0]).toBeLessThan(0);
  const eta = await buildFlight("eta-2-jedi-starfighter", { values: { seatSlide: 40 } });
  expect(eta.pilot?.floor).toBeCloseTo(0.634);
  expect(eta.pilot?.seat[2]).toBeCloseTo(-0.985);
});

it("rejects invented cards, malformed selections and knobs belonging to another hull", async () => {
  await expect(buildFlight("death-star")).rejects.toThrow();
  await expect(buildFlight("x-wing", { preset: "no such preset" })).rejects.toThrow();
  await expect(buildFlight("x-wing", { values: { parked: true } })).rejects.toThrow();
  await expect(buildFlight("x-wing", { values: { seatSlide: NaN } })).rejects.toThrow();
  await expect(buildFlight("vulture-droid", { values: { lod: NaN } })).rejects.toThrow();
});

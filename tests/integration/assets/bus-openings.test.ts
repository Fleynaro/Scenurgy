import { expect, it } from "vitest";
import type { PreparedAsset } from "@scenurgy/asset-sdk";
import { design, parameters } from "@scenurgy/vehicles-pack/buses";
import { fixture } from "./bus-fixture";
import { axisHit, draws, type Draw } from "./starship-probes";

// Nominal 12 m body, one pair of opposite entrances centred at z = −6 m.
// Sparse public pins leave the rest of the vehicle in the provider's hands.
// No helper below calls the layout, glass or door code to predict a hit.
const coach = {
  design,
  length: 12,
  width: 2.55,
  height: 3.4,
  noseDepth: 0.36,
  clearance: 0.17,
  floorHeight: 0.89,
  windowSill: 0.78,
  windowHeight: 1.35,
  windowPitch: 1.25,
  doorSide: "both",
  doorCount: 1,
  doorWidth: 1.28,
  doorLayout: "central",
  doorGlazing: "solid",
  seating: "standing",
  driverCab: false,
  handrails: "none",
  saloonLights: "none",
  hvac: 0,
  hatches: 0,
  tint: 37,
} as const;

/** @param runs - All indexed surfaces in assembly coordinates.
 * @param k - Uniform model scale. @param opened - Both entrance leaves parked.
 * @returns Nothing. Test the complete transverse ray, not a filtered side
 * mesh. A false wall behind either doorway would be hit from both sides. */
function through(runs: readonly Draw[], k: number, opened: boolean): void {
  // The two sample points lie in different leaf halves when closed, away
  // from the central hinge seam. Both pass through the same opposing openings.
  for (const side of [-1, 1] as const)
    for (const dz of [-0.18, 0.18]) {
      const y = k * 1.83,
        z = k * (-6 + dz);
      const hit = axisHit(runs, y, z, 0, side);
      if (opened) {
        expect(hit).toBeUndefined();
        continue;
      }
      const path = "section0.side" + (side < 0 ? "L" : "R") + ".door0.leaf";
      expect(hit?.part.startsWith(path)).toBe(true);
      expect(hit?.appearance).toBe("buses:finish-black");
      expect(hit?.height).toBeCloseTo(side * k * (coach.width / 2 + 0.008), 5);
      // Looking out from the aisle must identify the same surface. This
      // rejects a duplicated sealed exterior in front of a stationary filler.
      expect(axisHit(runs, y, z, 0, side < 0 ? 1 : -1, 0)?.part).toBe(hit?.part);
    }
}

/** @param runs - Complete built asset, including the deck slab.
 * @param k - Scale factor. @returns Nothing. Trace vertical rays from
 * inside the doorway. Three equal 240 mm rises link the 170 mm skirt to
 * the 890 mm landing. The floor must end at the stair, not bridge its cut. */
function treads(runs: readonly Draw[], k: number): void {
  for (const side of [-1, 1] as const) {
    const path = "section0.side" + (side < 0 ? "L" : "R") + ".door0.step";
    // These are well inside the three treads and avoid nosings. A small
    // longitudinal offset avoids a triangulation diagonal in the top face.
    for (const [i, x] of [1.18, 0.98, 0.79].entries()) {
      const hit = axisHit(runs, k * side * x, -5.929 * k, 1, 1, k * 1.6);
      expect(hit?.part).toBe(path + String(i));
      expect(hit?.height).toBeCloseTo(k * (0.41 + 0.24 * i), 5);
    }
    const landing = axisHit(runs, k * side * 0.52, -5.929 * k, 1, 1, k * 1.6);
    expect(landing?.part).toMatch(/^section0\.saloon0\.floor/u);
    expect(landing?.height).toBeCloseTo(k * coach.floorHeight, 5);
  }
}

/** @param recipe - Sealed inventory with material bindings.
 * @param runs - Entire rendered model. @param k - Uniform scale.
 * @returns Nothing. Recover the first slot in each direction, excluding
 * a solid vertical backing sheet painted with the same colour as glass. */
function windows(recipe: PreparedAsset, runs: readonly Draw[], k: number): void {
  // Between z=−5.36 (front jamb) and −0.36 (end return) there are exactly
  // four modules on a 1.25 m pitch. The second centre is z=−3.485 m.
  const z = -3.485 * k,
    y = 2.132 * k;
  for (const side of [-1, 1] as const) {
    const frame = "section0.side" + (side < 0 ? "L" : "R") + ".deck0run1.window1";
    const pane = frame + ".glass";
    const outside = axisHit(runs, y, z, 0, side);
    expect(outside).toMatchObject({ part: pane, appearance: "buses:finish-glass" });
    const inside = axisHit(runs, y, z, 0, side < 0 ? 1 : -1, 0);
    expect(inside?.part).toBe(pane);
    expect(inside?.height).toBeCloseTo(side * k * (coach.width / 2 - 0.018), 5);
    expect(recipe.construction.slots.find((s) => s.part === pane)?.optical).toMatchObject({
      kind: "transmissive",
      transmittance: 0.63,
    });
    expect(axisHit(runs, y, -4.1 * k, 0, side)).toMatchObject({
      part: frame,
      appearance: "buses:finish-black",
    });
    // The sidewall stops at the curved wheel opening. An opaque skirt
    // across the tyre would be nearer the observer than this shoulder.
    expect(axisHit(runs, 0.87 * k, -2.68 * k, 0, side)?.part).toMatch(/\.tyre/u);
  }
  const roof = axisHit(runs, 0.079 * k, z, 1, 1),
    lining = axisHit(runs, 0.079 * k, z, 1, -1, 2.1 * k);
  expect(roof).toMatchObject({ part: "section0.canopy", appearance: "buses:finish-roof" });
  expect(lining).toMatchObject({ part: "section0.canopy", appearance: "buses:finish-ceiling" });
  expect(roof?.height).toBeCloseTo(k * coach.height, 5);
  expect(lining?.height).toBeCloseTo(k * (coach.height - 0.1), 5);
}

it("cuts both entry wells, exposes glazing and keeps the saloon clear up to the roof", async () => {
  const f = await fixture();
  for (const [i, doorMechanism] of ["split", "folding", "sliding", "swing"].entries()) {
    const scale = i % 2 ? 0.85 : 1.15;
    for (const doorOpen of [0, 100]) {
      const params = { ...coach, doorMechanism, doorOpen, scale };
      const p = parameters(params),
        recipe = await f.prepare(params);
      expect(
        recipe.construction.attachments.filter((a) => a.contract === "buses:entry"),
      ).toHaveLength(2);
      for (const level of [0, 1, 2]) {
        const runs = draws(recipe, await f.build(recipe, level));
        through(runs, scale, doorOpen > 0);
        if (doorOpen) treads(runs, scale);
        else windows(recipe, runs, p.scale);
      }
    }
  }
}, 90000);

it("parks the centre slider when its neighbours slide away on a packed double deck", async () => {
  const f = await fixture();
  // Regression: two more doors on the driver's side compete for the short
  // bays around z = −6. Splitting every bay equally would stall the central
  // panel over this optical path even with both neighbouring panels moving away.
  const recipe = await f.prepare({
    ...coach,
    driverCab: true,
    doorCount: 3,
    doorLayout: "distributed",
    doorMechanism: "sliding",
    doorOpen: 100,
    decks: 2,
    scale: 1,
  });
  expect(recipe.construction.attachments.filter((a) => a.contract === "buses:entry")).toHaveLength(
    6,
  );
  for (const level of [0, 1, 2]) {
    const runs = draws(recipe, await f.build(recipe, level));
    for (const side of [-1, 1] as const) {
      expect(axisHit(runs, 1.76, -5.991, 0, side)).toBeUndefined();
      // The same station on the upper deck remains a glazed wall.
      expect(axisHit(runs, 4.04, -5.991, 0, side)?.part).toMatch(/\.deck1run0\.window\d+\.glass$/u);
    }
  }
}, 30000);

it("distinguishes an interior curtain hit, a split window and both entrance lights", async () => {
  const f = await fixture();
  const recipe = await f.prepare({
    ...coach,
    floorHeight: 0.34,
    curtains: "drawn",
    transom: "upper",
    transomHeight: 50,
    doorGlazing: "split",
    doorMechanism: "split",
    doorOpen: 0,
  });
  for (const level of [0, 1, 2]) {
    const runs = draws(recipe, await f.build(recipe, level));
    for (const side of [-1, 1] as const) {
      const sideId = "section0.side" + (side < 0 ? "L" : "R");
      // Inside the aft half of a drawn pair, the opaque fabric is at least
      // 74 mm inboard. From the street the recessed glass must be nearer.
      const frame = sideId + ".deck0run1.window1";
      for (const [y, suffix] of [
        [1.55, ".glass"],
        [2.29, ".light.glass"],
      ] as const) {
        expect(axisHit(runs, y, -3.64, 0, side)?.part).toBe(frame + suffix);
        const inner = axisHit(runs, y, -3.64, 0, side < 0 ? 1 : -1, 0);
        expect(inner).toMatchObject({ part: frame + ".rear", appearance: "buses:finish-curtain" });
        expect(Math.abs(inner?.height ?? Infinity)).toBeLessThan(1.21);
      }
      // Probe the same rear entrance leaf above and below its crosspiece.
      // Separate pane paths are required even though all share one draw.
      const leaf = sideId + ".door0.leaf0";
      expect(axisHit(runs, 0.985, -6.306, 0, side)?.part).toBe(leaf + ".lower.glass");
      expect(axisHit(runs, 1.7, -6.306, 0, side)?.part).toBe(leaf + ".pane.glass");
    }
  }
}, 30000);

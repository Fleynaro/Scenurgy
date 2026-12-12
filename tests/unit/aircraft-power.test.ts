import { expect, it } from "vitest";
import { Aircraft, Pen } from "@scenurgy/vehicles-pack/aircraft/mesh";
import { parameters } from "@scenurgy/vehicles-pack/aircraft/parameters";
import { assemble, types } from "@scenurgy/vehicles-pack/aircraft/power";

/** @param requested - A sparse gallery recipe.
 * @returns Independent power inventory using the production admission and
 * carrier datums. No other geometry is needed for the rotor bounds oracle. */
function drives(requested: unknown) {
  const a = new Aircraft(parameters(requested));
  assemble(a);
  return a;
}

/** @param a - Reusable physical inventory. @param level - Detail request.
 * @returns Geometry, rejecting an unexpected budget refusal. */
function render(a: Aircraft, level: number) {
  const batches = new Pen(level).render(a.parts);
  if (!batches) throw Error("Unrestricted render declined");
  return batches;
}

/** @param a - Plan to verify at all three representations.
 * Compare actual slot ranges with every admitted component and independently
 * scan the transfer buffers for ground penetration. A non-finite ordinate
 * also fails because the minimum propagates NaN. */
function checkLevels(a: Aircraft) {
  const ids = new Set(a.parts.map((p) => p.id));
  expect(ids.size).toBe(a.parts.length);
  for (const p of a.parts) {
    expect(types).toContain(p.type);
    if (p.id.includes(".")) expect(ids.has(p.id.slice(0, p.id.lastIndexOf(".")))).toBe(true);
  }
  let previous = Infinity,
    previousBytes = Infinity;
  for (const level of [0, 1, 2]) {
    const batches = render(a, level);
    const slots = new Set(batches.flatMap((b) => b.surfaces.map((s) => s.slot)));
    expect(slots).toEqual(
      new Set(
        a.parts
          .filter((p) => p.last >= level)
          .flatMap((p) => p.paints.map((role) => p.id + "." + role)),
      ),
    );
    let triangles = 0,
      bytes = 0,
      lowest = Infinity;
    for (const b of batches) {
      triangles += b.indices.length / 3;
      bytes += b.indices.byteLength + b.positions.byteLength + b.normals.byteLength;
      for (let i = 1; i < b.positions.length; i += 3)
        lowest = Math.min(lowest, Number(b.positions[i]));
    }
    expect(lowest).toBeGreaterThan(0);
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThan(previous);
    expect(bytes).toBeLessThan(previousBytes);
    previous = triangles;
    previousBytes = bytes;
  }
}

it("keeps lift and forward thrust independent and rejects fractional sectors", () => {
  expect(drives({ family: "glider", propulsion: "none" }).parts).toEqual([]);
  expect(() => drives({ propBlades: 3.2 })).toThrow();
  const tilt = drives({
    family: "tiltrotor",
    liftTilt: 53,
    liftCount: 2,
    liftDuct: true,
    liftDiameter: 4,
    propulsion: "none",
    width: 1.6,
    height: 1.9,
    length: 8,
    span: 10,
  });
  checkLevels(tilt);
  expect(tilt.parts.filter((p) => p.type === "Engine")).toHaveLength(0);
  expect(tilt.parts.filter((p) => p.type === "LiftRotor")).toHaveLength(2);
  // Measure the aperture in the transport precision, using a projection
  // perpendicular to each hinge axis. A filled disk fails at its centre.
  for (const level of [0, 1, 2])
    for (const b of render(tilt, level)) {
      for (const surface of b.surfaces) {
        if (!surface.slot.includes(".duct.") || surface.slot.includes(".strut")) continue;
        const rotor = tilt.joints.find(
          (j) => j.id === surface.slot.slice(0, surface.slot.indexOf(".duct.")) + ".rotor",
        );
        if (!rotor) throw Error("No independently addressable rotor");
        let bore = Infinity;
        for (let i = surface.firstIndex; i < surface.firstIndex + surface.indexCount; i++) {
          const k = 3 * Number(b.indices[i]),
            x = Number(b.positions[k]) - rotor.at[0],
            y = Number(b.positions[k + 1]) - rotor.at[1],
            z = Number(b.positions[k + 2]) - rotor.at[2];
          bore = Math.min(bore, Math.hypot(x, y * rotor.axis[2] - z * rotor.axis[1]));
        }
        expect(bore).toBeGreaterThan(tilt.p.liftDiameter / 2);
      }
    }
});

it("fits the actual counter-rotating swept envelopes between body and adjacent banks", () => {
  const a = drives({
    propulsion: "electric",
    engineMount: "wing",
    engineCount: 6,
    engineDiameter: 1,
    engineLength: 2,
    engineSpacing: 5,
    engineStation: 5,
    width: 2,
    span: 13,
    propDiameter: 5,
    propDuct: true,
    contraProp: true,
    propBlades: 3,
  });
  checkLevels(a);
  expect(a.parts.filter((p) => p.type === "Propeller")).toHaveLength(12);
  for (const level of [0, 1, 2]) {
    const batches = render(a, level);
    for (const sign of [-1, 1]) {
      // Each measured orbit must fit even at a moment when a blade
      // points exactly sideways, independent of the saved clock angle.
      let previous = a.p.width / 2;
      for (const e of a.parts.filter((p) => p.type === "Engine" && p.at[0] * sign > 0)) {
        let radius = 0;
        for (const b of batches)
          for (const s of b.surfaces) {
            if (!s.slot.startsWith(e.id + ".prop") && !s.slot.startsWith(e.id + ".duct")) continue;
            for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
              const j = 3 * Number(b.indices[i]);
              radius = Math.max(
                radius,
                Math.hypot(Number(b.positions[j]) - e.at[0], Number(b.positions[j + 1]) - e.at[1]),
              );
            }
          }
        const centre = sign * e.at[0];
        expect(radius).toBeGreaterThan(0);
        expect(centre - radius).toBeGreaterThan(previous);
        previous = centre + radius;
      }
      expect(previous).toBeLessThanOrEqual(a.p.span / 2);
    }
  }
});

it("preserves separate fan, exhaust and helicopter drive identities across tessellation", () => {
  const jet = drives({ engineCount: 3, nozzleChevrons: 13, fanBlades: 15, engineMount: "rear" });
  checkLevels(jet);
  expect(jet.parts.filter((p) => p.type === "FanBlade")).toHaveLength(45);
  // A central ray at the mouth has no obstructing disk before the spinner.
  // The inlet bore and lip must both remain in front of that actual hub.
  for (const level of [0, 1, 2]) {
    const batches = render(jet, level);
    let lip = -Infinity,
      spinner = -Infinity,
      bore = Infinity;
    const engine = jet.parts.find((p) => p.id === "enginecentre");
    if (!engine) throw Error("Missing centre engine");
    for (const b of batches)
      for (const s of b.surfaces) {
        if (!s.slot.startsWith(engine.id + ".")) continue;
        for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
          const j = 3 * Number(b.indices[i]),
            z = Number(b.positions[j + 2]);
          if (s.slot.includes(".lip.")) lip = Math.max(lip, z);
          if (s.slot.includes(".spinner.")) spinner = Math.max(spinner, z);
          if (s.slot.includes(".lip."))
            bore = Math.min(
              bore,
              Math.hypot(
                Number(b.positions[j]) - engine.at[0],
                Number(b.positions[j + 1]) - engine.at[1],
              ),
            );
        }
      }
    expect(Number.isFinite(spinner)).toBe(true);
    expect(lip).toBeGreaterThan(spinner);
    expect(bore).toBeCloseTo((jet.p.engineDiameter * jet.p.inletRatio) / 200, 4);
  }
  for (const rotorLayout of ["coaxial", "tandem"]) {
    const a = drives({
      family: "rotorcraft",
      propulsion: "piston",
      engineMount: "pusher",
      width: 2,
      height: 2.1,
      length: 12,
      bodyShape: "boom",
      rotorLayout,
      tailRotor: "fenestron",
      rotorTilt: 12,
      rotorCone: -4,
      tailBlades: 11,
    });
    checkLevels(a);
    expect(a.parts.filter((p) => p.type === "MainRotor")).toHaveLength(2);
    expect(a.parts.filter((p) => p.type === "RotorMast")).toHaveLength(
      rotorLayout === "tandem" ? 2 : 1,
    );
    expect(a.parts.filter((p) => p.type === "TailRotor")).toHaveLength(1);
  }
});

it("joins the motor pivots and open tail bearings to the rendered carriers", () => {
  for (const p of [
    {
      family: "rotorcraft",
      propulsion: "none",
      bodyShape: "boom",
      tailSide: "left",
      tailRotorHeight: 0,
    },
    { family: "tiltrotor", propulsion: "none", liftCount: 5, liftTilt: 90, liftDuct: true },
    {
      family: "multirotor",
      propulsion: "none",
      liftCount: 9,
      liftLayout: "tandem",
      armReach: 1.2,
      liftDiameter: 4,
    },
  ]) {
    const a = drives(p);
    // Rod end caps include an actual vertex at the joint centre. Inspect
    // the parent range only, so a disconnected child cannot verify itself.
    const pins = a.joints.filter((j) => j.id.endsWith(".motor") || j.id === "tailDrive.rotor");
    expect(pins.length).toBe(p.liftCount ?? 1);
    for (const level of [0, 1, 2]) {
      const batches = render(a, level);
      for (const pin of pins) {
        const owner = pin.id.slice(0, pin.id.lastIndexOf("."));
        let d = Infinity;
        for (const b of batches)
          for (const s of b.surfaces) {
            if (s.slot.slice(0, s.slot.lastIndexOf(".")) !== owner) continue;
            for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
              const k = 3 * Number(b.indices[i]);
              d = Math.min(
                d,
                Math.hypot(
                  Number(b.positions[k]) - pin.at[0],
                  Number(b.positions[k + 1]) - pin.at[1],
                  Number(b.positions[k + 2]) - pin.at[2],
                ),
              );
            }
          }
        // Float32 stores about seven decimal digits over this 38 m drawing.
        expect(d).toBeLessThan(0.00001);
      }
    }
  }
});

import { expect, it } from "vitest";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { buildTempleLift, templeLiftCard } from "@scenurgy/star-wars-pack/levels/jedi-temple/lift";
import { templeAssemblyCard } from "@scenurgy/star-wars-pack/levels/jedi-temple/assembly";

const defaultLift = templeLiftCard.presets[0]?.values ?? {};
const defaultTemple = templeAssemblyCard.presets[0]?.values ?? {};

it.each([0, 1, 2] as const)(
  "moves only the closed Council car in both directions at LOD %i",
  async (lod) => {
    const car = await templeLiftCard.build({ ...defaultLift, lod, rise: 12.5, landing: 2 });
    const manifest = car.mechanisms;
    const control = manifest?.controls[0];
    if (!control || !manifest) throw Error("Missing closed-door travel");
    const pose = createMechanismState(manifest);
    expect(control.initial).toBe(1);
    expect(control.stops?.map(({ id }) => id)).toEqual(["lower", "upper"]);
    expect(control.outputs.some(({ part }) => part === "hall.cabin.floor")).toBe(true);
    expect(control.outputs.every(({ part }) => part.startsWith("hall.cabin."))).toBe(true);
    pose.setTarget(control, 0, 0);
    expect(pose.poses(125).every(({ translation }) => translation[1] === -12.5)).toBe(true);
    pose.setTarget(control, 1, 125);
    expect(pose.poses(250).every(({ translation }) => translation[1] === 0)).toBe(true);
    const open = await templeLiftCard.build({ ...defaultLift, lod, openParked: true });
    expect(open.mechanisms).toBeUndefined();
    const historical = await buildTempleLift(lod);
    expect(historical.transfer.mode).toBe("static");
    expect(historical.mechanisms).toBeUndefined();
  },
  15000,
);

it("composes the lift as a separately addressed occurrence", async () => {
  const temple = await templeAssemblyCard.build({ ...defaultTemple, lod: 2 });
  const control = temple.mechanisms?.controls.find(({ id }) => id === "travel");
  if (!control) throw Error("Missing mounted lift");
  expect(control.path).toEqual(["council-lift"]);
  expect(control.outputs.some(({ part }) => part === "council-lift.hall.cabin.floor")).toBe(true);
  expect(control.outputs.every(({ part }) => part.startsWith("council-lift.hall.cabin."))).toBe(
    true,
  );
}, 30000);

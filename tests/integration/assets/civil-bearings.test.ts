import { expect, it } from "vitest";
import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import { mechanismAddressKey, validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { compileDirectMechanismRig } from "@scenurgy/asset-runtime/mechanisms";
import { compileVehicleDrive } from "@scenurgy/vehicles-pack/motion";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

const card = gallery.find(({ id }) => id === "civil-aircraft");
if (!card) throw Error("Missing civil showroom");
const aircraft = card,
  presets = card.presets;
async function airframe(
  name: string,
  lod: string,
  extra: Record<string, string | number | boolean> = {},
) {
  const preset = presets.find((p) => p.name.startsWith(name));
  if (!preset) throw Error("Missing preset " + name);
  return bindMechanisms(await aircraft.build({ ...preset.values, lod, ...extra }));
}
function vertex(model: GalleryModel, owner: string) {
  for (const mesh of model.meshes) {
    const first =
      mesh.surfaces?.find((range) => range.part === owner)?.firstIndex ??
      (mesh.part === owner ? 0 : undefined);
    if (first === undefined) continue;
    const off = (mesh.indices[first] ?? NaN) * 3;
    return [
      mesh.positions[off] ?? NaN,
      mesh.positions[off + 1] ?? NaN,
      mesh.positions[off + 2] ?? NaN,
    ] as const;
  }
  throw Error("Missing blade vertex " + owner);
}
it.each(["near", "mid", "far"])(
  "turns actual contra blades on opposing shafts; spats stay fixed (%s)",
  async (lod) => {
    const model = await airframe("Swift", lod, {
      contraProp: true,
      wheelSpats: true,
      noseSize: 75,
    });
    const manifest = model.mechanisms;
    validateMechanismManifest(manifest);
    const spindle = manifest.controls.find((c) => c.id === "turn");
    if (!spindle) throw Error("Missing spindle");
    expect(spindle.outputs.every((op) => op.part.includes(".prop"))).toBe(true);
    const drive = compileVehicleDrive(manifest);
    const roll = drive.sample({ distanceMetres: 0.36 });
    expect(roll.size).toBe(2);
    expect(new Set(roll.values()).size).toBe(2);
    const tyres = manifest.controls.filter((c) => c.id === "roll").flatMap((c) => c.outputs);
    expect(tyres.length).toBeGreaterThan(3);
    expect(tyres.some((op) => op.part.endsWith(".spat"))).toBe(false);
    const rig = compileDirectMechanismRig(manifest);
    for (const hand of [0, 1]) {
      const tip = spindle.outputs.find((op) =>
        op.part.endsWith(".prop" + String(hand) + ".blade0"),
      );
      if (tip?.kind !== "hinge") throw Error("Missing propeller blade");
      const [x, y, z] = vertex(model, tip.part),
        [cx, cy] = tip.pivot;
      expect(Math.hypot(x - cx, y - cy)).toBeGreaterThan(0.01);
      for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
        const pose = rig
          .sample(new Map([...roll, [mechanismAddressKey(spindle), phase] as const]))
          .find((p) => p.part === tip.part);
        if (!pose) throw Error("Missing pose");
        const point = applyPose([x, y, z], { position: pose.translation, rotation: pose.rotation });
        const a = phase * Math.PI * 2 * (hand ? -1 : 1);
        expect(point[0]).toBeCloseTo(cx + Math.cos(a) * (x - cx) - Math.sin(a) * (y - cy), 6);
        expect(point[1]).toBeCloseTo(cy + Math.sin(a) * (x - cx) + Math.cos(a) * (y - cy), 6);
        expect(point[2]).toBeCloseTo(z, 6);
      }
    }
  },
);
it.each(["near", "mid", "far"])("binds only actual rotor and fan stock (%s)", async (lod) => {
  const twin = await airframe("Clover", lod, { rotorTilt: 4 });
  const bank = twin.mechanisms?.controls.find((c) => c.id === "turn");
  if (!bank) throw Error("Missing rotor");
  expect(
    bank.outputs.every(
      (op) => op.part.startsWith("mast.rotor") || op.part.startsWith("mast.upper"),
    ),
  ).toBe(true);
  expect(new Set(bank.outputs.map((op) => op.kind === "hinge" && op.radians))).toEqual(
    new Set([2 * Math.PI, -2 * Math.PI]),
  );
  expect(bank.outputs.some((op) => op.kind === "hinge" && Math.abs(op.axis[2]) > 0.05)).toBe(true);
  const rescue = await airframe("Reef", lod);
  expect(rescue.mechanisms?.controls.filter((c) => c.id === "turn")).toHaveLength(2);
  const jet = await airframe("Meridian", lod, { extension: 32 });
  const controls = jet.mechanisms?.controls ?? [];
  expect(controls.some((c) => c.id === "roll")).toBe(false);
  expect(controls.filter((c) => c.id === "turn")).toHaveLength(lod === "far" ? 0 : 2);
  expect(
    controls.some(
      (c) => c.label.startsWith("Fan") && c.outputs.some((op) => !op.part.includes(".fan")),
    ),
  ).toBe(false);
});

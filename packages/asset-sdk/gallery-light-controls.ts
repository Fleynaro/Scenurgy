import type { GalleryModel } from "./gallery";
import { isMechanismAddress, mechanismAddressKey, type MechanismAddress } from "./mechanisms";

/** Presentation capability, never part of the signed World mechanism schema.
 * One light owns a bounded practical with a stable ID and one real lens. */
export interface GalleryLightControl extends MechanismAddress {
  readonly kind: "light";
  readonly label: string;
  readonly initial: 0 | 1;
  readonly durationTicks: number;
  readonly light: string;
  readonly lens: string;
  readonly ratedEmission: number;
}

export const lightStops = [
  { id: "off", label: "Off", value: 0 },
  { id: "on", label: "On", value: 1 },
] as const;

/** Strict worker boundary. Material names and emissive pigments alone never
 * establish a point-light owner. A dimming binding may not simultaneously
 * move the lens until the light has an authored spatial-follow contract. */
export function validateGalleryLightControls(model: GalleryModel, owners: ReadonlySet<string>) {
  const controls = model.lightControls;
  if (controls === undefined) return;
  const points = model.stage?.lights;
  if (
    !Array.isArray(controls) ||
    controls.length > 2 ||
    !Array.isArray(points) ||
    points.length > 2
  )
    throw Error("Invalid practical light controls");
  const lights = new Set<string>();
  for (const light of points) {
    if (!light || typeof light !== "object") throw Error("Invalid practical light");
    if (light.id === undefined) continue;
    if (!isMechanismAddress({ id: light.id }) || lights.has(light.id))
      throw Error("Duplicate or invalid practical light ID");
    if (
      !Array.isArray(light.at) ||
      light.at.length !== 3 ||
      [0, 1, 2].some((i) => !Number.isFinite(light.at[i]) || Math.abs(Number(light.at[i])) > 1e9) ||
      !Number.isInteger(light.color) ||
      light.color <= 0 ||
      light.color > 0xffffff ||
      !Number.isFinite(light.range) ||
      light.range <= 0 ||
      light.range > 1e6 ||
      !Number.isFinite(light.intensity) ||
      light.intensity <= 0 ||
      light.intensity > 1e6
    )
      throw Error("Invalid rated practical light");
    lights.add(light.id);
  }
  const addresses = new Set(model.mechanisms?.controls.map(mechanismAddressKey));
  const moved = new Set(model.mechanisms?.controls.flatMap((c) => c.outputs.map((v) => v.part)));
  const lenses = new Set<string>();
  const bound = new Set<string>();
  for (const c of controls as readonly GalleryLightControl[]) {
    if (
      !c ||
      c.kind !== "light" ||
      "outputs" in c ||
      "stops" in c ||
      !isMechanismAddress(c) ||
      typeof c.label !== "string" ||
      !c.label.trim() ||
      c.label.length > 100 ||
      (c.initial !== 0 && c.initial !== 1) ||
      !Number.isSafeInteger(c.durationTicks) ||
      c.durationTicks < 1 ||
      c.durationTicks > 600 ||
      !lights.has(c.light) ||
      typeof c.lens !== "string" ||
      !c.lens.trim() ||
      c.lens.length > 512 ||
      !owners.has(c.lens) ||
      moved.has(c.lens) ||
      !Number.isFinite(c.ratedEmission) ||
      c.ratedEmission <= 0 ||
      c.ratedEmission > 8 ||
      lenses.has(c.lens) ||
      bound.has(c.light) ||
      addresses.has(mechanismAddressKey(c))
    )
      throw Error("Unbound practical light control");
    bound.add(c.light);
    lenses.add(c.lens);
    addresses.add(mechanismAddressKey(c));
  }
}

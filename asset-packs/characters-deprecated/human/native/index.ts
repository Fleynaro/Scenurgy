import { linkAssetProvider, type InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { HumanBuilder, decodeHuman } from "../builder";
import { fields, parameters, operation, type Human } from "../parameters";
import { decodeSpecies, SpeciesBuilder } from "../../species/builder";
import { resolveSpecies, speciesOperation, type Species } from "../../species/parameters";
import { nativeFields, nativeInput } from "./mix";
import { nativeDraft } from "./surface";
import { drape } from "./fashion";

import { atlas, read } from "./atlas";
import { Sculpt } from "./sculpt";
import { Portrait } from "./portrait";
import { skin } from "./rig";

export { atlas, Sculpt };
export { drape };

/** @param pin - Independent comparison digest. @returns A Species worker
 * that uses the identical ancestry resolver, with a direct cage as its draw. */
export function linkNativeSpecies(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: speciesOperation,
    params: nativeInput,
    prepared: decodeSpecies,
    create: () => new SpeciesBuilder(pin.digest, false, true, nativeDraft),
  });
}

/** Gallery-only Studio edition. Keep the ordinary Human's validation,
 * sealed construction, transfer limits and native animation library, but
 * replace the skin itself. Never change replay for an installed World pin. */
export class NativeHumanBuilder extends HumanBuilder {
  /** @param p - Validated editor controls. @returns The original controls;
   * the Studio cage already applies its own body proportions during binding. */
  protected override poseParameters(p: Human): Human {
    return p;
  }

  protected override layout(p: Human) {
    return nativeDraft(p);
  }
}

/** @param pin - Distinct isolated edition, not a World-installed pin.
 * @returns Pack-local, validated provider for the Models Human card. */
export function linkNative(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: operation,
    params: parameters,
    prepared: decodeHuman,
    create: () => new NativeHumanBuilder(pin.digest),
  });
}

/** Optional authoring query, not a frame callback. Compare the actual
 * equations at opposite slider endpoints with the rest of the current
 * draft held fixed. This avoids keeping an approximate second roster of
 * sliders per region (a shared corner can belong to several masks).
 * @param input - Human controls, e.g. { femininity: 1, asymmetry: 0 }.
 * @returns A lookup by source ID with rest data in mm, posed-space input in
 * metres, geometric slider travel, joint weights and facial action vectors. */
export function inspectNative(input: Partial<Species> = {}) {
  const p = nativeInput(input),
    shape = new Sculpt(resolveSpecies(p)),
    face = new Portrait(shape);
  const weights = skin(shape);
  const ranges = [...fields, ...nativeFields].flatMap((field) => {
    if (field.kind !== "range" || field.display === "color") return [];
    return [
      {
        key: field.key,
        lo: new Sculpt(resolveSpecies({ ...p, [field.key]: field.min })),
        hi: new Sculpt(resolveSpecies({ ...p, [field.key]: field.max })),
      },
    ];
  });
  return (id: number) => {
    const vertex = read(atlas().bindings, id);
    const sliders = ranges.flatMap(({ key, lo, hi }) => {
      const start = lo.position(vertex);
      const delta = hi.position(vertex).map((x, k) => x - read(start, k));
      return Math.hypot(...delta) > 1e-10 ? [{ key, delta }] : [];
    });
    return {
      vertex,
      position: shape.position(vertex),
      dressed: drape(shape, vertex),
      sliders,
      weights: read(weights, id),
      expressions: face.actions(vertex),
    };
  };
}

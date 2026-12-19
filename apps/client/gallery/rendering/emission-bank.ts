import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { emissionRating, type GalleryMesh, type GalleryEmissionControl } from "@scenurgy/asset-sdk";
import { ownerOf } from "../interactions/player";

/** One retained material may serve many lenses on this same circuit. Keep
 * immutable linear RGB so reversing a fade never multiplies the last frame
 * (in particular, a zero level never erases the source colour). */
interface Swatch {
  readonly base: Color3;
  readonly emission: number;
  readonly material: PBRMaterial;
  readonly outlet?: number;
}

/** Scene-local, bounded dimmer state. No dynamic light, no texture writes,
 * no per-frame traversal of the scene or material recompile. */
export class EmissionBank {
  private readonly byOwner = new Map<string, GalleryEmissionControl>();
  private readonly ids = new Map<GalleryEmissionControl, number>();
  private readonly swatches = new Map<GalleryEmissionControl, Swatch[]>();
  private readonly level = new Map<GalleryEmissionControl, number>();
  install(controls: readonly GalleryEmissionControl[] = []) {
    for (const [index, c] of controls.entries()) {
      for (const owner of c.parts) this.byOwner.set(owner, c);
      this.ids.set(c, index);
    }
  }
  /** Materials on different circuits must not alias even with equal colours. */
  forMesh(source: GalleryMesh) {
    const c = this.byOwner.get(ownerOf(source));
    return c && emissionRating(c, source, source.surfaces?.[0]?.slot) ? c : undefined;
  }
  key(c: GalleryEmissionControl | undefined, mesh: GalleryMesh) {
    if (!c) return;
    const rating = emissionRating(c, mesh, mesh.surfaces?.[0]?.slot);
    return JSON.stringify([this.ids.get(c), rating?.rgb, rating?.emission]);
  }
  attach(c: GalleryEmissionControl, mesh: GalleryMesh, material: PBRMaterial, outlet?: number) {
    const rating = emissionRating(c, mesh, mesh.surfaces?.[0]?.slot);
    if (!rating) throw Error("Missing luminous stock");
    const rgb = rating.rgb;
    const hot =
      rgb === undefined
        ? Color3.FromArray(mesh.color)
        : Color3.FromInts(rgb >> 16, (rgb >> 8) & 255, rgb & 255);
    const swatch = { base: hot.toLinearSpace(), emission: rating.emission, material,
      ...(outlet !== undefined && { outlet }) };
    const list = this.swatches.get(c) ?? [];
    list.push(swatch);
    this.swatches.set(c, list);
    this.apply(c, swatch, this.level.get(c) ?? c.initial);
  }
  private apply(c: GalleryEmissionControl, { base, emission, material }: Swatch, value: number) {
    const cold = c.coldReflectance ?? 1;
    base.scaleToRef(cold + (1 - cold) * value, material.albedoColor);
    base.scaleToRef(value * emission, material.emissiveColor);
  }
  set(c: GalleryEmissionControl, value: number, failed = 0) {
    this.level.set(c, value);
    // Failure is specific to the installed optical opening, not every lens
    // sharing this editor circuit. Published controls keep their ordinary gain.
    for (const swatch of this.swatches.get(c) ?? [])
      this.apply(c, swatch, swatch.outlet !== undefined && (failed & (1 << swatch.outlet)) ? 0 : value);
  }
  clear() {
    this.level.clear();
    this.swatches.clear();
    this.ids.clear();
    this.byOwner.clear();
  }
}

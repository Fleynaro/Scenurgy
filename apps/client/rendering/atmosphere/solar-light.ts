import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";

/** Unparented, scene-owned solar light. The visible illumination advances every
 * frame. The camera that reads the cached depth texture must use exactly the
 * orientation and aperture used to write it, not this frame's live vector. */
export class SolarLight extends DirectionalLight {
  private axis?: Vector3;
  private centre?: Vector3;
  private extent = 0;
  private elapsed = 0;

  /** @param face - Native light interface; a directional source has a single face.
   * @returns The depth map's last capture axis, or normal uncached behaviour. */
  public override getShadowDirection(face?: number): Vector3 {
    return this.axis ?? super.getShadowDirection(face);
  }

  /** @param box - Displayed (not preparing) aperture, relative to the render origin.
   * @param seconds - Active frame duration, or omitted for a synchronous edit.
   * A stationary aperture changes at roughly 0.1° (squared chord ≈ 3e−6)
   * and at most eight times per active second. A one-minute day otherwise
   * requests a new depth pass almost every frame. Edits and a changed survey
   * position must be reflected in the very next draw, even when time is frozen. */
  public project(box: { readonly center: Vector3; readonly span: number }, seconds?: number): void {
    const { center, span } = box;
    this.elapsed += seconds ?? 0;
    if (this.axis && this.centre?.equals(center) && this.extent === span) {
      const change = Vector3.DistanceSquared(this.axis, this.direction);
      if (!change || (seconds !== undefined && (this.elapsed < 1 / 8 || change <= 0.000003)))
        return;
    }
    this.elapsed = 0;
    this.extent = span;
    (this.centre ??= Vector3.Zero()).copyFrom(center);
    (this.axis ??= Vector3.Zero()).copyFrom(this.direction);
    // The site's depth interval is [0.4, 3.6] spans. At 1.9 spans from
    // the centre this leaves room for the near and far corners at any angle.
    this.axis.scaleToRef(-1.9 * span, this.position);
    this.position.addInPlace(center);
    this.getShadowGenerator()?.getShadowMap()?.resetRefreshCounter();
  }
}

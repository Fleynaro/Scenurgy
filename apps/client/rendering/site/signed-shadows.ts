import type { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { SiteBatch, SitePoint } from "@scenurgy/settlement-pack";
import type { ResidentFootprint } from "../atmosphere/horizon";

type Draw = Pick<SiteBatch, "material" | "parts">;

/** @param batch - One immutable, validated material page.
 * @returns Whether this draw can be omitted from the depth pass alone.
 * Wide-window PCF can compare the neighbouring texel of a thin bank or
 * road with the surface itself. Keep such sheets as receivers, avoiding
 * striped acne without a bias large enough to erase the shadow of a post.
 * An owned surface, mixed stock or unknown part still casts as a whole. */
function sheet(batch: Draw): boolean {
  if (!batch.parts.length || (batch.material !== "earth" && batch.material !== "stone"))
    return false;
  return batch.parts.every(
    ({ owner, part }) =>
      owner === null &&
      (part === "path" ||
        (batch.material === "earth" &&
          (part === "bank" ||
            part === "ground" ||
            part === "wheel-track" ||
            part === "geologic-section"))),
  );
}

/** Mutable framing shared with the solar projection, never a World extent. */
interface Aperture {
  readonly center: Vector3;
  span: number;
}

/** @param sun - Native sun. @param shadows - Its existing cached map.
 * @param volume - Render-local bounds consumed by the daylight lease.
 * @param size - X/Y/Z metres of the complete displayed field.
 * Keep the original survey's depth settings in both frames. The box diagonal
 * fits any sun angle, with a 13% pad to soften the filter at the outer edge. */
export function sizeShadows(
  sun: DirectionalLight,
  shadows: ShadowGenerator,
  volume: Aperture,
  size: SitePoint,
): void {
  const span = Math.max(...size);
  volume.span = span;
  sun.shadowMinZ = span * 0.4;
  sun.shadowMaxZ = span * 3.6;
  sun.shadowFrustumSize = Math.hypot(...size) * 1.13;
  // Compensate the larger depth footprint of a wide aperture in metres,
  // without changing the native map precision, resolution or PCF profile.
  shadows.normalBias = Math.max(0.002, span * 0.00024);
}

/** @param scene - Owner of all live meshes and the borrowed solar map.
 * @param sun - Unparented scene-local sun. @param shadows - Existing cached generator.
 * @param volume - Mutable frame; the original survey target is a separate vector.
 * @param size - Original surveyed volume, for restoration.
 * @param batches - Current display owners, including disabled staging pages.
 * @returns A handoff marker. Omit the footprint when leaving signed flight.
 *
 * At publication the incoming meshes have not all moved yet and retiring
 * leases may still be enabled. Defer the one scan until the next render,
 * before Babylon gathers shadow targets. An aborted preparation must leave
 * the last verified map alone. No asynchronous task survives scene disposal. */
export function signedShadows(
  scene: Scene,
  sun: DirectionalLight,
  shadows: ShadowGenerator,
  volume: Aperture,
  size: SitePoint,
  batches: ReadonlyMap<AbstractMesh, Draw>,
): (bounds?: ResidentFootprint) => void {
  const map = shadows.getShadowMap();
  const original = scene.shadowsEnabled;
  if (!map || !original)
    return () => {
      // This scene started without a usable map. Leave it in that mode.
    };
  // Part runs belong to the immutable page; examine each page at most
  // once across repeated origin shifts and allow retired leases to die.
  const sheets = new WeakMap<Draw, boolean>();
  const survey = map.renderList;
  const centre = volume.center.clone();
  // The compact tier admits up to six material pages per signed block plus
  // ten retained pages. Give larger maps additional room for richer stock.
  // Never draw a partial set on overflow: that would make shadows depend on
  // page or worker completion order. The base lighting always stays visible.
  const compact = shadows.mapSize <= 1024;
  const pages = compact ? 160 : 240;
  const triangles = compact ? 131072 : 262144;
  const off = () => {
    scene.shadowsEnabled = false;
    map.renderList = [];
  };
  let pending: ResidentFootprint | null | undefined;
  scene.onBeforeRenderObservable.add(() => {
    if (pending === undefined) return;
    const footprint = pending;
    pending = undefined;
    if (!footprint) {
      volume.center.copyFrom(centre);
      sizeShadows(sun, shadows, volume, size);
      map.renderList = survey;
    } else {
      const { x, z, halfWidth: w, halfDepth: d } = footprint;
      const casters: AbstractMesh[] = [];
      let low = Infinity,
        high = -Infinity,
        count = 0;
      for (const [mesh, batch] of batches) {
        if (
          mesh.isDisposed() ||
          !mesh.isEnabled() ||
          !mesh.isVisible ||
          !mesh.visibility ||
          batch.material === "glass" ||
          batch.material === "water"
        )
          continue;
        // Each display lease has already frozen its rebased transform. Do
        // not visit vertices or confuse local and logical window coordinates.
        const { minimumWorld: a, maximumWorld: b } = mesh.getBoundingInfo().boundingBox;
        if (b.x < x - w || a.x > x + w || b.z < z - d || a.z > z + d) continue;
        // Receivers count toward the measured vertical depth interval too.
        low = Math.min(low, a.y);
        high = Math.max(high, b.y);
        let receiver = sheets.get(batch);
        if (receiver === undefined) {
          receiver = sheet(batch);
          sheets.set(batch, receiver);
        }
        if (receiver) continue;
        count += mesh.getTotalIndices() / 3;
        if (casters.length >= pages || count > triangles) {
          off();
          return;
        }
        casters.push(mesh);
      }
      if (!casters.length || !Number.isFinite(low + high)) {
        off();
        return;
      }
      volume.center.set(x, (high + low) / 2, z);
      sizeShadows(sun, shadows, volume, [2 * w, Math.max(0.01, high - low), 2 * d]);
      map.renderList = casters;
    }
    scene.shadowsEnabled = original;
    // Equal local apertures do not imply equal inhabitants. Even a paused
    // sun needs one capture when crossing into the next signed neighbourhood.
    map.resetRefreshCounter();
  });
  return (bounds) => {
    pending = bounds ?? null;
  };
}

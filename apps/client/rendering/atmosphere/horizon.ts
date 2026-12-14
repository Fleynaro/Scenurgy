import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";

/** The already installed rectangle in the camera's rebased coordinate system.
 * Half extents include the outer ring, not the pending request or guard band. */
export interface ResidentFootprint {
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
  /** Optional static-survey protection. Never applied to a signed lease. */
  readonly guard?: {
    /** Metres of unmasked inspection around the eye. */
    readonly radius: number;
    /** Horizontal viewing weight, from no survey rim to complete attenuation. */
    readonly strength: number;
    /** Ratio of this half-width to the original shadow-catcher half-width. */
    readonly backdrop: number;
  };
}

/**
 * Fade the outer ring of a finite display window. Babylon distance fog measures the
 * slant range to a fragment: on a high camera it can erase a valley floor but leave
 * the tips of its trees suspended in mid-air. This separate blend is independent
 * of height. Ordinary atmospheric extinction can then operate on the true ray.
 */
export class WindowHorizon extends MaterialPluginBase {
  /** @param material - A viewport-owned PBR surface, including thin instances.
   * @param current - Render-local rectangle, absent for an ordinary survey.
   * The same material can precede asynchronous installation of a new lease.
   * No signed absolute coordinates reach the GPU. */
  constructor(
    material: PBRMaterial,
    private readonly current: () => ResidentFootprint | undefined,
  ) {
    // Do not let a cached plain PBR effect bypass the window's uniforms.
    super(material, "ScenurgyWindowHorizon", 182, { SCEN_WINDOW_HORIZON: true }, true, true);
  }

  /** @returns Shared footprint and optional visual guard, never per-owner data. */
  public override getUniforms() {
    return {
      ubo: [
        { name: "scWindow", size: 4, type: "vec4" },
        { name: "scGuard", size: 3, type: "vec3" },
      ],
      fragment: "uniform vec4 scWindow; uniform vec3 scGuard;",
    };
  }

  /** @param buffer - Current material buffer. Zero means that only ordinary weather applies. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    const bounds = this.current();
    const guard = bounds?.guard;
    if (guard) buffer.updateFloat3("scGuard", 1 / guard.radius, guard.strength, guard.backdrop);
    else buffer.updateFloat3("scGuard", 0, 0, 0);
    if (!bounds) {
      buffer.updateFloat4("scWindow", 0, 0, 0, 0);
      return;
    }
    buffer.updateFloat4("scWindow", bounds.x, bounds.z, 1 / bounds.halfWidth, 1 / bounds.halfDepth);
  }

  /** @param stage - Babylon shader stage.
   * @returns Linear-light optical coverage before native PBR fog and tone mapping.
   * The rounded corners avoid a sharp diagonal in the middle of the fog bank.
   * Reach full coverage slightly inside the boundary, including at grazing angles. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        #ifdef FOG
          vec2 scOffset = abs(vPositionW.xz - scWindow.xy) * scWindow.zw;
          float scEdge = max(max(scOffset.x,scOffset.y), 0.82*length(scOffset));
          float scBlend = smoothstep(0.69,0.975,scEdge);
          if (scGuard.x > 0.0) {
            // Only a finite free-flight survey uses this branch. Preserve the
            // complete near field and feather to full range over one more
            // radius. Squared horizontal distance keeps crowns and roots in
            // step and costs no per-fragment ray normalisation.
            vec2 scLocal = (vPositionW.xz - vEyePosition.xz) * scGuard.x;
            float scDistant = smoothstep(1.0,4.0,dot(scLocal,scLocal));
            float scRim = max(max(scOffset.x,scOffset.y),0.76*length(scOffset));
            float scAerial = smoothstep(0.78,0.995,scRim) * scDistant * scGuard.y;
            // Retain the old distant shadow-catcher fade even as the eye
            // turns away and survey protection drops back to zero.
            scBlend = max(scAerial,smoothstep(0.69,0.975,scEdge*scGuard.z));
          }
          finalColor.rgb = mix(finalColor.rgb,vFogColor,scBlend);
        #endif
      `,
    };
  }
}

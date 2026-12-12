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
    super(material, "ScenurgyWindowHorizon", 182, {}, true, true);
  }

  /** @returns One vec4 shared by every surface in the same footprint. */
  public override getUniforms() {
    return {
      ubo: [{ name: "scWindow", size: 4, type: "vec4" }],
      fragment: "uniform vec4 scWindow;",
    };
  }

  /** @param buffer - Current material buffer. Zero means that only ordinary weather applies. */
  public override bindForSubMesh(buffer: UniformBuffer): void {
    const bounds = this.current();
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
          finalColor.rgb = mix(finalColor.rgb,vFogColor,scBlend);
        #endif
      `,
    };
  }
}

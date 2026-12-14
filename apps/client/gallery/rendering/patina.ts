import type { GalleryMesh, GalleryStock } from "@scenurgy/asset-sdk";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";

/** Object-space weathering for painted panels. A single dominant-axis projection
 * keeps the same metre scale on walls and sloping decks. The material has no
 * external image dependency. A derivative fade removes subpixel streaks when
 * zooming out, without generating a mesh for every flake or fastener.
 */
export class PanelPatina extends MaterialPluginBase {
  /** @param material - Scene-owned PBR finish. @param amount - Linear wear factor from the pack.
   * @param scale - Positive surface frequency relative to the original panel spacing. */
  public constructor(
    material: PBRMaterial,
    private readonly amount: number,
    private readonly scale = 1,
  ) {
    // A following surface plugin can replace Babylon's implicit class
    // define. The wear UBO must not leak into the clean material program.
    super(material, "PanelPatina", 190, { SCENURGY_PANEL_PATINA: true }, true, true);
  }
  /** @returns Wear strength and spatial frequency on the PBR material, shared by all its draw batches. */
  public override getUniforms() {
    return {
      ubo: [{ name: "panelWear", size: 2, type: "vec2" }],
      fragment: "uniform vec2 panelWear;",
    };
  }
  /** @param shader - PBR material buffer. */
  public override bindForSubMesh(shader: UniformBuffer): void {
    shader.updateFloat2(
      "panelWear",
      this.amount,
      Number.isFinite(this.scale) && this.scale > 0 ? this.scale : 1,
    );
  }
  /** @param stage - Selected shader stage. @returns Albedo-only modification before lighting. */
  public override getCustomCode(stage: string): Record<string, string> | null {
    const vary = "varying vec2 patinaPoint;";
    if (stage === "vertex")
      return {
        CUSTOM_VERTEX_DEFINITIONS: vary,
        CUSTOM_VERTEX_UPDATE_POSITION: `
   vec3 planeAxis=abs(normal);
   patinaPoint=planeAxis.y >= max(planeAxis.x,planeAxis.z) ? positionUpdated.xz :
     (planeAxis.x > planeAxis.z ? positionUpdated.zy : positionUpdated.xy);`,
      };
    if (stage !== "fragment") return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:
        vary +
        `
   float plateNoise(vec2 address) {
    vec3 h = fract(address.xyx * vec3(.1031,.1030,.0973));
    h += dot(h,h.yzx + 33.33);
    return fract((h.x+h.y)*h.z);
   }`,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
    vec2 uvPanel=patinaPoint*panelWear.y+vec2(3.8,6.9);
    vec2 footprint=fwidth(uvPanel);
    float pixel=max(0.02,max(footprint.x,footprint.y));
    vec2 course=uvPanel/vec2(14.,18.);
    course.y+=floor(course.x)*0.373;
    vec2 block=floor(course);
    vec2 local=fract(course);
    float tint=plateNoise(block);
    vec2 edgeDist=min(local,1.-local)*vec2(14.,18.);
    float edge=min(edgeDist.x,edgeDist.y);
    float flake=plateNoise(floor(uvPanel*1.83));
    float stain=plateNoise(floor(uvPanel*vec2(.73,.157)));
    float wearMask=(1.-smoothstep(.24,1.65,edge))*(.08+.27*stain)
     +(.12*stain+.18*flake-.119)
     +.20*(1.-smoothstep(0.,.35,edge))+.08*tint;
    float farFade=1.-smoothstep(.6,4.,pixel);
    surfaceAlbedo.rgb*=1.-panelWear.x*(.06+farFade*wearMask);
   `,
    };
  }
}

/** @param material - Scene-owned PBR material.
 * @param mesh - Original artist input; an explicit weathering frequency
 * keeps the existing panel-scale pattern independent of the microfinish.
 * @param stock - Effective physical surface, not a hint hidden by a UV map.
 * @returns The remaining stock wear. One signal has one consumer: a worn
 * finish without explicit frequency retains its own material response;
 * authored panel patina is never multiplied into the fine grain a second time. */
export function bindWeathering(
  material: PBRMaterial,
  mesh: GalleryMesh,
  stock: GalleryStock | undefined,
) {
  const amount = mesh.weathering;
  if (!amount || (stock && mesh.weatheringScale === undefined)) return amount;
  new PanelPatina(material, Math.min(1, amount), mesh.weatheringScale);
  return undefined;
}

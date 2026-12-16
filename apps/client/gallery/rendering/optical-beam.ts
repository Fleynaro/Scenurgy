import type { GalleryOpticalBeam } from "@scenurgy/asset-sdk";
import { Camera } from "@babylonjs/core/Cameras/camera";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Constants } from "@babylonjs/core/Engines/constants";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import { Material } from "@babylonjs/core/Materials/material";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { Scene } from "@babylonjs/core/scene";
import { beamCurve } from "./beam-profile";

/** An optical filament from camera-ray distance, never from normals. The
 * convex stock only bounds raster work. No post effect, textures or lights. */
export class OpticalBeam extends MaterialPluginBase {
  private readonly start: Vector3;
  private readonly end: Vector3;
  private readonly radial: Vector3;
  private readonly a = Vector3.Zero();
  private readonly b = Vector3.Zero();
  private readonly r = Vector3.Zero();

  /** @param material - One isolated additive finish.
   * @param beam - Authored local segment. @param camera - Live view.
   * @param tint - Display rainbow, preserving the selected colour. */
  constructor(
    material: PBRMaterial,
    private readonly beam: GalleryOpticalBeam,
    private readonly camera: ArcRotateCamera,
    private readonly tint: readonly [number, number, number],
  ) {
    super(material, "OpticalBeam", 199, { SCENURGY_OPTICAL_BEAM: true });
    this.registerForExtraEvents = true;
    this._enable(true);
    material.transparencyMode = Material.MATERIAL_ALPHABLEND;
    material.alphaMode = Constants.ALPHA_ADD;
    material.disableDepthWrite = true;
    material.backFaceCulling = true;
    material.twoSidedLighting = false;
    this.start = new Vector3(...beam.start);
    this.end = new Vector3(...beam.end);
    const axis = this.end.subtract(this.start).normalize();
    this.radial = Vector3.Cross(axis, Math.abs(axis.y) < 0.9 ? Vector3.Up() : Vector3.Right())
      .normalize()
      .scaleInPlace(beam.radius);
  }

  /** @returns A fixed-size block for every colour, perspective and length. */
  override getUniforms() {
    return {
      ubo: [
        { name: "beamA", size: 3, type: "vec3" },
        { name: "beamB", size: 3, type: "vec3" },
        { name: "beamEye", size: 3, type: "vec3" },
        { name: "beamTint", size: 3, type: "vec3" },
        { name: "beamShape", size: 4, type: "vec4" },
        { name: "beamProjection", size: 16, type: "mat4" },
      ],
      fragment: `uniform vec3 beamA; uniform vec3 beamB; uniform vec3 beamEye;
        uniform vec3 beamTint; uniform vec4 beamShape; uniform mat4 beamProjection;`,
    };
  }

  /** @param buffer - Effect. @param scene - Live projection. @param _engine - Bind context.
   * @param subMesh - Real affine draw, even when another occurrence shares its finish. */
  override hardBindForSubMesh(
    buffer: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ): void {
    const world = subMesh.getRenderingMesh().getWorldMatrix();
    Vector3.TransformCoordinatesToRef(this.start, world, this.a);
    Vector3.TransformCoordinatesToRef(this.end, world, this.b);
    Vector3.TransformNormalToRef(this.radial, world, this.r);
    const { white, bloom, tip } = this.beam;
    buffer.updateFloat3("beamA", this.a.x, this.a.y, this.a.z);
    buffer.updateFloat3("beamB", this.b.x, this.b.y, this.b.z);
    buffer.updateFloat3("beamTint", ...this.tint);
    buffer.updateFloat4(
      "beamShape",
      this.r.length(),
      white,
      bloom,
      tip === "flat" ? 1 : tip === "needle" ? 2 : 0,
    );
    buffer.updateMatrix("beamProjection", scene.getTransformMatrix());
    if (this.camera.mode === Camera.ORTHOGRAPHIC_CAMERA) {
      const eye = this.camera.getForwardRay().direction;
      buffer.updateFloat3("beamEye", eye.x, eye.y, eye.z);
    } else buffer.updateFloat3("beamEye", 0, 0, 0);
  }

  /** @param stage - One fragment closure after the scene's display transform.
   * @returns WebGL2 tests depth at the optical sheet through the axis rather
   * than the oversized rendering bound. Front hardware can mask the glow. */
  override getCustomCode(stage: string) {
    if (stage !== "fragment") return null;
    const n = (x: number) => x.toFixed(4);
    return {
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
        vec3 eyeRay = dot(beamEye, beamEye) > .5 ? beamEye : viewDirectionW;
        vec3 line = beamB - beamA;
        float lengthBeam = length(line);
        if (lengthBeam < .001) discard;
        vec3 offsetBeam = vPositionW - beamA;
        // Project the axis and the current sightline into the same plane.
        // On axial view the nearest endpoint is unambiguous.
        vec3 along = line - eyeRay * dot(line, eyeRay);
        vec3 across = offsetBeam - eyeRay * dot(offsetBeam, eyeRay);
        float ds = dot(along, along);
        float t = ds > 1.e-10 ? clamp(dot(along, across) / ds, 0., 1.) :
          float(dot(line, viewDirectionW) > 0.);
        float r = max(beamShape.x, 1.e-6);
        vec3 closest = beamA + t * line;
        vec3 projected = vPositionW + dot(closest - vPositionW, eyeRay) * eyeRay;
        float rd = length(across - t * along) / r;
        float tail = dot(projected - beamB, line / lengthBeam) / r;
        if (beamShape.w > 1.5) rd /= mix(.16, 1., smoothstep(0., 3., max(0., -tail)));
        float peak = 1. - smoothstep(${n(beamCurve.inner)}, ${n(beamCurve.shoulder)}, rd);
        float spread = ${n(beamCurve.extentBase)} + ${n(beamCurve.extentGrow)} * beamShape.z;
        float fringe = exp(-rd * rd * ${n(beamCurve.gauss)} / (1. + beamShape.z * ${n(beamCurve.gaussGrow)}))
          * (1. - smoothstep(spread * .64, spread, rd));
        float glow = fringe * (${n(beamCurve.weak)} + beamShape.z * ${n(beamCurve.gain)});
        float gate = beamShape.w > .5 && beamShape.w < 1.5 ?
          1. - smoothstep(0., .24, tail) : 1.;
        float whiteMix = peak * mix(${n(beamCurve.minWhite)}, 1., beamShape.y);
        float coverage = gate * max(peak, glow);
        if (coverage < .001) discard;
        finalColor = vec4(mix(beamTint, vec3(1.), whiteMix), coverage);
        #if defined(WEBGL2) && !defined(LOGARITHMICDEPTH)
          vec4 clipBeam = beamProjection * vec4(projected, 1.);
          gl_FragDepth = clamp(clipBeam.z / clipBeam.w * .5 + .5, 0., 1.);
        #endif
      `,
    };
  }
}

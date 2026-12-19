import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Material } from "@babylonjs/core/Materials/material";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { CockpitTelemetry } from "./telemetry";
import type { HullIcon } from "./panel-silhouette";
import {
  panelUV,
  roundReceiver,
  type Binding,
  type ScreenKind,
  type LampKind,
} from "./panel-geometry";
import { drawInstrument, faceSize, scopeIdent } from "./panel-art";

import { lampLevel } from "./panel-lights";
import { panelWindow, type PanelWindow } from "./panel-aperture";

type V = readonly [number, number, number];
/** All resources belong to this particular occurrence; identical models must
 * never share live pixels, rotations or warning circuits across the fleet. */
export class PanelView {
  /** True only after a real hull/status screen received its first cockpit frame. */
  hasPaintedHull = false;
  private faces: {
    texture: DynamicTexture;
    kind: ScreenKind;
    accent: string;
    round: boolean;
    window?: PanelWindow;
    material: StandardMaterial;
  }[] = [];
  private lights: { kind: LampKind; material: PBRMaterial; color: Color3 }[] = [];
  private readonly lampLevels: Partial<Record<LampKind, number>> = {};
  private controls = new Map<Binding, Mesh[]>();
  private actuators = new Map<Binding, TransformNode>();
  private last = -Infinity;
  constructor(
    private readonly scene: Scene,
    private readonly parent: TransformNode,
    private readonly eye: V,
  ) {}
  get count() {
    return this.lights.length + this.faces.length + this.actuators.size;
  }
  /** Bind only geometry actually present; use the authored glass slab itself,
   * not a second HUD or a guessed rectangular plane floating above it. */
  attach(source: GalleryMesh, mesh: Mesh, kind: Binding) {
    if (kind === "stick" || kind === "throttle") {
      const group = this.controls.get(kind) ?? [];
      group.push(mesh);
      this.controls.set(kind, group);
      return;
    }
    if (kind.startsWith("lamp.")) {
      const mat = mesh.material;
      if (mat instanceof PBRMaterial) {
        const col = Color3.FromArray(source.color);
        this.lights.push({
          kind: kind.slice(5) as LampKind,
          material: mat,
          color: col.scale(1 / Math.max(0.15, col.r, col.g, col.b)),
        });
        mat.emissiveColor.set(0, 0, 0);
        mat.emissiveIntensity = 1;
      }
      return;
    }
    const uv = panelUV(source, this.eye);
    if (!uv) return;
    mesh.setVerticesData(VertexBuffer.UVKind, uv);
    mesh.useVertexColors = false;
    const texture = new DynamicTexture(
      "station." + kind,
      faceSize,
      this.scene,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    // Babylon marks a DynamicTexture ready on its first upload. The launch camera
    // is external: waiting for the first cockpit sample would deadlock scene.isReady().
    const idle = texture.getContext();
    idle.fillStyle = "#071314";
    idle.fillRect(0, 0, faceSize, faceSize);
    texture.update(true);
    const mat = new StandardMaterial("station.glass." + kind, this.scene);
    mat.disableLighting = true;
    mat.diffuseColor.set(0, 0, 0);
    mat.specularColor.set(0, 0, 0);
    // StandardMaterial ADDS emissiveColor to the sampled texture; white there
    // washes the physical display blank even though its actual canvas is correct.
    mat.emissiveColor.set(0, 0, 0);
    mat.emissiveTexture = texture;
    mat.backFaceCulling = false;
    mat.sideOrientation = Material.CounterClockWiseSideOrientation;
    mesh.material = mat;
    // Highly saturated authored glass contributes its own palette. Very dark
    // neutral glass uses instrument phosphor, rather than illegible black text.
    const [r, g, b] = source.color,
      peak = Math.max(r, g, b);
    const accent =
      peak > 0.12 && peak - Math.min(r, g, b) > 0.08
        ? Color3.FromArray(source.color)
            .scale(1 / peak)
            .toHexString()
        : "#9bdfcb";
    this.faces.push({
      texture,
      kind: kind.slice(7) as ScreenKind,
      accent,
      round: roundReceiver(source),
      window: panelWindow(uv, source.indices),
      material: mat,
    });
  }
  /** Install measured shared pivots after all paint batches have been seen.
   * Child barrels, grips and switches stay rigid around one physical hinge. */
  finish() {
    for (const [kind, meshes] of this.controls) {
      const lo = new Vector3(Infinity, Infinity, Infinity),
        hi = new Vector3(-Infinity, -Infinity, -Infinity);
      for (const m of meshes) {
        const box = m.getBoundingInfo().boundingBox;
        lo.minimizeInPlace(box.minimum);
        hi.maximizeInPlace(box.maximum);
      }
      const pivot = new TransformNode("station.hinge." + kind, this.scene);
      pivot.parent = this.parent;
      pivot.position.set((lo.x + hi.x) / 2, lo.y, (lo.z + hi.z) / 2);
      for (const m of meshes) {
        m.parent = pivot;
        m.position.copyFrom(pivot.position).negateInPlace();
      }
      this.actuators.set(kind, pivot);
    }
  }
  /** @param at - Monotonic presentation milliseconds; clock affects only
   * texture upload cadence. Controls and warning lamps respond every frame. */
  update(
    value: CockpitTelemetry,
    icons: Readonly<Record<string, HullIcon>>,
    at: number,
    elapsed: number,
  ) {
    const { controls: c } = value,
      stick = this.actuators.get("stick"),
      throttle = this.actuators.get("throttle");
    if (stick) stick.rotation.set(c.pitch * 0.3, c.roll * 0.15, c.yaw * 0.28 + c.roll * 0.18);
    if (throttle) throttle.rotation.x = c.brake ? -0.12 : 0.53 * c.throttle;
    for (const l of this.lights) {
      const level = lampLevel(l.kind, value, elapsed);
      this.lampLevels[l.kind] = level;
      l.color.scaleToRef(level, l.material.emissiveColor);
    }
    if (at - this.last < 100) return undefined;
    this.last = at;
    for (const f of this.faces) {
      const ctx = f.texture.getContext() as CanvasRenderingContext2D;
      // Keep phosphor inside the authored convex glass, including labels and
      // targets near corners. Fill the muted surround independently: the canvas
      // only paints the physical face and never covers its metal retainer.
      const window = f.window;
      if (window) {
        ctx.fillStyle = "#050e11";
        ctx.fillRect(0, 0, faceSize, faceSize);
        ctx.save();
        ctx.translate(window.x * faceSize, window.y * faceSize);
        ctx.scale(window.width, window.height);
      }
      drawInstrument(ctx, f.kind, value, icons, f.accent, f.round);
      if (window) ctx.restore();
      f.texture.update(true);
      if (f.kind === "systems") this.hasPaintedHull = true;
    }
    // Debug receipt samples the same physical actuators and cadence as the pixels.
    // Browser QA can observe a real change without writing into gameplay state.
    return {
      lamps: this.lampLevels,
      faces: this.faces.map((f) => f.kind),
      stick: stick?.rotation.asArray(),
      throttle: throttle?.rotation.x,
      energy: value.energy,
      boost: value.boosting,
      contacts: value.contacts.length,
      target: value.target?.modelId,
      threat: value.threat?.modelId,
      scopeIdent: scopeIdent(value.target, value.threat)?.modelId,
      aft: !!value.threat && value.threat.local.z < 0,
      pursuing: value.threat?.pursuing ?? false,
      damagePart: value.damage?.part,
      nozzles: value.engines,
      engines: value.driveUnits,
      installedDrives: value.engines.total,
      damage: value.damage?.local,
      drives: value.engines.online,
    };
  }
  dispose() {
    for (const f of this.faces) {
      f.material.dispose();
      f.texture.dispose();
    }
    this.faces = [];
    this.lights = [];
    this.controls.clear();
    this.actuators.clear();
  }
}

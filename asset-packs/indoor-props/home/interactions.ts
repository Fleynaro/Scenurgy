import { galleryLightRig, type GalleryModel, type GalleryPracticalHead } from "@scenurgy/asset-sdk";
import {
  validateMechanismManifest,
  type MechanismControl,
  type MechanismOutput,
} from "@scenurgy/asset-sdk/mechanisms";
import type { P } from "./forge";
import type { SurfaceSettings } from "./materials";

/** Some homewares have a flat stock list (there is no parent graph in the
 * single-LOD builder). Resolve only declared exact owners. Never guess that
 * e.g. a neighbouring ring belongs to the lid from its colour or name.
 * This helper is created only by the interactive Gallery projection. */
export class HomewareOperations {
  private readonly controls: MechanismControl[] = [];
  private readonly heads: GalleryPracticalHead[] = [];
  private readonly mm: number;
  private readonly depth: number;
  constructor(settings: SurfaceSettings) {
    this.mm = settings.scale / 100000;
    this.depth = settings.depth / 100;
  }
  /** Convert a stock datum exactly as its vertices, including the current
   * dock/feet lift. A displacement is a vector, not a position. */
  private metric(p: P, lift = 0): P {
    return [p[0] * this.mm, (p[1] + lift) * this.mm, p[2] * this.depth * this.mm];
  }
  /** @param control - Article-local ownership and travel in drawing units.
   * @param lift - Additional vertical offset at this station in the build. */
  add(control: MechanismControl, lift = 0) {
    const outputs = control.outputs.map((motion): MechanismOutput => {
      if (motion.kind === "translate") return { ...motion, delta: this.metric(motion.delta) };
      if (motion.kind === "hinge") return { ...motion, pivot: this.metric(motion.pivot, lift) };
      return { ...motion, anchor: this.metric(motion.anchor, lift) };
    });
    this.controls.push({ ...control, outputs });
  }
  /** @param parts - Fitted lid and its actually emitted fittings.
   * @param surface - Height of the mouth above the support (including any feet).
   * @param clearance - Clear run behind the outermost wall, before depth scaling.
   * The lid is unseated, moved clear and finally placed on its own underside.
   * Reversing the control retraces each clearance step. */
  parkLid(parts: readonly string[], surface: number, clearance: number) {
    this.add({
      id: "open",
      path: ["lid"],
      label: "Lid",
      initial: 0,
      durationTicks: 68,
      outputs: parts.flatMap((part): MechanismOutput[] => [
        { part, kind: "translate", phase: [0, 0.16], delta: [0, 6, 0] },
        { part, kind: "translate", phase: [0.16, 0.59], delta: [0, 0, -clearance] },
        { part, kind: "translate", phase: [0.59, 1], delta: [0, -surface - 6, 0] },
      ]),
    });
  }
  /** @param head - One real light colocated with its visible emitter. */
  practical(head: GalleryPracticalHead) {
    this.heads.push({
      ...head,
      at: this.metric(head.at),
      range: head.range * this.mm * 1000,
      intensity: head.intensity * (this.mm * 1000) ** 2,
    });
  }
  /** @param model - A single projected LOD with retained surface ranges.
   * @returns A validated Gallery projection, never a signed World manifest. */
  present(model: GalleryModel): GalleryModel {
    if (!this.controls.length && !this.heads.length) return model;
    const owners = new Set(model.meshes.flatMap((m) => m.surfaces?.map((v) => v.part) ?? [m.part]));
    const mechanisms = { schemaVersion: 1, controls: this.controls } as const;
    validateMechanismManifest(mechanisms, owners);
    const rig = this.heads.length ? galleryLightRig(this.heads) : undefined;
    return {
      ...model,
      ...(this.controls.length ? { mechanisms } : {}),
      ...(rig
        ? {
            lightControls: rig.lightControls,
            stage: { profile: "deck", floor: "matte", lights: rig.lights },
          }
        : {}),
    };
  }
}

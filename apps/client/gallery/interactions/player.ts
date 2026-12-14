import { motionFrames } from "./motion-frames";
import type { GallerySpray, GalleryEmissionControl, GalleryModel } from "@scenurgy/asset-sdk";
import { displayedOwners, routes, sameProjection, type Routes } from "./continuity";
import { Matrix, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import {
  galleryLensOwners,
  lightStops,
  type GalleryLightControl,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import {
  mechanismAddressKey,
  mechanismTravelTicks,
  type MechanismManifest,
  type MechanismControl,
} from "@scenurgy/asset-sdk/mechanisms";
import {
  createMechanismState,
  createTimedGalleryControlState,
  MECHANISM_TICKS_PER_SECOND,
  type MechanismPose,
  type MechanismSnapshot,
} from "@scenurgy/asset-runtime/mechanisms";

/** A representation handoff pins both occurrence and motion definition.
 * No renderer object or vertex array is retained by the continuation. */
interface MovingChild {
  readonly signature: string;
  readonly travel: MechanismSnapshot;
  readonly paths?: Routes;
}
export interface InteractionContinuation {
  readonly owners: ReadonlySet<string>;
  readonly tick: number;
  readonly states: ReadonlyMap<string, MovingChild>;
}

/** @param control - Stable, validated provider declaration. @returns Conservative
 * exact check: changing the label is harmless, changing a pivot is not. */
type PowerControl = GalleryLightControl & { readonly stops?: typeof lightStops };
type Dimmer = GalleryEmissionControl & { readonly stops?: never };
type Pump = GallerySpray & { readonly stops?: never };
type GalleryControl = MechanismControl | PowerControl | Dimmer | Pump;
const pump = (c: GalleryControl): c is Pump => "kind" in c && c.kind === "flow";
const dimmer = (c: GalleryControl): c is Dimmer => "kind" in c && c.kind === "emission";
const power = (c: GalleryControl): c is PowerControl => "kind" in c && Object.is(c.kind, "light");

function signature(control: GalleryControl, frames: ReturnType<typeof motionFrames>) {
  return JSON.stringify([
    control.initial,
    control.durationTicks,
    control.stops?.map(({ id, value }) => [id, value]),
    power(control)
      ? [
          control.light,
          control.lens,
          control.linkedLenses,
          control.hideWhenOff,
          control.ratedEmission,
        ]
      : pump(control)
        ? [
            control.kind,
            control.parts,
            control.distributor,
            control.centre,
            control.start,
            control.end,
            control.travel,
            control.level,
            control.phase,
          ]
        : dimmer(control)
          ? [
              "emission",
              control.parts,
              control.materials,
              control.ratings,
              control.coldReflectance,
              control.practicals,
            ]
          : ["geometry", control.pulse, frames?.signature(control)],
  ]);
}

/** A pre-transform may include shear after composing a hinge and an axial
 * scale. Babylon detects nonuniform TRS but not arbitrary pre-transforms.
 * Request its normal-matrix shader for these draws only, even while parked. */
export class AffineDraw extends Mesh {
  override get nonUniformScaling() {
    return true;
  }
}

/** @param source - Worker partition, with exact ranges taking precedence over the group.
 * @returns One possible owner; no mixed-domain batch is admitted by the worker. */
export function ownerOf(source: GalleryMesh) {
  const first = source.surfaces?.[0];
  return first?.sourcePart ?? first?.part ?? source.part;
}

/** @param mesh - Retained rigid draw. @param pose - Delta from its generated state.
 * @param matrix - Scratch storage, copied by Babylon. Batches, textures, indices
 * and the provider's original vertex stream stay immutable throughout travel. */
export function applyMechanismTransform(mesh: Mesh, pose: MechanismPose, matrix: Matrix) {
  if (mesh instanceof AffineDraw) {
    if (pose.linear) {
      const [a, b, c, d, e, f, g, h, i] = pose.linear;
      // Convert runtime row-major coefficients to Babylon's column layout.
      Matrix.FromValuesToRef(a, d, g, 0, b, e, h, 0, c, f, i, 0, 0, 0, 0, 1, matrix);
    } else Matrix.IdentityToRef(matrix);
    mesh.setPreTransformMatrix(matrix);
  }
  mesh.position.set(...pose.translation);
  mesh.rotationQuaternion ??= Quaternion.Identity();
  if (pose.linear) mesh.rotationQuaternion.set(0, 0, 0, 1);
  else mesh.rotationQuaternion.set(...pose.rotation);
  mesh.markAsDirty();
}

/** @param manifest - Validated metadata for this occurrence only.
 * @param draws - Domain-separated Babylon resources of this model.
 * @param redraw - Wakes the existing renderer; it refreshes shadows on actual travel.
 * @param previous - Optional running/stopped strokes from the same model at another LOD.
 * @returns A disposable local preview; no World authority, worker request,
 * geometry upload or React rebuild of the surrounding inspector per tick. */
export function createInteractionPlayer(
  manifest: MechanismManifest | undefined,
  draws: readonly { source: GalleryMesh; mesh: Mesh }[],
  redraw: () => void,
  previous?: InteractionContinuation,
  effects: readonly GalleryLightControl[] = [],
  applyLight?: (effect: GalleryLightControl, value: number) => void,
  overlay?: Pick<GalleryModel, "motionParents" | "emissionControls" | "water">,
  applyEmission?: (effect: GalleryEmissionControl, value: number) => void,
) {
  const byPart = new Map<string, Mesh[]>();
  for (const { source, mesh } of draws) {
    const owner = ownerOf(source);
    const group = byPart.get(owner);
    if (group) group.push(mesh);
    else byPart.set(owner, [mesh]);
  }
  const controls: readonly GalleryControl[] = [
    // Selecting a jet controls flow; select the metal orifice to turn its carrier.
    ...(overlay?.water?.flatMap(({ spray }) => (spray ? [spray] : [])) ?? []),
    ...(manifest?.controls ?? []),
    ...effects.map((effect) => (effect.continuous ? effect : { ...effect, stops: lightStops })),
    ...(overlay?.emissionControls ?? []),
  ];
  const frames = motionFrames(overlay?.motionParents, manifest);
  const controlByPart = new Map<string, GalleryControl>();
  for (const control of controls) {
    const parts = power(control)
      ? galleryLensOwners(control)
      : dimmer(control) || pump(control)
        ? control.parts
        : control.outputs.map(({ part }) => part);
    // Prefer the local mechanical action on a moving illuminated owner.
    // Its independent material control remains in the Interact panel.
    for (const part of parts) if (!controlByPart.has(part)) controlByPart.set(part, control);
  }
  // Separate clocks share a tick origin. Only in-flight owners are sampled,
  // even if thousands of parked sibling doors are present in a layout.
  let visible: ReadonlySet<string> | undefined;
  const owners = () => (visible ??= displayedOwners(draws));
  const states = new Map(
    controls.map((control) => {
      const matched = previous?.states.get(mechanismAddressKey(control));
      // A supported fine-only detail may vanish on a lower LOD; command
      // addresses and the actual routes of surviving parts must not change.
      const travel =
        previous &&
        matched &&
        matched.signature === signature(control, frames) &&
        (power(control) || dimmer(control) || pump(control)
          ? !matched.paths
          : matched.paths &&
            sameProjection(matched.paths, routes(control), previous.owners, owners))
          ? matched.travel
          : undefined;
      return [
        control,
        power(control) || dimmer(control) || pump(control)
          ? createTimedGalleryControlState(control, travel)
          : createMechanismState({ schemaVersion: 1, controls: [control] }, travel),
      ] as const;
    }),
  );
  const active = new Set<GalleryControl>();
  const displaced = new Set<GalleryControl>();
  const matrix = Matrix.Identity();
  let tick = previous?.tick ?? 0,
    remainder = 0,
    revision = 0,
    disposed = false;
  const subscribers = new Set<() => void>();
  function publish() {
    revision++;
    for (const notify of subscribers) notify();
  }
  function state(control: GalleryControl) {
    const controller = states.get(control);
    if (!controller) throw Error("Expired mechanism owner.");
    return controller;
  }
  function read(control: GalleryControl) {
    return state(control).read(control, tick);
  }
  function update(control: GalleryControl) {
    const { moving, current } = read(control);
    if (moving) active.add(control);
    else active.delete(control);
    if (current === control.initial) displaced.delete(control);
    else displaced.add(control);
  }
  // Schedule the return on the same fixed clock. Derive it from the
  // segment, so dropping frames or restoring a moving LOD cannot lengthen
  // the stroke. No wall-clock callbacks can escape a disposed instance.
  const returns = new Map<GalleryControl, number>();
  function schedule(control: GalleryControl) {
    if (!("pulse" in control)) return;
    const segment = state(control).snapshot().changes[0];
    if (segment && segment.target === 1)
      returns.set(
        control,
        segment.tick + mechanismTravelTicks(segment.from, 1, control.durationTicks),
      );
    else returns.delete(control);
  }
  function target(control: GalleryControl, fraction?: number) {
    if (disposed) return;
    if ("pulse" in control) {
      if (fraction !== 0 && fraction !== 1) throw Error("Invalid momentary action");
      if (fraction === 1 && read(control).moving) return;
    }
    if (fraction === undefined) state(control).stop(control, tick);
    else state(control).setTarget(control, fraction, tick);
    schedule(control);
    update(control);
    publish();
    redraw();
  }
  function place(pose: MechanismPose) {
    for (const mesh of byPart.get(pose.part) ?? []) applyMechanismTransform(mesh, pose, matrix);
  }
  function apply(control: GalleryControl) {
    const end = returns.get(control);
    if (end !== undefined && tick >= end) {
      state(control).setTarget(control, 0, end);
      returns.delete(control);
    }
    if (power(control)) applyLight?.(control, read(control).current);
    else if (dimmer(control)) applyEmission?.(control, read(control).current);
    else if (!pump(control))
      for (const pose of state(control).poses(tick)) {
        if (!frames?.stage(pose)) place(pose);
      }
    update(control);
  }
  for (const control of controls) {
    if (previous?.states.has(mechanismAddressKey(control))) schedule(control);
    if (
      power(control) ||
      dimmer(control) ||
      pump(control) ||
      previous?.states.has(mechanismAddressKey(control))
    )
      apply(control);
  }
  frames?.flush(place);
  return {
    checkpoint(): InteractionContinuation {
      const changes = new Map<string, MovingChild>();
      for (const control of new Set([...active, ...displaced]))
        changes.set(mechanismAddressKey(control), {
          signature: signature(control, frames),
          ...(!power(control) && !dimmer(control) && !pump(control) && { paths: routes(control) }),
          travel: state(control).snapshot(),
        });
      return { tick, states: changes, owners: changes.size ? owners() : new Set<string>() };
    },
    controls,
    /** @param part - Exact geometry owner, without inferring a parent or sibling.
     * @returns The already installed actuator/circuit that moves or powers it, if any. */
    controlForPart(part: string) {
      return disposed ? undefined : controlByPart.get(part);
    },
    read,
    target,
    get moving() {
      return active.size > 0;
    },
    atRest: () => !active.size && !displaced.size,
    initial() {
      for (const control of new Set([...active, ...displaced])) target(control, control.initial);
    },
    revision: () => revision,
    subscribe: (notify: () => void) => {
      subscribers.add(notify);
      return () => {
        subscribers.delete(notify);
      };
    },
    /** @param seconds - Visible-frame delta, excluding tab suspension.
     * @returns Whether shadows and the retained canvas need repainting. */
    advance(seconds: number) {
      if (disposed || !active.size) return false;
      remainder += seconds * MECHANISM_TICKS_PER_SECOND;
      const steps = Math.floor(remainder);
      if (!steps) return false;
      remainder -= steps;
      tick += steps;
      for (const control of active) apply(control);
      frames?.flush(place);
      publish();
      return true;
    },
    dispose() {
      disposed = true;
      byPart.clear();
      controlByPart.clear();
      returns.clear();
      active.clear();
      displaced.clear();
      subscribers.clear();
    },
  };
}

export type InteractionPlayer = ReturnType<typeof createInteractionPlayer>;

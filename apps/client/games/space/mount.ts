import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import { PanelView } from "./instruments/panel-view";
import { panelDraws } from "./instruments/panel-geometry";
import type { FlightLod } from "./flight-lod";
import type { Scene } from "@babylonjs/core/scene";
import { pilotSlot } from "./battle";
import { shieldLayer } from "./shield";
import { EmissionBank } from "../../gallery/rendering/emission-bank";
import type { sampling } from "../../gallery/rendering/quality";
import { surfaces } from "../../generation/materials";
import type { Fleet, Hull } from "./fleet";
import { mountPilot } from "./pilot";
import { FixtureLights } from "./fixtures/lights";
import { driveLenses, type LensDraw } from "./drive-smoke/lens";
import type { SpacePose, Vec3 } from "./physics";

export interface FlightMount {
  readonly panel?:PanelView;
  readonly cabin?: {
    readonly eye: readonly [number,number,number];
    inside(active: boolean): void;
  };
  readonly lod: FlightLod;
  readonly surfaces: GallerySurfaceIndex;
  readonly exhausts?: Hull["exhausts"];
  readonly darkLensMask?: number;

  readonly pilot: ReturnType<typeof mountPilot> | undefined;
  frame(pose: SpacePose, origin: Vec3, engineLight: number, dt: number, failed?: number): void;
  /** Stage a complete hidden drawing. Calling frame again resumes presentation. */
  hide(): void;
  /** Builder-local point on this occurrence's actual displayed hull. */
  pulse?(local: Vec3): void;
  clearField?(): void;
  dispose(): void;
}

/** @param scene - One short-lived game, no persistent World writes.
 * @param quality - Material quality is independent of player/contact LOD.
 * @param fleet - Transferred worker payload in provider-local coordinates.
 * @returns One frame binding per occurrence, even for duplicate profiles.
 * @yields Approximate bytes per upload, used by cooperative slicing. */
export function* mountFleet(
  scene: Scene,
  quality: ReturnType<typeof sampling>,
  fleet: Fleet,
): Generator<number, FlightMount[]> {
  const mounted: FlightMount[] = [];
  for (const [i, ship] of fleet.ships.entries()) {
    mounted.push(yield* mountHull(scene, quality, ship, i, fleet.pilot, i === pilotSlot(fleet.battle)));
  }
  return mounted;
}

/** @param scene - Short-lived flight scene.
 * @param quality - Fixed material settings, independent of distance.
 * @param ship - Visual streams in the original body's authoring frame.
 * @param i - Stable occurrence index, not an asset ID.
 * @param occupied - Not inferred from occurrence order in unpiloted battles.
 * @param crew - Only a player's initial assembly may carry a character.
 * @returns A hidden candidate; frame() makes the entire hull visible atomically.
 * @yields Estimated bytes after each indivisible upload.
 */
export function* mountHull(
  scene: Scene,
  quality: ReturnType<typeof sampling>,
  ship: Hull,
  i: number,
  crew?: Fleet["pilot"],
  occupied = i === 0,
): Generator<number, FlightMount> {
  const root = new TransformNode("flight." + String(i), scene);
  root.setEnabled(false);
  const q = Quaternion.Identity();
  root.rotationQuaternion = q;
  const hull = new TransformNode(ship.profile.name, scene);
  hull.parent = root;
  hull.position.set(...ship.center).negateInPlace();
  const bank = new EmissionBank();
  const index = new GallerySurfaceIndex();

  // Materials can be shared within one hull, not across identical hulls
  // with different integrity or separate engine buses.
  const factories = new Map<string, ReturnType<typeof surfaces>>();
  const paint = new Map<PBRMaterial, typeof scene.ambientColor>();
  // A live seat or an empty broadcast station. Compare the eye to
  // local bounds before pivot correction. A seat-to-eye height is a
  // vehicle-relative clearance, not a model name or an absolute radius.
  const station = occupied && crew ? ship.pilot : ship.station;
  const eye = station && Vector3.FromArray(station.eye);
  const reach = station ? station.eye[1] - station.seat[1] : 0;
  const panes = new Map<PBRMaterial, number>();
  const panel = occupied && station ? new PanelView(scene,hull,station.eye) : undefined;
  // A terminal presentation cue moves existing indexed draws; no CSG,
  // vertex edits, extra draw calls or permanent collision debris.
  const groups: {
    mesh: ReturnType<ReturnType<typeof surfaces>>;
    direction: Vector3;
    spin: Vector3;
  }[] = [];
  let age = 0;
  let layer: ReturnType<typeof shieldLayer> | undefined;
  const radius = Math.hypot(...ship.half);
  // A cancelled upload can have live Babylon resources even though the
  // caller never received a binding. Sweep only this drawing's factories,
  // after removing its meshes; stage lighting and other hulls are shared.
  function retire() {
    layer?.dispose();
    panel?.dispose();
    bank.clear();
    if (scene.isDisposed) return;
    root.dispose();
    for (const make of factories.values()) {
      const sweep = make.sweep();
      while (!sweep.next().done) {
        /* Per-hull, not a whole-world sweep. */
      }
    }
  }
  try {
    const indicators = ship.stationLights ?? [];
    bank.install(indicators.length ? [...ship.engines, ...indicators.map((s) => s.circuit)] : ship.engines);
    let installedLenses = 0;
    const fighter = ship.profile.lore?.role === "fighter" && ship.exhausts?.length;
    for (const template of ship.meshes) {
      const control = bank.forMesh(template);
      const draws: readonly LensDraw[] = fighter && control && ship.exhausts
        ? driveLenses(template, control, ship.exhausts) : [{ mesh: template }];
      for (const { mesh: surface, outlet } of draws) for(const {mesh:source,binding} of panel ? panelDraws(surface) : [{mesh:surface,binding:undefined}]) {
        const circuit = bank.forMesh(source);
        const key = JSON.stringify([bank.key(circuit, source), outlet,binding]);
        let make = factories.get(key);
        if (!make) {
          make = surfaces(scene, quality);
          factories.set(key, make);
        }
        if (!occupied) index.add(source);
        const mesh = make(source);
        mesh.parent = hull;
        mesh.isPickable = false;
        const direction = mesh.getBoundingInfo().boundingBox.center.add(hull.position);
        const angle = groups.length * 2.39996;
        if (direction.lengthSquared() < 0.02 * radius * radius)
          direction.set(Math.cos(angle), Math.sin(angle), Math.sin(angle * 2.2));
        direction.normalize().scaleInPlace(radius * (0.26 + 0.045 * (groups.length % 6)));
        groups.push({
          mesh,
          direction,
          spin: new Vector3(Math.sin(angle), Math.cos(angle), Math.sin(angle * 1.8)).scaleInPlace(
            0.35,
          ),
        });
        const material = mesh.material;
        if (material instanceof PBRMaterial) {
          if (circuit) {
            bank.attach(circuit, source, material, outlet);
            if (outlet !== undefined) installedLenses |= 1 << outlet;
          }
          else if (material.alpha === 1 && !material.unlit && !paint.has(material))
            paint.set(material, material.albedoColor.clone());
          else if (
            eye &&
            material.alpha > 0 &&
            material.alpha < 1 &&
            !material.unlit &&
            !source.emission &&
            !source.surfaceMap?.alpha &&
            !source.opticalBeam &&
            !source.scatteringShell
          ) {
            const box = mesh.getBoundingInfo().boundingBox;
            const nearest = Vector3.Clamp(eye, box.minimum, box.maximum);
            if (Vector3.DistanceSquared(eye, nearest) <= reach * reach)
              panes.set(material, material.alpha);
          }
        }
        if(binding)panel?.attach(source,mesh,binding);
        yield source.positions.byteLength + source.indices.byteLength;
      }
    }
    panel?.finish();
    const pilot = occupied && station && crew ? mountPilot(scene, hull, station, crew, panes) : undefined;
    const engines = ship.engines;
    // Only opt-in fleet pieces use persistent named domains. Fighter
    // failures remain per-mounted lens masks, independent of these IDs.
    const lights = ship.fixtures?.length ? new FixtureLights(ship.exhausts ?? []) : undefined;
    let previousPower = -1,
      previousHealth = 1,
      previousFailed = 0;
    return {
      pilot,
      ...(panel?.count && { panel }),
      ...(!occupied && station && {
        cabin: {
          eye:station.eye,
          inside(active: boolean) {
            for (const [glass, exterior] of panes)
              glass.alpha = active ? Math.min(0.16, 1 - (1 - exterior) ** 0.2) : exterior;
          },
        },
      }),
      lod: ship.lod ?? "near",
      surfaces: index,
      get darkLensMask() { return previousFailed & installedLenses; },
      get exhausts() { return lights?.outlets ?? ship.exhausts; },
      pulse(local) {
        (layer ??= shieldLayer(
          scene,
          groups.map((g) => g.mesh),
          radius,
        )).pulse(local);
      },
      clearField() {
        layer?.frame(0, true);
      },
      hide() {
        root.setEnabled(false);
      },
      /** @param pose - Interpolated state, never mutated here.
       * @param origin - Rebase before sending positions to the GPU.
       * @param engineLight - Occurrence-local spool envelope used by both outlet meshes and plumes.
       * @param dt - Presented simulation seconds. */
      frame(pose: SpacePose, origin: Vec3, engineLight: number, dt: number, failed = 0) {
        layer?.frame(dt, pose.disabled);
        // An occupied player craft retires as one: never detach the pilot.
        // Remote hulls coast apart, retire, and are restored in place by R.
        if (pose.disabled || age > 0 || !root.isEnabled()) {
          age = pose.disabled ? Math.min(2.4, age + dt) : 0;
          if (age >= 2.4 || (occupied && pose.disabled)) {
            if (root.isEnabled()) root.setEnabled(false);
            return;
          }
          if (!root.isEnabled()) root.setEnabled(true);
          if (!occupied) {
            for (const { mesh, direction, spin } of groups) {
              direction.scaleToRef(age, mesh.position);
              spin.scaleToRef(age, mesh.rotation);
              mesh.scaling.setAll(Math.max(0.01, 1 - Math.max(0, age - 1.45) / 0.95));
            }
          }
        }
        const { position: p, rotation: r, integrity } = pose;
        root.position.set(p.x - origin.x, p.y - origin.y, p.z - origin.z);
        q.set(r.x, r.y, r.z, r.w);
        if (integrity !== previousHealth) {
          // A persistent game-state cue, not a fake hole or a second
          // destruction simulation. Keep pristine swatches for reset.
          for (const [m, original] of paint)
            original.scaleToRef(0.28 + 0.72 * integrity, m.albedoColor);
          previousHealth = integrity;
        }
        const power = Math.round(
          // Fine quantization avoids redundant material writes at idle;
          // it is not a throttle threshold and does not drive the plume.
          256 * engineLight * (0.45 + 0.55 * integrity),
        );
        const changed = lights?.update(pose.offline);
        if (changed && lights)
          for (const station of indicators) bank.set(station.circuit, lights.indicator(station));
        if (changed || power !== previousPower || failed !== previousFailed) {
          for (const c of engines) bank.set(c, lights?.brightness(c, power / 256) ?? power / 256, failed);
          previousPower = power;
          previousFailed = failed;
        }
      },
      dispose() {
        pilot?.dispose();
        retire();
      },
    };
  } catch (error) {
    retire();
    throw error;
  }
}

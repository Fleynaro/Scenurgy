import type { Vec3 } from "@scenurgy/contracts";
import { galleryContactRadius } from "@scenurgy/asset-sdk";
import type { FractureHit } from "@scenurgy/asset-runtime";
import type { GallerySession } from "../session";
import type { FlightHost } from "./host";
import { fragments, tracer } from "./draws";
import { contactGuide } from "./contact";
import { createImpactFx } from "./impact-fx";

/** Only dimensionless arcade controls. Snapshot these at launch, except gravity
 * which the reviewer may change while a cloud of fragments is moving. */
export interface Settings {
  readonly profile: "burst" | "pulse" | "ram";
  readonly strength: number;
  readonly areaScale: number;
  readonly intensity: number;
  readonly radiusScale: number;
  readonly gravity: boolean;
  readonly freeze: boolean;
}
export interface Readout {
  readonly phase:
    | "Ready"
    | "Tracking"
    | "In flight"
    | "Contact"
    | "Miss"
    | "Resisted"
    | "Rigid"
    | "At limit";
  readonly part: string;
  readonly hits: number;
  readonly dents: number;
  readonly pieces: number;
  readonly sections: number;
  readonly removed: number;
  readonly paused: boolean;
}
export const initial: Readout = {
  phase: "Ready",
  part: "",
  hits: 0,
  dents: 0,
  pieces: 0,
  sections: 0,
  removed: 0,
  paused: false,
};
interface Round {
  readonly hit: FractureHit | undefined;
  readonly cool: boolean;
  readonly settings: Settings;
  readonly duration: number;
  time: number;
}

/** @param host - Existing canvas, camera and mesh upload lease.
 * @param session - The already bounded gallery job stream.
 * @param epoch - Worker-issued id, valid only until the next range is opened.
 * @param scale - Model dimensions used by camera, debris and effects.
 * @param choices - Read current controls without restarting the simulation.
 * @param report - Sparse transitions, never a React update per paint.
 * @param fail - Report worker rejection instead of claiming damage.
 * @returns An isolated session, with at most one pending contact at a time.
 */
export function mountDamage(
  host: FlightHost,
  session: GallerySession,
  epoch: number,
  scale: number,
  choices: () => Settings,
  report: (value: Readout) => void,
  fail: (message: string) => void,
) {
  const chips = fragments(host, scale);
  const projectile = tracer(host);
  const fx = createImpactFx(host.scene, host.group);
  let state = initial;
  let round: Round | undefined;
  let cancel: (() => void) | undefined;
  let step = false;
  let freezeAfter = 0;
  // Allocate neither the contact meshes nor their materials for ordinary shots.
  let contact: ReturnType<typeof contactGuide> | undefined;
  function update(next: Partial<Readout>) {
    state = { ...state, pieces: chips.count, sections: chips.sectionCount, ...next };
    report(state);
  }
  function pause() {
    freezeAfter = 0;
    update({ paused: !state.paused });
    host.wake();
  }
  // One outstanding pick prevents an earlier removal from invalidating a
  // second shot aimed at the very same plate before the first one lands.
  function launch(origin: Vec3, direction: Vec3) {
    if (round || cancel) return;
    freezeAfter = 0;
    const settings = choices();
    const cool = settings.profile === "pulse";
    const ram = settings.profile === "ram";
    update({ phase: "Tracking", part: "" });
    cancel = session.request({ kind: "range.pick", epoch, origin, direction }, (reply) => {
      cancel = undefined;
      if (reply.kind !== "range.pick") {
        fail(reply.kind === "error" ? reply.error : "Contact query failed.");
        return;
      }
      const { hit } = reply;
      const distance = hit?.distance ?? scale * 3;
      const destination: Vec3 = hit?.point ?? [
        origin[0] + direction[0] * distance,
        origin[1] + direction[1] * distance,
        origin[2] + direction[2] * distance,
      ];
      round = {
        hit,
        settings,
        cool,
        time: 0,
        duration:
          (ram ? 0.92 : cool ? 0.28 : 0.63) * Math.max(0.55, Math.min(1.45, distance / scale)),
      };
      if (ram) {
        contact ??= contactGuide(host);
        contact.approach(
          origin,
          destination,
          hit?.normal,
          galleryContactRadius(scale, settings.areaScale),
        );
        contact.show(0);
      } else {
        projectile.start(origin, destination, cool, scale);
        projectile.show(0);
      }
      update({ phase: "In flight" });
      host.wake();
    });
  }
  function land(shot: Round) {
    const ram = shot.settings.profile === "ram";
    if (ram) contact?.hide();
    else projectile.hide();
    round = undefined;
    const { hit, cool, settings } = shot;
    if (!hit) {
      update({ phase: "Miss" });
      return;
    }
    // Each tool has its own units. Use the launch snapshot even if the
    // reviewer changes the mode or a slider during the approach.
    const request = ram
      ? {
          kind: "range.deform" as const,
          epoch,
          intensity: settings.strength,
          areaScale: settings.areaScale,
        }
      : {
          kind: "range.impact" as const,
          epoch,
          intensity: settings.intensity,
          radiusScale: settings.radiusScale,
        };
    update({ phase: "Contact" });
    cancel = session.request(request, (reply) => {
      cancel = undefined;
      if (reply.kind !== request.kind) {
        fail(reply.kind === "error" ? reply.error : "Could not update preview.");
        return;
      }
      const { delta } = reply;
      try {
        chips.apply(delta);
        // A compressive contact has no blast or detached pieces. The guide
        // fades before freeze so a cross-light inspection sees only the dent.
        if (ram) contact?.mark(hit.point, hit.normal, delta.radius);
        else fx.burst(hit.point, hit.normal, delta.radius, settings.intensity, cool);
        freezeAfter = choices().freeze && !state.paused ? (ram ? 0.4 : cool ? 0.17 : 0.23) : 0;
        const bent = ram && delta.changed.length > 0;
        update({
          phase:
            !ram || bent
              ? "Ready"
              : delta.reason === "rigid"
                ? "Rigid"
                : delta.reason === "saturated"
                  ? "At limit"
                  : "Resisted",
          dents: state.dents + Number(bent),
          part: hit.part,
          hits: state.hits + 1,
          removed: state.removed + delta.removed,
        });
        host.wake();
      } catch {
        fail("Could not display the new surface. Reset the range to try again.");
      }
    });
  }
  return {
    launch,
    disarm() {
      // A hit already accepted at Contact owns a worker revision and must
      // finish publishing. A pending ray or in-flight aid owns no edit:
      // fence its reply and hide it synchronously, even when paused.
      freezeAfter = 0;
      if (state.phase === "Tracking") {
        cancel?.();
        cancel = undefined;
      }
      if (round || state.phase === "Tracking") {
        round = undefined;
        projectile.hide();
        contact?.hide();
        update({ phase: "Ready" });
        host.wake();
      }
    },
    pause,
    step() {
      step = true;
      host.wake();
    },
    tick(seconds: number) {
      let dt = state.paused ? (step ? 1 / 30 : 0) : seconds;
      if (freezeAfter > 0) {
        dt = Math.min(freezeAfter, dt);
        freezeAfter -= dt;
        if (!freezeAfter) update({ paused: true });
      }
      step = false;
      if (round && dt > 0) {
        round.time += dt;
        const t = round.time / round.duration;
        if (t >= 1) land(round);
        else if (round.settings.profile === "ram") contact?.show(t);
        else projectile.show(t);
      }
      chips.tick(dt, choices().gravity);
      if (chips.count !== state.pieces || chips.sectionCount !== state.sections) update({});
      const marked = contact?.tick(dt);
      const glowing = fx.update(dt);
      return (
        !state.paused &&
        (freezeAfter > 0 ||
          glowing ||
          !!marked ||
          !!round ||
          chips.count > 0 ||
          chips.sectionCount > 0)
      );
    },
    dispose() {
      cancel?.();
      projectile.dispose();
      contact?.dispose();
      fx.dispose();
      chips.dispose();
    },
  };
}

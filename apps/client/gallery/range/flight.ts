import type { Vec3 } from "@scenurgy/contracts";
import type { FractureHit } from "@scenurgy/asset-runtime";
import type { GallerySession } from "../session";
import type { FlightHost, FlightLayer } from "./host";
import { navigation } from "./navigation";
import { fragments, tracer } from "./draws";
import { createImpactFx } from "./impact-fx";

/** Only dimensionless arcade controls. Snapshot these at launch, except gravity
 * which the reviewer may change while a cloud of fragments is moving. */
export interface Settings {
  readonly profile: "burst" | "pulse";
  readonly intensity: number;
  readonly radiusScale: number;
  readonly gravity: boolean;
  readonly freeze: boolean;
}
export interface Readout {
  readonly phase: "Ready" | "Tracking" | "In flight" | "Contact" | "Miss";
  readonly part: string;
  readonly hits: number;
  readonly pieces: number;
  readonly removed: number;
  readonly paused: boolean;
}
export const initial: Readout = {
  phase: "Ready",
  part: "",
  hits: 0,
  pieces: 0,
  removed: 0,
  paused: false,
};
export interface Controls {
  fit(): void;
  nudge(sign: number): void;
  pause(): void;
  step(): void;
}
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
export function mountFlight(
  host: FlightHost,
  session: GallerySession,
  epoch: number,
  scale: number,
  choices: () => Settings,
  report: (value: Readout) => void,
  fail: (message: string) => void,
): FlightLayer & Controls {
  const chips = fragments(host, scale);
  const projectile = tracer(host);
  const fx = createImpactFx(host.scene, host.group);
  let state = initial;
  let round: Round | undefined;
  let cancel: (() => void) | undefined;
  let step = false;
  let freezeAfter = 0;
  function update(next: Partial<Readout>) {
    state = { ...state, pieces: chips.count, ...next };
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
    const settings = choices();
    const cool = settings.profile === "pulse";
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
        duration: (cool ? 0.28 : 0.63) * Math.max(0.55, Math.min(1.45, distance / scale)),
      };
      projectile.start(origin, destination, cool, scale);
      projectile.show(0);
      update({ phase: "In flight" });
      host.wake();
    });
  }
  function land(shot: Round) {
    projectile.hide();
    round = undefined;
    const { hit, cool, settings } = shot;
    if (!hit) {
      update({ phase: "Miss" });
      return;
    }
    const { intensity, radiusScale } = settings;
    update({ phase: "Contact" });
    cancel = session.request({ kind: "range.impact", epoch, intensity, radiusScale }, (reply) => {
      cancel = undefined;
      if (reply.kind !== "range.impact") {
        fail(reply.kind === "error" ? reply.error : "Could not update preview.");
        return;
      }
      const { delta } = reply;
      try {
        chips.apply(delta);
        // Freeze near peak plume, not at frame zero when all fragments still
        // overlap the cut. Independent of framerate, also on software WebGL.
        freezeAfter = choices().freeze && !state.paused ? (cool ? 0.17 : 0.23) : 0;
        fx.burst(hit.point, hit.normal, delta.radius, intensity, cool);
        update({
          phase: "Ready",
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
  const nav = navigation(host, scale, launch, pause);
  return {
    fit: nav.fit,
    nudge: nav.nudge,
    pause,
    step() {
      step = true;
      host.wake();
    },
    tick(seconds) {
      const moving = nav.tick(seconds);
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
        else projectile.show(t);
      }
      chips.tick(dt, choices().gravity);
      if (chips.count !== state.pieces) update({});
      const glowing = fx.update(dt);
      return moving || (!state.paused && (glowing || !!round || chips.count > 0));
    },
    dispose() {
      cancel?.();
      nav.dispose();
      projectile.dispose();
      fx.dispose();
      chips.dispose();
    },
  };
}

import type { GalleryRenderRequest } from "../jobs";
import type { GallerySession } from "../session";
import type { Look } from "../wardrobe";
import { mountDamage, initial, type Readout, type Settings } from "./flight";
import type { FlightHost } from "./host";
import { navigation } from "./navigation";

export interface FlightState extends Readout {
  readonly damage: "safe" | "preparing" | "armed";
  readonly loaded: boolean;
}

/** @param host - Retained Babylon inspection stage for any Gallery model.
 * @param session - Existing worker channel, untouched until explicitly armed.
 * @param recipe - Applied settings, omitted when the builder has no damage contract.
 * @param choices - Current controls, sampled on launch.
 * @param report - Sparse UI transitions, never per animation frame.
 * @param fail - Surface an invalid projection without claiming a hit.
 * @returns Navigation plus an optional, initially dormant damage lease. The
 * camera and input listeners never need to be replaced to arm or disarm. */
export function mountFlight(
  host: FlightHost,
  session: GallerySession,
  recipe: (Look & GalleryRenderRequest) | undefined,
  choices: () => Settings,
  report: (state: FlightState) => void,
  fail: (message: string) => void,
) {
  let state = initial;
  let mode: FlightState["damage"] = "safe";
  let damage: ReturnType<typeof mountDamage> | undefined;
  let cancel: (() => void) | undefined;
  let epoch: number | undefined;
  function update(next: Readout = state) {
    state = next;
    report({ ...state, damage: mode, loaded: !!damage });
  }
  function enable(value: boolean) {
    if (!recipe || value === (mode !== "safe")) return;
    if (!value) {
      mode = "safe";
      cancel?.();
      cancel = undefined;
      damage?.disarm();
      update();
      return;
    }
    if (damage) {
      mode = "armed";
      update();
      return;
    }
    mode = "preparing";
    update();
    cancel = session.request(
      {
        ...recipe,
        kind: "range.open",
        prefix: host.prefix(),
        supported: host.supportY !== undefined,
      },
      (reply) => {
        cancel = undefined;
        if (reply.kind !== "range.open") {
          mode = "safe";
          update();
          fail(reply.kind === "error" ? reply.error : "Could not enable damage.");
          return;
        }
        epoch = reply.epoch;
        try {
          host.extend(reply.extra);
          damage = mountDamage(host, session, epoch, reply.scale, choices, update, fail);
          mode = "armed";
          update();
          host.wake();
        } catch {
          fail("Could not display damage surfaces. Reset flight to try again.");
        }
      },
    );
  }
  const nav = navigation(
    host,
    host.span,
    (origin, direction) => {
      if (mode === "armed") damage?.launch(origin, direction);
    },
    () => {
      damage?.pause();
    },
    () => {
      damage?.refit();
    },
  );
  update();
  return {
    enable,
    fit: nav.fit,
    nudge: nav.nudge,
    pause: () => {
      damage?.pause();
    },
    step: () => {
      damage?.step();
    },
    tick(seconds: number) {
      const moving = nav.tick(seconds);
      // Never short-circuit the simulation when the camera also needs a paint.
      return !!damage?.tick(seconds) || moving;
    },
    dispose() {
      cancel?.();
      damage?.dispose();
      nav.dispose();
      if (epoch !== undefined) session.request({ kind: "range.close", epoch }, () => {});
    },
  };
}

import { expect } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { roadSurface, roadSection, type SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import type { FrontierReady } from "../../../apps/client/rendering/site/frontier-contact";
import { blockOf } from "../assets/site-avenue-world";

/** @param field - Signed stations and matching retained elevation survey.
 * @returns Calibrated, world-centred legal input and independent expected
 * station evidence. No supplied position may become an actor pose. */
export function northMotion(field: SiteFrontier) {
  const { size, cellSize: pitch } = field.plan;
  const m = (i: number) => (i + 0.5 - size / 2) * pitch;
  const point = ([x, z]: Cell): Cell => [m(x), m(z)];
  const retained = (at: Cell) => at.every((v) => v >= 0 && v < size);
  const owner = (at: Cell) => (retained(at) ? "survey:land" : "frontier:" + blockOf(at).join(":"));
  const { pathHalf } = roadSection(pitch);
  const stand = siteWalker.height / 2 + siteWalker.skinMetres;
  let ticks = 0;

  /** @param window - Currently covered native epoch.
   * @returns Its current capsule in the centred survey frame. */
  function here(window: FrontierReady) {
    const pose = window.ground.controller.snapshot();
    if (!pose || pose.tick !== ticks) throw Error("Lost movement history");
    const [x, y, z] = pose.centre;
    const centre: Vec3 = [x + window.origin[0], y, z + window.origin[1]];
    return { centre, support: pose.support };
  }
  /** @param window - Active resident window. @param at - Reached station.
   * The 4 mm local tolerance cannot credit bare soil instead of raised pavement. */
  function check(window: FrontierReady, at: Cell) {
    const p = here(window),
      t = field.sample(...at);
    expect(p.support).toBe(owner(at));
    expect(p.centre[0]).toBeCloseTo(m(at[0]), 7);
    expect(p.centre[2]).toBeCloseTo(m(at[1]), 7);
    expect(Math.abs(p.centre[1] - stand - roadSurface(t.y, t.bridge))).toBeLessThan(0.004);
  }
  // Divide into equal analogue ticks. A final microscopic correction near
  // a floating-origin boundary can otherwise lose horizontal precision.
  function move(window: FrontierReady, target: Cell, allow: (id: string, t: number) => boolean) {
    const { ground } = window;
    const p = here(window);
    const dx = target[0] - p.centre[0],
      dz = target[1] - p.centre[2];
    const steps = Math.ceil(Math.hypot(dx, dz) / siteWalker.stepMetres);
    const stick: Cell = [
      dx / (steps * siteWalker.stepMetres),
      dz / (steps * siteWalker.stepMetres),
    ];
    if (!steps) throw Error("Empty leg");
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      ground.advance();
      const step = ground.controller.step(ground.current(), stick);
      ticks++;
      if (step.kind !== "Moved" || !allow(step.pose.support, t))
        throw Error(
          JSON.stringify({ ticks, step, target, origin: window.origin, from: p, j, steps }),
        );
      const [x, , z] = step.pose.centre;
      if (
        step.pose.tick !== ticks ||
        Math.hypot(
          x + window.origin[0] - p.centre[0] - dx * t,
          z + window.origin[1] - p.centre[2] - dz * t,
        ) > 1e-7
      )
        throw Error(JSON.stringify({ ticks, target, p, step, origin: window.origin }));
    }
  }
  return {
    here,
    point,
    check,
    get ticks() {
      return ticks;
    },
    /** @param window - Stable epoch. @param from - Current station. @param to - Cardinal successor.
     * The first signed page owns both halves outside the retained hub. Ordinary
     * signed neighbours each contribute one half-arm. */
    road(window: FrontierReady, from: Cell, to: Cell) {
      expect(Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1])).toBe(1);
      const cut =
        retained(from) === retained(to)
          ? 0.5
          : retained(from)
            ? pathHalf / pitch
            : 1 - pathHalf / pitch;
      const a = owner(from),
        b = owner(to);
      move(
        window,
        point(to),
        (support, t) => (t <= cut + 1e-7 && support === a) || (t >= cut - 1e-7 && support === b),
      );
      check(window, to);
    },
    /** @param window - Live contacts. @param at - The reached road station.
     * @param target - Measured position in its adjacent supplier.
     * @param id - Required native body. @param inspect - Additional independent
     * observations at the destination, before all steps back to the street. */
    visit(window: FrontierReady, at: Cell, target: Cell, id: string, inspect: (p: Vec3) => void) {
      const allowed = (support: string) => support === owner(at) || support === id;
      move(window, target, allowed);
      const p = here(window);
      expect(p.support).toBe(id);
      inspect(p.centre);
      move(window, point(at), allowed);
      check(window, at);
    },
  };
}

import type { Draft, V } from "../draft";

/** Measured aperture, in metres from the mouth towards the half landing (+Z). */
export interface Well {
  /** Overall width of both flights. */ readonly width: number;
  /** Flat going summed along one run. */ readonly run: number;
  /** Per-flight riser count, shared for different floor pitches. */ readonly steps: number;
  /** Run plus turning space. */ readonly length: number;
}

/** @param pitch - Highest floor pitch to be served, in metres.
 * @param space - Clear run after subtracting the full-floor landing.
 * @param width - Outside width of the well in metres.
 * @returns One common opening for the whole stack. Reject a ladder-like slope.
 * A shallow return may trade tread depth for width at the half landing. */
export function fitWell(pitch: number, space: number, width = 2.32): Well {
  const steps = Math.ceil(pitch / 0.38);
  const run = Math.min(steps * 0.29, space - 0.96);
  if (
    ![space, pitch, width].every(Number.isFinite) ||
    width < 1.92 ||
    pitch < 2.35 ||
    pitch > 9 ||
    run / steps < 0.19
  )
    throw RangeError("Insufficient staircase clearance");
  return { steps, run, length: Math.min(space, run + 1.24), width };
}

/** @param d - Current schedule. @param parent - Existing group for the occupied floor.
 * @param well - Fitted shaft. @param rise - Actual pitch in metres, absent on the last floor.
 * @param at - Rigid axis-aligned transformation from the mouth at finished floor level.
 * @param timber - Use timber treads, stringers and guard rails for period stock.
 * @returns Nothing. Own only the well, guards and stairs. The calling floor
 * must cut its decks around the same rectangle and keep the mouth accessible. */
export function flight(
  d: Draft,
  parent: string,
  well: Well,
  rise: number | undefined,
  at: (x: number, y: number, t: number) => V,
  timber = false,
) {
  const { steps: n, run, length, width } = well,
    half = width / 2;
  const opts = { parent, solid: true };
  const key = parent + ".stair";
  const height = rise ? rise - 0.16 : 1;
  for (const s of [-1, 1]) {
    d.box(
      key + ".side" + String(s),
      rise ? "Partition" : "Handrail",
      "plaster",
      at(s * (half - 0.04), height / 2, length / 2),
      [0.08, height, length],
      opts,
    );
  }
  d.box(
    key + ".back",
    rise ? "Partition" : "Handrail",
    "plaster",
    at(0, height / 2, length - 0.04),
    [width - 0.16, height, 0.08],
    opts,
  );
  if (!rise) {
    // At the last landing the upward run stops. Guard only the unused half.
    d.box(
      key + ".head",
      "Handrail",
      timber ? "beam" : "rail",
      at(-half / 2, 0.5, 0.04),
      [half - 0.16, 1, 0.08],
      opts,
    );
    return;
  }
  const pitch = run / n,
    dy = rise / (2 * n);
  d.box(
    key + ".spine",
    "Partition",
    "plaster",
    at(0, height / 2, run / 2),
    [0.076, height, run],
    opts,
  );
  d.box(
    key + ".turn",
    "StairLanding",
    timber ? "wood" : "stone",
    at(0, rise / 2 - 0.08, (run + length - 0.08) / 2),
    [width - 0.16, 0.16, length - run - 0.08],
    opts,
  );
  for (const s of [-1, 1]) {
    const x = (s * (half - 0.04)) / 2,
      id = key + ".run" + String(s);
    for (let i = 0; i < n; i++) {
      const index = s < 0 ? i : 2 * n - 1 - i;
      d.box(
        id + "." + String(i),
        "StairTread",
        timber ? "wood" : "stone",
        at(x, dy * (index + 0.5), pitch * (i + 0.5)),
        [half - 0.12, dy, pitch],
        opts,
      );
    }
    // A continuous sloping waist meets the inside corners of the treads.
    const inset = 0.068 * Math.hypot(1, rise / (2 * run));
    const a = s < 0 ? 0 : rise;
    d.beam(
      id + ".waist",
      "FloorSlab",
      timber ? "wood" : "stone",
      at(x, a - inset, 0),
      at(x, rise / 2 - inset, run),
      0.136,
      half - 0.12,
      { parent },
    );
    if (d.level === 2) continue;
    const edge = s * (half - 0.11);
    d.beam(
      id + ".grip",
      "Handrail",
      timber ? "beam" : "rail",
      at(edge, a + 0.92, 0),
      at(edge, rise / 2 + 0.92, run),
      0.069,
      0.07,
      { parent },
    );
  }
}

import type { Aircraft, V } from "../mesh";
import { mix } from "./skin";

/** @param a - Fabrication plan. @param id - Owning cabin deck.
 * @param y - Finished floor level. @param h - Height from floor to cabin crown.
 * @param z - Midpoint of the passenger run. @param length - Passenger run in metres.
 * @param top - True for the last passenger deck, directly under the roof skin.
 *
 * A shallow arch spans the central aisle and passes behind both locker banks.
 * Its limits are interior to the narrowest circular shoulder of the upper deck.
 * The lower arch stays below the next deck, even on a very short two-storey body.
 * Lining the central strip hides the inner ends of the roof equipment. */
export function overhead(
  a: Aircraft,
  id: string,
  y: number,
  h: number,
  z: number,
  length: number,
  top: boolean,
) {
  const { d, p } = a;
  const rise = top ? 0.075 : 0.028,
    baseline = 0.967;
  const half = 0.58 * d.r;
  a.add(
    id + ".ceiling",
    "CabinPanel",
    [0, y + (baseline + rise) * h, z],
    ["liner"],
    (m) => {
      m.grid(
        "liner",
        m.level === 0 ? 18 : 6,
        1,
        (u, v) => {
          const x = 2 * u - 1;
          return [x * half, y + h * (baseline + rise * (1 - x * x)), z + length * (v - 0.5)];
        },
        () => [0, -1, 0],
      );
    },
    1,
  );
  for (const side of [-1, 1]) {
    const name = id + (side < 0 ? ".left" : ".right");
    if (p.bins) {
      // A radius on the aisle-facing corner avoids the rectangular shelf
      // silhouette. The small space between modules is a real expansion
      // joint. Keep every latch, side and curved panel on its own bank.
      const count = Math.max(1, Math.ceil(p.rows / 3)),
        pitch = length / count;
      const inner = 0.39 * d.r,
        outer = 0.647 * d.r,
        bottom = y + 0.82 * h,
        roof = y + 0.975 * h;
      for (let i = 0; i < count; i++) {
        const mid = z - length / 2 + pitch * (i + 0.5);
        const uid = name + "Bin" + String(i);
        const span = pitch * 0.497,
          centre: V = [(side * (inner + outer)) / 2, (bottom + roof) / 2, mid];
        a.add(
          uid,
          "OverheadBin",
          centre,
          ["liner"],
          (m) => {
            if (m.level === 1) {
              m.box("liner", centre, [outer - inner, roof - bottom, span * 2]);
              return;
            }
            // A quarter ellipse runs between the vertical face and underside.
            // End panels fan from the diagonally opposite, square corner.
            const rx = (outer - inner) * 0.32,
              ry = (roof - bottom) * 0.58;
            const section = (u: number, v: number): V => {
              const t = (Math.PI * u) / 2;
              return [
                side * (inner + rx * (1 - Math.cos(t))),
                bottom + ry * (1 - Math.sin(t)),
                mid + v * span,
              ];
            };
            const corner = (v: number): V => [side * outer, roof, mid + span * v];
            const upper = (v: number): V => [side * inner, roof, mid + span * v];
            const lower = (v: number): V => [side * outer, bottom, mid + span * v];
            m.grid(
              "liner",
              7,
              1,
              (u, v) => section(u, 2 * v - 1),
              () => [-side, -1, 0],
            );
            m.face("liner", [-side, 0, 0], upper(-1), upper(1), section(0, 1), section(0, -1));
            m.face("liner", [0, -1, 0], lower(-1), lower(1), section(1, 1), section(1, -1));
            m.face("liner", [side, 0, 0], corner(-1), corner(1), lower(1), lower(-1));
            m.face("liner", [0, 1, 0], corner(-1), corner(1), upper(1), upper(-1));
            for (const end of [-1, 1]) {
              const out: V = [0, 0, end];
              m.face("liner", out, corner(end), upper(end), section(0, end));
              m.face("liner", out, corner(end), lower(end), section(1, end));
              for (let j = 0; j < 7; j++)
                m.face("liner", out, corner(end), section(j / 7, end), section((j + 1) / 7, end));
            }
          },
          1,
        );
        a.box(
          uid + ".catch",
          "DoorHandle",
          "metal",
          [side * inner, mix(bottom, roof, 0.75), mid],
          [0.009 * d.r, 0.009 * h, Math.min(0.18 * pitch, 0.12 * d.r)],
          0,
        );
      }
    }
    if (p.readingLights)
      a.box(
        name + "Light",
        "CabinLamp",
        "light",
        [d.r * 0.345 * side, y + h * 0.963, z],
        [d.r * 0.029, h * 0.026, length],
        0,
      );
  }
}

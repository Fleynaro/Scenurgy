import type { Vec3 } from "@scenurgy/contracts";
import { panelFrame } from "../../shared/instrument-face";
import { add } from "../../shared/sheet-metal";
import { block, type Frame, type Put, type Station } from "./frame";

/** The ARC's forward clone station has a low cast glare brow and the wide glazed greenhouse in front of it.
 * The flanking readout pods sit below that sill, unlike the taller periscopes of the Imperial station.
 * @param put - Occurrence/finish emitter; all distances below are in original drawing metres.
 * @param frame - Shared, gear-dependent hull datum. @param seat - Actual forward pilot station.
 * @param dressed - High/Ultra get routed seams and fasteners. @param fine - Ultra refines hand-cut pitch marks. */
export function liveReconPanel(
  put: Put,
  frame: Frame,
  seat: Station,
  dressed: boolean,
  fine: boolean,
) {
  const { at } = frame,
    { y, z } = seat,
    brow = z + 0.63;
  const parent = "pilot.console";
  // Centre is the wide forward station's binocular hood. The two narrower flanking pods are discrete
  // recessed instruments, NOT three stickers on a shared beige panel. Their centres fit the old 1.018m sill.
  const plates = [
    { role: "radar", x: 0, w: 0.356, h: 0.213, cy: -0.12 },
    { role: "systems", x: -0.307, w: 0.201, h: 0.174, cy: -0.123 },
    { role: "target", x: 0.307, w: 0.201, h: 0.174, cy: -0.123 },
  ] as const;
  const normal: Vec3 = [0, Math.sin(0.14), -Math.cos(0.14)];
  for (const p of plates) {
    const center = at(p.x, y + p.cy, brow - 0.186),
      id = "pilot.recon." + p.role;
    const face = panelFrame(center, add(center, normal)),
      hw = p.w / 2,
      hh = p.h / 2;
    put(
      id,
      "instrument",
      parent,
      center,
      "cast",
      (m) => {
        // Rubber isolators recess the phosphor. Only the steel collar protrudes, by 9mm.
        m.box(center, [p.w + 0.049, p.h + 0.044, 0.054], 0.14);
        for (const side of [-1, 1]) {
          m.box(face.at(side * (hw + 0.01), 0, 0.034), [0.019, p.h + 0.035, 0.016], 0.14);
          m.box(face.at(0, side * (hh + 0.009), 0.034), [p.w, 0.016, 0.016], 0.14);
        }
      },
      0,
    );
    put(
      id + ".isolator",
      "gasket",
      id,
      face.at(0, 0, 0.028),
      "dark",
      (m) => {
        for (const side of [-1, 1]) {
          face.strip(m, side * hw, 0, 0.029, 0.012, p.h);
          face.strip(m, 0, side * hh, 0.029, p.w, 0.012);
          // Corner screw sockets and knurled outer bezels; geometry relief, not fake baked AO.
          if (dressed)
            for (const d of [-1, 1]) {
              const x = side * (hw + 0.01),
                yy = d * (hh + 0.009);
              m.ring(face.at(x, yy, 0.044), face.u, face.v, 0.004, 0.0026, fine ? 12 : 8);
              face.strip(m, x, yy, 0.044, 0.004, 0.001, 0.65);
            }
        }
      },
      0,
    );
    // This semantic range contains exactly two front-facing triangles. The renderer can fit a real
    // readout to it without replacing the material of the cast flange or crossed metal guards.
    put(
      "pilot.live.screen." + p.role,
      "instrument",
      id,
      face.at(0, 0, 0.039),
      "display",
      (m) => {
        face.strip(m, 0, 0, 0.039, p.w - 0.015, p.h - 0.015);
      },
      0,
    );
  }
  const bank = at(0, y - 0.28, brow - 0.215);
  block(put, "pilot.recon.telltales", "panel", parent, "dark", bank, [0.65, 0.052, 0.026], 0, 0.14);
  for (const [i, role] of (["damage", "threat", "fire", "boost", "brake"] as const).entries()) {
    const x = (i - 2) * 0.103,
      c = add(bank, [x, 0.001, -0.021]);
    put(
      "pilot.live.lamp." + role,
      "lamp",
      "pilot.recon.telltales",
      c,
      i < 3 ? "red" : "amber",
      (m) => {
        // Each lens is a physical short ribbed light-pipe, with a steel mask between neighbouring channels.
        m.tube(add(c, [-0.026, 0, 0]), add(c, [0.026, 0, 0]), 0.01, 0.01, dressed ? 14 : 8);
      },
      0,
    );
  }
  // Twin-engine power quadrant: a single gimballed control moves the paired grips as one, with
  // the fixed escutcheon and wear strips staying on the port armrest. The animation hinge is in its base.
  const axis = at(-0.56, y - 0.128, z + 0.045);
  block(
    put,
    "pilot.recon.quadrant",
    "panel",
    "pilot.port.bank",
    "dark",
    add(axis, [0, -0.015, 0]),
    [0.199, 0.03, 0.357],
    0,
  );
  put(
    "pilot.recon.gates",
    "frame",
    "pilot.recon.quadrant",
    axis,
    "steel",
    (m) => {
      for (const d of [-1, 1]) {
        m.box(add(axis, [d * 0.068, 0.024, 0]), [0.01, 0.009, 0.318]);
        if (dressed)
          for (let i = 0; i < 9; i++)
            m.box(add(axis, [d * 0.086, 0.024, -0.12 + i * 0.03]), [
              i % 2 === 0 ? 0.017 : 0.01,
              0.003,
              0.004,
            ]);
      }
    },
    0,
  );
  put(
    "pilot.live.throttle",
    "control",
    "pilot.recon.quadrant",
    axis,
    "steel",
    (m) => {
      for (const d of [-1, 1])
        m.tube(
          add(axis, [d * 0.042, 0.022, -0.04]),
          add(axis, [d * 0.042, 0.158, 0.04]),
          0.012,
          0.013,
          dressed ? 14 : 8,
        );
    },
    0,
  );
  put(
    "pilot.live.throttle.grip",
    "control",
    "pilot.live.throttle",
    add(axis, [0, 0.158, 0.04]),
    "dark",
    (m) => {
      for (const d of [-1, 1]) {
        m.tube(
          add(axis, [d * 0.006, 0.158, 0.04]),
          add(axis, [d * 0.08, 0.158, 0.04]),
          0.027,
          0.027,
          dressed ? 20 : 12,
        );
        if (fine)
          for (let j = 0; j < 4; j++)
            m.tube(
              add(axis, [d * (0.014 + 0.014 * j), 0.158, 0.04]),
              add(axis, [d * (0.018 + 0.014 * j), 0.158, 0.04]),
              0.029,
              0.029,
              16,
            );
      }
    },
    0,
  );
}

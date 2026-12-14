import type { AttachmentPort } from "@scenurgy/asset-sdk";
import type { Piece } from "../halls/kit/stock";
import { sides } from "../halls/kit/stock";
import { local } from "../halls/identity";
import { liftKey } from "../../invisible-hand/turbolifts/identity";
import { doorLeaves, liftPanel } from "./fittings";
import type { LiftPlan } from "./plan";

/** A service datum is not a walking passage. The two shaft receivers
 * describe parking transforms at the centre of the car floor. The plug
 * lives at the cabin's local origin. Only one receiver coincides with it. */
function bearing(p: Piece, name: string, level: number): AttachmentPort {
  const port: AttachmentPort = {
    id: local(p.id + "." + name),
    part: local(p.id),
    contract: liftKey("bearing"),
    version: 1,
    required: true,
    tolerance: 0.0001,
    pose: { position: [0, level, 0], rotation: [0, 0, 0, 1] },
  };
  p.w.attachments.push(port);
  return port;
}
/** A single continuous well: no intermediate deck can slice the parked
 * car or its travel envelope. Each stone end panel is interrupted only by
 * the corresponding landing opening, which owns its own sill and leaves.
 * @param p - Immutable well datum at the low floor. */
export function liftShaft(p: Piece, plan: LiftPlan, travelSurvey = false) {
  const { half: x, well: z, c } = plan;
  const base = -c.pit,
    cap = c.rise + c.height;
  p.child("pit", "pavement").box("inset", -x, x, base - 0.18, base, -z, z, "solid");
  p.child("crown", "roof", [0, 0, 0], 0, true).box("stone", -x, x, cap, cap + 0.16, -z, z, "solid");
  const sockets = plan.stops.map((s) => {
    const frame = p.child(s.id, "wall", [0, 0, s.side * z], s.side > 0 ? 0 : Math.PI, travelSurvey);
    const a = c.doorWidth / 2,
      b = x - 0.16;
    frame.box("wall", -b, b, base, s.floor - 0.11, -0.1, 0, "solid");
    frame.box("wall", -b, b, s.floor + c.doorHeight, cap, -0.1, 0, "solid");
    for (const sign of sides)
      frame
        .child("post" + String(sign), "jamb")
        .box(
          "stone",
          sign < 0 ? -b : a,
          sign < 0 ? -a : b,
          s.floor - 0.11,
          s.floor + c.doorHeight,
          -0.1,
          0,
          "solid",
        );
    return { ...s, receiver: bearing(p, s.id + "-stop", s.floor) };
  });
  for (const s of sides) {
    // One side peels away for the survey. The cut shows actual rails and
    // the single car, not a second cutaway prop or camera-facing decal.
    const side = p.child(
      "wall" + String(s),
      "wall",
      [s * x, 0, 0],
      (-s * Math.PI) / 2,
      travelSurvey || s < 0,
    );
    side.box("wall", -z, z, base, cap, 0, 0.16, "solid");
    for (const sign of sides) {
      const rail = side.child(
        "rail" + String(sign),
        "rail",
        [sign * z * 0.62, 0, 0.16],
        0,
        !travelSurvey && side.peel,
      );
      rail.box("alloy", -0.085, 0.085, base, cap, 0, 0.24);
      rail.child("edge", "inlay").box("gold", -0.14, 0.14, base, cap, 0.24, 0.28);
      side
        .child("pilaster" + String(sign), "column", [sign * (z - 0.26), 0, 0])
        .box("stone", -0.12, 0.12, base, cap, -0.075, 0);
    }
    for (let i = 0; i <= c.bands; i++) {
      const y = base + 0.12 + ((cap - base - 0.24) * i) / c.bands;
      const course = side.child("course" + String(i), "inlay", [0, y, 0]);
      course.box("bronze", -z, z, -0.059, 0.059, -0.09, -0.001);
      if (!p.w.lod) course.box("gold", -z, z, -0.019, 0.019, -0.093, -0.09);
      if (i < c.bands && p.w.lod < 2)
        course.box("alloy", -z + 0.12, z - 0.12, -0.046, 0.046, 0.16, 0.21);
    }
  }
  return sockets;
}
/** Park one through-car with fixed front and rear door cassettes. Only a
 * parked pair facing the occupied lobby may open. No light is written
 * into the cabin body. The emitters are separate optical occurrences.
 * @param p - Cabin centre at the actual finished floor. */
export function liftCabin(p: Piece, plan: LiftPlan, neutral = false) {
  const { carX: x, carZ: z, carY: h, c } = plan;
  const r = c.doorWidth / 2;
  p.child("floor", "pavement").box("floor", -x, x, -0.14, 0, -z, z, "solid");
  const roof = p.child("ceiling", "roof", [0, h, 0], 0, true);
  roof.box("alloy", -x, x, 0, 0.13, -z, z, "solid");
  for (let i = 0; i < c.ribs; i++) {
    const k = (2 * z - 0.56) / c.ribs;
    const rib = roof.child("rib" + String(i), "rib", [0, 0, 0.28 - z + (i + 0.5) * k]);
    rib.box("bronze", -x + 0.14, x - 0.14, -0.062, 0, -0.073, 0.073);
    rib.child("strip", "lamp").box("light", -x * 0.67, x * 0.67, -0.084, -0.062, -0.049, 0.049);
  }
  for (const stop of plan.stops) {
    const s = stop.side;
    // The inner faces of cab doors look away from their matching lobby.
    const end = p.child(stop.id, "frame", [0, 0, s * z], s < 0 ? 0 : Math.PI);
    const reveal = end.child("reveal", "wall");
    // The moving leaf track sits clear of the upper track trims. The
    // aperture remains centred on the lobby sill, with no internal lip.
    for (const hand of sides)
      reveal.box(
        "inset",
        hand < 0 ? -x + 0.1 : r,
        hand < 0 ? -r : x - 0.1,
        0,
        c.doorHeight,
        0,
        0.058,
        "solid",
      );
    reveal.box("alloy", 0.1 - x, x - 0.1, c.doorHeight, h, 0, 0.058, "solid");
    doorLeaves(end.child("leaves", "frame", [0, 0, 0.062]), plan, stop.closed);
    const wall = p.child("side" + String(s), "wall", [s * x, 0, 0], (-s * Math.PI) / 2, s < 0);
    wall.box("bronze", -z, z, 0, h, 0, 0.1, "solid");
    wall.child("field", "panel").box("inset", 0.28 - z, z - 0.28, 0.26, h - 0.3, 0.1, 0.145);
    wall.child("handrail", "rail").box("gold", 0.31 - z, z - 0.31, 0.92, 0.986, 0.145, 0.245);
    liftPanel(wall.child("control", "console", [0, 1.6, 0.165]), plan, neutral);
    if (p.w.lod !== 2)
      for (const sign of sides)
        wall
          .child("strip" + String(sign), "lamp")
          .box(
            "light",
            sign * (z - 0.43) - 0.047,
            sign * (z - 0.43) + 0.047,
            1.11,
            h - 0.48,
            0.145,
            0.173,
          );
  }
  return bearing(p, "bearing", 0);
}

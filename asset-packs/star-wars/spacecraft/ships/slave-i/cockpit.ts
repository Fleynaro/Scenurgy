import { type Vec3 } from "@scenurgy/contracts";
import { type Drawing, hand, sides, add, deck } from "./surfaces";
import type { Role, Finish } from "./identity";

/** @param d - Fitted ship. Both chair and controls mount on the same cradle.
 * Local X is lateral, Y is up and +Z looks out through the canopy. The
 * cradle counter-rotates in parked coordinates, so the control reach, sight
 * line and floor below the seat survive the airframe's quarter turn. */
export function cockpit(d: Drawing) {
  const { p, f } = d,
    { cabin: at, swivel } = f;
  const box = (
    id: string,
    role: Role,
    parent: string,
    c: Vec3,
    size: Vec3,
    coat: Finish,
    solid = false,
    near = false,
    pitch = 0,
  ) => {
    d.box(id, role, parent, at(c), size, coat, near ? 0 : 1, swivel + pitch, solid);
  };
  // Fixed compartment liners. The front is open to the visor, not backed
  // with a painted star field or a solid canopy proxy behind the glazing.
  for (const side of sides) {
    const id = "cabin." + hand(side);
    d.box(
      id,
      "wall",
      "transfer",
      [side * 1.721, 4.957, -2.22],
      [0.158, 1.594, 5.06],
      "sand",
      1,
      0,
      true,
    );
    d.box(id + ".sill", "trim", id, [side * 1.67, 5.714, -2.22], [0.28, 0.167, 5.2], "dark", 1);
    for (let i = 0; i < 5; i++) {
      if (side > 0 && i >= 1) continue;
      const z = -4.18 + 0.916 * i,
        name = id + ".bin" + String(i);
      d.box(name, "locker", id, [side * 1.571, 4.74, z], [0.17, 1.02, 0.84], "dark", 1);
      d.box(
        name + ".door",
        "panel",
        name,
        [side * 1.473, 4.78, z],
        [0.059, 0.84, 0.74],
        "metal",
        1,
      );
      d.box(
        name + ".latch",
        "pull",
        name,
        [side * 1.427, 5.018, z],
        [0.071, 0.097, 0.267],
        "shadow",
        0,
      );
    }
    // The outboard socket is split on the entry side. The starboard
    // walkway stays clear between the chair edge and the inset lockers.
    // The port bearing and yoke are the continuous seat support.
    d.rod(
      id + ".bearing",
      "hinge",
      id,
      [side * (side > 0 ? 1.584 : 0.344), 5.25, -1.29],
      [side * 1.765, 5.25, -1.29],
      0.315,
      "metal",
      1,
    );
    d.rod(
      id + ".ring",
      "rim",
      id,
      [side * (side > 0 ? 1.553 : 0.882), 5.25, -1.29],
      [side * (side > 0 ? 1.608 : 0.977), 5.25, -1.29],
      0.376,
      "dark",
      1,
    );
  }
  d.box(
    "cabin.aft",
    "wall",
    "transfer",
    [0, 5.019, -4.797],
    [3.44, 1.718, 0.139],
    "dark",
    1,
    0,
    true,
  );
  d.box(
    "cabin.fore",
    "wall",
    "transfer",
    [0, 5.122, 0.42],
    [3.54, 1.924, 0.13],
    "metal",
    1,
    0,
    true,
  );
  // The backing strip meets the underside of the prow; a parked observer
  // looks just above its coaming. In flight this becomes the floor return.
  d.box(
    "cabin.fore.trim",
    "rail",
    "cabin.fore",
    [0, 6.071, 0.404],
    [3.43, 0.106, 0.24],
    "shadow",
    1,
  );
  box("cradle", "floor", "transfer", [0, -0.844, 0.154], [1.767, 0.134, 1.975], "dark", true);
  for (let j = 0; j < 16; j++)
    box(
      "cradle.grille" + String(j),
      "grille",
      "cradle",
      [-0.79 + j * 0.105, -0.769, 0.142],
      [0.051, 0.023, 1.89],
      "metal",
      false,
      true,
    );
  const travel = p.seatSlide;
  box(
    "cradle.base",
    "pedestal",
    "cradle",
    [0, -0.394, travel],
    [0.588, 0.756, 0.54],
    "metal",
    true,
  );
  box("pilot", "seat", "cradle.base", [0, 0.019, travel], [0.694, 0.162, 0.642], "seat", true);
  const lean = (-p.backrest * Math.PI) / 180;
  const rear = (y: number) => travel - 0.292 + y * Math.tan(lean);
  box(
    "pilot.back",
    "back",
    "pilot",
    [0, 0.535, rear(0.435)],
    [0.637, 0.89, 0.155],
    "seat",
    true,
    false,
    lean,
  );
  box(
    "pilot.head",
    "head",
    "pilot.back",
    [0, 1.052, rear(0.95)],
    [0.429, 0.251, 0.211],
    "seat",
    true,
    false,
    lean,
  );
  for (let i = 0; i < 7; i++) {
    const y = 0.202 + 0.097 * i;
    box(
      "pilot.roll" + String(i),
      "trim",
      "pilot.back",
      [0, y, rear(y - 0.1) + 0.081],
      [0.527, 0.074, 0.052],
      "shadow",
      false,
      true,
      lean,
    );
  }
  // Keep centre clear above the screens: an optical ray from the pilot's
  // eye must see the actual front glass, not an overhead instrument bar.
  for (const side of sides) {
    const name = "pilot." + hand(side),
      x = 0.426 * side;
    box(name, "rest", "pilot", [x, 0.294, travel + 0.023], [0.126, 0.118, 0.596], "shadow");
    d.rod(
      name + ".bar",
      "strut",
      name,
      at([x, 0.282, travel - 0.219]),
      at([x, -0.612, travel - 0.219]),
      0.038,
      "metal",
      1,
    );
    d.rod(
      name + ".handle",
      "stick",
      name,
      at([x, 0.338, travel + 0.203]),
      at([x, 0.602, travel + 0.256]),
      0.042,
      "dark",
      1,
      0.057,
    );
    box(
      name + ".switch",
      "key",
      name,
      [x, 0.609, travel + 0.24],
      [0.059, 0.048, 0.076],
      "red",
      false,
      true,
    );
    const panel = "bank." + hand(side);
    box(
      panel,
      "console",
      "cradle",
      [side * 0.625, -0.192, 0.569],
      [0.405, 1.162, 0.417],
      "sand",
      true,
    );
    box(panel + ".shelf", "panel", panel, [side * 0.63, 0.389, 0.391], [0.436, 0.1, 0.493], "dark");
    for (let i = 0; i < p.screens; i++) {
      const key = panel + ".indicator" + String(i);
      box(
        key,
        "display",
        panel,
        [side * 0.654, 0.456, 0.202 + (i * 0.409) / p.screens],
        [i % 2 ? 0.132 : 0.225, 0.042, 0.041],
        i % 2 ? "red" : "ice",
      );
    }
  }
  box(
    "dashboard",
    "console",
    "cradle",
    [0, 0.326, 0.849],
    [1.524, 0.643, 0.217],
    "shadow",
    true,
    false,
    -0.201,
  );
  for (let i = 0; i < 3; i++) {
    const id = "dashboard.dial" + String(i),
      x = (i - 1) * 0.476;
    d.rod(
      id,
      "bezel",
      "dashboard",
      at([x, 0.398, 0.737]),
      at([x, 0.398, 0.672]),
      0.187,
      "metal",
      1,
    );
    d.rod(
      id + ".face",
      "display",
      id,
      at([x, 0.398, 0.676]),
      at([x, 0.398, 0.658]),
      0.153,
      "dark",
      1,
    );
    d.rod(
      id + ".light",
      "display",
      id,
      at([x, 0.398, 0.663]),
      at([x, 0.398, 0.642]),
      0.118,
      i === 1 ? "red" : "amber",
      1,
    );
    // Faceplate, ticks and a swept indicator sit in front of the thin
    // luminous annulus. Deliberately keep the navigational view clear.
    d.rod(
      id + ".mask",
      "panel",
      id,
      at([x, 0.398, 0.644]),
      at([x, 0.398, 0.634]),
      0.106,
      "shadow",
      1,
    );
    const tick = (a: number, r: number): Vec3 =>
      at([x + Math.sin(a) * r, 0.398 + Math.cos(a) * r, 0.629]);
    d.put(
      id + ".ticks",
      "trim",
      id,
      at([x, 0.398, 0.629]),
      "ivory",
      (s) => {
        for (let j = 0; j < 19; j++) {
          const a = -2.36 + (j * 4.72) / 18;
          s.tube(tick(a, j % 3 === 0 ? 0.068 : 0.079), tick(a, 0.095), 0.003, 0.003, 5);
        }
      },
      0,
    );
    d.rod(
      id + ".needle",
      "display",
      id,
      tick(0, 0),
      tick(i * 1.28 - 1.15, 0.079),
      0.005,
      i === 1 ? "red" : "ice",
      1,
    );
    box(
      id + ".readout",
      "display",
      id,
      [x, 0.349, 0.623],
      [0.081, 0.017, 0.009],
      "amber",
      false,
      true,
    );
    for (let j = 0; j < 4; j++)
      box(
        id + ".key" + String(j),
        "key",
        id,
        [x - 0.118 + j * 0.08, 0.121, 0.756],
        [0.053, 0.052, 0.092],
        j === i ? "ice" : "sand",
        false,
        true,
      );
  }
  for (const side of sides) {
    const id = "pilot." + hand(side) + ".frame";
    d.rod(
      id,
      "strut",
      "pilot.back",
      at([side * 0.319, 0.039, rear(0)]),
      at([side * 0.315, 1.001, rear(0.9)]),
      0.046,
      "metal",
      1,
    );
    d.rod(
      id + ".joint",
      "hinge",
      id,
      at([side * 0.27, 0.939, rear(0.868)]),
      at([side * 0.357, 0.939, rear(0.868)]),
      0.088,
      "gold",
      1,
    );
    d.rod(
      id + ".brace",
      "strut",
      id,
      at([side * 0.283, 0.096, travel]),
      at([side * 0.422, -0.761, travel]),
      0.059,
      "metal",
      1,
    );
    box(
      id + ".side",
      "trim",
      "pilot.back",
      [side * 0.274, 0.47, rear(0.378) + 0.062],
      [0.093, 0.74, 0.147],
      "seat",
      false,
      false,
      lean,
    );
  }
  // A narrow threshold behind the chair makes the raised turntable read
  // as a supported fixture, not a platform levitating over the main floor.
  if (p.gear)
    d.box(
      "walk.plinth",
      "pedestal",
      "transfer",
      [0, 4.251, -1.196],
      [1.42, 0.182, 1.63],
      "dark",
      1,
      0,
      true,
    );
  else
    d.box(
      "walk.plinth",
      "pedestal",
      "transfer",
      [0, 5.384, 0.008],
      [1.42, 1.62, 0.783],
      "dark",
      1,
      0,
      true,
    );
  // Split landing plates around the coaming, not across its empty centre.
  for (const side of sides)
    d.box(
      "walk." + hand(side),
      "step",
      "transfer",
      add([side * 1.201, deck, -2.128], [0, 0.019, 0]),
      [0.493, 0.038, 0.286],
      "gold",
      1,
    );
}

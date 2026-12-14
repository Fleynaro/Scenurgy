import type { Bike } from "./assembly";
import { sides, hand, move, type V } from "./forms";
import { screen } from "./cockpit";

/** @param t - Bike frame. @returns Nothing. Side cases sit outside the
 * exhaust envelope. The rack is a derived dependency of a top trunk:
 * unlocking the loose rack preference does not detach a loaded trunk. */
export function luggage(t: Bike) {
  const { p, d } = t;
  const z = d.rear.at[2] + 0.016,
    top = d.tailTop;
  if (p.luggage !== "none")
    for (const s of sides) {
      const soft = p.luggage === "saddlebags",
        integral = p.luggage === "integrated",
        w = p.caseWidth,
        h = p.caseHeight;
      // d.luggage is the inboard wall. Centre the case half a width
      // further out, 53 mm below the tail and at least 130 mm off the road.
      // Integrated boxes extend further aft; straps remain independent hits.
      const at: V = [s * (d.luggage + w / 2), Math.max(top - h / 2 - 0.053, h / 2 + 0.13), z];
      const id = "tail." + hand(s) + "Case",
        l = integral ? 0.725 : 0.483;
      t.box(id, "Pannier", soft ? "saddle" : integral ? "panel" : "body", at, [w, h, l], 2, true);
      t.proxy(id, at, [w, h, l]);
      t.rod(id + ".stay", "CarrierStay", "hub", move(at, 0, h * 0.23), [0, top - 0.054, z], 0.014);
      t.box(
        id + ".lid",
        "LuggageLid",
        soft ? "saddle" : "black",
        move(at, 0, h * 0.43),
        [w + 0.014, h * 0.21, l + 0.008],
        2,
        true,
      );
      for (const n of sides)
        t.box(
          id + "." + hand(n) + "Band",
          soft ? "LuggageStrap" : "CaseLatch",
          soft ? "rubber" : "trim",
          move(at, s * w * 0.512, h * (soft ? 0 : 0.28), n * l * 0.29),
          [0.012, h * (soft ? 0.91 : 0.21), 0.031],
          1,
        );
    }
  if (p.rack || p.topBox) {
    const at: V = [0, top + 0.074, d.tail - 0.193];
    t.box("tail.rack", "LuggageRack", "hub", at, [0.325, 0.03, 0.345]);
    for (const s of sides)
      t.rod(
        "tail.rack." + hand(s),
        "CarrierStay",
        "trim",
        move(at, 0.115 * s, 0, -0.11),
        [0.115 * s, top - 0.046, d.tail + 0.133],
        0.013,
      );
    if (p.topBox) {
      const centre = move(at, 0, 0.148),
        size: V = [p.trunkWidth, 0.266, 0.324];
      t.box("tail.rack.box", "Trunk", "body", centre, size, 2, true);
      t.proxy("tail.rack.box", centre, size);
      t.box(
        "tail.rack.box.lid",
        "LuggageLid",
        "black",
        move(centre, 0, 0.106),
        [p.trunkWidth + 0.009, 0.081, 0.331],
        2,
        true,
      );
      t.box(
        "tail.rack.box.strip",
        "Reflector",
        "red",
        move(centre, 0, 0.037, -0.163),
        [p.trunkWidth * 0.79, 0.037, 0.008],
        1,
      );
    } else t.port("tail.rack", "cargo", move(at, 0, 0.015));
  }
  if (d.third) outrigger(t, d.third.at);
}

/** @param t - Parent plan. @param axle - Mounted third spindle in bike
 * coordinates. @returns Nothing. A U-shaped passenger well is built from
 * the low hull, two sides and nose; a solid case must not fill that seat. */
function outrigger(t: Bike, axle: V) {
  const { p, d } = t,
    x = d.podX,
    w = p.podWidth / 2,
    l = p.podLength,
    s = d.side;
  const centre: V = [x, axle[1] + 0.025, axle[2] + 0.162],
    y = centre[1],
    z = centre[2],
    sport = p.pod === "streamlined";
  // The wheel leads the rear axle; centre the hull another 162 mm
  // ahead of that spindle to leave legroom. The six formers below
  // keep a broad luggage end and a much narrower, slightly raised bow.
  const rear = z - l * 0.5,
    nose = z + l * 0.5;
  t.shell(
    "pod",
    "Sidecar",
    "body",
    centre,
    [
      [rear, y + 0.048, w * 0.74, 0.093, x],
      [rear + l * 0.12, y, w, 0.126, x],
      [z, y, w, 0.15, x],
      [z + l * 0.26, y + 0.013, w * 0.94, 0.158, x],
      [nose - 0.054, y + 0.038, w * 0.61, 0.084, x],
      [nose, y + 0.065, w * 0.216, 0.034, x],
    ],
    sport ? 0.92 : 0.56,
  );
  t.proxy("pod", centre, [2 * w, 0.241, l]);
  t.rod("pod.axle", "SidecarAxle", "alloy", axle, [x, axle[1], axle[2]], 0.034);
  for (const i of sides) {
    const at = move(centre, 0, 0, i * l * 0.22);
    t.rod(
      "pod." + hand(i) + "Link",
      "SidecarLink",
      "frame",
      at,
      [s * 0.1, d.lower + 0.081, i < 0 ? d.back : d.ahead],
      0.024,
    );
  }
  if (p.pod === "cargo") {
    const hold = move(centre, 0, 0.253, -0.047);
    t.box("pod.cargo", "CargoBox", "panel", hold, [2 * w, 0.31, l * 0.78], 2, true);
    t.box(
      "pod.cargo.lid",
      "LuggageLid",
      "black",
      move(hold, 0, 0.151),
      [2 * w + 0.014, 0.068, l * 0.79],
      2,
      true,
    );
  } else {
    for (const i of sides) {
      const v = move(centre, i * w * 0.88, 0.16);
      t.box(
        "pod." + hand(i) + "Wall",
        "SidecarWall",
        "panel",
        v,
        [0.069, 0.196, l * 0.713],
        2,
        true,
      );
    }
    // Place the occupant 13.2% of the pod length aft of its centre.
    // The port sits on the top of the 87 mm cushion; a cargo shell has
    // neither the occupant port nor any invisible passenger upholstery.
    const seat = move(centre, 0, 0.179, -l * 0.132);
    t.box("pod.seat", "PassengerSeat", "saddle", seat, [w * 1.48, 0.087, l * 0.26], 2, true);
    t.port("pod.seat", "passenger", move(seat, 0, 0.0435));
    t.box(
      "pod.seat.back",
      "Backrest",
      "saddle",
      move(seat, 0, 0.14, -l * 0.131),
      [w * 1.55, 0.33, 0.11],
      2,
      true,
    );
    t.shell(
      "pod.bow",
      "SidecarBow",
      "panel",
      move(centre, 0, 0.17, l * 0.267),
      [
        [z + l * 0.081, y + 0.16, w * 0.94, 0.123, x],
        [z + l * 0.302, y + 0.138, w * 0.88, 0.116, x],
        [nose, y + 0.053, w * 0.22, 0.041, x],
      ],
      sport ? 1 : 0.65,
    );
  }
  if (p.podScreen)
    screen(
      t,
      "pod.screen",
      [x, y + (p.pod === "cargo" ? 0.412 : 0.268), z + l * 0.165],
      w * 0.866,
      sport ? 0.137 : 0.241,
      0.42,
      sport,
    );
  if (p.spare) {
    // A horizontally stowed spare is cargo, never a fourth ground port.
    const v: V = [x, y + (p.pod === "cargo" ? 0.51 : 0.29), rear + 0.137];
    const r = Math.min(d.rear.r, w * 0.91);
    t.rod("pod.spare", "SpareTyre", "tyre", move(v, 0, -0.064), move(v, 0, 0.064), r);
    t.rod("pod.spare.rim", "Rim", "rim", move(v, 0, 0.064), move(v, 0, 0.073), r * 0.71);
  }
  t.box(
    "pod.reflector",
    "Reflector",
    "red",
    [x, y + 0.087, rear - 0.007],
    [0.148, 0.043, 0.017],
    1,
  );
}

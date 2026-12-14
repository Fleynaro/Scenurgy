import { article } from "../../technical/builder";
import { detents } from "../../technical/detents";
import { turn } from "../../technical/mesh";

/** Desk circulator with a separate guard cage, pitched radial paddles, hub and switch base. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "table-fan",
  name: "Table fan",
  description:
    "Desk circulator with a separate guard cage, pitched radial paddles, hub and switch base.",
  category: "Appliances",
  axes: {
    radius: [72, 240, 154, 1, "mm", "Outer grille radius."],
    lift: [22, 194, 92, 1, "mm", "Clearance below the grille."],
    paddles: [3, 8, 5, 1, "", "Number of fan paddles."],
    rings: [1, 7, 4, 1, "", "Intermediate circular guard hoops."],
    spokes: [6, 32, 18, 1, "", "Front grille wires."],
    hub: [0.15, 0.38, 0.23, 0.01, "", "Central hub radius relative to guard radius."],
    foot: [0.6, 1.55, 1.27, 0.01, "", "Foot width relative to guard radius."],
    keys: [1, 6, 4, 1, "", "Switch count on the stand."],
  },
  examples: [
    [
      "Desktop breeze",
      "Five dark paddles behind an open wire guard.",
      { paint: 0x315566, trim: 0xe8b56a },
    ],
    [
      "Workshop fan",
      "Large black grille, broad stand and dense spokes.",
      {
        radius: 218,
        lift: 113,
        paddles: 3,
        spokes: 27,
        rings: 6,
        foot: 1.47,
        paint: 0x26323a,
        trim: 0xe9734b,
      },
    ],
    [
      "Bedside air",
      "Small fan with a low stem and two speed keys.",
      {
        radius: 89,
        lift: 43,
        paddles: 6,
        keys: 2,
        spokes: 10,
        rings: 2,
        paint: 0x719486,
        trim: 0xe9dec7,
      },
    ],
  ],
  make(g, p) {
    const { radius: r, lift, paddles, rings, spokes, hub, foot, keys } = p;
    const y = lift + r,
      rh = r * hub;
    g.box("stand.foot", "shell", [0, 11, 0], [foot * r, 22, 1.15 * r], 9);
    g.rod("stand.post", "steel", [0, 18, -r * 0.23], [0, y, -r * 0.23], r * 0.099);
    g.rod("motor.shell", "shell", [0, y, -r * 0.43], [0, y, r * 0.19], rh, rh * 0.89);
    g.rod("motor.hub", "accent", [0, y, r * 0.19], [0, y, r * 0.24], rh * 0.81);
    // Short offset lobes trace curved blades. The guard wires remain on a separate
    // front plane, not painted stripes on an opaque disc.
    for (let i = 0; i < paddles; i++) {
      const a = (turn * i) / paddles;
      g.path(
        "rotor.vane" + String(i),
        "shell",
        (t) => [
          r * (0.135 + t * 0.58) * Math.cos(a + t * 0.48),
          y + r * (0.135 + t * 0.58) * Math.sin(a + t * 0.48),
          -0.03 * r,
        ],
        r * 0.129,
        12,
      );
    }
    g.loop("guard.rim", "steel", [0, y, r * 0.146], "xy", r, r, r * 0.032);
    for (let i = 0; i < rings; i++) {
      const radius = r * (hub + ((1 - hub) * (i + 1)) / (rings + 1));
      g.loop("guard.ring" + String(i), "steel", [0, y, r * 0.166], "xy", radius, radius, 1.6, 1);
    }
    for (let i = 0; i < spokes; i++) {
      const a = (turn * i) / spokes;
      g.rod(
        "guard.wire" + String(i),
        "steel",
        [0, y, r * 0.17],
        [Math.cos(a) * r, y + Math.sin(a) * r, r * 0.17],
        1.35,
        1.35,
        i % 2 ? 1 : 2,
        true,
      );
    }
    for (let i = 0; i < keys; i++)
      g.box(
        "switches.button" + String(i),
        i ? "rubber" : "accent",
        [foot * r * 0.75 * ((i + 0.5) / keys - 0.5), 24, r * 0.345],
        [(foot * r * 0.58) / keys, 9, 15],
        2,
        1,
      );

    // A manual sweep of half a blade pitch gives a distinct endpoint for
    // any paddle count. The visible motor cap turns, not the wire guard,
    // motor housing or stand. This inspection is not a power/airflow switch.
    if (g.interactive)
      g.joint({
        path: ["rotor"],
        id: "turn",
        label: "Blade index",
        initial: 0,
        durationTicks: 32,
        stops: detents(["Rest", "Quarter pitch", "Half pitch"]),
        motions: ["rotor", "motor.hub"].map((root) => ({
          root,
          kind: "hinge",
          axis: [0, 0, 1],
          pivot: [0, y, 0],
          radians: Math.PI / paddles,
        })),
      });
  },
});

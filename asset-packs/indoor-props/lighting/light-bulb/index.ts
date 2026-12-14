import { article } from "../../technical/builder";
import { turn, type Point } from "../../technical/mesh";

/** Exposed incandescent-style bulb with wound base, glass envelope, lead supports and configurable filaments. The recipe uses right-handed millimetres, +Y up.
 * Presets below are complete, editable combinations after common defaults are applied. */
export default article({
  id: "light-bulb",
  name: "Light bulb",
  description:
    "Exposed incandescent-style bulb with wound base, glass envelope, lead supports and configurable filaments.",
  category: "Lighting",
  axes: {
    radius: [15, 64, 31, 1, "mm", "Widest radius of the glass envelope."],
    rise: [19, 84, 39, 1, "mm", "Half height of the envelope."],
    threadRadius: [6, 22, 13, 1, "mm", "Base radius before fitting to the glass."],
    turns: [2, 7, 4, 1, "", "Thread turns."],
    spacing: [3, 7, 5, 1, "mm", "Pitch of the threaded base."],
    neck: [6, 44, 21, 1, "mm", "Neck length above the ferrule."],
    filaments: [1, 7, 4, 1, "", "Parallel visible filament strands."],
    tilt: [0, 0.35, 0.17, 0.01, "", "Top displacement as a fraction of globe radius."],
    lightColor: [0, 0xffffff, 0xffd58d, 1, "", "Emissive glass colour, packed sRGB8."],
    brightness: [
      0,
      2,
      0.58,
      0.01,
      "",
      "Self-emission, not a scene light or luminous flux. Zero gives an unlit material.",
    ],
  },
  examples: [
    [
      "Clear service bulb",
      "A near-spherical envelope and four warm filaments.",
      { paint: 0xb9b9ae, trim: 0x66503e, metallic: 0.87 },
    ],
    [
      "Globe filament",
      "Large globe with a short neck and six pale filaments.",
      {
        radius: 56,
        rise: 53,
        neck: 9,
        filaments: 6,
        paint: 0xcea063,
        trim: 0x322d28,
        lightColor: 0xffbf64,
        brightness: 0.92,
      },
    ],
    [
      "Candle lamp",
      "Narrow long envelope on a small screw fitting.",
      {
        radius: 17,
        rise: 43,
        threadRadius: 7,
        spacing: 3,
        neck: 15,
        filaments: 2,
        turns: 5,
        paint: 0xc1ccd6,
        trim: 0x767677,
        lightColor: 0xe9f6ff,
      },
    ],
  ],
  make(g, p) {
    const { radius: r, rise, threadRadius, turns, spacing, neck, filaments, tilt } = p;
    const base = Math.min(threadRadius, r * 0.82),
      h = turns * spacing + 6,
      y = h + neck + rise * 0.67;
    g.rod("fitting.contact", "steel", [0, 0, 0], [0, 4, 0], base * 0.42);
    g.rod("fitting.insulator", "accent", [0, 3, 0], [0, 8, 0], base * 0.48, base);
    g.rod("fitting.shell", "shell", [0, 7, 0], [0, h, 0], base);
    g.path(
      "fitting.thread",
      "steel",
      (t) => [
        base * Math.cos(turn * turns * t),
        6 + t * (h - 6),
        base * Math.sin(turn * turns * t),
      ],
      1.17,
      turns * 24,
      1,
    );
    g.rod("envelope.neck", "glass", [0, h, 0], [0, h + neck, 0], base, r * 0.75);
    g.oval("envelope.globe", "glass", [0, y, 0], [r, rise, r]);
    g.rod("mount.stem", "ceramic", [0, h, 0], [0, y - rise * 0.41, 0], Math.min(3, base * 0.44));
    // Place both ends on scaled rings inside the ellipsoid. Filament count changes
    // the actual support geometry, not merely the brightness of a solid ball.
    for (let i = 0; i < filaments; i++) {
      const a = (turn * i) / filaments,
        x = r * 0.43 * Math.cos(a),
        z = r * 0.43 * Math.sin(a);
      const low: Point = [x, y - rise * 0.39, z],
        high: Point = [x + r * tilt, y + rise * 0.43, z];
      g.rod(
        "filament.support" + String(i),
        "copper",
        [0, y - rise * 0.46, 0],
        low,
        0.61,
        0.61,
        1,
        true,
      );
      g.rod("filament.strand" + String(i), "glow", low, high, 1.43, 1.29, 2, true);
      // All strands are fed by one fitting. Use the actual midpoint of
      // the first hot strand for spill; no phantom light in the base.
      if (i === 0 && g.interactive)
        g.practical(
          "fitting",
          "filament.strand0",
          [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, z],
          p.lightColor,
          0.64,
          0.21,
          p.brightness || 0.58,
          p.brightness > 0,
          "Filament power",
          {
            linkedLenses: Array.from(
              { length: filaments - 1 },
              (_, k) => "filament.strand" + String(k + 1),
            ),
          },
        );
      g.rod(
        "filament.return" + String(i),
        "steel",
        high,
        [0, y + rise * 0.47, 0],
        0.57,
        0.57,
        0,
        true,
      );
    }
  },
});

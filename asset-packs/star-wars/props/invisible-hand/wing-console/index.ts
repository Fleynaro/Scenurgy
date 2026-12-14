import { model } from "../model";
import { block, turned, type Profile } from "../../shared/profiles";
import { post, inFrame, yawed } from "../geometry";
import { instruments } from "../instruments";

/** This is the low, cylindrical pedestal beside the columns. The return wings
 * sweep round a standing operator; it isn't a scaled-down Theed console.
 * No pad or column geometry is part of this independently placeable fitting. */
export const wing = model(
  "wing-console",
  "Wing console",
  "A low fluted pedestal with a faceted, scalloped bank of inclined indicators.",
  [1.95, 1.27, 1.15],
  {
    shell: 0x374655,
    shadow: 0x11192b,
    trim: 0x9398a6,
    blue: 0x3b65ad,
    warm: 0xffe8b7,
    lamp: 0xd02e38,
  },
  {
    banks: [5, 3, 9, 1, "Panel count"],
    sweep: [218, 148, 246, 1, "Wrap angle (degrees)"],
    throat: [0.231, 0.182, 0.288, 0.001, "Inner lip radius"],
    tilt: [0.126, 0.052, 0.179, 0.001, "Outer lip rise"],
    skirt: [0.1, 0.069, 0.143, 0.001, "Console fascia depth"],
    plinth: [0.21, 0.151, 0.23, 0.001, "Pedestal radius"],
    flutes: [10, 0, 14, 1, "Pedestal ribs"],
    belt: [true, "Upper band"],
    shelf: [true, "Inset work tray"],
    lamps: [true, "Outer strip lights"],
    displays: [3, 1, 7, 1, "Live colour panels"],
    rows: [5, 1, 8, 1, "Traces per panel"],
    keys: [7, 2, 10, 1, "Keys per panel"],
  },
  [
    ["Side station", "Low dark drum and a five-piece, red and blue console.", {}],
    [
      "Lookout",
      "High, pale seven-panel arc with a long amber display bank.",
      {
        width: 2.31,
        height: 1.51,
        depth: 1.36,
        banks: 7,
        displays: 7,
        sweep: 237,
        flutes: 12,
        shell: 0x73848f,
        trim: 0xc7c4b6,
        lamp: 0xffbe38,
        blue: 0x095d5a,
      },
    ],
    [
      "Night shift",
      "Low-profile slate housing with a single dim readout.",
      {
        banks: 3,
        sweep: 154,
        displays: 1,
        flutes: 0,
        shelf: false,
        belt: false,
        lamps: false,
        keys: 4,
        rows: 2,
        intensity: 0.35,
        tilt: 0.068,
        lamp: 0x56c47b,
        blue: 0x239685,
      },
    ],
  ],
  (d, p) => {
    const r = p.plinth,
      base = 1 - p.tilt - p.skirt;
    // Convert the nominal X radius into a matching Z radius for an approximately
    // circular drum at the default proportions. Scaling depth remains intentional.
    const rz = 1.66 * r;
    d.add("shoe", "foot", "shadow", post(0, 0, r, rz, 0, 0.043, 24), {
      solid: true,
      foot: [0, 0, 125],
    });
    d.add(
      "drum",
      "pylon",
      "shell",
      turned(
        [
          [0.036, r * 0.956, rz * 0.956],
          [base * 0.539, r * 0.956, rz * 0.956],
          [base * 0.589, r * 0.986, rz * 0.986],
          [base + 0.012, r * 0.986, rz * 0.986],
        ],
        24,
      ),
      { solid: true },
    );
    d.add("cap", "plate", "shell", post(0, 0, 0.314, 0.34, base - 0.07, base + 0.044, 24), {
      solid: true,
    });
    if (p.shelf) {
      // The open operator side exposes the shallow inset on the cap. Its rear
      // edge stops before even the narrowest console throat.
      d.add("tray", "plate", "shadow", block(0, base + 0.046, 0.084, 0.316, 0.01, 0.257, 0.334), {
        last: 1,
      });
      d.add("mat", "panel", "shell", block(0, base + 0.052, 0.084, 0.294, 0.005, 0.225, 0.333), {
        last: 0,
      });
      for (const side of [-1, 1])
        d.add(
          side < 0 ? "tray.p" : "tray.s",
          "edge",
          "trim",
          block(side * 0.151, base + 0.052, 0.084, 0.007, 0.005, 0.139),
          { last: 0 },
        );
    }
    if (p.belt)
      d.add(
        "belt",
        "collar",
        "shadow",
        post(0, 0, r + 0.012, rz + 0.016, base * 0.511, base * 0.607, 24),
        { last: 1 },
      );
    for (let i = 0; i < p.flutes; i++) {
      const a = (i * 2 * Math.PI) / p.flutes,
        x = 0.958 * r * Math.sin(a),
        z = 0.958 * rz * Math.cos(a);
      // The face normal of an ellipse is the gradient of x²/a²+z²/b², not
      // the radial vector itself. Turn each grey flute about that normal.
      const angle = Math.atan2(Math.sin(a) / r, Math.cos(a) / rz);
      const f = (p: Profile) => yawed(p, angle, x, z);
      const w = Math.min(0.059, (3.01 * r) / p.flutes);
      d.add(
        "flute" + String(i),
        "rib",
        "trim",
        f(block(0, 0.274 * base, 0.002, w, base * 0.386, 0.018, 0.48)),
        { last: 1 },
      );
      d.add(
        "rib" + String(i),
        "slat",
        "trim",
        f(block(0, 0.764 * base, 0.006, w * 0.411, base * 0.276, 0.014)),
        { last: 0 },
      );
    }

    // Adjacent banks share the exact pair of inner and outer meridians. The
    // underside rests on the broad cap even at the widest throat setting.
    const step = (p.sweep * Math.PI) / (180 * p.banks),
      c = Math.cos(step / 2),
      s = Math.sin(step / 2),
      ri = p.throat,
      ro = 0.49;
    const lit = Math.min(p.displays, p.banks),
      from = Math.floor((p.banks - lit) / 2);
    for (let i = 0; i < p.banks; i++) {
      const id = "bank" + String(i),
        angle = (i - (p.banks - 1) * 0.5) * step;
      const sn = Math.sin(angle),
        cs = Math.cos(angle);
      const edge = (a: number) => {
        const x = Math.sin(a),
          z = -Math.cos(a);
        return [
          [ri * x, base, ri * z],
          [ro * x, 1 - p.skirt, ro * z],
          [ro * x, 1, ro * z],
          [ri * x, base + p.skirt, ri * z],
        ] as const;
      };
      d.add(
        id,
        "housing",
        "shell",
        { rows: [edge(angle - step / 2), edge(angle + step / 2)] },
        { solid: true },
      );
      const depth = (ro - ri) * c,
        dist = Math.hypot(depth, p.tilt) / 0.393,
        mid = ((ri + ro) * c) / 2;
      // Express one display in the exact sloped plane. The narrow edge limits
      // its width: no neighbouring display can intersect, even with nine bays.
      const width = (ri * 2 + 0.013) * s;
      const project = inFrame(
        [sn * mid, 1 - p.tilt / 2, -cs * mid],
        [cs * width, 0, sn * width],
        [sn * depth * 0.79, p.tilt * 0.79, -cs * depth * 0.79],
        [(-sn * p.tilt) / dist, depth / dist, (cs * p.tilt) / dist],
      );
      if (i >= from && i < from + lit) instruments(d, id, project, p.rows, p.keys, "lamp");
      else {
        d.add(id + ".cover", "panel", "shadow", project(block(0, 0, 0.004, 1, 1, 0.011)));
        for (const sign of [-1, 1])
          d.add(
            id + (sign < 0 ? ".a" : ".b"),
            "edge",
            "trim",
            project(block(0.39 * sign, 0, 0.012, 0.024, 0.83, 0.006)),
            { last: 0 },
          );
      }
      // The outside arc is a row of broad, warm, separately addressable lights.
      // Leave an unlit margin so each vertical joint survives at distance.
      const fascia = inFrame(
        [sn * ro * c, 1 - p.skirt * 0.5, -cs * ro * c],
        [cs, 0, sn],
        [0, 1, 0],
        [sn, 0, -cs],
      );
      if (p.lamps)
        d.add(
          id + ".lamp",
          "light",
          "warm",
          fascia(block(0, 0, 0.002, 1.827 * ro * s, p.skirt * 0.61, 0.01, 0.38)),
        );
      d.add(
        id + ".rail",
        "edge",
        "trim",
        fascia(block(0, -0.459 * p.skirt, 0.001, 1.929 * ro * s, 0.005, 0.012)),
        { last: 1 },
      );
    }
  },
);
